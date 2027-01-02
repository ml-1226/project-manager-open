// Scripts: a library of Python scripts (built-in, own library, scanned folders). Inputs are read from
// annotations in the script (see spec.js / HELP), shown as a form and written back into the code before a run.
// The page is a workspace of movable, resizable, lockable windows: inputs, code editor, output, plots.
import { errText } from "../../core/errors.js";
import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./blocks.css";
import { t, loc } from "../../core/i18n.js";
import { usePref } from "../../core/ui.jsx";
import { undoToast, pushUndo } from "../../core/undo.js";
import Boxes, { BoxesBar } from "../../core/Boxes.jsx";
import { parseScript, defaultOf, applyValues, condOk, pick, globRe, annotate, setMeta, templateFor, missingInputs } from "./spec.js";
import Menu from "../../core/Menu.jsx";
import { engineShim } from "./defs.js";
import CodeEditor from "./CodeEditor.jsx";
import { helpBlocks } from "./help.js";
import { explainLog } from "./hints.js";
import { isBlockScript } from "./blocks.js";
import { mergeLib, scriptTool } from "./lib.js";
import { Pen } from "../../core/ui.jsx";
import PathField from "../../core/PathField.jsx";
import { ask, askText } from "../../core/dialog.jsx";
import ProjectBind from "./ProjectBind.jsx";
import { AiExplain, AiScriptBlocks, RunSummary } from "./AiBits.jsx";
import { ResultLog, ChartExplain, ChartExplainButton } from "./ExplainResult.jsx";
import RunsBox from "./Runs.jsx";
import ChartFromDir from "../quickchart/ChartButton.jsx";
import BatchBox from "./Batch.jsx";
import { trackRun } from "./history.js";
import CheckPanel, { useScriptCheck } from "./Check.jsx";

const Blocks = lazy(() => import("./Blocks.jsx"));
const lang = () => (loc() === "sk-SK" ? "sk" : "en");
const isAbs = x => /^([A-Za-z]:[\\/]|\\\\|\/)/.test(String(x || "").trim());

// route { view: "scripts", script, tool: true } = a script added to the menu as a tool: only that script, no list
// route { view: "scripts", builder: true, script? } = the block builder (a new script, or the block script `script`)
export default function Scripts(props) {
  const { actions, route } = props;
  return route?.builder
    ? <Suspense fallback={null}><Blocks {...props} close={() => actions.go({ view: "scripts", ...(route.script ? { script: route.script } : {}) })} /></Suspense>
    : <ScriptsPage {...props} />;
}

