// UI bits of the "suggestion the user confirms" pattern (see suggest.js): a chip with the suggested target, a confidence level and
// ONE button that accepts it, plus the progress bar of an AI run. Nothing here changes data – the caller does that on accept.
import React, { useEffect, useState } from "react";
import { t } from "./i18n.js";
import { registry } from "./registry.js";

/** the AI switch is on and the model downloaded (false when the AI module is off) */
export function useAiReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let on = true;
    registry.services.aiReady?.().then(r => on && setReady(!!r)).catch(() => {});
    return () => { on = false; };
  }, []);
  return ready;
}

const DOTS = { high: "●●●", medium: "●●○", low: "●○○" };
const SRC = { rules: "sgSrcRules", ai: "sgSrcAi", both: "sgSrcBoth" };

/** s = { id, conf, src, label } – click on the label = accept; `done` = already accepted */
export function SugChip({ s, onAccept, done = false }) {
  if (!s) return null;
  const why = t(SRC[s.src] || "sgSrcRules") + (s.src === "ai" && s.ruleLabel ? " · " + t("sgDisagree", { x: s.ruleLabel }) : "");
  return (
    <span className={"sug conf-" + s.conf + (done ? " done" : "")} title={`${t("sgConf_" + s.conf)} · ${why}`}>
      <button className="sug-ok" disabled={done} onClick={onAccept}>{done ? "✓" : s.src === "rules" ? "💡" : "🤖"} {s.label}</button>
      <i className="sug-dots" aria-label={t("sgConf_" + s.conf)}>{DOTS[s.conf]}</i>
    </span>
  );
}

export function SugRun({ run, onStop }) {
  if (!run) return null;
  return <span className="sug-run">⏳ {t("sgRun", { i: run.i, n: run.n })}{run.i >= run.n ? "" : <button className="ghost sm" onClick={onStop}>{t("cancel")}</button>}</span>;
}
