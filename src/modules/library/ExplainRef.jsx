// "Explain this clause": type a reference ("RfG čl. 20", "G99 clause 10.4") or open it from a compliance requirement → the text of the clause
// found in the library (no AI) and, when the optional local AI is on, a short explanation OF THAT TEXT. Without the text only a general
// explanation is offered, marked as not coming from the user's copy of the standard. Nothing is changed or sent anywhere.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { t, getLang } from "../../core/i18n.js";
import { registry } from "../../core/registry.js";
import { loadPages, indexed } from "./pdfask.js";
import { parseRef, standardFor, findClause, explainPrompt, checkAnswer, pathOf } from "./explain.js";

export function ExplainRef({ data, actions, initial = "", stdId = "", auto = false, onClose = null }) {
  const [q, setQ] = useState(initial);
  const [st, setSt] = useState(null);
  const seq = useRef(0);
  const libs = useMemo(() => (data.standards || []).map(s => ({ id: s.id, code: s.code || s.title || "" })), [data.standards]);
  const started = useRef(false);

  const run = async text => {
    const question = (text ?? q).trim();
    if (question.length < 2) return;
    const n = ++seq.current;
    const live = () => n === seq.current;
    setSt({ busy: "find", q: question });
    try {
      const ref = parseRef(question);
      if (!ref) { setSt({ q: question, noRef: true }); return; }
      const sid = standardFor(question, libs, stdId);
      const lib = libs.find(l => l.id === sid);
      const { pages } = await loadPages(data);
      const hit = findClause(pages, ref, sid);
      const std = hit && (data.standards || []).find(s => s.id === hit.stdId);
      const why = hit ? "" : !indexed(data).length || (sid && !indexed(data).some(s => s.id === sid)) ? "noIndex" : "notFound";
      const base = { q: question, ref, sidLabel: lib?.code || "", hit, why, code: std?.code || "", path: std ? pathOf(std, hit.file) : "", stdId: hit?.stdId || "" };
      if (!live()) return;
      if (!(await registry.services.aiReady?.().catch(() => false))) { setSt({ ...base, noAi: true }); return; }
      setSt({ ...base, busy: "ask" });
      // the reference as the model sees it: what the user typed (+ the library standard when it was not typed)
      const refText = lib && !question.toLowerCase().includes(lib.code.toLowerCase().slice(0, 4)) ? `${lib.code} – ${question}` : question;
      const { system, user } = explainPrompt({ ref: refText, passage: hit?.text || "", label: hit?.label || lib?.code || "", page: hit?.page || 0, lang: getLang() });
      const out = await registry.services.aiAsk({ system, user, maxTokens: 320 });
      const r = checkAnswer(out, { passage: hit?.text || "", ref: refText });
      if (!live()) return;
      setSt({ ...base, answer: r.text, unsure: r.unsure, cut: r.dropped.length, grounded: !!hit });
    } catch (e) { if (live()) setSt(s => ({ ...(s || {}), busy: null, err: String(e?.message || e) })); }
  };
  useEffect(() => { if (auto && !started.current && initial) { started.current = true; run(initial); } }, []); // eslint-disable-line

  const open = () => st?.path && actions.open("pdfAt", { path: st.path, page: st.hit.page || 1, title: `${st.hit.label} – ${t("pdfAskPage", { p: st.hit.page || 1 })}`, stdId: st.stdId });
  return (
    <section className={"pdfask xr" + (onClose ? " xr-in" : "")} aria-label={t("xrTitle")}>
      <div className="pdfask-in">
        <span className="pdfask-ic" aria-hidden="true">📜</span>
        <input value={q} placeholder={t("xrPh")} aria-label={t("xrTitle")} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === "Enter" && run()} />
        <button className="primary sm" disabled={!!st?.busy || q.trim().length < 2} onClick={() => run()}>{st?.busy ? t("xrBusy") : t("xrGo")}</button>
        {onClose && <button className="ghost sm" title={t("close")} aria-label={t("close")} onClick={onClose}>✕</button>}
      </div>
      {st?.noRef && <p className="muted pdfask-note">{t("xrNoRef")}</p>}
      {st?.err && <p className="late pdfask-note">⚠ {t("aiErr", { msg: st.err })}</p>}
      {st?.hit && (
        <div className="xr-src">
          <div className="xr-h"><b>📖 {st.code || st.hit.label}</b><span className="badge">{t("pdfAskPage", { p: st.hit.page || "?" })}</span><span className="sp" />{st.path && <button className="ghost sm" onClick={open}>{t("xrOpen")}</button>}</div>
          {st.hit.whole && <p className="muted pdfask-note">{t("xrWhole", { p: st.ref.subs.map(x => `(${x})`).join("") })}</p>}
          <pre className="xr-text">{st.hit.text}</pre>
        </div>
      )}
      {st && !st.busy && !st.noRef && !st.hit && st.why && <p className="warn-note pdfask-note">⚠ {t(st.why === "noIndex" ? "xrNoIndex" : "xrNotFound", { ref: st.ref?.label || "" })}</p>}
      {st?.busy === "ask" && <p className="muted pdfask-note">⏳ {t("xrAsking")}</p>}
      {st?.noAi && <p className="muted pdfask-note">{t("xrNoAi")}</p>}
      {st && !st.busy && st.answer !== undefined && (
        <div className="xr-ans">
          {!st.grounded && <p className="warn-note">⚠ {t("xrGeneral")}</p>}
          {st.answer ? <><b>🤖 {t("xrExplain")}</b><p style={{ whiteSpace: "pre-wrap" }}>{st.answer}</p></> : <p className="muted">{st.unsure ? t("xrUnsure") : t("xrNone")}</p>}
          <small className="muted">{st.grounded ? t("xrFrom", { d: st.code || st.hit.label, p: st.hit.page || "?" }) : ""} {t("aiExplainNote")}{st.cut ? " " + t("xrCut", { n: st.cut }) : ""}</small>
        </div>
      )}
    </section>
  );
}