function ScriptsPage({ data, actions, route }) {
  const toolId = route?.tool ? route.script : null;
  const [folders] = usePref("scripts-folders", []);
  const [lib, setLib] = useState(null);
  const [libDir, setLibDir] = useState("");
  const [sel, setSel] = usePref("scripts-sel2", "");
  const [allVals, setAllVals] = usePref("scripts-values2", {});
  const [env, setEnv] = usePref("scripts-env", { python: "", pfPath: "C:\\Program Files\\DIgSILENT\\PowerFactory 2024\\Python\\3.11", pfPython: "", project: "", setupDone: false });
  const [unlocked, setUnlocked] = useState({});           // editor unlocked per script id (session)
  const [drafts, setDrafts] = useState({});               // unsaved editor content per script id
  const [q, setQ] = useState("");
  const [help, setHelp] = useState(false);
  const [hidden, setHidden] = usePref("scripts-hidden", []);
  const [showHidden, setShowHidden] = useState(false);
  const [props, setProps] = useState(null); // script whose properties are edited

  const reload = useCallback(async () => {
    try {
      const r = await window.pm.call("script_lib_list", { folders });
      setLibDir(r?.library || "");
      setLib(mergeLib(r?.scripts || []));
    } catch (e) { actions.toast("⚠ " + errText(e)); setLib([]); }
  }, [folders]); // eslint-disable-line
  useEffect(() => { reload(); }, [reload]);

  // a link from the builder: select that script
  useEffect(() => { if (route?.script && !route.tool) setSel(route.script); }, [route?.script]); // eslint-disable-line
  const cur = toolId ? lib?.find(s => s.id === toolId) : lib?.find(s => s.id === sel) || lib?.[0];
  // keep the menu entry's name / icon in sync with the script's @pm header
  useEffect(() => {
    if (!toolId || !cur) return;
    const fresh = scriptTool(cur);
    const list = actions.tools();
    const e = list.find(x => x.id === fresh.id);
    if (e && (e.name !== fresh.name || e.icon !== fresh.icon)) actions.setTools(list.map(x => (x.id === fresh.id ? fresh : x)));
  }, [toolId, cur?.parsed.meta.name, cur?.parsed.meta.icon]); // eslint-disable-line
  const toggleTool = async s => {
    const on = await actions.toggleTool(scriptTool(s));
    actions.toast("✓ " + t(on ? "scToolAdded" : "scToolRemoved") + ": " + s.parsed.meta.name);
  };
  const content = cur ? drafts[cur.id] ?? cur.content : "";
  const parsed = useMemo(() => (cur ? parseScript(content, cur.file) : null), [cur?.id, content]); // eslint-disable-line
  const dirty = cur && drafts[cur.id] !== undefined && drafts[cur.id] !== cur.content;
  const editable = cur && (cur.source === "library" && !cur.override ? !unlocked[cur.id + "#lock"] : !!unlocked[cur.id]);

  const saveScript = async () => {
    if (!cur || !dirty) return;
    try {
      if (cur.source === "builtin" || cur.source === "library") await window.pm.call("script_lib_save", { file: cur.file, content, overwrite: true });
      else await window.pm.call("script_file_write", { path: cur.path, content });
      setDrafts(d => { const n = { ...d }; delete n[cur.id]; return n; });
      actions.toast("✓ " + t("scSaved"));
      await reload();
    } catch (e) { actions.toast("⚠ " + errText(e)); }
  };
  const addScript = async (name, text) => {
    const p = await window.pm.call("script_lib_save", { file: name, content: text, overwrite: false });
    await reload();
    const file = String(p).split(/[\\/]/).pop();
    setSel("library:" + (/\.py$/i.test(file) ? file : file + ".py"));
  };
  const importFile = async () => {
    const f = await window.pm.call("open_text", { exts: ["py"] });
    if (f?.text != null) await addScript(f.name, f.text);
  };
  const pasteNew = async () => {
    const txt = await navigator.clipboard.readText().catch(() => "");
    if (!txt.trim()) return actions.toast("⚠ " + t("scClipEmpty"));
    const guess = parseScript(txt).meta.name;
    const name = await askText(t("scNameQ"), guess && guess !== "script" ? guess : "my_script");
    if (name) await addScript(name, txt);
  };
  const newScript = async () => {
    const name = await askText(t("scNameQ"), "my_script");
    if (name) await addScript(name, templateFor(lang()).replace("# @pm name: My script", "# @pm name: " + name.replace(/\.py$/i, "")));
  };

  // script management (works for every source; what is possible depends on where the file lives)
  const writeContent = async (s, text) => {
    if (s.source === "builtin" || s.source === "library") await window.pm.call("script_lib_save", { file: s.file, content: text, overwrite: true });
    else await window.pm.call("script_file_write", { path: s.path, content: text });
  };
  // delete from the library; the text is kept so that Undo / Ctrl+Z can write it back
  const dropScript = async (s, reset) => {
    await window.pm.call("script_lib_delete", { file: s.file });
    const name = s.parsed?.meta?.name || s.file;
    undoToast(actions, "🗑 " + t("trDeleted", { n: name }), t("trUndo"), name, async () => {
      await window.pm.call("script_lib_save", { file: s.file, content: s.content, overwrite: true });
      await reload();
    });
    if (reset) setDrafts(d => { const n = { ...d }; delete n[s.id]; return n; });
    reload();
  };
  const renameFile = async s => {
    const to = await askText(t("scRenameQ"), s.file.replace(/\.py$/i, ""));
    if (!to?.trim() || to.trim() === s.file.replace(/\.py$/i, "")) return;
    try {
      const p = await window.pm.call("script_lib_rename", { from: s.file, to: to.trim() });
      const nf = String(p).split(/[\\/]/).pop();
      pushUndo({ label: s.file, fn: async () => { await window.pm.call("script_lib_rename", { from: nf, to: s.file }); await reload(); } });
      await reload();
      setSel("library:" + String(p).split(/[\\/]/).pop());
    } catch (e) { actions.toast("⚠ " + errText(e)); }
  };
  const duplicate = async s => {
    const name = await askText(t("scNameQ"), s.file.replace(/\.py$/i, "") + "_kopia");
    if (!name?.trim()) return;
    const m = s.parsed.meta;
    await addScript(name.trim(), setMeta(drafts[s.id] ?? s.content, { name: (m.name || name) + t("copySuffix") }));
  };
  const itemMenu = s => {
    const lib = s.source === "library";
    return [
      { label: <><Pen size={13} /> {t("scProps")}</>, hint: t("scPropsHint"), onClick: () => setProps(s) },
      actions.hasTool("script:" + s.id)
        ? { label: "📌 " + t("scRemoveTool"), onClick: () => toggleTool(s) }
        : { label: "📌 " + t("scAddTool"), hint: t("scAddToolHint"), onClick: () => toggleTool(s) },
      lib && isBlockScript(s.content) && { label: "🧩 " + t("bkEditBlocks"), onClick: () => actions.go({ view: "scripts", builder: true, script: s.id }) },
      lib && !s.override && { label: "🔤 " + t("scRenameFile"), hint: s.file, onClick: () => renameFile(s) },
      { label: "⧉ " + t("scDuplicate"), hint: t("scDuplicateHint"), onClick: () => duplicate(s) },
      s.path && { label: "📂 " + t("scReveal"), onClick: () => window.pm.call("reveal_path", { p: s.path }).catch(() => window.pm.openPath(s.path)) },
      { sep: true },
      s.override && { label: "↺ " + t("scResetBuiltin"), hint: t("scResetBuiltinHint"), onClick: async () => { if (!await ask(t("scResetQ"))) return; await dropScript(s, true); } },
      lib && !s.override && { label: "🗑 " + t("delete"), danger: true, onClick: async () => { if (!await ask(t("deleteConfirm") + " „" + s.parsed.meta.name + "“ (" + s.file + ")")) return; await dropScript(s); } },
      !lib && !hidden.includes(s.id) && { label: "🙈 " + t("scHide"), hint: t("scHideHint"), onClick: () => setHidden([...hidden, s.id]) },
      hidden.includes(s.id) && { label: "👁 " + t("scUnhide"), onClick: () => setHidden(hidden.filter(x => x !== s.id)) },
    ];
  };

  const shown = (lib || []).filter(s => (showHidden || !hidden.includes(s.id)) && (!q || (s.parsed.meta.name + " " + s.file + " " + s.parsed.meta.desc).toLowerCase().includes(q.toLowerCase())));
  const groups = [["builtin", t("scSrc_builtin")], ["library", t("scSrc_library")], ["package", t("scSrc_package")], ["folder", t("scSrc_folder")]]
    .map(([k, l]) => [l, shown.filter(s => (s.override ? "builtin" : s.source) === k)]).filter(([, a]) => a.length);

  return (
    <div className="page scripts">
      {toolId ? (
        <div className="page-head">
          <h1>{cur ? `${cur.parsed.meta.icon} ${cur.parsed.meta.name}` : t("scripts")}</h1>
          <span className="sp" />
          {cur && <button className="ghost" onClick={() => { setSel(cur.id); actions.go({ view: "scripts" }); }}>🧪 {t("scOpenInScripts")}</button>}
          <button className="ghost" onClick={() => actions.removeTool("script:" + toolId, cur?.parsed.meta.name)}>📌 {t("scRemoveTool")}</button>
          <BoxesBar id="scripts" />
        </div>
      ) : (
      <div className="page-head">
        <h1>{t("scripts")}</h1>
        <span className="sp" />
        <BoxesBar id="scripts" />
        <button className="primary" title={t("bkBuildHint")} onClick={() => actions.go({ view: "scripts", builder: true })}>🧩 {t("bkBuild")}</button>
        <button onClick={newScript}>＋ {t("scNew")}</button>
        <Menu className="ghost" label="⋯" title={t("scAddMore")} align="right" items={() => [
          { label: "📂 " + t("scImport"), onClick: importFile },
          { label: "📋 " + t("scPaste"), hint: t("scPasteHint"), onClick: pasteNew },
          { sep: true },
          { label: "⏱ " + t("jbTitle"), hint: t("jbNote"), onClick: () => actions.open("scriptJobs") },
          { label: "📖 " + t("scHelp"), onClick: () => setHelp(true) },
        ]} />
      </div>
      )}
      {toolId && lib && !cur && <div className="empty">⚠ {t("scToolMissing")}</div>}
      <div className={"sc-grid" + (toolId ? " solo" : "")}>
        {!toolId && <aside className="sc-list">
          <input value={q} placeholder={t("search")} onChange={e => setQ(e.target.value)} />
          {lib === null && <p className="muted">…</p>}
          {groups.map(([label, arr]) => (
            <div key={label} className="sc-grp">
              <div className="sc-grp-h">{label}</div>
              {arr.map(s => {
                const m = s.parsed.meta;
                const rt = m.runtime.cond ? "both" : m.runtime.a === "pf" ? "pf" : "python";
                return (
                  <div key={s.id} role="button" tabIndex={0} className={"sc-item" + (s.id === cur?.id ? " on" : "") + (hidden.includes(s.id) ? " hid" : "")} onClick={() => setSel(s.id)}
                    onKeyDown={e => e.key === "Enter" && setSel(s.id)} title={s.path || s.file}>
                    <span className="sc-ic">{m.icon}</span>
                    <span className="sc-tx">
                      <span className="sc-tt"><b>{m.name}</b><span className={"badge sc-rt " + rt}>{t("scRt_" + rt)}</span>{isBlockScript(s.content) && <span className="badge" title={t("bkBlocksBadge")}>🧩</span>}</span>
                      <small>{m.desc || s.file}</small>
                      {(s.override || drafts[s.id] !== undefined) && <small className="sc-mod">{s.override ? "✎ " + t("scEdited") : ""}{drafts[s.id] !== undefined && drafts[s.id] !== s.content ? " ● " + t("scUnsaved") : ""}</small>}
                    </span>
                    <span className="sc-more" onClick={e => e.stopPropagation()}><Menu className="ghost sm" label="⋯" title={t("scManage")} align="right" items={() => itemMenu(s)} /></span>
                  </div>
                );
              })}
            </div>
          ))}
          {hidden.length > 0 && <button className="ghost sm sc-hidden-t" onClick={() => setShowHidden(v => !v)}>{showHidden ? "🙈 " + t("scHideHidden") : "👁 " + t("scShowHidden", { n: hidden.length })}</button>}
          <ScanFolders libDir={libDir} reload={reload} />
        </aside>}
        {!toolId && !cur && lib && (lib.length ? <div className="empty big sc-empty"><p>{t("scPickOne")}</p></div>
          : <div className="empty big sc-empty"><img src="./cat.svg" alt="" /><p>{t("scLibEmpty")}</p>
            <div className="inline"><button className="primary" onClick={() => actions.go({ view: "scripts", builder: true })}>🧩 {t("bkBuild")}</button><button onClick={newScript}>＋ {t("scNew")}</button></div></div>)}
        {cur && parsed && (
          <ScriptView key={cur.id} s={cur} parsed={parsed} content={content} data={data} actions={actions} env={env} setEnv={setEnv}
            vals={allVals[cur.id] || {}} setVals={p => setAllVals({ ...allVals, [cur.id]: { ...(allVals[cur.id] || {}), ...p } })}
            resetVals={() => setAllVals({ ...allVals, [cur.id]: {} })}
            editable={editable} dirty={dirty} save={saveScript}
            setEditable={on => setUnlocked(u => (cur.source === "library" && !cur.override ? { ...u, [cur.id + "#lock"]: !on } : { ...u, [cur.id]: on }))}
            setDraft={txt => setDrafts(d => ({ ...d, [cur.id]: txt }))}
            discard={() => setDrafts(d => { const n = { ...d }; delete n[cur.id]; return n; })}
            resetBuiltin={async () => { if (!await ask(t("scResetQ"))) return; await dropScript(cur, true); }}
            remove={async () => { if (!await ask(t("deleteConfirm"))) return; await dropScript(cur); }} />
        )}
      </div>
      {help && <Help close={() => setHelp(false)} />}
      {props && <PropsDialog s={props} content={drafts[props.id] ?? props.content} close={() => setProps(null)} save={async text => {
        try {
          await writeContent(props, text);
          setDrafts(d => { const n = { ...d }; delete n[props.id]; return n; });
          setProps(null);
          await reload();
          actions.toast("✓ " + t("scSaved"));
        } catch (e) { actions.toast("⚠ " + errText(e)); }
      }} />}
    </div>
  );
}

