// Converter page: Extract drawing · Word → PDF · PDF → Word · OCR · PowerFactory plots → SVG.
// The work is done by the converter engine (separate process, see src-tauri/src/converter.rs).
import { errText } from "../../core/errors.js";
import React, { useEffect, useMemo, useRef, useState } from "react";
import Boxes, { BoxesBar } from "../../core/Boxes.jsx";
import { t, getLang } from "../../core/i18n.js";
import { usePref } from "../../core/ui.jsx";
import { ask } from "../../core/dialog.jsx";
import { registry } from "../../core/registry.js";
import { recommend, parsePages, suggestName, uniqueNames, safeName, explainRule, explainPrompt } from "./smart.js";

const TOOLS = [
  { id: "extract", icon: "📐", suffix: "_EXTRACTED", accept: ["pdf"] },
  { id: "word2pdf", icon: "📄", suffix: "_FINAL", accept: ["docx", "doc", "rtf", "odt"] },
  { id: "pdf2word", icon: "📝", suffix: "_EDITED", accept: ["pdf"] },
  { id: "ocr", icon: "🔍", suffix: "_OCR", accept: ["pdf", "png", "jpg", "jpeg", "tif", "tiff", "bmp"] },
];
const EXT_FMT = { svg: ".svg", jpg: ".jpg", png: ".png" };
const OCR_FMT = { docx: ".docx", xlsx: ".xlsx", pdf: ".pdf" };
const DEF = {
  extract: { fmt: "svg", dpi: 300, quality: 95, highChroma: true, pages: "", minStroke: 0.5, textAsPath: true },
  word2pdf: { pdfa: false, bookmarks: true, wordVisible: false },
  pdf2word: { engine: "builtin", wordVisible: false, lang: "" },
  ocr: { fmt: "docx", lang: "", force: false },
};
const sep = p => (p.includes("\\") ? "\\" : "/");
const dirOf = p => p.replace(/[\\/][^\\/]*$/, "");
const baseOf = p => p.replace(/^.*[\\/]/, "");
const stem = p => baseOf(p).replace(/\.[^.]+$/, "");
const extOf = p => (p.match(/\.([^.\\/]+)$/)?.[1] || "").toLowerCase();

