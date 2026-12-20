// ❔ "What does it do?" under a block of the builder: what the block is for, its settings in words, what it creates and its Python – all without
// any AI. With the optional local AI a button adds a short plain-language explanation of exactly THIS block with THESE settings (plain text,
// sentences with numbers that are not in the facts are cut, never executed).
import React, { useEffect, useMemo, useState } from "react";
import { t } from "../../core/i18n.js";
import { registry } from "../../core/registry.js";
import { useAiReady } from "./AiBits.jsx";
import { blockFacts, blockPrompt, checkBlockAnswer, factsText } from "./explain.js";

export default function ExplainBlock({ def, b, lang }) {
  const ready = useAiReady();
  const f = useMemo(() => blockFacts(def, b, lang), [def, b.vals, b.ask, lang]);
  const key = f ? factsText(f, lang) : "";
  const [st, setSt] = useState(null);
  useEffect(() => setSt(null), [key]);
  if (!f) return null;
  const go = async () => {
    setSt({ busy: true });
    try {
      const { system, user } = blockPrompt(f, lang);
      const out = String((await registry.services.aiAsk({ system, user, maxTokens: 260 })) ?? "");
      const r = checkBlockAnswer(out, f, lang);
      setSt(r.text ? { text: r.text, cut: r.dropped.length } : { error: t("bkWhatNone") });
    } catch (e) { setSt({ error: t("aiErr", { msg: String(e?.message || e) }) }); }
  };
  const shown = f.settings.filter(s => s.value || s.ask);
  return (
    <div className="bk-explain" role="region" aria-label={t("bkWhat")}>
      {f.desc && <p><b>{t("bkWhatDoes")}</b> {f.desc}</p>}
      {shown.length > 0 && (
        <dl className="bk-ex-set">
          {shown.map(s => <React.Fragment key={s.k}><dt>{s.label}</dt><dd>{s.ask ? <em>🎛 {t("bkWhatAsk")}</em> : s.kind === "expr" || s.kind === "code" ? <code>{s.value}</code> : s.value}</dd></React.Fragment>)}
        </dl>
      )}
      {f.makes.length > 0 && <p><b>{t("bkWhatMakes")}</b> {f.makes.map(n => <code key={n} className="bk-ex-var">{n}</code>)}</p>}
      {f.code && <details><summary>🐍 {t("bkWhatCode")}</summary><pre className="bk-ex-code">{f.code}</pre></details>}
      {ready && !st?.text && <div className="bk-ex-ai"><button className="primary sm" disabled={!!st?.busy} onClick={go}>🤖 {t("bkWhatAi")}</button>{st?.busy && <small className="muted"> ⏳ {t("aiExplaining")}</small>}</div>}
      {st?.error && <p className="warn-note">⚠ {st.error}</p>}
      {st?.text && <div className="bk-ex-ai"><p style={{ whiteSpace: "pre-wrap" }}>🤖 {st.text}</p><small className="muted">{t("aiExplainNote")}{st.cut ? " " + t("bkWhatCut", { n: st.cut }) : ""}</small></div>}
    </div>
  );
}