function ScanFolders({ libDir, reload }) {
  const [folders, setFolders] = usePref("scripts-folders", []);
  const set = f => { setFolders(f); setTimeout(reload, 0); };
  return (
    <details className="sc-scan">
      <summary className="sc-grp-h">{t("scScan")}</summary>
      <small className="muted">{t("scScanHint")}</small>
      {libDir && <button className="ghost sm sc-path" title={libDir} onClick={() => window.pm.openPath(libDir)}>📁 {t("scSrc_library")}</button>}
      {folders.map((f, i) => (
        <div key={f} className="sc-fold"><button className="ghost sm sc-path" title={f} onClick={() => window.pm.openPath(f)}>📁 {f.split(/[\\/]/).filter(Boolean).pop()}</button>
          <button className="ghost sm" onClick={() => set(folders.filter((_, j) => j !== i))}>✕</button></div>
      ))}
      <div className="inline">
        <button className="ghost sm" onClick={async () => { const d = await window.pm.pickFolder(); if (d && !folders.includes(d)) set([...folders, d]); }}>＋ {t("scAddFolder")}</button>
        <button className="ghost sm" title={t("scRescan")} onClick={reload}>↻</button>
      </div>
    </details>
  );
}

function ScriptView({ s, parsed, content, data, actions, env, setEnv, vals, setVals, resetVals, editable, setEditable, dirty, save, setDraft, discard, resetBuiltin, remove }) {
  const { meta, params } = parsed;
  const v = useMemo(() => ({ ...Object.fromEntries(params.map(p => [p.key, defaultOf(p)])), ...vals }), [params, vals]);
  const runtime = pick(meta.runtime, v) === "pf" ? "pf" : "python";
  const outKey = meta.output ? pick(meta.output, v) : "";
  const outDir = isAbs(v[outKey]) ? String(v[outKey]).trim() : "";
  const code = useMemo(() => applyValues(content, params, v), [content, params, v]);
  const plotParam = params.find(p => p.type === "plots");
  const plotSel = plotParam ? (v[plotParam.key] || []) : [];

  // ---- running
  const [run, setRun] = useState(null);
  const [log, setLog] = useState([]);
  const [py, setPy] = useState(null);
  const [runAt, setRunAt] = usePref("scripts-runat-" + s.id, 0);
  const [tick, setTick] = useState(0);
  const runRef = useRef(null);
  runRef.current = run;
  const logRef = useRef(null);
  useEffect(() => window.pm.on("script-event", ev => {
    if (!runRef.current || ev.run !== runRef.current) return;
    if (ev.t === "exit") {
      setLog(l => [...l, { t: ev.code === 0 ? "ok" : "err", line: ev.code === 0 ? "✓ " + t("scDone") : `✗ ${t("scExit")} ${ev.code}` }]);
      setRun(null);
      setTick(x => x + 1);
      return;
    }
    setLog(l => [...l.slice(-3000), { t: ev.t, line: ev.line }]);
  }), []);
  useEffect(() => { logRef.current && (logRef.current.scrollTop = logRef.current.scrollHeight); }, [log]);
  const checkPython = async () => {
    setPy({ busy: true });
    setPy(await window.pm.call("script_python_info", { python: env.python, modules: meta.needs }));
  };
  useEffect(() => { if (runtime === "python" && window.pm.native) checkPython(); }, [runtime, env.python, tick]); // eslint-disable-line
  const hints = useMemo(() => (run ? [] : explainLog(log)), [log, run]);
  const chk = useScriptCheck({ code, runtime, needs: meta.needs, params, v, outKey, python: env.python });
  const start = async (python, src, args = []) => {
    if (src && !(await chk.gate())) return;                        // check before running: asks only when an error was found
    setLog([{ t: "info", line: `▶ ${s.file}  (${python || "python"})` }]);
    setRunAt(Date.now() - 2000);
    const t0 = Date.now();
    try {
      const id = await window.pm.call("script_run", { python, code: src, name: s.file.replace(/\.py$/i, ""), args, cwd: outDir || null });
      if (src) trackRun(id, { scriptId: s.id, scriptName: s.file, vals: v, outDir, startedAt: t0, src: "manual" });   // → run history (comparison of runs)
      setRun(id);
    } catch (e) { setLog(l => [...l, { t: "err", line: String(e) }]); }
  };
  const missing = (meta.needs || []).filter(m => py?.mods && !py.mods[m]);
  const needDir = outKey && !outDir;
  const todo = useMemo(() => missingInputs(params, v, outKey), [params, v, outKey]);   // folders / files still to choose

  // ---- panels
  const runBox = runtime === "pf" ? <PfRun file={s.file} code={code} env={env} setEnv={setEnv} start={start} run={run} actions={actions} /> : (
    <div className="sc-run">
      <div className="inline">
        {run ? <button className="danger" onClick={() => window.pm.call("script_cancel", { id: run })}>⏹ {t("scStop")}</button>
          : <button className="primary sc-go" disabled={!py || !!py.error || needDir || todo.length > 0} onClick={() => start(env.python, code)}>▶ {t("scRunHere")}</button>}
        {outDir && <button className="ghost" onClick={() => window.pm.openPath(outDir)}>📂 {t("scOpenOut")}</button>}
        <ChartFromDir dir={outDir} actions={actions} />
        {py && !py.busy && (py.error ? <span className="chip warn" title={py.error}>⚠ {t("scPyNo")}</span> : <span className="chip ok" title={py.exe}>✓ Python {py.version}</span>)}
      </div>
      {missing.length > 0 && (
        <div className="sc-pip">
          <small className="muted">{t("scPipHint")}</small>
          <button className="primary sm" disabled={!!run} onClick={() => start(env.python, "", ["-m", "pip", "install", ...missing])}>📦 {t("scPipMissing", { pkgs: missing.join(", ") })}</button>
        </div>
      )}
      <details className="sc-pyadv">
        <summary>⚙ {t("scPyAdv")}</summary>
        <div className="inline">
          <label className="inl">Python<input value={env.python} placeholder={t("scPyPh")} onChange={e => setEnv({ ...env, python: e.target.value })} /></label>
          <button className="ghost sm" onClick={checkPython}>↻</button>
        </div>
        {py?.error && <small className="muted">{t("scPyHelp")}</small>}
      </details>
    </div>
  );
  const plotPanels = !meta.plots && !outDir ? [] : plotParam && /\{plot\}/.test(meta.plots || "")
    ? plotSel.map(pv => ({ key: "plot:" + pv, label: (plotParam.options.find(o => o.v === pv) || {}).l || pv, re: globRe(meta.plots, pv) }))
    : [{ key: "plots", label: t("scPlots"), re: meta.plots ? globRe(meta.plots) : null }];
  const isBuiltinish = s.source === "builtin" || s.override;
  const panels = [
    {
      id: "inputs", title: <>{meta.icon} {meta.name} <span className={"badge sc-rt " + runtime}>{t("scRt_" + runtime)}</span></>,
      tools: <button className="ghost sm" title={t("scResetVals")} onClick={resetVals}>↺</button>,
      children: <>
        {meta.desc && <p className="muted sc-desc">{meta.desc}</p>}
        <ol className="sc-steps" title={t("scQuick")}>{[1, 2, 3].map(n => <li key={n}>{t("scStep" + n)}</li>)}</ol>
        {runtime === "pf" && <p className="warn-note">⚠ {t("scPfNeeds")}</p>}
        {!parsed.annotated && params.length > 0 && <p className="sc-auto">💡 {t("scAutoNote")}</p>}
        {runtime !== "pf" && <ProjectBind s={s} params={params} v={v} setVals={setVals} data={data} actions={actions} outKey={outKey} />}
        <Form params={params} v={v} setV={setVals} />
        {needDir && <p className="warn-note">📁 {t("scNeedDir")}</p>}
        {runtime !== "pf" && todo.length > 0 && <p className="warn-note">📁 {t("scNeedFill", { x: todo.map(p => p.label).join(", ") })}</p>}
        <CheckPanel chk={chk} disabled={!!run} onInstall={pkgs => start(env.python, "", ["-m", "pip", "install", ...pkgs])} />
        <div className={"sc-actions" + (runtime === "pf" ? "" : " stick")}>{runBox}</div>
      </>,
    },
    {
      id: "code", title: <>📝 {t("scCode")} <small className="muted">{s.file}</small></>, className: "sc-codep",
      tools: <button className={"sm " + (editable ? "ghost" : "")} title={editable ? t("scLockEd") : isBuiltinish ? t("scUnlockBuiltin") : t("scUnlockEd")} onClick={() => setEditable(!editable)}>{editable ? "🔓 " + t("scEditing") : "🔒 " + t("scLockedEd")}</button>,
      children: <>
        <div className="sc-edbar">
          {dirty && <span className="chip warn">● {t("scUnsaved")}</span>}
          {dirty && <button className="primary sm" onClick={save}>💾 {t("save")}</button>}
          {dirty && <button className="ghost sm" onClick={discard}>↶ {t("scDiscard")}</button>}
          {editable && <button className="ghost sm" title={t("scAnnotateHint")} onClick={() => setDraft(annotate(content))}>🏷 {t("scAnnotate")}</button>}
          <span className="sp" />
          <button className="ghost sm" title={t("scCopyRun")} onClick={() => { navigator.clipboard?.writeText(code); actions.toast("✓ " + t("scCopied")); }}>⧉ {t("scCopy")}</button>
          <button className="ghost sm" title={t("scSave")} onClick={async () => { const p = await window.pm.call("save_text", { name: s.file.replace(/\.py$/i, ""), ext: "py", content: code }); if (p) actions.toast("✓ " + p); }}>⬇ .py</button>
          {s.source === "library" && !s.override && isBlockScript(content) && <button className="ghost sm" onClick={() => actions.go({ view: "scripts", builder: true, script: s.id })}>🧩 {t("bkEditBlocks")}</button>}
          {!isBlockScript(content) && content.trim() && <AiScriptBlocks code={content} name={s.name || s.file?.replace(/\.py$/i, "")} actions={actions} />}
          {s.override && !dirty && <button className="ghost sm" title={t("scResetBuiltinHint")} onClick={resetBuiltin}>↺ {t("scResetBuiltin")}</button>}
          {s.source === "library" && !s.override && <button className="ghost sm danger" title={t("delete")} onClick={remove}>🗑</button>}
        </div>
        {!editable && isBuiltinish && <small className="muted sc-edhint">{t("scBuiltinLocked")}</small>}
        <CodeEditor value={content} readOnly={!editable} onChange={setDraft} onSave={save} />
      </>,
    },
    ...plotPanels.map((pp, i) => ({
      id: pp.key, title: <>🖼 {pp.label}</>,
      children: outDir ? <PlotView dir={outDir} re={pp.re} since={pp.re ? 0 : runAt} tick={tick} keyId={s.id} /> : <p className="muted">{t("scNeedDir")}</p>,
    })),
    {
      id: "log", title: <>🖥 {t("scLog")}{run ? " ⏳" : ""}</>,
      tools: log.length > 0 && !run ? <button className="ghost sm" onClick={() => setLog([])}>✕</button> : null,
      children: <>
        {hints.map((h, i) => (
          <div key={i} className="sc-hint">
            <b>💡 {t("scHintTitle")}</b>
            <p>{t("scHint_" + h.id, h.params)}{h.line ? <small className="muted"> ({t("scHintLine", { n: h.line })})</small> : null}</p>
            {h.fix?.pip && <button className="primary sm" disabled={!!run} onClick={() => start(env.python, "", ["-m", "pip", "install", h.fix.pip])}>📦 {t("scHintFix", { pkg: h.fix.pip })}</button>}
          </div>
        ))}
        {!run && log.some(l => l.t === "err") && <AiExplain key={runAt} code={code} log={log} line={hints[0]?.line} />}
        {!run && log.some(l => l.t === "ok") && <RunSummary key={"s" + runAt} log={log} name={s.file} keyId={s.id} runAt={runAt} outDir={outDir} />}
        <ResultLog log={log} run={run} logRef={logRef} keyId={s.id} runAt={runAt} empty={<span className="muted">{t("scLogEmpty")}</span>} />
      </>,
    },
    {
      id: "runs", title: <>⇄ {t("cmpRuns")}</>, className: "sc-runsp",
      children: <RunsBox s={s} parsed={parsed} actions={actions} />,
    },
    {
      id: "batch", title: <>🗂 {t("btBox")}</>, className: "sc-batchp",
      children: <BatchBox s={s} code={content} parsed={parsed} v={v} env={env} py={py} busy={!!run} actions={actions} runtime={runtime} outKey={outKey} todo={todo} />,
    },
  ];
  // the same boxes as every other page: List / Grid, max. columns, drag to reorder, width in Grid (BoxesBar in the head)
  // natural order = the beginner's path: inputs → run → output → plots, the code and the run history come after
  const rank = p => (p.id === "inputs" ? 0 : p.id === "log" ? 1 : p.id.startsWith("plot") ? 2 : p.id === "code" ? 3 : 4);
  const ordered = panels.map((p, i) => [p, i]).sort((x, y) => rank(x[0]) - rank(y[0]) || x[1] - y[1]).map(x => x[0]);
  return (
    <div className="sc-ws">
      <Boxes id="scripts" min={420} defaults={{ code: 2 }}>
        {ordered.map(p => (
          <section key={p.id} className={"panel sc-box sc-box-" + (p.id.startsWith("plot") ? "plot" : p.id) + (p.className ? " " + p.className : "")}>
            <h2 className="sc-box-h"><span className="sc-box-t">{p.title}</span><span className="sp" />{p.tools}</h2>
            <div className="sc-box-c">{p.children}</div>
          </section>
        ))}
      </Boxes>
    </div>
  );
}