export default function Converter({ data, actions }) {
  const [tool, setTool] = usePref("conv-tool", "extract");
  const [opts, setOpts] = usePref("conv-opts", DEF);
  const [outMode, setOutMode] = usePref("conv-outmode", "same"); // same | folder
  const [outDir, setOutDir] = usePref("conv-outdir", "");
  const [files, setFiles] = useState([]); // {in, out, st, msg, p, outputs, err}
  const [info, setInfo] = useState(null);
  const [job, setJob] = useState(null);
  const [log, setLog] = useState([]);
  const [drag, setDrag] = useState(false);
  const [aiOn, setAiOn] = useState(false); // local AI downloaded and switched on (Settings → AI)
  const [naming, setNaming] = useState(null); // { i, n } while the names are being read
  const stopNaming = useRef(false);
  const infoRef = useRef(null);
  const T = TOOLS.find(x => x.id === tool) || TOOLS[0];
  useEffect(() => { if (!TOOLS.some(x => x.id === tool)) setTool("extract"); }, [tool]); // eslint-disable-line
  const o = { ...DEF[tool], ...(opts[tool] || {}) };
  const setO = p => setOpts({ ...opts, [tool]: { ...o, ...p } });
  const addLog = m => setLog(l => [...l.slice(-300), `${new Date().toLocaleTimeString()}  ${m}`]);

  const check = async () => {
    setInfo(null);
    try {
      setInfo(await window.pm.call("conv_info"));
    } catch (e) {
      setInfo({ found: false, error: String(e) });
    }
  };
  useEffect(() => { check(); registry.services.aiReady?.().then(setAiOn).catch(() => setAiOn(false)); }, []);
  infoRef.current = info;
  const canScan = !!info?.features?.includes("scan");

  const outExt = () => (tool === "extract" ? EXT_FMT[o.fmt] : tool === "word2pdf" ? ".pdf" : tool === "pdf2word" ? ".docx" : OCR_FMT[o.fmt]);
  // name of the output = the name chosen from the content (✨) or the name of the file
  const outFor = f => {
    const d = outMode === "folder" && outDir ? outDir : dirOf(f.in);
    return d + sep(f.in) + (safeName(f.name) || stem(f.in)) + (T.suffix || "") + outExt();
  };
  // several pages of a drawing set, each with its own name (Drawing from PDF only)
  const pageOuts = f => {
    if (tool !== "extract" || !f.pageNames) return undefined;
    const d = outMode === "folder" && outDir ? outDir : dirOf(f.in);
    const o2 = {};
    for (const [pg, nm] of Object.entries(f.pageNames)) if (safeName(nm)) o2[pg] = d + sep(f.in) + safeName(nm) + (T.suffix || "") + outExt();
    return Object.keys(o2).length ? o2 : undefined;
  };
  // outputs follow the current tool / format / folder until a job has run
  const list = useMemo(() => files.map(f => (f.st ? f : { ...f, out: outFor(f) })), [files, tool, opts, outMode, outDir]); // eslint-disable-line

  const addPaths = paths => {
    let tl = T;
    let ok = paths.filter(p => tl.accept.includes(extOf(p)));
    // nothing fits this tool, but one other tool takes all of them (a PDF dropped on "Word → PDF") → switch to it
    if (!ok.length && paths.length) {
      const other = TOOLS.find(x => paths.every(p => x.accept.includes(extOf(p))));
      if (other) { tl = other; ok = paths; setTool(other.id); actions.toast(`↪ ${t("cvSwitched", { tool: t("cv_" + other.id) })}`); }
    }
    const bad = paths.length - ok.length;
    if (bad) actions.toast(`⚠ ${t("cvSkipped", { n: bad, ext: tl.accept.join(", ") })}`);
    setFiles(fs => [...fs.filter(f => !f.st || f.st === "queued"), ...ok.filter(p => !fs.some(f => f.in === p)).map(p => ({ in: p }))]);
    scanFiles(ok);
  };
  // look into the new PDFs / images (page kinds, title block) – the engine only reads; results feed the recommendation and ✨ names
  const scanFiles = async paths => {
    const inf = infoRef.current;
    const list2 = paths.filter(p => ["pdf", "png", "jpg", "jpeg", "tif", "tiff", "bmp"].includes(extOf(p)));
    if (!inf?.features?.includes("scan") || !list2.length) return;
    try {
      const res = await window.pm.call("conv_scan", { files: list2 });
      setFiles(fs => fs.map(f => { const i = list2.indexOf(f.in); return i >= 0 && res?.[i] && !f.scan ? { ...f, scan: res[i] } : f; }));
    } catch { /* the recommendation is only a help */ }
  };
  // files dropped onto the window (native drag & drop gives real paths)
  useEffect(() => {
    if (!window.pm.native) return;
    const offs = [
      window.pm.on("tauri://drag-drop", e => { setDrag(false); e?.paths?.length && addPaths(e.paths); }),
      window.pm.on("tauri://drag-enter", () => setDrag(true)),
      window.pm.on("tauri://drag-leave", () => setDrag(false)),
    ];
    return () => offs.forEach(f => f());
  }, [tool]); // eslint-disable-line

  // progress from the engine
  const jobRef = useRef(null);
  jobRef.current = job;
  useEffect(() => window.pm.on("conv-event", ev => {
    if (!jobRef.current || ev.job !== jobRef.current.id) return;
    // the engine numbers only the files it was given → back to positions in the list
    const i = ev.file >= 0 && jobRef.current.idx ? jobRef.current.idx[ev.file] ?? -1 : ev.file;
    const upd = p => setFiles(fs => fs.map((f, k) => (k === i ? { ...f, ...p } : f)));
    switch (ev.t) {
      case "start": upd({ st: "run", msg: "", p: 0 }); addLog(`▶ ${ev.name}`); break;
      case "progress": if (i >= 0) upd({ st: "run", msg: ev.msg, ...(ev.p != null ? { p: ev.p } : {}) }); addLog(`   ${ev.msg}`); break;
      case "done": upd({ st: "done", p: 1, outputs: ev.outputs, msg: `${ev.seconds ?? "?"} s${ev.stats?.ocr_pages ? ` · OCR ${ev.stats.ocr_pages}/${ev.stats.pages}` : ""}` }); addLog(`✓ ${(ev.outputs || []).join(", ")}`); break;
      case "error":
        if (i >= 0) upd({ st: "err", err: ev.msg, p: 0 });
        else setFiles(fs => fs.map(f => (f.st === "queued" || f.st === "run" ? { ...f, st: "err", err: ev.msg } : f)));
        addLog(`✗ ${ev.msg}${ev.trace ? "\n" + ev.trace : ""}`);
        break;
      case "cancelled": upd({ st: "cancel", msg: t("cvCancelled") }); break;
      case "end": actions.toast(ev.failed ? `⚠ ${t("cvEndErr", { ok: ev.ok, failed: ev.failed })}` : `✓ ${t("cvEndOk", { ok: ev.ok })}`, ev.ok ? { label: "📂 " + t("cvOpenFolder"), fn: () => openFolder() } : undefined); break;
      case "exit": setJob(null); break;
      default:
    }
  }), []); // eslint-disable-line

  const openFolder = () => {
    const f = list.find(x => x.outputs?.length) || list[0];
    if (f) window.pm.call("reveal_path", { p: f.outputs?.[0] || f.out });
  };
  const supported = info?.found && !info.broken && (info.tools || []).includes(tool);
  const run = async () => {
    const todo = list.filter(f => f.st !== "done");
    if (!todo.length) return;
    const outsOf = todo.flatMap(f => [f.out, ...Object.values(pageOuts(f) || {})]);
    const dup = outsOf.find((p, i) => outsOf.findIndex(q => q.toLowerCase() === p.toLowerCase()) !== i);
    if (dup) return actions.toast(`⚠ ${t("cvDupOut", { name: baseOf(dup) })}`);
    const exist = await window.pm.call("conv_exists", { paths: outsOf });
    if (exist.length && !await ask(t("cvOverwrite", { n: exist.length, list: exist.slice(0, 5).map(baseOf).join("\n") }))) return;
    const lang = tool === "ocr" || tool === "pdf2word" ? o.lang || Object.keys(info?.langs || {}).find(k => k.toLowerCase().startsWith("sk")) || Object.keys(info?.langs || {})[0] || "" : undefined;
    const fs = list.map(f => (f.st === "done" ? f : { ...f, st: "queued", msg: "", err: "", p: 0, outputs: null }));
    setFiles(fs);
    setLog([]);
    const payload = { tool, options: { ...o, lang }, files: fs.filter(f => f.st === "queued").map(f => ({ in: f.in, out: f.out, ...(pageOuts(f) ? { outs: pageOuts(f) } : {}) })) };
    // indexes in events refer to the queued files only → keep a map
    const idx = fs.map((f, k) => (f.st === "queued" ? k : -1)).filter(k => k >= 0);
    try {
      const id = await window.pm.call("conv_run", { job: payload });
      setJob({ id, idx });
      addLog(`${t("cv_" + tool)} · ${payload.files.length} ${t("cvFiles")}`);
    } catch (e) {
      setFiles(fs.map(f => (f.st === "queued" ? { ...f, st: "err", err: String(e) } : f)));
    }
  };
  // ---- what are these files → which tool (rules; the engine only reads the pages)
  const recs = useMemo(() => list.filter(f => !f.st).map(f => recommend(f.in, f.scan)).filter(Boolean), [list]);
  const rec = useMemo(() => {
    if (!recs.length) return null;
    const by = {};
    recs.forEach(r => { (by[r.tool] ||= []).push(r); });
    const main = Object.values(by).sort((a, b) => b.length - a.length)[0];
    const kinds = {};
    recs.forEach(r => { kinds[r.kind] = (kinds[r.kind] || 0) + 1; });
    return { tool: main[0].tool, opts: main[0].opts, lang: main.find(r => r.lang && r.nScan)?.lang || "", sheet: main[0].sheet, kinds, nScan: main.reduce((a, r) => a + (r.kind === "text" ? r.nScan : 0), 0) };
  }, [recs]);
  const applyRec = () => {
    const tl = TOOLS.find(x => x.id === rec.tool);
    const langs = Object.keys(info?.langs || {});
    const lang = rec.lang && (tl.id === "ocr" || tl.id === "pdf2word") ? langs.find(k => k.toLowerCase().startsWith(rec.lang)) : "";
    setOpts({ ...opts, [tl.id]: { ...DEF[tl.id], ...(opts[tl.id] || {}), ...rec.opts, ...(lang ? { lang } : {}) } });
    setTool(tl.id);
    const keep = files.filter(f => tl.accept.includes(extOf(f.in)));
    if (keep.length < files.length) actions.toast(`⚠ ${t("cvSkipped", { n: files.length - keep.length, ext: tl.accept.join(", ") })}`);
    setFiles(keep.map(({ name, pageNames, sug, ...f }) => f));
  };

  // ---- ✨ names from the content (title block → "E-102 Single line diagram"); rules + the local AI when it is on
  const nameAll = async () => {
    const targets = list.filter(f => !f.st && f.scan?.items?.length);
    if (!targets.length) return actions.toast(`⚠ ${t("cvNameNone")}`);
    stopNaming.current = false;
    let ai = aiOn ? registry.services.aiAsk : null, found = 0, aiFailed = "";
    const out = {};
    for (let k = 0; k < targets.length && !stopNaming.current; k++) {
      const f = targets[k];
      setNaming({ i: k + 1, n: targets.length });
      const multi = tool === "extract" && (f.scan.pages || 0) > 1;
      const pages = multi ? (parsePages(o.pages, f.scan.pages) || []).filter(pg => f.scan.items.some(i => i.p === pg)).slice(0, 60) : [f.scan.items[0].p];
      const names = {};
      let first = null;
      for (const pg of pages) {
        if (stopNaming.current) break;
        const item = f.scan.items.find(i => i.p === pg);
        let r = null;
        try { r = await suggestName(ai, { item, file: baseOf(f.in) }); }
        catch (e) { if (ai) { aiFailed = String(e?.message || e); ai = null; r = await suggestName(null, { item, file: baseOf(f.in) }); } }
        if (r) { names[pg] = r.name; first ||= r; }
      }
      if (first) { found++; out[f.in] = { names, src: first.src, multi }; }
    }
    setNaming(null);
    // unique within a drawing set, and across the files that go to the same folder
    const all = Object.entries(out).flatMap(([fin, v]) => Object.entries(v.names).map(([pg, nm]) => ({ fin, pg, nm })));
    const un = uniqueNames(all.map(x => x.nm));
    all.forEach((x, i) => { out[x.fin].names[x.pg] = un[i]; });
    setFiles(fs => fs.map(f => {
      const v = out[f.in];
      if (!v || f.st) return f;
      return v.multi ? { ...f, pageNames: v.names, name: undefined, sug: v.src } : { ...f, name: Object.values(v.names)[0], pageNames: undefined, sug: v.src };
    }));
    if (aiFailed) actions.toast(`⚠ ${t("aiErr", { msg: aiFailed })}`);
    actions.toast(found ? `✨ ${t("cvNameDone", { n: found, m: targets.length })}` : `⚠ ${t("cvNameNone")}`);
  };
  const setName = (fin, patch) => setFiles(fs => fs.map(f => (f.in === fin ? { ...f, ...patch } : f)));

  // ---- a failed file: known engine messages are explained by rules at once; the rest by the local AI when it is on
  const explain = async f => {
    setName(f.in, { expl: "…" });
    try {
      const { system, user } = explainPrompt({ tool, msg: f.err, file: baseOf(f.in), lang: getLang() });
      setName(f.in, { expl: String(await registry.services.aiAsk({ system, user, maxTokens: 260 })).trim() });
    } catch (e) { setName(f.in, { expl: "⚠ " + errText(e) }); }
  };
  const busy = !!job;
  const projDirs = data.projects.filter(p => p.folderPath);
  return (
    <div className={"page conv" + (drag ? " dragging" : "")}>
      <div className="page-head">
        <h1>{t("converter")}</h1>
        <EngineChip info={info} />
        <span className="sp" />
        <BoxesBar id="converter" />
        <button className="ghost sm" onClick={check}>↻ {t("cvCheck")}</button>
      </div>
      <div className="seg conv-tools">
        {TOOLS.map(x => <button key={x.id} className={tool === x.id ? "on" : ""} disabled={busy} onClick={() => { setTool(x.id); setFiles([]); }}>{x.icon} {t("cv_" + x.id)}</button>)}
      </div>
      {!info ? <div className="empty">…</div> : !info.found || info.broken ? (
        <EngineSetup info={info} actions={actions} recheck={check} />
      ) : (
        <Boxes id="converter" min={360} defaults={{ log: 2 }}>
          <section key="files" className="panel conv-files">
            <h2>{t("cvInputs")} <em>{list.length}</em><span className="sp" />
              {canScan && !busy && list.some(f => !f.st && f.scan?.items?.some(i => i.tb || i.head)) && (naming
                ? <button className="ghost sm" onClick={() => { stopNaming.current = true; }}>⏹ {t("cvNameBusy", naming)}</button>
                : <button className="ghost sm" title={t("cvNameTip")} onClick={nameAll}>✨ {t("cvNameBtn")}{aiOn ? " · AI" : ""}</button>)}
              {list.length > 0 && !busy && <button className="ghost sm" onClick={() => setFiles([])}>{t("cvClear")}</button>}
            </h2>
            <div className={"conv-drop" + (drag ? " on" : "")} onClick={async () => { if (busy) return; const p = await window.pm.call("pick_files", { def: list[0] ? dirOf(list[0].in) : null }); p?.length && addPaths(p); }}>
              <b>＋ {t("cvAdd")}</b>
              <small>{t("cvDrop")} · {T.accept.map(e => "." + e).join(" ")}</small>
            </div>
            {rec && !busy && (rec.tool !== tool || rec.nScan > 0) && (
              <div className="conv-rec">
                <span className="conv-rec-tx">
                  💡 {Object.entries(rec.kinds).map(([k, n]) => `${n}× ${t("cvK_" + k)}${k === "drawing" && rec.sheet ? " " + rec.sheet : ""}`).join(", ")}
                  {rec.tool !== tool ? <> → {t("cvRecUse")} <b>{t("cv_" + rec.tool)}</b></> : null}
                  {rec.nScan > 0 && <small>{t("cvRecScanPages", { n: rec.nScan })}</small>}
                </span>
                {rec.tool !== tool && <button className="sm primary" onClick={applyRec}>{t("cvRecBtn")}</button>}
              </div>
            )}
            <div className="conv-list">
              {list.map((f, k) => {
                return (
                  <div key={f.in} className={"conv-f st-" + (f.st || "new")}>
                    <span className="conv-ic">{f.st === "done" ? "✅" : f.st === "err" ? "⚠️" : f.st === "run" ? "⏳" : f.st === "cancel" ? "⏹" : "📄"}</span>
                    <div className="conv-tx">
                      <b title={f.in}>{baseOf(f.in)}</b>
                      <small title={f.out}>→ {f.outputs?.length > 1 ? t("cvNOut", { n: f.outputs.length }) : !f.st && tool === "extract" && f.pageNames ? t("cvNOut", { n: Object.keys(pageOuts(f) || {}).length }) : baseOf(f.out)}{f.msg ? " · " + f.msg : ""}</small>
                      {f.err && <small className="conv-err">{f.err}</small>}
                      {f.err && (explainRule(f.err)
                        ? <small className="conv-expl">💡 {t(explainRule(f.err))}</small>
                        : f.expl ? <small className="conv-expl" title={t("cvExplainNote")}>💡 {f.expl}</small>
                        : aiOn && <button className="ghost sm conv-explbtn" onClick={() => explain(f)}>💡 {t("cvExplain")}</button>)}
                      {!f.st && (f.name != null || f.pageNames) && (
                        <div className="conv-name" title={t("cvSrc_" + (f.sug?.number || f.sug?.title || "rules"))}>
                          ✨
                          {f.pageNames
                            ? <details><summary>{t("cvPageNames", { n: Object.keys(f.pageNames).length })}</summary>
                                {Object.entries(f.pageNames).map(([pg, nm]) => <label key={pg}><i>{t("cvPage", { n: pg })}</i><input value={nm} onChange={e => setName(f.in, { pageNames: { ...f.pageNames, [pg]: e.target.value } })} /></label>)}
                              </details>
                            : <input value={f.name} onChange={e => setName(f.in, { name: e.target.value })} />}
                          <button className="ghost sm" title={t("cvNameRevert")} onClick={() => setName(f.in, { name: undefined, pageNames: undefined, sug: undefined })}>↺</button>
                        </div>
                      )}
                      {f.st === "run" && <div className="conv-bar"><i style={{ width: `${Math.max(4, (f.p || 0) * 100)}%` }} /></div>}
                    </div>
                    {f.st === "done" && <button className="sm" title={t("open")} onClick={() => window.pm.openPath(f.outputs?.[0] || f.out)}>↗</button>}
                    {f.st === "done" && <button className="ghost sm" title={t("cvOpenFolder")} onClick={() => window.pm.call("reveal_path", { p: f.outputs?.[0] || f.out })}>📂</button>}
                    {!busy && <button className="ghost sm" onClick={() => setFiles(fs => fs.filter(x => x.in !== f.in))}>✕</button>}
                  </div>
                );
              })}
            </div>
          </section>
          <section key="opts" className="panel conv-opts">
            <h2>{t("cvOptions")}</h2>
            {!supported && <p className="warn-note">⚠ {info.kind === "legacy" ? t("cvLegacyTool") : t("cvNoTool")}</p>}
            <ToolOptions tool={tool} o={o} setO={setO} info={info} />
            <h3>{t("cvOutput")}</h3>
            <div className="seg">
              <button className={outMode === "same" ? "on" : ""} onClick={() => setOutMode("same")}>{t("cvSame")}</button>
              <button className={outMode === "folder" ? "on" : ""} onClick={() => setOutMode("folder")}>{t("cvFolder")}</button>
            </div>
            {outMode === "folder" && (
              <div className="conv-dir">
                <input readOnly value={outDir} placeholder={t("cvPickFolder")} title={outDir} />
                <button onClick={async () => { const d = await window.pm.pickFolder(outDir); d && setOutDir(d); }}>{t("pick")}</button>
                {projDirs.length > 0 && (
                  <select value="" onChange={e => e.target.value && setOutDir(e.target.value)}>
                    <option value="">📁 {t("cvProjFolder")}</option>
                    {projDirs.map(p => <option key={p.id} value={p.folderPath}>{p.name}</option>)}
                  </select>
                )}
              </div>
            )}
            <small className="muted">{t("cvNaming", { s: T.suffix, e: outExt() })}</small>
            <div className="conv-run">
              {busy ? <button className="danger" onClick={() => window.pm.call("conv_cancel", { id: job.id })}>⏹ {t("cvStop")}</button>
                : <button className="primary big" disabled={!supported || !list.some(f => f.st !== "done")} onClick={run}>▶ {t("cvRun")} {list.filter(f => f.st !== "done").length || ""}</button>}
            </div>
          </section>
          <section key="log" className="panel conv-log">
            <h2>{t("cvLog")}<span className="sp" />{log.length > 0 && <button className="ghost sm" onClick={() => navigator.clipboard?.writeText(log.join("\n"))}>⧉ {t("cvCopy")}</button>}</h2>
            <pre>{log.join("\n") || t("cvLogEmpty")}</pre>
          </section>
        </Boxes>
      )}
    </div>
  );
}

