// "Check before running": what will probably fail in the script, found before it runs (rules + a probe in the real Python, see check.js),
// and – when the local AI is on – a reading of the script by the model. The script is never executed by the check.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./check.css";
import { t, getLang } from "../../core/i18n.js";
import { registry } from "../../core/registry.js";
import { usePref } from "../../core/ui.jsx";
import { askList } from "../../core/dialog.jsx";
import { staticCheck, missingPackages, aiCheckPrompt, checkAiAnswer } from "./check.js";
import { runCheck } from "./checkrun.js";
import { PIP } from "./hints.js";
import { useAiReady } from "./AiBits.jsx";

const sentence = f => t("chk_" + f.id, f.params || {}) + (f.params?.label ? ` (${f.params.label})` : "");

/** state of the check of ONE script. o = { code (with the form values), runtime, needs, params, v, outKey, python }
 *  → { findings, heads, stale, busy, probed, run(), gate(), auto, setAuto }
 *  gate() = true when the script may start: checks first (when the automatic check is on) and asks only when an ERROR was found */
export function useScriptCheck(o) {
  const [auto, setAuto] = usePref("script-precheck", true);
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const ref = useRef(o);
  ref.current = o;
  const key = useMemo(() => o.code + "\u0000" + JSON.stringify(o.params.filter(p => p.type === "folder" || p.type === "file").map(p => o.v[p.key])), [o.code, o.params, o.v]);
  const quick = useMemo(() => staticCheck(o.code, { runtime: o.runtime, needs: o.needs }), [o.code, o.runtime, o.needs]);
  const run = useCallback(async (timeout) => {
    setBusy(true);
    try {
      const x = ref.current;
      const r = await runCheck({ code: x.code, runtime: x.runtime, needs: x.needs, params: x.params, v: x.v, outKey: x.outKey, python: x.python, timeout });
      const out = { ...r, key: x.code + "\u0000" + JSON.stringify(x.params.filter(p => p.type === "folder" || p.type === "file").map(p => x.v[p.key])), code: x.code };
      setRes(out);
      return out;
    } finally { setBusy(false); }
  }, []);
  const fresh = res && res.key === key ? res : null;
  const findings = fresh ? fresh.findings : quick;
  const gate = useCallback(async () => {
    if (!auto) return true;
    const r = await run(8000);
    const errs = r.findings.filter(f => f.level === "error");
    if (!errs.length) return true;
    return !!(await askList(t("chkGateQ", { n: errs.length }), errs.slice(0, 8).map(f => ({ level: "warn", text: sentence(f) + (f.line ? ` (${t("chkLine", { n: f.line })})` : "") })), { ok: t("chkRunAnyway") }));
  }, [auto, run]);
  return { findings, heads: fresh?.heads || [], code: o.code, probed: !!fresh?.probed, checked: !!fresh, stale: !!res && !fresh, busy, run, gate, auto, setAuto };
}

/** panel: result of the check + button + (AI on) the reading by the model. onInstall(["pkg"]) = install missing packages (the host runs pip) */
export default function CheckPanel({ chk, onInstall, disabled, builder = false }) {
  const ready = useAiReady();
  const [ai, setAi] = useState(null);
  useEffect(() => { setAi(a => (a && a.code === chk.code ? a : null)); }, [chk.code]);
  const errs = chk.findings.filter(f => f.level === "error").length, warns = chk.findings.length - errs;
  const pkgs = missingPackages(chk.findings, PIP);
  const goAi = async () => {
    const code = chk.code;
    setAi({ code, busy: true });
    try {
      const { system, user, schema } = aiCheckPrompt({ code, findings: chk.findings, heads: chk.heads, lang: getLang() });
      const answer = await registry.services.aiAsk({ system, user, schema, maxTokens: 500 });
      setAi({ code, ...checkAiAnswer(answer, { code, findings: chk.findings, heads: chk.heads }) });
    } catch (e) { setAi({ code, error: t("aiErr", { msg: String(e?.message || e) }) }); }
  };
  return (
    <div className={"chk" + (errs ? " bad" : "")} role="region" aria-label={t("chkTitle")}>
      <div className="chk-head">
        <b>🔍 {t("chkTitle")}</b>
        {chk.busy ? <small className="muted">⏳ {t("chkBusy")}</small>
          : chk.checked && !chk.findings.length ? <span className="chip ok">✓ {t("chkOk")}</span>
          : chk.findings.length ? <span className={"chip " + (errs ? "warn" : "")}>{t("chkCount", { e: errs, w: warns })}</span> : null}
        <button className="ghost sm" disabled={chk.busy || disabled} onClick={() => chk.run()}>{t("chkBtn")}</button>
        {ready && <button className="ghost sm" title={t("chkAiHint")} disabled={chk.busy || ai?.busy || disabled} onClick={goAi}>✨ {t("chkAi")}</button>}
      </div>
      {chk.findings.length > 0 && (
        <ul className="chk-list">
          {chk.findings.slice(0, 14).map((f, i) => (
            <li key={i} className={"chk-" + f.level}>
              <span className="chk-ic">{f.level === "error" ? "⛔" : "⚠"}</span>
              <span>{sentence(f)} {f.line ? <small className="muted">({t("chkLine", { n: f.line })})</small> : null}</span>
            </li>
          ))}
          {chk.findings.length > 14 && <li className="muted">+ {chk.findings.length - 14}</li>}
        </ul>
      )}
      {pkgs.length > 0 && onInstall && <div><button className="primary sm" disabled={disabled} onClick={() => onInstall(pkgs)}>📦 {t("chkPip", { pkgs: pkgs.join(", ") })}</button></div>}
      {chk.stale && <small className="muted">{t("chkStale")}</small>}
      {chk.checked && !chk.probed && !chk.busy && <small className="muted">{t("chkNoPy")}</small>}
      {ai?.busy && <small className="muted">⏳ {t("chkAiBusy")}</small>}
      {ai?.error && <p className="warn-note">⚠ {ai.error}</p>}
      {ai && !ai.busy && !ai.error && (
        <div className="chk-ai">
          {ai.issues.length === 0 ? <small className="muted">✨ {t("chkAiNone")}</small> : <>
            <b>✨ {t("chkAiTitle")}</b>
            <ul className="chk-list">{ai.issues.map((x, i) => (
              <li key={i}><span className="chk-ic">✨</span><span>{x.problem} <small className="muted">({t("chkLine", { n: x.line })})</small><br /><small><b>{t("chkAiFix")}:</b> {x.fix}</small></span></li>
            ))}</ul>
          </>}
          {ai.dropped > 0 && <small className="muted">{t("chkAiDropped", { n: ai.dropped })}</small>}
          <small className="muted">{t("chkAiNote")}</small>
        </div>
      )}
      <small className="muted">{t("chkNote")}{builder ? " " + t("chkBuilder") : ""}</small>
      <label className="chk-auto"><input type="checkbox" checked={chk.auto !== false} onChange={e => chk.setAuto(e.target.checked)} /> <small>{t("chkAuto")}</small></label>
    </div>
  );
}