// one plot window: newest image matching the pattern (or made by the last run); switch between matches
export function PlotView({ dir, re, since, tick, keyId }) {
  const [files, setFiles] = useState(null);
  const [ex, setEx] = useState(false);
  const [cur, setCur] = useState("");
  const [url, setUrl] = useState("");
  const load = async () => {
    try {
      const r = await window.pm.call("scan_folder", { path: dir, exts: ["png", "svg", "jpg", "jpeg"] });
      const f = (r?.files || []).filter(x => x?.path && !/[\\/](python|site-packages|Lib)[\\/]/i.test(x.path) && (re ? re.test(x.name) : since && x.modified >= since))
        .sort((a, b) => (b.modified || 0) - (a.modified || 0)).slice(0, 200);
      setFiles(f);
      setCur(c => (f.some(x => x.path === c) ? c : f[0]?.path || ""));
    } catch { setFiles([]); }
  };
  useEffect(() => { load(); }, [dir, tick, re?.source, since]); // eslint-disable-line
  useEffect(() => {
    let off = false;
    if (!cur) return setUrl("");
    window.pm.call("image_data_url", { path: cur }).then(u => !off && setUrl(u)).catch(() => !off && setUrl(""));
    return () => { off = true; };
  }, [cur, tick]);
  const f = files?.find(x => x.path === cur);
  if (files && !files.length) return <p className="muted">{t("scPlotsEmpty")}</p>;
  return (
    <div className="sc-plot">
      <div className="inline sc-plot-bar ws-nodrag">
        {files?.length > 1 && <select value={cur} onChange={e => setCur(e.target.value)}>{files.map(x => <option key={x.path} value={x.path}>{x.rel || x.name}</option>)}</select>}
        {files?.length === 1 && <small className="muted sc-plot-name">{f?.rel || f?.name}</small>}
        <span className="sp" />
        <button className="ghost sm" onClick={load} title="↻">↻</button>
        {cur && <ChartExplainButton open={ex} setOpen={setEx} />}
        {cur && <button className="ghost sm" title={t("open")} onClick={() => window.pm.openPath(cur)}>↗</button>}
        {cur && <button className="ghost sm" title="📂" onClick={() => window.pm.call("reveal_path", { p: cur }).catch(() => {})}>📂</button>}
      </div>
      <div className="sc-plot-img">{url ? <img src={url} alt="" /> : <span className="muted">…</span>}</div>
      {ex && cur && <ChartExplain image={cur} dir={dir} keyId={keyId} onClose={() => setEx(false)} />}
    </div>
  );
}

