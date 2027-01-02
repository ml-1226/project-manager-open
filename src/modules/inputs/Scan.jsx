// Scan inputs: find the files in the project's input folder (default <project folder>\.inputs, or a folder
// chosen per project), suggest the matching input by name / sub-folder, and attach them in one go.
import { ErrorNote } from "../../core/ui.jsx";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { t, getLang } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { todayIso } from "../../core/util.js";
import { filesOf, fileIcon, fmtSize } from "./stats.js";
import { registry } from "../../core/registry.js";
import { rankByWords, combine, fitOptions } from "../../core/suggest.js";
import { SugChip, SugRun, useAiReady } from "../../core/suggest.jsx";

const EXTS = ["pdf", "doc", "docx", "xls", "xlsx", "xlsm", "csv", "txt", "zip", "7z", "rar", "dwg", "dxf", "pfd", "dz", "png", "jpg", "jpeg", "msg", "eml", "ppt", "pptx"];
const stdsOf = (text, std) => registry.services.detectStandards?.(text, std) || [];

/** first ~600 characters of a file for the AI (text, CSV, e-mail, first page of a PDF with a text layer); "" for the rest – never throws */
async function excerptOf(f) {
  try {
    if (/\.(txt|csv|md|log|eml)$/i.test(f.name)) return String((await window.pm.call("fs_read_text", { path: f.path, max: 1500 })).text || "").slice(0, 700);
    if (/\.pdf$/i.test(f.name) && f.size <= 8e6) return String(await (await import("../../core/PdfView.jsx")).pdfText(f.path, null, 1)).replace(/\s+/g, " ").slice(0, 700);
  } catch { /* no text layer / unreadable: the name and folder are still used */ }
  return "";
}
export const inputsDir = p => p.inputsFolder || (p.folderPath ? p.folderPath.replace(/[\\/]+$/, "") + (p.folderPath.includes("\\") ? "\\" : "/") + ".inputs" : "");

