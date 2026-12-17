// Scan inputs: find the files in the project's input folder (default <project folder>\.inputs, or a folder
// chosen per project), suggest the matching input by name / sub-folder, and attach them in one go.
import React, { useEffect, useMemo, useState } from "react";
import { t } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { todayIso } from "../../core/util.js";
import { filesOf, fileIcon, fmtSize } from "./stats.js";

const EXTS = ["pdf", "doc", "docx", "xls", "xlsx", "xlsm", "csv", "txt", "zip", "7z", "rar", "dwg", "dxf", "pfd", "dz", "png", "jpg", "jpeg", "msg", "eml", "ppt", "pptx"];
const tok = s => String(s || "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").split(/[^a-z0-9]+/).filter(w => w.length >= 3 || /^\d+$/.test(w));
const STOP = new Set(["the", "and", "for", "rev", "pdf", "docx", "xlsx", "final", "draft", "issue", "ver", "version", "copy", "new"]);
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

  // suggestion: shared words between the file name / sub-folders and the input name / description / category
  const suggest = f => {
    const ft = new Set(tok((f.rel || f.name || "").replace(/\.[^.]+$/, "")).filter(w => !STOP.has(w)));
    let best = null, bs = 0;
    for (const i of inputs) {
      const it = tok(`${i.name} ${i.description} ${i.category}`).filter(w => !STOP.has(w));
      const s = it.reduce((a, w) => a + (ft.has(w) ? (/^\d+$/.test(w) ? 0.5 : 1) : 0), 0) / Math.max(3, it.length) * 3;
      if (s > bs) { bs = s; best = i; }
    }
    if (best && bs >= 1) return "in:" + best.id;
    const sub = (f.rel || "").split(/[\\/]/).slice(0, -1).map(s => s.toLowerCase());
    const cat = cats.find(c => sub.includes(c.toLowerCase()));
    return cat ? "new:" + cat : "";
  };
  const files = (res?.files || []).filter(f => !onlyNew || !linked.has(f.path.toLowerCase()));
  useEffect(() => {
    if (!res) return;
    setPick(p => { const n = { ...p }; for (const f of res.files) if (!(f.path in n) && !linked.has(f.path.toLowerCase())) n[f.path] = suggest(f); return n; });
  }, [res]); // eslint-disable-line
  const chosen = Object.entries(pick).filter(([, v]) => v);

  const apply = async () => {
    const byInput = {}, news = [];
    for (const [path, v] of chosen) {
      if (v.startsWith("in:")) (byInput[v.slice(3)] ||= []).push(path);
      else news.push({ path, cat: v.slice(4) });
    }
    const today = todayIso();
    const ups = Object.entries(byInput).map(([id, paths]) => {
      const i = inputs.find(x => x.id === id);
      const files = [...filesOf(i), ...paths.filter(p => !filesOf(i).some(f => f.path === p)).map(p => ({ path: p, added: Date.now() }))];
      const o = { id, files, file: "" };
      if (markRec && (i.status === "missing" || i.status === "requested")) Object.assign(o, { status: "received", received: i.received || today });
      return o;
    });
    if (ups.length) await api.upsert("inputs", ups);
    let order = Math.max(0, ...inputs.map(i => i.order || 0));
    for (const n of news) {
      const name = n.path.split(/[\\/]/).pop().replace(/\.[^.]+$/, "").replace(/[_]+/g, " ");
      await api.save("inputs", { projectId: project.id, category: n.cat, name, status: markRec ? "received" : "missing", received: markRec ? today : "", order: ++order, files: [{ path: n.path, added: Date.now() }] });
    }
    await actions.refresh();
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
        {err && <p className="warn-note">⚠ {t("isNoFolder")} <small>({err})</small></p>}
        {!res && !err && dir && <div className="empty">…</div>}
        {res && (
          <>
            <div className="inline">
              <b>{t("isFound", { n: res.files.length })}</b>
              <label className="check"><input type="checkbox" checked={onlyNew} onChange={e => setOnlyNew(e.target.checked)} /> {t("isOnlyNew")}</label>
              <span className="sp" />
              <button className="ghost sm" onClick={() => setPick(p => Object.fromEntries(Object.keys(p).map(k => [k, ""])))}>{t("isNone")}</button>
              <button className="ghost sm" onClick={() => setPick(p => { const n = { ...p }; for (const f of res.files) if (!linked.has(f.path.toLowerCase())) n[f.path] = suggest(f); return n; })}>✨ {t("isSuggest")}</button>
            </div>
            <div className="is-list">
              {files.map(f => {
                const l = linked.get(f.path.toLowerCase());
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