// PowerFactory scripts: the app generates the code with your values (copy / save .py / write the runner file a
// ComPython in the project points to). Actually running it from here = engine mode (no GUI), advanced.
function PfRun({ file, code, env, setEnv, start, run, actions }) {
  const [runner, setRunner] = useState("");
  const [link, setLink] = useState(false);
  const [adv, setAdv] = useState(false);
  useEffect(() => { window.pm.call("script_runner_file", { content: null }).then(setRunner).catch(() => {}); }, []);
  const toRunner = async () => {
    const p = await window.pm.call("script_runner_file", { content: code });
    setRunner(p);
    actions.toast("✓ " + t("scRunnerReady"));
  };
  const copy = () => { navigator.clipboard?.writeText(code); actions.toast("✓ " + t("scCopied")); };
  const saveAs = async () => { const p = await window.pm.call("save_text", { name: String(file || "script").replace(/\.py$/i, ""), ext: "py", content: code }); if (p) actions.toast("✓ " + p); };
  return (
    <div className="sc-run">
      <b>{t("scPfCode")}</b>
      <small className="muted">{t("scPfCodeHint")}</small>
      <div className="inline">
        <button className="primary" onClick={copy}>⧉ {t("scGenCopy")}</button>
        <button onClick={saveAs}>💾 {t("scGenSave")}</button>
      </div>
      <button className="ghost sm sc-adv" onClick={() => setLink(!link)}>{link ? "▾" : "▸"} {t("scRunnerSec")}{env.setupDone ? " ✓" : ""}</button>
      {link && (
        <div className={"sc-setup" + (env.setupDone ? " done" : "")}>
          <small className="muted">{t("scRunnerHow")}</small>
          {!env.setupDone && (
            <ol>
              <li>{t("scRunner1")}</li>
              <li>{t("scRunner2")} <code className="path" onClick={() => { navigator.clipboard?.writeText(runner); actions.toast("✓ " + t("scCopied")); }} title={t("scCopy")}>{runner || "…"}</code></li>
              <li>{t("scRunner3")}</li>
            </ol>
          )}
          <label className="check"><input type="checkbox" checked={!!env.setupDone} onChange={e => setEnv({ ...env, setupDone: e.target.checked })} /> {t("scRunnerDone")}</label>
          <div className="inline"><button onClick={toRunner}>📄 {t("scRunnerWrite")}</button></div>
        </div>
      )}
      <button className="ghost sm sc-adv" onClick={() => setAdv(!adv)}>{adv ? "▾" : "▸"} {t("scEngine")}</button>
      {adv && (
        <div className="sc-engine">
          <small className="muted">{t("scEngineHint")}</small>
          <label>{t("scPfPath")}<input value={env.pfPath} onChange={e => setEnv({ ...env, pfPath: e.target.value })} /></label>
          <label>{t("scPfPython")}<input value={env.pfPython} placeholder={t("scPfPythonPh")} onChange={e => setEnv({ ...env, pfPython: e.target.value })} /></label>
          <label>{t("scProject")}<input value={env.project} placeholder="\user\MyProject" onChange={e => setEnv({ ...env, project: e.target.value })} /></label>
          <div className="inline">
            {run ? <button className="danger" onClick={() => window.pm.call("script_cancel", { id: run })}>⏹ {t("scStop")}</button>
              : <button disabled={!env.project || !env.pfPath} onClick={() => start(env.pfPython || env.python, engineShim(env.pfPath, env.project) + code)}>▶ {t("scRunEngine")}</button>}
          </div>
        </div>
      )}
      <small className="muted">{file}</small>
    </div>
  );
}

