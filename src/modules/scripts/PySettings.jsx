// Settings → Modules and scripts → Python: the Python shipped with the app (converter, scripts) – packages, updates, extra packages.
import React, { useEffect, useRef, useState } from "react";
import { t } from "../../core/i18n.js";
import { ask } from "../../core/dialog.jsx";

// packages the app relies on; updated with --no-deps so optional heavy extras (e.g. onnxruntime) never come in
export const CORE = ["numpy", "matplotlib", "pymupdf", "pillow", "python-docx", "openpyxl", "pdf2docx", "opencv-python-headless", "lxml", "fonttools", "contourpy", "kiwisolver", "pyparsing", "python-dateutil", "packaging", "cycler"];

export function PySettings() {
  const [rt, setRt] = useState(null);
  const [pk, setPk] = useState(null);
  const [out, setOut] = useState([]);
  const [run, setRun] = useState(null);
  const [extra, setExtra] = useState("");
  const buf = useRef([]);
  const mode = useRef("");
  const runRef = useRef(null);
  runRef.current = run;
  const [inst, setInst] = useState(null); // copying / downloading a Python: { step, log[], error }
  const load = () => window.pm.call("py_runtime").then(setRt);
  useEffect(() => { if (window.pm.native) load(); }, []);
  useEffect(() => window.pm.on("py-install", ev => {
    if (ev.t === "step") setInst({ step: ev.msg, log: [] });
    else if (ev.t === "log") setInst(i => i && { ...i, log: [...i.log.slice(-5), ev.msg] });
    else if (ev.t === "error") setInst(i => ({ ...(i || { log: [] }), step: "", error: ev.msg }));
    else if (ev.t === "done") { setInst(null); load(); }
  }), []); // eslint-disable-line
  const fromFolder = async () => {
    const d = await window.pm.pickFolder("");
    if (d) { setInst({ step: "copy", log: [] }); window.pm.call("py_adopt", { path: d }).catch(() => {}); }
  };
  const download = async () => {
    if (!(await ask(t("pyDownloadQ")))) return;
    setInst({ step: "download", log: [] });
    window.pm.call("py_install").catch(() => {});
  };
  const remove = async () => { if (await ask(t("pyRemoveQ"))) { await window.pm.call("py_remove"); load(); } };
  useEffect(() => window.pm.on("script-event", ev => {
    if (!runRef.current || ev.run !== runRef.current) return;
    if (ev.t === "exit") {
      if (mode.current === "list" || mode.current === "outdated") {
        try {
          const j = JSON.parse(buf.current.join(""));
          if (mode.current === "list") setPk(j);
          else setPk(p => (p || []).map(x => ({ ...x, latest: j.find(o => o.name.toLowerCase() === x.name.toLowerCase())?.latest_version })));
        } catch { /* not json */ }
      }
      setOut(o => [...o, ev.code === 0 ? "✓ " + t("pyDone") : "✗ exit " + ev.code]);
      setRun(null);
      if (mode.current === "install") list();
      return;
    }
    if (ev.t === "out") buf.current.push(ev.line);
    if (mode.current === "install" || ev.t === "err") setOut(o => [...o.slice(-400), ev.line]);
  }), []); // eslint-disable-line
  const pip = async (m, args) => {
    mode.current = m;
    buf.current = [];
    if (m === "install") setOut([`> pip ${args.join(" ")}`]);
    setRun(await window.pm.call("script_run", { python: "", code: null, name: "pip", args: ["-m", "pip", "--disable-pip-version-check", ...args], cwd: null }));
  };
  const list = () => pip("list", ["list", "--format", "json"]);
  useEffect(() => { if (rt?.bundled) list(); }, [rt?.bundled]); // eslint-disable-line
  if (!window.pm.native) return null;
  const shown = (pk || []).filter(p => CORE.includes(p.name.toLowerCase()) || p.latest);
  return (
    <section className="panel">
      <h2>🐍 {t("pyTitle")}</h2>
      {!rt ? <div className="empty">…</div> : !rt.bundled ? <>
        <p className="warn-note">⚠ {t("pyMissing")}</p>
        {inst?.step ? <p className="muted">⏳ {t("pyStep_" + inst.step)}</p> : <div className="inline">
          <button className="primary" onClick={download}>⬇ {t("pyDownload")}</button>
          <button onClick={fromFolder}>📂 {t("pyFromFolder")}</button>
        </div>}
        {!inst?.step && <small className="muted">{t("pyFolderHelp")}</small>}
        {inst?.error && <p className="warn-note">⚠ {inst.error}</p>}
        {inst?.log?.length > 0 && <pre className="sc-log py-log">{inst.log.join("\n")}</pre>}
      </> : <>
        <p className="muted">{t("pyHelp")}</p>
        <div className="inline"><span className="chip ok">Python {rt.version || "?"}</span><code className="path" title={rt.path}>{rt.path}</code></div>
        <div className="py-list">
          {shown.map(p => <span key={p.name} className={"chip" + (p.latest ? " warn" : "")} title={p.latest ? `→ ${p.latest}` : ""}>{p.name} {p.version}{p.latest ? ` → ${p.latest}` : ""}</span>)}
          {pk && !shown.length && <small className="muted">—</small>}
        </div>
        <div className="inline">
          <button disabled={!!run} onClick={() => pip("outdated", ["list", "--outdated", "--format", "json"])}>🔍 {t("pyCheck")}</button>
          <button className="primary" disabled={!!run} onClick={async () => await ask(t("pyUpdateQ")) && pip("install", ["install", "--upgrade", "--no-deps", ...CORE])}>⬆ {t("pyUpdate")}</button>
          {run && <button className="danger" onClick={() => window.pm.call("script_cancel", { id: run })}>⏹</button>}
          {rt.local && <button className="ghost danger" disabled={!!run} onClick={remove}>🗑 {t("pyRemove")}</button>}
        </div>
        <div className="inline">
          <input value={extra} placeholder={t("pyExtraPh")} onChange={e => setExtra(e.target.value)} />
          <button disabled={!!run || !extra.trim()} onClick={() => pip("install", ["install", ...extra.trim().split(/\s+/)])}>＋ {t("pyInstall")}</button>
        </div>
        <small className="muted">{t("pyNote")}</small>
        {out.length > 0 && <pre className="sc-log py-log">{out.join("\n")}</pre>}
      </>}
    </section>
  );
}