function EngineChip({ info }) {
  if (!info) return <span className="chip">…</span>;
  if (!info.found) return <span className="chip warn">⚠ {t("cvNoEngine")}</span>;
  if (info.broken) return <span className="chip warn">⚠ {t("cvBroken")}</span>;
  const n = Object.keys(info.langs || {}).length;
  return <span className="chip ok" title={info.path}>✓ {info.kind === "legacy" ? "CAD Converter v6" : `engine ${info.version || ""}`}{info.kind !== "legacy" ? ` · OCR ${n} · Word ${info.word ? "✓" : "✗"}` : ""}</span>;
}

// Windows OCR language packs that can be added (Settings → Language, or the install button here)
const OCR_LANGS = { "en-US": "English (US)", "en-GB": "English (UK)", "sk-SK": "Slovenčina", "cs-CZ": "Čeština", "de-DE": "Deutsch", "fr-FR": "Français",
  "es-ES": "Español", "it-IT": "Italiano", "pl-PL": "Polski", "hu-HU": "Magyar", "nl-NL": "Nederlands", "pt-PT": "Português", "ro-RO": "Română", "sv-SE": "Svenska" };
const has = (langs, tag) => Object.keys(langs).find(k => k.toLowerCase() === tag.toLowerCase() || k.toLowerCase() === tag.slice(0, 2).toLowerCase());

