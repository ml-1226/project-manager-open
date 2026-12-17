// Converter page: Extract drawing · Word → PDF · PDF → Word · OCR · PowerFactory plots → SVG.
// The work is done by the converter engine (separate process, see src-tauri/src/converter.rs).
import React, { useEffect, useMemo, useRef, useState } from "react";
import Boxes, { BoxesBar } from "../../core/Boxes.jsx";
import { t } from "../../core/i18n.js";
import { usePref } from "../../core/ui.jsx";
import { ask } from "../../core/dialog.jsx";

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
  useEffect(() => { check(); }, []);

  const outExt = () => (tool === "extract" ? EXT_FMT[o.fmt] : tool === "word2pdf" ? ".pdf" : tool === "pdf2word" ? ".docx" : OCR_FMT[o.fmt]);
  const outFor = fin => {
    const d = outMode === "folder" && outDir ? outDir : dirOf(fin);
    return d + sep(fin) + stem(fin) + (T.suffix || "") + outExt();
  };
  // outputs follow the current tool / format / folder until a job has run
  const list = useMemo(() => files.map(f => (f.st ? f : { ...f, out: outFor(f.in) })), [files, tool, opts, outMode, outDir]); // eslint-disable-line

  const addPaths = paths => {
    const ok = paths.filter(p => T.accept.includes(extOf(p)));
    const bad = paths.length - ok.length;
    if (bad) actions.toast(`⚠ ${t("cvSkipped", { n: bad, ext: T.accept.join(", ") })}`);
    setFiles(fs => [...fs.filter(f => !f.st || f.st === "queued"), ...ok.filter(p => !fs.some(f => f.in === p)).map(p => ({ in: p }))]);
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
    const exist = await window.pm.call("conv_exists", { paths: todo.map(f => f.out) });
    if (exist.length && !await ask(t("cvOverwrite", { n: exist.length, list: exist.slice(0, 5).map(baseOf).join("\n") }))) return;
    const lang = tool === "ocr" || tool === "pdf2word" ? o.lang || Object.keys(info?.langs || {}).find(k => k.toLowerCase().startsWith("sk")) || Object.keys(info?.langs || {})[0] || "" : undefined;
    const fs = list.map(f => (f.st === "done" ? f : { ...f, st: "queued", msg: "", err: "", p: 0, outputs: null }));
    setFiles(fs);
    setLog([]);
    const payload = { tool, options: { ...o, lang }, files: fs.filter(f => f.st === "queued").map(f => ({ in: f.in, out: f.out })) };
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
  const busy = !!job;
  const projDirs = data.projects.filter(p => p.folderPath);
  return (
    <div className={"page conv" + (drag ? " dragging" : "")}>
      <div className="page-head">
        <h1>🔁 {t("converter")}</h1>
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
              {list.length > 0 && !busy && <button className="ghost sm" onClick={() => setFiles([])}>{t("cvClear")}</button>}
            </h2>
            <div className={"conv-drop" + (drag ? " on" : "")} onClick={async () => { if (busy) return; const p = await window.pm.call("pick_files", { def: list[0] ? dirOf(list[0].in) : null }); p?.length && addPaths(p); }}>
              <b>＋ {t("cvAdd")}</b>
              <small>{t("cvDrop")} · {T.accept.map(e => "." + e).join(" ")}</small>
            </div>
            <div className="conv-list">
              {list.map((f, k) => {
                return (
                  <div key={f.in} className={"conv-f st-" + (f.st || "new")}>
                    <span className="conv-ic">{f.st === "done" ? "✅" : f.st === "err" ? "⚠️" : f.st === "run" ? "⏳" : f.st === "cancel" ? "⏹" : "📄"}</span>
                    <div className="conv-tx">
                      <b title={f.in}>{baseOf(f.in)}</b>
                      <small title={f.out}>→ {f.outputs?.length > 1 ? t("cvNOut", { n: f.outputs.length }) : baseOf(f.out)}{f.msg ? " · " + f.msg : ""}</small>
                      {f.err && <small className="conv-err">{f.err}</small>}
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
            <button className="primary" onClick={async () => { try { const d = await window.pm.call("conv_export_source", { dir: null }); setDir(d); window.pm.openPath(d); } catch (e) { actions.toast("⚠ " + e); } }}>{t("cvStep1Btn")}</button>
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

