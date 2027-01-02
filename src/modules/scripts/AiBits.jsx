// Buttons that use the optional local AI (module "ai") – shown only when it is switched on and downloaded.
// The model is reached only through registry.services (so the Scripts keep working when the AI module is off).
import React, { useEffect, useMemo, useRef, useState } from "react";
import { t, getLang } from "../../core/i18n.js";
import { registry } from "../../core/registry.js";
import { aiPrompt, programFromAnswer } from "./ai-blocks.js";
import { aiEditPrompt, applyEdit } from "./ai-edit.js";
import { defsMap } from "./blocks.js";
import { usePref } from "../../core/ui.jsx";
import { ask } from "../../core/dialog.jsx";
import { parseLimits, scanLog, summariseRun, badLines, addLimitLine, LIMIT_PRESETS, tableFindings, mergeChecks } from "./summary.js";
import { loadResultTables } from "./filecheck.js";
import { useRuns } from "./Runs.jsx";
import { SUM_AUTO } from "./history.js";

export function useAiReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let on = true;
    registry.services.aiReady?.().then(r => on && setReady(!!r)).catch(() => {});
    return () => { on = false; };
  }, []);
  return ready;
}

/** ✨ button under the log of a failed run: explains the error for THIS script (plain text, never executed) */
export function AiExplain({ code, log, line }) {
  const ready = useAiReady();
  const [st, setSt] = useState(null);
  if (!ready) return null;
  const go = async () => {
    setSt({ busy: true });
    try { setSt({ text: await registry.services.aiExplainError({ code, log, line, lang: getLang() }) }); }
    catch (e) { setSt({ error: String(e?.message || e) }); }
  };
  return (
    <div className="sc-hint sc-ai">
      {!st?.text && <button className="primary sm" disabled={!!st?.busy} onClick={go}>✨ {t("aiExplain")}</button>}
      {st?.busy && <small className="muted"> ⏳ {t("aiExplaining")}</small>}
      {st?.error && <p className="warn-note">⚠ {t("aiErr", { msg: st.error })}</p>}
      {st?.text && <><b>✨ {t("aiExplainTitle")}</b><p style={{ whiteSpace: "pre-wrap" }}>{st.text}</p><small className="muted">{t("aiExplainNote")}</small></>}
    </div>
  );
}

/** sentence → blocks with the local model: resolves { program, notes } | null; throws with a readable message */
export async function aiBlocksFor(text, defs, lang) {
  const { system, user, schema } = aiPrompt(defs, text, lang);
  const answer = await registry.services.aiAsk({ system, user, schema, maxTokens: 700 });
  return programFromAnswer(answer, defs, text, lang);
}

/** a described change of the script open in the builder → { program, changes, notes } | null (nothing is applied: the user reviews the changes) */
export async function aiChangeFor(request, program, defs, lang) {
  const { system, user, schema } = aiEditPrompt(defs, request, program, lang);
  const answer = await registry.services.aiAsk({ system, user, schema, maxTokens: 500 });
  return applyEdit(answer, defs, request, program);
}

/** an existing .py script → a DRAFT in blocks (what it does, with the existing blocks); the builder opens with it as an unsaved draft */
export async function aiBlocksFromScript(code, defs, lang) {
  const { system, user, schema } = aiPrompt(defs, code, lang, { script: true });
  const answer = await registry.services.aiAsk({ system, user, schema, maxTokens: 700 });
  return programFromAnswer(answer, defs, code, lang);
}

/** ✨ button in the code bar of a script that is not made of blocks: "read it and show it as blocks" */
export function AiScriptBlocks({ code, name, actions }) {
  const ready = useAiReady();
  const [, setDraft] = usePref("blocks-draft", null);
  const [st, setSt] = useState(null);
  if (!ready) return null;
  const go = async () => {
    if (!(await ask(t("aiS2bQ")))) return;
    setSt({ busy: true });
    try {
      const lang = getLang();
      const r = await aiBlocksFromScript(code, defsMap(), lang);
      if (!r) { setSt({ error: t("bkAiEmpty") }); return; }
      r.program.name = (name || r.program.name || "").slice(0, 60);
      setDraft({ program: r.program, file: null, dirty: true });
      setSt(null);
      actions.toast("✨ " + t("aiS2bDone", { n: r.notes.length }));
      actions.go({ view: "scripts", builder: true });
    } catch (e) { setSt({ error: t("aiErr", { msg: String(e?.message || e) }) }); }
  };
  return <>
    <button className="ghost sm" title={t("aiS2bHint")} disabled={!!st?.busy} onClick={go}>✨ {st?.busy ? t("aiS2bBusy") : t("aiS2b")}</button>
    {st?.error && <small className="warn-note">⚠ {st.error}</small>}
  </>;
}

/** the lines of a log; a line with a value outside the limits of the script (pref script-limits-<keyId>, written at "What came out") is red */
export function LogLines({ log, keyId }) {
  const [text] = usePref("script-limits-" + keyId, "");
  const marks = useMemo(() => badLines(log, parseLimits(text).limits), [log, text]);
  return log.map((l, i) => <div key={i} className={"l-" + l.t + (marks[i] ? " l-bad" : "")} title={marks[i] ? t("rsOutsideLine") : undefined}>{l.line}</div>);
}

/** after a SUCCESSFUL run: optional limits (one per line) → the program checks the values in the log (no AI needed, shown at once);
 *  the short summary of the local AI is made AUTOMATICALLY (switch below): for scripts of the library the run history makes it and stores it
 *  with the run (runAt = start of the run), the builder asks here. The button stays for a missing / switched-off one. Plain text, never executed. */