function ToolOptions({ tool, o, setO, info }) {
  const langs = info?.langs || {};
  const missingSel = o.lang && !langs[o.lang] && !has(langs, o.lang);
  const Lang = () => (
    <div className="conv-lang">
      <label className="inl">{t("cvLang")}
        <select value={o.lang || ""} onChange={e => setO({ lang: e.target.value })}>
          <option value="">{t("cvLangAuto")}</option>
          {Object.keys(langs).length > 0 && <optgroup label={t("cvLangInstalled")}>{Object.entries(langs).map(([k, v]) => <option key={k} value={k}>✓ {v}</option>)}</optgroup>}
          <optgroup label={t("cvLangMore")}>
            {Object.entries(OCR_LANGS).filter(([k]) => !has(langs, k)).map(([k, v]) => <option key={k} value={k}>{v} – {t("cvLangNotInst")}</option>)}
          </optgroup>
        </select>
      </label>
      {missingSel && (
        <div className="warn-note">
          ⚠ {t("cvLangMissing", { l: OCR_LANGS[o.lang] || o.lang })}
          <div className="inline">
            <button className="sm primary" onClick={async () => { try { await window.pm.call("conv_install_ocr_lang", { tag: o.lang }); } catch (e) { alert(e); } }}>⬇ {t("cvLangInstall")}</button>
          </div>
          <small>{t("cvLangInstallHint")}</small>
        </div>
      )}
    </div>
  );
  const Pages = ({ ocr }) => (
    <>
      <label className="inl">{t("cvPages")}<input value={o.pages || ""} placeholder={t("cvAllPages")} onChange={e => setO({ pages: e.target.value })} /></label>
      {ocr && !o.force && <label className="inl">{t("cvOcrPages")}<input value={o.ocrPages || ""} placeholder={t("cvOcrPagesPh")} onChange={e => setO({ ocrPages: e.target.value })} /></label>}
    </>
  );
  const Check = ({ k, label }) => <label className="check"><input type="checkbox" checked={!!o[k]} onChange={e => setO({ [k]: e.target.checked })} /> {label}</label>;
  if (tool === "extract")
    return (
      <div className="conv-o">
        <div className="seg">{Object.keys(EXT_FMT).map(f => <button key={f} className={o.fmt === f ? "on" : ""} onClick={() => setO({ fmt: f })}>{t("cvFmt_" + f)}</button>)}</div>
        {o.fmt !== "svg" && <label className="inl">{t("cvDpi")}: <b>{o.dpi} DPI</b><input type="range" min="72" max="600" step="12" value={o.dpi} onChange={e => setO({ dpi: Number(e.target.value) })} /></label>}
        {o.fmt === "jpg" && <>
          <label className="inl">{t("cvQuality")}: <b>{o.quality} %</b><input type="range" min="30" max="100" value={o.quality} onChange={e => setO({ quality: Number(e.target.value) })} /></label>
          {Check({ k: "highChroma", label: t("cvChroma") })}
        </>}
        {o.fmt === "svg" && <>
          <label className="inl">{t("cvMinStroke")}<input type="number" min="0" max="5" step="0.1" value={o.minStroke} onChange={e => setO({ minStroke: Number(e.target.value) })} /></label>
          {Check({ k: "textAsPath", label: t("cvTextPath") })}
        </>}
        <label className="inl">{t("cvPages")}<input value={o.pages} placeholder={t("cvAllPages")} onChange={e => setO({ pages: e.target.value })} /></label>
      </div>
    );
  if (tool === "word2pdf")
    return (
      <div className="conv-o">
        {Check({ k: "pdfa", label: t("cvPdfa") })}
        {Check({ k: "bookmarks", label: t("cvBookmarks") })}
        {Check({ k: "wordVisible", label: t("cvShowWord") })}
        {!info?.word && <small className="warn">⚠ {t("cvNoWord")}</small>}
      </div>
    );
  if (tool === "pdf2word")
    return (
      <div className="conv-o">
        <div className="seg">
          <button className={o.engine !== "word" ? "on" : ""} onClick={() => setO({ engine: "builtin" })}>{t("cvBuiltin")}</button>
          <button className={o.engine === "word" ? "on" : ""} onClick={() => setO({ engine: "word" })}>MS Word</button>
        </div>
        <small className="muted">{o.engine === "word" ? t("cvWordHint") : t("cvBuiltinHint")}</small>
        {o.engine === "word" ? Check({ k: "wordVisible", label: t("cvShowWord") }) : <>{Lang()}{Pages({ ocr: true })}</>}
      </div>
    );
  return (
    <div className="conv-o">
      <div className="seg">{Object.keys(OCR_FMT).map(f => <button key={f} className={o.fmt === f ? "on" : ""} onClick={() => setO({ fmt: f })}>{t("cvOcr_" + f)}</button>)}</div>
      {Lang()}
      {Check({ k: "force", label: t("cvForce") })}
      {Pages({ ocr: true })}
      <small className="muted">{t("cvOcrHint")}</small>
      {!Object.keys(langs).length && info?.kind !== "legacy" && <small className="warn">⚠ {t("cvNoLangs")}</small>}
    </div>
  );
}

