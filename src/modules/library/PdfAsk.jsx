// "Where in my PDFs is …?": type a question ("kde je limit napätia v G99?") → the pages of your standards that answer it, with a
// short excerpt; a click opens the PDF at that page. Works from the page-indexed text of the library (rules + synonyms, offline);
// when the optional local AI is on it adds search words and puts the best pages first. Nothing is changed or sent anywhere.
import React, { useEffect, useRef, useState } from "react";
import { t } from "../../core/i18n.js";
import { registry } from "../../core/registry.js";
import { highlight } from "../../core/pdfsearch.js";
import { askPdfs, indexed, notReady } from "./pdfask.js";

export function PdfAsk({ data, actions, initial = "" }) {
  const [q, setQ] = useState(initial);
  const [st, setSt] = useState(null); // { busy } | result | { err }
  const seq = useRef(0);
  const ready = indexed(data).length, old = notReady(data).length;
  const run = async text => {
    const question = (text ?? q).trim();
    if (question.length < 2) return;
    const n = ++seq.current;
    setSt({ busy: true });
    try {
      const svc = registry.services;
      const ai = (await svc.aiReady?.().catch(() => false)) && svc.aiSearchTerms && svc.aiPickPages ? { terms: svc.aiSearchTerms, pick: svc.aiPickPages } : null;
      const r = await askPdfs({ q: question, data, ai });
      if (n === seq.current) setSt({ ...r, q: question });
    } catch (e) { if (n === seq.current) setSt({ err: String(e?.message || e) }); }
  };
  useEffect(() => { if (initial) { setQ(initial); run(initial); } }, [initial]); // eslint-disable-line
  const open = h => h.path && actions.open("pdfAt", { path: h.path, page: h.page || 1, title: `${h.code || h.title} – ${t("pdfAskPage", { p: h.page || 1 })}`, stdId: h.stdId });
  return (
    <section className="pdfask" aria-label={t("pdfAskTitle")}>
      <div className="pdfask-in">
        <span className="pdfask-ic" aria-hidden="true">✨</span>
        <input value={q} placeholder={t("pdfAskPh")} aria-label={t("pdfAskTitle")} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === "Enter" && run()} />
        <button className="primary sm" disabled={!!st?.busy || q.trim().length < 2} onClick={() => run()}>{st?.busy ? t("pdfAskBusy") : t("pdfAskGo")}</button>
      </div>
      {!ready && <p className="muted pdfask-note">{t("pdfAskNoIndex")}</p>}
      {ready > 0 && old > 0 && <p className="muted pdfask-note">{t("pdfAskOld", { n: old })}</p>}
      {st?.err && <p className="late pdfask-note">⚠ {st.err}</p>}
      {st && !st.busy && !st.err && (
        <div className="pdfask-res">
          <div className="muted pdfask-stat">
            {t("pdfAskStat", { p: st.pagesN, d: st.docs })} · {st.usedAi ? "✨ " + t("pdfAskAi") : t("pdfAskNoAi")}
            {st.aiError && <span className="late"> · {t("aiErr", { msg: st.aiError })}</span>}
          </div>
          {st.skipped > 0 && <div className="muted pdfask-stat">{t("pdfAskSkip", { n: st.skipped })}</div>}
          {!st.hits.length && <p className="muted pdfask-note">{t("pdfAskNone")}</p>}
          {st.hits.map((h, i) => (
            <button key={h.stdId + h.file + h.page} className="pdfask-hit" disabled={!h.path} title={t("pdfAskOpen")} onClick={() => open(h)}>
              <span className="pdfask-h"><b>{h.code || "—"}</b><span className="pdfask-t">{h.title}</span><span className="badge">{t("pdfAskPage", { p: h.page || "?" })}</span>{i === 0 && <span className="pdfask-best">{t("pdfAskBest")}</span>}</span>
              <small>{highlight(h.snippet, h.marks).map((p, k) => (p.mark ? <mark key={k}>{p.text}</mark> : <React.Fragment key={k}>{p.text}</React.Fragment>))}</small>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
