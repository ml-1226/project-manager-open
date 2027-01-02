// Settings → AI: switch, download of the runtime + model (pinned, SHA-256 verified), remove, idle time.
import React, { useEffect, useRef, useState } from "react";
import { t } from "../../core/i18n.js";
import { usePref } from "../../core/ui.jsx";
import { ask } from "../../core/dialog.jsx";
import { aiStatus, hasNative } from "./ai.js";

const gb = mib => (mib / 1024).toFixed(1) + " GB";

const mb = n => (n / 1048576).toFixed(n > 1.5e8 ? 0 : 1) + " MB";

/** one line: where the model runs (or would run) + the speed of the last answer */
function computeLine(c, pref) {
  if (!c) return "—";
  const gpu = c.gpu || (c.devices || [])[0];
  const speed = c.tps ? ` · ${c.tps.toFixed(1)} ${t("aiTokS")}` : "";
  if (c.using === "gpu") return `🟢 ${t("aiOnGpu")}: ${c.gpu?.name} (${gb(c.gpu?.totalMib || 0)})${speed}`;
  if (c.using === "cpu") return `🟢 ${t("aiOnCpu")}${speed}`;
  if (pref === "cpu") return t("aiWillCpu");
  if (!c.devices) return "…";
  return gpu ? `${t("aiWillGpu")}: ${gpu.name} (${gb(gpu.totalMib)})` : t("aiNoGpu");
}