function EngineSetup({ info, actions, recheck }) {
  const [dir, setDir] = useState("");
  return (
    <section className="panel conv-setup">
      <h2>🧩 {t("cvSetupTitle")}</h2>
      {info?.broken && <p className="warn-note">⚠ {t("cvBrokenLong")}<br /><code>{info.path}</code>{info.error && <pre className="conv-errpre">{info.error}</pre>}</p>}
      <p>{t("cvSetupWhy")}</p>
      <ol className="conv-steps">
        <li>
          <b>{t("cvStep1")}</b>
          <div className="inline">
            <button className="primary" onClick={async () => { try { const d = await window.pm.call("conv_export_source", { dir: null }); setDir(d); window.pm.openPath(d); } catch (e) { actions.toast("⚠ " + errText(e)); } }}>{t("cvStep1Btn")}</button>
            <button onClick={async () => { const p = await window.pm.pickFolder(""); if (!p) return; const d = await window.pm.call("conv_export_source", { dir: p }); setDir(d); window.pm.openPath(d); }}>{t("cvStep1Other")}</button>
          </div>
          {dir && <code className="path">{dir}</code>}
        </li>
        <li><b>{t("cvStep2")}</b><small className="muted">{t("cvStep2Hint")}</small></li>
        <li><b>{t("cvStep3")}</b> <button className="sm" onClick={recheck}>↻ {t("cvCheck")}</button></li>
      </ol>
      <h3>{t("cvOr")}</h3>
      <p className="muted">{t("cvPickHint")}</p>
      <button onClick={async () => {
        const p = await window.pm.call("pick_file", { def: null });
        if (!p) return;
        await window.pm.saveSettings({ converterEngine: p });
        recheck();
      }}>{t("cvPickEngine")}</button>
    </section>
  );
}