export default function ScanInputs({ project, inputs, cats, actions, close }) {
  const dir = inputsDir(project);
  const [res, setRes] = useState(null);
  const [err, setErr] = useState("");
  const [pick, setPick] = useState({}); // path → "" | "in:<id>" | "new:<category>"
  const [onlyNew, setOnlyNew] = useState(true);
  const [markRec, setMarkRec] = useState(true);
  const linked = useMemo(() => new Map(inputs.flatMap(i => filesOf(i).map(f => [f.path.toLowerCase(), i]))), [inputs]);

  const scan = async d => {
    setRes(null); setErr("");
    try {
      const r = await window.pm.call("scan_folder", { path: d || dir, exts: EXTS });
      setRes(r);
    } catch (e) {
      setErr(String(e));
    }
  };
  useEffect(() => { if (dir) scan(); }, [dir]); // eslint-disable-line
  useEffect(() => {
    const k = e => e.key === "Escape" && close();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [close]);

  // rule-based suggestion: shared words between the file name / sub-folders and the input name / description / category, else the group named like a sub-folder
  const ruleOf = f => {
    const best = rankByWords((f.rel || f.name || "").replace(/\.[^.]+$/, ""), inputs.map(i => ({ id: i.id, text: `${i.name} ${i.description} ${i.category}` })))[0];
    if (best && best.score >= 1) return { id: "in:" + best.id, score: best.score };
    const sub = (f.rel || "").split(/[\\/]/).slice(0, -1).map(s => s.toLowerCase());
    const cat = cats.find(c => sub.includes(c.toLowerCase()));
    return cat ? { id: "new:" + cat, score: 1 } : null;
  };
  const suggest = f => ruleOf(f)?.id || "";
  const files = (res?.files || []).filter(f => !onlyNew || !linked.has(f.path.toLowerCase()));
  useEffect(() => {
    if (!res) return;
    setPick(p => { const n = { ...p }; for (const f of res.files) if (!(f.path in n) && !linked.has(f.path.toLowerCase())) n[f.path] = suggest(f); return n; });
  }, [res]); // eslint-disable-line
  const chosen = Object.entries(pick).filter(([, v]) => v);

  // ---- AI-assisted sorting (optional local model; suggestions only – the user accepts with one click) ----
  const aiOn = useAiReady();
  const [sug, setSug] = useState({});          // path → { id (pick value), conf, src, label } | null
  const [run, setRun] = useState(null);
  const [aiErr, setAiErr] = useState("");
  const stop = useRef({ v: false });
  const labelOf = v => (v.startsWith("in:") ? inputs.find(i => i.id === v.slice(3))?.name : "＋ " + (v.slice(4) || t("inOther"))) || "";
  const todo = (res?.files || []).filter(f => !linked.has(f.path.toLowerCase()) && (ruleOf(f)?.score || 0) < 2);   // a clear word match needs no model
  const aiSort = async () => {
    stop.current = { v: false }; setAiErr(""); setRun({ i: 0, n: todo.length });
    const tasks = [];
    for (const f of todo) tasks.push({ f, rule: ruleOf(f), text: await excerptOf(f) });
    const lang = getLang();
    const build = ({ f, rule, text }) => {
      const ranked = rankByWords(f.rel || f.name, inputs.map(i => ({ id: i.id, text: `${i.name} ${i.description} ${i.category}` }))).map(r => "in:" + r.id);
      const all = [...inputs.map(i => ({ id: "in:" + i.id, label: i.name || "—", hint: i.category })), ...cats.map(c => ({ id: "new:" + c, label: t("isNewIn", { c }) }))];
      const { options } = fitOptions(all, ranked, 30);
      return { task: "Decide which expected project input (a document the project is waiting for) the file is. Use the file name, its folder and the start of its text.", fields: [{ key: "input", title: "expected inputs", options }], lang,
        item: { kind: "file", fields: { name: f.name, folder: (f.rel || "").replace(/[\\/][^\\/]*$/, ""), text } } };
    };
    try {
      await registry.services.aiSortAll(tasks, build, {
        stop: stop.current,
        onProgress: (i, n) => setRun({ i, n }),
        onResult: ({ f, rule }, r) => {
          const ai = r && r.values.input !== null ? { id: r.values.input, certainty: r.certainty } : null;
          const c = combine(rule, ai);
          setSug(m => ({ ...m, [f.path]: c && { ...c, label: labelOf(c.id), ruleLabel: c.rule ? labelOf(c.rule) : "" } }));
        },
      });
    } catch (e) { setAiErr(String(e?.message || e)); }
    setRun(null);
  };
  const accept = (path, v) => setPick(p => ({ ...p, [path]: v }));
  const acceptHigh = () => setPick(p => { const n = { ...p }; for (const [path, c] of Object.entries(sug)) if (c?.conf === "high") n[path] = c.id; return n; });
  const nHigh = Object.entries(sug).filter(([path, c]) => c?.conf === "high" && pick[path] !== c.id).length;

  const apply = async () => {
    const byInput = {}, news = [];
    for (const [path, v] of chosen) {
      if (v.startsWith("in:")) (byInput[v.slice(3)] ||= []).push(path);
      else news.push({ path, cat: v.slice(4) });
    }
    const today = todayIso();
    const tagsOf = paths => [...new Set(paths.flatMap(p => stdsOf(res.files.find(f => f.path === p)?.rel || "").map(x => x.label)))];   // standards named in the file names (rules, no AI)
    const ups = Object.entries(byInput).map(([id, paths]) => {
      const i = inputs.find(x => x.id === id);
      const files = [...filesOf(i), ...paths.filter(p => !filesOf(i).some(f => f.path === p)).map(p => ({ path: p, added: Date.now() }))];
      const o = { id, files, file: "" };
      const tg = tagsOf(paths); if (tg.length) o.stds = [...new Set([...(i.stds || []), ...tg])];
      if (markRec && (i.status === "missing" || i.status === "requested")) Object.assign(o, { status: "received", received: i.received || today });
      return o;
    });
    if (ups.length) await api.upsert("inputs", ups);
    let order = Math.max(0, ...inputs.map(i => i.order || 0));
    for (const n of news) {
      const name = n.path.split(/[\\/]/).pop().replace(/\.[^.]+$/, "").replace(/[_]+/g, " ");
      await api.save("inputs", { projectId: project.id, category: n.cat, name, status: markRec ? "received" : "missing", received: markRec ? today : "", order: ++order, files: [{ path: n.path, added: Date.now() }], stds: tagsOf([n.path]) });
    }
    await actions.refresh();
    actions.guardInputFiles?.(chosen.map(([p]) => p), { projectId: project.id });                 // duplicates / jumps: only a warning
    actions.toast("✓ " + t("scApplied", { n: chosen.length }));
    close();
  };
  const changeDir = async () => {
    const d = await window.pm.pickFolder(dir || project.folderPath || "");
    if (!d) return;
    await actions.saveProject({ ...project, inputsFolder: d });
    scan(d);
  };
  const byCat = cats.map(c => [c, inputs.filter(i => (i.category || "") === c)]);
  const noCat = inputs.filter(i => !i.category);
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal sc-modal" onMouseDown={e => e.stopPropagation()}>
        <div className="inline"><h2 style={{ margin: 0 }}>🔎 {t("isTitle")}</h2><span className="sp" /><button className="ghost" onClick={close}>✕</button></div>
        <p className="warn-note">ℹ {t("isNote")}</p>
        <div className="inline is-dir">
          <code className="path" title={dir}>{dir || t("isNoDir")}</code>
          <button className="sm" onClick={changeDir}>📁 {t("isChange")}</button>
          {project.inputsFolder && <button className="ghost sm" onClick={async () => { await actions.saveProject({ ...project, inputsFolder: "" }); }}>↺ .inputs</button>}
          {dir && <button className="ghost sm" onClick={() => window.pm.openPath(dir)}>↗ {t("isOpen")}</button>}
          <button className="ghost sm" onClick={() => scan()}>↻ {t("isRescan")}</button>
        </div>
        {aiErr && <p className="warn-note">⚠ {t("aiErr", { msg: aiErr })}</p>}
        {err && <ErrorNote error={err} title={t("isNoFolder")} onRetry={() => scan()} />}
        {!res && !err && dir && <div className="empty">…</div>}
        {res && (
          <>
            <div className="inline">
              <b>{t("isFound", { n: res.files.length })}</b>
              <label className="check"><input type="checkbox" checked={onlyNew} onChange={e => setOnlyNew(e.target.checked)} /> {t("isOnlyNew")}</label>
              <span className="sp" />
              <button className="ghost sm" onClick={() => setPick(p => Object.fromEntries(Object.keys(p).map(k => [k, ""])))}>{t("isNone")}</button>
              <button className="ghost sm" onClick={() => setPick(p => { const n = { ...p }; for (const f of res.files) if (!linked.has(f.path.toLowerCase())) n[f.path] = suggest(f); return n; })}>💡 {t("isSuggest")}</button>
              {aiOn && !run && <button className="sm" disabled={!todo.length} title={t("isAiHint")} onClick={aiSort}>✨ {t("isAi", { n: todo.length })}</button>}
              {nHigh > 0 && <button className="sm primary" onClick={acceptHigh}>✓ {t("isAcceptHigh", { n: nHigh })}</button>}
              <SugRun run={run} onStop={() => (stop.current.v = true)} />
            </div>
            <div className="is-list">
              {files.map(f => {
                const l = linked.get(f.path.toLowerCase());
                const c = sug[f.path], tags = stdsOf(f.rel || f.name);
                return (
                  <div key={f.path} className={"is-row" + (pick[f.path] ? " on" : "")}>
                    <span className="fx">{fileIcon(f.path)}</span>
                    <div className="is-f"><b title={f.path}>{f.name}</b><small>{/[\\/]/.test(f.rel || "") ? f.rel.replace(/[\\/][^\\/]*$/, "") + " · " : ""}{fmtSize(f.size)}</small></div>
                    {l ? <span className="badge ok" title={l.name}>✓ {l.name}</span> : (
                      <select value={pick[f.path] || ""} onChange={e => setPick({ ...pick, [f.path]: e.target.value })}>
                        <option value="">— {t("isSkip")} —</option>
                        {byCat.map(([c, list]) => (
                          <optgroup key={c} label={c}>
                            {list.map(i => <option key={i.id} value={"in:" + i.id}>{i.name || "—"}</option>)}
                            <option value={"new:" + c}>＋ {t("isNewIn", { c })}</option>
                          </optgroup>
                        ))}
                        {noCat.length > 0 && <optgroup label={t("inOther")}>{noCat.map(i => <option key={i.id} value={"in:" + i.id}>{i.name || "—"}</option>)}</optgroup>}
                        <option value="new:">＋ {t("isNewOther")}</option>
                      </select>
                    )}
                    {!l && (c || tags.length > 0) && (
                      <div className="is-sug">
                        {c && <SugChip s={c} done={pick[f.path] === c.id} onAccept={() => accept(f.path, c.id)} />}
                        {tags.length > 0 && <span className="in-stds" title={t("isStds")}>{tags.map(x => <span key={x.key} className="badge">📚 {x.label}</span>)}</span>}
                      </div>
                    )}
                  </div>
                );
              })}
              {!files.length && <div className="empty">{t("isAllLinked")}</div>}
            </div>
          </>
        )}
        <div className="modal-foot">
          <label className="check"><input type="checkbox" checked={markRec} onChange={e => setMarkRec(e.target.checked)} /> {t("isMarkRec")}</label>
          <span className="sp" />
          <button onClick={close}>{t("cancel")}</button>
          <button className="primary" disabled={!chosen.length} onClick={apply}>{t("isApply", { n: chosen.length })}</button>
        </div>
      </div>
    </div>
  );
}