export function Form({ params, v, setV }) {
  const vis = params.filter(p => condOk(p.when, v));
  const groups = [...new Set(vis.map(p => p.group || ""))];
  const field = p => {
    const val = v[p.key];
    const unit = p.opts.unit ? <em className="sc-unit">[{p.opts.unit}]</em> : null;
    const lbl = <span className="sc-l" title={p.key}>{p.label}{unit}<code>{p.key}</code></span>;
    const hint = p.opts.hint ? <small className="muted">{p.opts.hint}</small> : null;
    const set = x => setV({ [p.key]: x });
    if (p.type === "bool") return <label key={p.key} className="check sc-f"><input type="checkbox" checked={!!val} onChange={e => set(e.target.checked)} /> {lbl}</label>;
    let input;
    if (p.type === "choice") input = <select value={val} onChange={e => set(e.target.value)}>{p.options.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}</select>;
    else if (p.type === "multi" || p.type === "plots") input = (
      <div className="sc-multi">{p.options.map(o => (
        <label key={o.v} className={"chip-check" + ((val || []).includes(o.v) ? " on" : "")}>
          <input type="checkbox" checked={(val || []).includes(o.v)} onChange={e => set(e.target.checked ? [...(val || []), o.v] : (val || []).filter(x => x !== o.v))} />{p.type === "plots" ? "🖼 " : ""}{o.l}
        </label>
      ))}</div>
    );
    else if (p.type === "float" || p.type === "int") input = <input type="number" step={p.opts.step || (p.type === "int" ? 1 : "any")} min={p.opts.min} max={p.opts.max} value={val} placeholder={p.optional ? "None" : ""} onChange={e => set(e.target.value === "" ? "" : Number(e.target.value))} />;
    else if (p.type === "folder" || p.type === "file") {
      // not a <label>: a click next to the buttons must not open the picker
      return <div key={p.key} className="sc-f">{lbl}<PathField type={p.type} value={val} onChange={set} optional={p.optional} />{hint}</div>;
    } else input = <input value={val} placeholder={p.opts.ph || (p.type === "floats" || p.type === "list" ? "a, b, c" : "")} onChange={e => set(e.target.value)} />;
    return <label key={p.key} className="sc-f">{lbl}{input}{hint}</label>;
  };
  if (!vis.length) return <p className="muted">{t("scNoInputs")}</p>;
  return (
    <div className="sc-form">
      {groups.map(g => (
        <fieldset key={g || "-"} className="sc-g">
          {g && <legend>{g}</legend>}
          {vis.filter(p => (p.group || "") === g).map(field)}
        </fieldset>
      ))}
    </div>
  );
}

