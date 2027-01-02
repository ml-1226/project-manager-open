// "Spustiť" tab of the block builder: the inputs of the generated script (the blocks marked 🎛), ▶ run, live log,
// hints for errors, pip install of a missing package and the plots – without leaving the builder.
// Uses the same form / plot view / error explainer as the Scripts page, so it behaves identically.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { t } from "../../core/i18n.js";
import { usePref } from "../../core/ui.jsx";
import { parseScript, defaultOf, applyValues, pick, globRe, missingInputs } from "./spec.js";
import { explainLog } from "./hints.js";
import { Form, PlotView } from "./Scripts.jsx";
import { AiExplain, RunSummary } from "./AiBits.jsx";
import ChartFromDir from "../quickchart/ChartButton.jsx";
import CheckPanel, { useScriptCheck } from "./Check.jsx";
import { ResultLog } from "./ExplainResult.jsx";

const isAbs = x => /^([A-Za-z]:[\\/]|\\\\|\/)/.test(String(x || "").trim());

export default function BlocksRun({ code, name, env, setEnv, actions, empty, blocked, go = 0, onOpenScripts, debugCode, stepCode, stepList = [], onPause, onSteps, hasSteps, onRunEnd }) {
  const parsed = useMemo(() => parseScript(code, "builder.py"), [code]);
  const { meta, params } = parsed;
  const [vals, setVals0] = usePref("blocks-run-vals", {});
  const setVals = patch => setVals0({ ...vals, ...patch });
  const v = useMemo(() => ({ ...Object.fromEntries(params.map(p => [p.key, defaultOf(p)])), ...Object.fromEntries(Object.entries(vals).filter(([k]) => params.some(p => p.key === k))) }), [params, vals]);
  const runtime = pick(meta.runtime, v) === "pf" ? "pf" : "python";
  const outKey = meta.output ? pick(meta.output, v) : "";
  const outDir = isAbs(v[outKey]) ? String(v[outKey]).trim() : "";
  const final = useMemo(() => applyValues(code, params, v), [code, params, v]);
  // "intermediate results": the same script with a report of every variable after each block (see _pm_step)
  const [stepsOn, setStepsOn] = usePref("blocks-steps", true);
  const dbg = useMemo(() => (stepsOn && debugCode ? applyValues(debugCode, parseScript(debugCode, "b.py").params, v) : null), [stepsOn, debugCode, v]);

  // "step by step": the same script, but it stops after every top-level block (see _pm_pause) and waits for "next"
  const stepFinal = useMemo(() => (stepCode ? applyValues(stepCode, parseScript(stepCode, "b.py").params, v) : null), [stepCode, v]);
  const [paused, setPaused] = useState(null);      // uid of the block the run is waiting after
  const [inOpen, setInOpen] = useState(true);     // the inputs fold away once a run has started (more room for the result)
  const [stepping, setStepping] = useState(false); // the current run is a step-by-step run
  const stepListRef = useRef(stepList);
  stepListRef.current = stepList;
  const onPauseRef = useRef(onPause);
  onPauseRef.current = onPause;

  const [run, setRun] = useState(null);
  const [log, setLog] = useState([]);
  const [py, setPy] = useState(null);
  const [tick, setTick] = useState(0);
  const [runAt, setRunAt] = useState(0);
  const runRef = useRef(null);
  runRef.current = run;
  const logRef = useRef(null);
  useEffect(() => window.pm.on("script-event", ev => {
    if (!runRef.current || ev.run !== runRef.current) return;
    if (ev.t === "exit") {
      setLog(l => [...l, { t: ev.code === 0 ? "ok" : "err", line: ev.code === 0 ? "✓ " + t("scDone") : `✗ ${t("scExit")} ${ev.code}` }]);
      setRun(null); setTick(x => x + 1); setPaused(null); setStepping(false); onPauseRef.current?.(null);
      if (!String(runningArgs.current || "").includes("pip")) onRunEndRef.current?.(ev.code === 0 ? "ok" : "err");
      return;
    }
    if (ev.t === "out" && String(ev.line).startsWith("PMPAUSE")) {
      const u = String(ev.line).slice(7).trim(), list = stepListRef.current, i = list.findIndex(x => x.uid === u);
      setPaused(u); onPauseRef.current?.(u);
      setLog(l => [...l.slice(-3000), { t: "info", line: `⏸ ${i + 1}/${list.length}  ${list[i]?.name || ""}` }]);
      return;
    }
    if (ev.t === "out" && String(ev.line).startsWith("PMSTEP")) {
      try { const d = JSON.parse(String(ev.line).slice(6)); onStepsRef.current?.(m => ({ ...m, [d.u]: d })); } catch { /* ignore a broken line */ }
      return;
    }
    setLog(l => [...l.slice(-3000), { t: ev.t, line: ev.line }]);
  }), []);
  const onRunEndRef = useRef(onRunEnd);
  onRunEndRef.current = onRunEnd;
  const runningArgs = useRef("");
  const onStepsRef = useRef(onSteps);
  onStepsRef.current = onSteps;
  useEffect(() => { logRef.current && (logRef.current.scrollTop = logRef.current.scrollHeight); }, [log]);
  const checkPython = async () => { setPy({ busy: true }); setPy(await window.pm.call("script_python_info", { python: env.python, modules: meta.needs })); };
  useEffect(() => { if (runtime === "python" && window.pm.native) checkPython(); }, [runtime, env.python, tick, meta.needs.join()]); // eslint-disable-line
  const hints = useMemo(() => (run ? [] : explainLog(log)), [log, run]);
  const chk = useScriptCheck({ code: final, runtime, needs: meta.needs, params, v, outKey, python: env.python });
  const start = async (src, args = [], step = false) => {
    if (src && !(await chk.gate())) return;                        // check before running: asks only when an error was found
    setLog([{ t: "info", line: `${step ? "⏭" : "▶"} ${name || "script"}  (${env.python || "python"})` }]);
    setStepping(step); setPaused(null);
    if (src) setInOpen(false);
    setRunAt(Date.now() - 2000);
    runningArgs.current = args.join(" ");
    if (src) onSteps?.({});
    try { setRun(await window.pm.call("script_run", { python: env.python, code: src, name: (name || "script").replace(/[^\w.-]+/g, "_"), args, cwd: outDir || null, interactive: step })); }
    catch (e) { setLog(l => [...l, { t: "err", line: String(e) }]); }
  };
  // stepping: "next" = the script goes on to the next block, "all" = it runs to the end without stopping
  const answer = async text => {
    if (!run) return;
    setPaused(null); onPause?.(null);
    try { await window.pm.call("script_input", { id: run, text }); } catch (e) { setLog(l => [...l, { t: "err", line: String(e) }]); }
  };
  const pausedAt = paused ? stepList.findIndex(x => x.uid === paused) : -1;
  const missing = (meta.needs || []).filter(m => py?.mods && !py.mods[m]);
  const needDir = outKey && !outDir;
  // ▶ in the builder header = run at once. Folders / files still to choose → say which (the form is on the right);
  // Python not checked yet → wait for it for a moment instead of doing nothing
  const todo = useMemo(() => missingInputs(params, v, outKey), [params, v, outKey]);
  const formRef = useRef(null);
  const lastGo = useRef(go);
  const wantGo = useRef(0);
  const tryGo = () => {
    if (!wantGo.current) return;
    if (Date.now() - wantGo.current > 8000 || run || empty || runtime !== "python") { wantGo.current = 0; return; }
    if (todo.length) {
      wantGo.current = 0;
      actions.toast("📁 " + t("bkRunFill", { x: todo.map(p => p.label).join(", ") }));
      formRef.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
      return;
    }
    if (!py || py.busy) return;
    wantGo.current = 0;
    if (!py.error && !needDir) start(dbg || final);
  };
  useEffect(() => {
    if (go !== lastGo.current) { lastGo.current = go; wantGo.current = Date.now(); }
    tryGo();
  }, [go, py]); // eslint-disable-line
  const plotRe = meta.plots ? globRe(meta.plots) : null;

  if (empty) return <p className="muted bk-tabempty">{t("bkRunEmpty")}</p>;
  return (
    <div className="bk-run">
      {runtime === "pf" ? (
        <div className="bk-pfbox">
          <p className="warn-note">⚡ {t("bkRunPf")}</p>
          <div className="inline">
            <button className="primary" onClick={onOpenScripts}>▶ {t("bkRunOpenSc")}</button>
            <button className="ghost" onClick={() => { navigator.clipboard?.writeText(final); actions.toast("✓ " + t("scCopied")); }}>⧉ {t("scCopy")}</button>
          </div>
        </div>
      ) : (
        <>
          {/* the bar stays on top while the panel scrolls: ▶ / step / stop are always at hand */}
          <div className="bk-run-go">
            {run
              ? <button className="danger" onClick={() => window.pm.call("script_cancel", { id: run })}>⏹ {t("scStop")}</button>
              : <button className="primary sc-go" disabled={!py || !!py.error || needDir || todo.length > 0} onClick={() => start(dbg || final)}>▶ {t("scRunHere")}</button>}
            {!run && stepFinal && stepList.length > 0 && <button className="ghost" title={t("bkStepRunHint")} disabled={!py || !!py.error || needDir || todo.length > 0 || blocked} onClick={() => start(stepFinal, [], true)}>⏭ {t("bkStepRun")}</button>}
            <span className="sp" />
            {outDir && <button className="ghost" onClick={() => window.pm.openPath(outDir)}>📂 {t("scOpenOut")}</button>}
            <ChartFromDir dir={outDir} actions={actions} />
            {py && !py.busy && (py.error ? <span className="chip warn" title={py.error}>⚠ {t("scPyNo")}</span> : <span className="chip ok" title={py.exe}>✓ Python {py.version}</span>)}
          </div>
          {params.length === 0 && <p className="muted">{t("bkRunNoInputs")}</p>}
          {needDir && <p className="warn-note">📁 {t("scNeedDir")}</p>}
          {todo.length > 0 && <p className="warn-note">📁 {t("scNeedFill", { x: todo.map(p => p.label).join(", ") })}</p>}
          {blocked && <p className="warn-note">⚠ {t("bkRunWarn")}</p>}
          {params.length > 0 && (
            <details className="bk-fold bk-run-form" ref={formRef} open={inOpen || todo.length > 0} onToggle={e => setInOpen(e.currentTarget.open)}>
              <summary><span>🎛 {t("bkRunInputs")}</span><em>{params.length}</em></summary>
              <Form params={params} v={v} setV={setVals} />
            </details>
          )}
          {run && stepping && (
            <div className="bk-stepbar" role="status">
              {paused ? (
                <>
                  <div className="bk-stepbar-t"><b>⏸ {t("bkPausedAt", { n: pausedAt + 1, total: stepList.length })}</b> · {stepList[pausedAt]?.name}</div>
                  <p className="muted">{t("bkPausedHint")}</p>
                  {stepList[pausedAt + 1] && <p className="bk-stepbar-n">{t("bkNextBlock")}: <b>{stepList[pausedAt + 1].name}</b></p>}
                  <div className="inline">
                    <button className="primary" autoFocus onClick={() => answer("next")}>{pausedAt + 1 >= stepList.length ? "✓ " + t("bkStepFinish") : "⏭ " + t("bkStepNext")}</button>
                    {pausedAt + 1 < stepList.length && <button className="ghost" onClick={() => answer("all")}>⏩ {t("bkStepToEnd")}</button>}
                  </div>
                </>
              ) : <div className="bk-stepbar-t">⏳ {t("bkStepWorking")}</div>}
            </div>
          )}
          {missing.length > 0 && (
            <div className="sc-pip">
              <small className="muted">{t("scPipHint")}</small>
              <button className="primary sm" disabled={!!run} onClick={() => start("", ["-m", "pip", "install", ...missing])}>📦 {t("scPipMissing", { pkgs: missing.join(", ") })}</button>
            </div>
          )}
          {/* the result: right under the bar, the biggest part of the panel */}
          {(log.length > 0 || run) ? (
            <div className="bk-run-log">
              <h3>🖥 {t("scLog")}{run ? " ⏳" : ""}{!run && <button className="ghost sm" onClick={() => setLog([])}>✕</button>}</h3>
              {hints.map((h, i) => (
                <div key={i} className="sc-hint">
                  <b>💡 {t("scHintTitle")}</b>
                  <p>{t("scHint_" + h.id, h.params)}{h.line ? <small className="muted"> ({t("scHintLine", { n: h.line })})</small> : null}</p>
                  {h.fix?.pip && <button className="primary sm" disabled={!!run} onClick={() => start("", ["-m", "pip", "install", h.fix.pip])}>📦 {t("scHintFix", { pkg: h.fix.pip })}</button>}
                </div>
              ))}
              {!run && log.some(l => l.t === "err") && <AiExplain key={runAt} code={final} log={log} line={hints[0]?.line} />}
              {!run && log.some(l => l.t === "ok") && !String(runningArgs.current || "").includes("pip") && <RunSummary key={"s" + runAt} log={log} name={name} keyId="builder" runAt={runAt} outDir={outDir} />}
              <ResultLog log={log} run={run} logRef={logRef} keyId="builder" runAt={runAt} />
            </div>
          ) : <p className="bk-run-idle">▶ {t("bkRunIdle")}</p>}
          {outDir && plotRe && !run && log.length > 0 && <div className="bk-run-plots"><h3>🖼 {t("scPlots")}</h3><PlotView dir={outDir} re={plotRe} since={0} tick={tick} keyId="builder" /></div>}
          {/* quiet things at the bottom: check before running, intermediate results, Python */}
          <details className="bk-fold bk-run-more" open={chk.findings.length > 0 || undefined}>
            <summary><span>🔍 {t("bkRunMore")}</span>{chk.findings.length > 0 && <em className="warn">{chk.findings.length}</em>}</summary>
            <CheckPanel chk={chk} builder disabled={!!run} onInstall={pkgs => start("", ["-m", "pip", "install", ...pkgs])} />
            <div className="bk-run-opts">
              <label className="check" title={t("bkStepsHint")}><input type="checkbox" checked={stepsOn} onChange={e => setStepsOn(e.target.checked)} /> 🔍 {t("bkSteps")}</label>
              {hasSteps && <button className="ghost sm" onClick={() => onSteps?.(null)}>✕ {t("bkStepClear")}</button>}
            </div>
            <div className="bk-run-py">
              <b>⚙ {t("scPyAdv")}</b>
              <div className="inline">
                <label className="inl">Python<input value={env.python} placeholder={t("scPyPh")} onChange={e => setEnv({ ...env, python: e.target.value })} /></label>
                <button className="ghost sm" onClick={checkPython}>↻</button>
              </div>
              {py?.error && <small className="muted">{t("scPyHelp")}</small>}
            </div>
          </details>
        </>
      )}
    </div>
  );
}