export function AiSettings() {
  const [on, setOn] = usePref("ai-on", false);
  const [idle, setIdle] = usePref("ai-idle", 2);
  const [dev, setDev] = usePref("ai-device", "auto");
  const [mdl, setMdl] = usePref("ai-model", "default");
  const [st, setSt] = useState(null);
  const [prog, setProg] = useState(null);   // { step, done, total } | { error }
  const [test, setTest] = useState(null);
  const alive = useRef(true);
  const load = () => aiStatus().then(s => alive.current && setSt(s));
  useEffect(() => { alive.current = true; load(); return () => { alive.current = false; }; }, []); // eslint-disable-line
  // look for GPUs every time the page opens (not cached: a driver may have been installed since) – not while the model is loaded
  const probe = () => window.pm.call("ai_probe").then(c => alive.current && c && setSt(s => ({ ...s, compute: c }))).catch(() => {});
  useEffect(() => { if (st?.runtime?.installed && !st.running) probe(); }, [st?.runtime?.installed]); // eslint-disable-line
  useEffect(() => window.pm.on?.("ai-progress", ev => {
    if (ev.step === "error") setProg({ error: ev.msg });
    else if (ev.step === "done") { setProg(null); load().then(() => probe()); }
    else setProg(ev);
  }), []); // eslint-disable-line
  if (!hasNative() || st === null) return st === null && hasNative() ? null : (
    <section className="panel"><h2>✨ {t("aiTitle")}</h2><p className="muted">{t("aiDesktopOnly")}</p></section>
  );
  const pinsOk = !st.pinsError;
  const total = (st.runtime?.installed && !st.runtime?.update ? 0 : st.runtime?.size || 0) + (st.model?.installed ? 0 : st.model?.size || 0);
  const install = async () => {
    if (!(await ask(t("aiInstallQ", { size: mb(total) })))) return;
    setProg({ step: "runtime", done: 0, total: 1 });
    window.pm.call("ai_install").catch(() => {});
  };
  // the optional bigger model ("Quality"): downloaded on its own, after the default one
  const q = st.quality || {};
  const installQ = async () => {
    if (!(await ask(t("aiQualityQ", { size: mb(q.size || 0), name: q.name })))) return;
    setProg({ step: "model", done: 0, total: 1 });
    window.pm.call("ai_install", { quality: true }).catch(() => {});
  };
  const removeQ = async () => {
    if (!(await ask(t("aiQualityRemoveQ")))) return;
    await window.pm.call("ai_remove_quality");
    if (mdl === "quality") setMdl("default");
    setTest(null); load();
  };
  const pickModel = v => { setMdl(v); setTest(null); window.pm.call("ai_stop").catch(() => {}).then(() => setTimeout(load, 300)); };
  const remove = async () => { if (await ask(t("aiRemoveQ"))) { await window.pm.call("ai_remove"); setTest(null); load(); } };
  const tryIt = async () => {
    setTest({ busy: true });
    const t0 = Date.now();
    try {
      const { aiAsk } = await import("./ai.js");
      const a = await aiAsk({ system: "Answer in one short sentence.", user: "Say hello in Slovak and name one thing a power-system engineer studies.", maxTokens: 60 });
      setTest({ text: a, sec: ((Date.now() - t0) / 1000).toFixed(1) });
    } catch (e) { setTest({ error: String(e?.message || e) }); }
    load();
  };
  return (
    <section className="panel">
      <h2>✨ {t("aiTitle")}</h2>
      <p className="muted">{t("aiHelp")}</p>
      <label className="check"><input type="checkbox" checked={!!on} onChange={e => setOn(e.target.checked)} /> {t("aiOn")}</label>
      <table className="kv">
        <tbody>
          <tr><td>{t("aiModel")}</td><td>{st.model?.name} · {st.model?.size ? mb(st.model.size) : "?"} · {st.model?.license} {st.model?.installed ? <span className="chip ok">✓</span> : null}</td></tr>
          {st.ready && q.available && <tr><td>{t("aiQualityModel")}</td><td>{q.name} · {q.size ? mb(q.size) : "?"} · {q.license} {q.installed ? <span className="chip ok">✓</span> : <span className="muted">{t("aiQualityOptional")}</span>}</td></tr>}
          <tr><td>{t("aiRuntime")}</td><td>llama.cpp {st.runtime?.tag || "?"} · {st.runtime?.size ? mb(st.runtime.size) : "?"} · {st.runtime?.license} {st.runtime?.installed ? <span className="chip ok">✓</span> : null}</td></tr>
          <tr><td>{t("aiWhere")}</td><td><code className="path" title={st.dir}>{st.dir}</code></td></tr>
          <tr><td>{t("aiState")}</td><td>{st.running ? "🟢 " + t("aiLoaded") : st.ready ? "⚪ " + t("aiUnloaded") : "—"}</td></tr>
          {st.runtime?.installed && <tr><td>{t("aiCompute")}</td><td>{computeLine(st.compute, dev)}</td></tr>}
        </tbody>
      </table>
      {!pinsOk && <p className="warn-note">⚠ {t("aiPinsEmpty")}</p>}
      {prog && !prog.error && <p className="muted">⏳ {t("aiStep_" + prog.step)} {prog.total > 1 ? Math.min(100, Math.round(100 * prog.done / prog.total)) + " %" : ""} <button className="ghost sm" onClick={() => window.pm.call("ai_cancel")}>✕</button></p>}
      {prog?.error && <p className="warn-note">⚠ {prog.error}</p>}
      <div className="inline">
        {!st.ready && <button className="primary" disabled={!pinsOk || !!prog || st.installing} onClick={install}>⬇ {t("aiDownload", { size: mb(total) })}</button>}
        {st.ready && st.runtime?.update && <button className="primary" disabled={!pinsOk || !!prog || st.installing} title={t("aiUpdateHint")} onClick={install}>⬆ {t("aiUpdate", { size: mb(total) })}</button>}
        {st.ready && q.available && !q.installed && <button disabled={!pinsOk || !!prog || st.installing} title={t("aiQualityHint")} onClick={installQ}>⬇ {t("aiQualityDownload", { size: mb(q.size || 0) })}</button>}
        {st.ready && <button disabled={!on || test?.busy} onClick={tryIt}>🧪 {t("aiTry")}</button>}
        {st.running && <button onClick={() => window.pm.call("ai_stop").then(load)}>⏏ {t("aiUnload")}</button>}
        {(st.runtime?.installed || st.model?.installed) && <button className="ghost danger" disabled={!!prog} onClick={remove}>🗑 {t("aiRemove")}</button>}
      </div>
      {st.ready && q.installed && (
        <>
          <label className="inl">{t("aiModelPick")}{" "}
            <select value={mdl === "quality" ? "quality" : "default"} onChange={e => pickModel(e.target.value)}>
              <option value="default">{t("aiModelDefault", { name: st.model?.name })}</option>
              <option value="quality">{t("aiModelQuality", { name: q.name })}</option>
            </select>
            {" "}<button className="ghost danger sm" disabled={!!prog} onClick={removeQ}>🗑 {t("aiQualityRemove")}</button>
          </label>
          <small className="muted">{t("aiQualityHint")}</small>
        </>
      )}
      {st.runtime?.installed && (
        <label className="inl">{t("aiDevice")}{" "}
          <select value={dev === "cpu" ? "cpu" : "auto"} onChange={e => { setDev(e.target.value); setTest(null); setTimeout(load, 300); }}>
            <option value="auto">{t("aiDevAuto")}</option>
            <option value="cpu">{t("aiDevCpu")}</option>
          </select>
        </label>
      )}
      {st.runtime?.installed && st.compute?.probe && (
        <details className="muted">
          <summary>{t("aiDiag")}</summary>
          <pre className="sc-code" style={{ whiteSpace: "pre-wrap", userSelect: "text" }}>{st.compute.probe}</pre>
          <div className="inline"><button className="ghost sm" disabled={!!st.running} onClick={probe}>↻ {t("aiDiagAgain")}</button><button className="ghost sm" onClick={() => navigator.clipboard?.writeText(st.compute.probe)}>⧉ {t("aiDiagCopy")}</button></div>
        </details>
      )}
      {st.compute?.fallback && <p className="warn-note">⚠ {t("aiFallback", { msg: st.compute.fallback })}</p>}
      {st.ready && <label className="inl">{t("aiIdle")} <input type="number" min="1" max="60" style={{ width: 70 }} value={idle} onChange={e => setIdle(Math.max(1, Math.min(60, Number(e.target.value) || 2)))} /></label>}
      {test?.busy && <p className="muted">⏳ {t("aiLoading")}</p>}
      {test?.text && <p><i>{test.text}</i> <small className="muted">({test.sec} s)</small></p>}
      {test?.error && <p className="warn-note">⚠ {test.error}</p>}
      <small className="muted">{t("aiNote")}</small>
    </section>
  );
}