export function RunSummary({ log, name, keyId, runAt = 0, outDir = "" }) {
  const ready = useAiReady();
  const [text, setText] = usePref("script-limits-" + keyId, "");
  const [auto, setAuto] = usePref(SUM_AUTO, true);
  const [st, setSt] = useState(null);
  const runs = useRuns(keyId);
  const rec = useMemo(() => (runs || []).find(r => r.ok && r.at >= runAt), [runs, runAt]);
  const stored = rec?.sum?.text ? rec.sum : null;
  const stRef = useRef({ busy: false });
  const parsed = useMemo(() => parseLimits(text), [text]);
  // CSV / Excel results written by THIS run into the output folder (only when limits exist; a run without a known start time checks none)
  const [tables, setTables] = useState([]);
  const hasLimits = parsed.limits.length > 0;
  useEffect(() => {
    let off = false;
    if (!hasLimits || !outDir || !runAt) { setTables([]); return undefined; }
    loadResultTables({ dir: outDir, since: runAt }).then(x => { if (!off) setTables(x); }).catch(() => {});
    return () => { off = true; };
  }, [hasLimits, outDir, runAt]);
  const res = useMemo(() => (hasLimits ? mergeChecks(scanLog(log, parsed.limits), tables.length ? tableFindings(tables, parsed.limits) : null) : null), [log, parsed, tables, hasLimits]);
  const bad = res ? res.findings.filter(f => !f.ok) : [];
  const nFile = res ? res.findings.filter(f => f.file).length : 0;
  const go = async () => {
    if (stRef.busy) return;
    stRef.busy = true;
    setSt({ busy: true });
    try {
      const tb = tables.length || !hasLimits || !outDir || !runAt ? tables : await loadResultTables({ dir: outDir, since: runAt }).catch(() => []);   // the builder asks right at the start, before the effect above has loaded them
      const r = await summariseRun({ ask: registry.services.aiAsk, log, name, lang: getLang(), limitsText: text, tables: tb });
      setSt(r.text ? { text: r.text, unknown: r.unknown } : { error: t("rsNone") });
    } catch (e) { setSt({ error: t("aiErr", { msg: String(e?.message || e) }) }); }
    stRef.busy = false;
  };
  const isBuilder = keyId === "builder";
  useEffect(() => { if (isBuilder && auto !== false && ready && !st) go(); }, [ready, isBuilder, auto]); // eslint-disable-line
  const pending = !!(rec && !stored && rec.sumBusy && Date.now() - rec.sumBusy < 180000);
  const shown = st?.text ? st : stored;
  return (
    <div className="sc-hint sc-sum">
      <b>📊 {t("rsTitle")}</b>
      {res && (
        <div className={"sc-check " + (bad.length || res.missing.length ? "bad" : "ok")}>
          {bad.length === 0 && res.checked > 0 && <p>✓ {t("rsAllOk", { n: res.checked })}</p>}
          {bad.slice(0, 12).map((f, i) => <p key={i} className="warn-note">⚠ {f.label} = <b>{f.value}</b> <small className="muted">({f.limit.text}{f.file ? " · " + t("rsFile", { f: f.file }) : ""})</small></p>)}
          {bad.length > 12 && <small className="muted">{t("rsMore", { n: bad.length - 12 })}</small>}
          {nFile > 0 && <p className="muted"><small>{t("rsTables", { n: nFile })}</small></p>}
          {res.missing.map((l, i) => <p key={"m" + i} className="muted">? {t("rsNoValue", { l: l.text })}</p>)}
          {res.flags.length > 0 && <p className="muted">⚠ {t("rsFlags")}: {res.flags.slice(0, 3).join(" · ")}</p>}
        </div>
      )}
      <details open={!!text}>
        <summary>{t("rsLimits")}</summary>
        <div className="sc-presets">
          {[["volt", "rsPreVolt"], ["load", "rsPreLoad"], ["sc", "rsPreSc"]].map(([k, key]) => (
            <button key={k} className="ghost sm" title={LIMIT_PRESETS[getLang() === "en" ? "en" : "sk"][k]} onClick={() => setText(addLimitLine(text, LIMIT_PRESETS[getLang() === "en" ? "en" : "sk"][k]))}>+ {t(key)}</button>
          ))}
        </div>
        <textarea rows={3} value={text} placeholder={t("rsLimitsPh")} onChange={e => setText(e.target.value)} />
        {parsed.bad.length > 0 && <small className="warn-note">⚠ {t("rsBadLine")}: {parsed.bad.slice(0, 2).join(" | ")}</small>}
        <small className="muted">{t("rsLimitsHelp")}</small>
      </details>
      {ready && (
        <label className="sc-auto"><input type="checkbox" checked={auto !== false} onChange={e => setAuto(e.target.checked)} /> <small>{t("rsAuto")}</small></label>
      )}
      {ready && !shown && !pending && !st?.busy && <div><button className="primary sm" onClick={go}>✨ {t("rsBtn")}</button></div>}
      {(st?.busy || pending) && <small className="muted">⏳ {t("rsBusy")}</small>}
      {st?.error && <p className="warn-note">⚠ {st.error}</p>}
      {shown?.text && <>
        <p style={{ whiteSpace: "pre-wrap" }}>✨ {shown.text}</p>
        {shown.unknown?.length > 0 && <small className="warn-note">⚠ {t("rsUnknown", { n: shown.unknown.slice(0, 5).join(", ") })}</small>}
        <small className="muted">{t("aiExplainNote")}</small>
      </>}
    </div>
  );
}
