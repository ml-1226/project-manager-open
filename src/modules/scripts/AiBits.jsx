// Buttons that use the optional local AI (module "ai") – shown only when it is switched on and downloaded.
// The model is reached only through registry.services (so the Scripts keep working when the AI module is off).
import React, { useEffect, useState } from "react";
import { t, getLang } from "../../core/i18n.js";
import { registry } from "../../core/registry.js";
import { aiPrompt, programFromAnswer } from "./ai-blocks.js";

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