function Help({ close }) {
  useEffect(() => { const k = e => e.key === "Escape" && close(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [close]);
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal sc-help" onMouseDown={e => e.stopPropagation()}>
        <div className="inline"><h2 style={{ margin: 0 }}>📖 {t("scHelp")}</h2><span className="sp" />
          <button className="ghost sm" onClick={() => { navigator.clipboard?.writeText(templateFor(lang())); }}>⧉ {t("scCopyTemplate")}</button>
          <button className="ghost" onClick={close}>✕</button></div>
        <div className="sc-help-body">{helpBlocks().map((b, i) => (b.code ? <pre key={i} className="sc-code">{b.code}</pre> : b.h ? <h3 key={i}>{b.h}</h3> : <p key={i}>{b.p}</p>))}</div>
      </div>
    </div>
  );
}

// name / icon / description of a script (written as # @pm lines into the file)
function PropsDialog({ s, content, save, close }) {
  const m = parseScript(content, s.file).meta;
  const [v, setV] = useState({ name: m.name, icon: m.icon, desc: m.desc, needs: (m.needs || []).join(", ") });
  useEffect(() => { const k = e => e.key === "Escape" && close(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [close]);
  const set = o => setV(x => ({ ...x, ...o }));
  const ro = s.source === "builtin" && !s.override;
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal" onMouseDown={e => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}><Pen size={16} /> {t("scProps")}</h2>
        <small className="muted">{s.file}{s.path ? " · " + s.path : ""}</small>
        {ro && <p className="warn-note">{t("scPropsBuiltin")}</p>}
        <div className="form-grid">
          <label>{t("scPName")}<input value={v.name} onChange={e => set({ name: e.target.value })} /></label>
          <label>{t("scPIcon")}<input value={v.icon} maxLength={4} onChange={e => set({ icon: e.target.value })} /></label>
        </div>
        <label>{t("scPDesc")}<input value={v.desc} onChange={e => set({ desc: e.target.value })} /></label>
        <label>{t("scPNeeds")}<input value={v.needs} placeholder="numpy, matplotlib" onChange={e => set({ needs: e.target.value })} /></label>
        <div className="modal-foot">
          <span className="sp" /><button onClick={close}>{t("cancel")}</button>
          <button className="primary" disabled={!v.name.trim()} onClick={() => save(setMeta(content, { name: v.name.trim(), icon: v.icon.trim(), desc: v.desc.trim(), needs: v.needs.split(/[,\s]+/).filter(Boolean).join(", ") }))}>{t("save")}</button>
        </div>
      </div>
    </div>
  );
}
