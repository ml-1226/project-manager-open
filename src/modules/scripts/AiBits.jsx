// Buttons that use the optional local AI (module "ai") – shown only when it is switched on and downloaded.
// The model is reached only through registry.services (so the Scripts keep working when the AI module is off).
import React, { useEffect, useState } from "react";
import { t, getLang } from "../../core/i18n.js";
import { registry } from "../../core/registry.js";
import { aiPrompt, programFromAnswer } from "./ai-blocks.js";
import { defsMap } from "./blocks.js";
import { usePref } from "../../core/ui.jsx";
import { ask } from "../../core/dialog.jsx";

export function useAiReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let on = true;
    registry.services.aiReady?.().then(r => on && setReady(!!r)).catch(() => {});
    return () => { on = false; };
  }, []);
  return ready;
}

/** 🤖 button under the log of a failed run: explains the error for THIS script (plain text, never executed) */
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
      {!st?.text && <button className="primary sm" disabled={!!st?.busy} onClick={go}>🤖 {t("aiExplain")}</button>}
      {st?.busy && <small className="muted"> ⏳ {t("aiExplaining")}</small>}
      {st?.error && <p className="warn-note">⚠ {t("aiErr", { msg: st.error })}</p>}
      {st?.text && <><b>🤖 {t("aiExplainTitle")}</b><p style={{ whiteSpace: "pre-wrap" }}>{st.text}</p><small className="muted">{t("aiExplainNote")}</small></>}
    </div>
  );
}

/** sentence → blocks with the local model: resolves { program, notes } | null; throws with a readable message */
export async function aiBlocksFor(text, defs, lang) {
  const { system, user, schema } = aiPrompt(defs, text, lang);
  const answer = await registry.services.aiAsk({ system, user, schema, maxTokens: 700 });
  return programFromAnswer(answer, defs, text, lang);
}

/** an existing .py script → a DRAFT in blocks (what it does, with the existing blocks); the builder opens with it as an unsaved draft */
export async function aiBlocksFromScript(code, defs, lang) {
  const { system, user, schema } = aiPrompt(defs, code, lang, { script: true });
  const answer = await registry.services.aiAsk({ system, user, schema, maxTokens: 700 });
  return programFromAnswer(answer, defs, code, lang);
}

/** 🤖 button in the code bar of a script that is not made of blocks: "read it and show it as blocks" */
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
      actions.toast("🤖 " + t("aiS2bDone", { n: r.notes.length }));
      actions.go({ view: "scripts", builder: true });
    } catch (e) { setSt({ error: t("aiErr", { msg: String(e?.message || e) }) }); }
  };
  return <>
    <button className="ghost sm" title={t("aiS2bHint")} disabled={!!st?.busy} onClick={go}>🤖 {st?.busy ? t("aiS2bBusy") : t("aiS2b")}</button>
    {st?.error && <small className="warn-note">⚠ {st.error}</small>}
  </>;
}
