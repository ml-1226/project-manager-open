// Full-text search in the PDF files of the standards: the text of every PDF is extracted once (pdf.js, in the app)
// into standards/<id>.txt; searching then runs over these text files (fast, offline). Re-indexed when files change.
import React, { useEffect, useState } from "react";
import { t } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { joinPages } from "../../core/pdfsearch.js";

const pdfs = s => (s.files || []).filter(f => /\.pdf$/i.test(f.path));
// "v2" = the text is stored page by page (form feed between pages) – older indexes are rebuilt once
const sigOf = s => "v2|" + pdfs(s).map(f => f.path).sort().join("|");
export const needsIndex = s => pdfs(s).length > 0 && s.ft?.sig !== sigOf(s);

export function FullTextBar({ data, actions }) {
  const list = (data.standards || []).filter(s => pdfs(s).length);
  const todo = list.filter(needsIndex);
  const [run, setRun] = useState(null); // { i, n, name, page }
  const index = async () => {
    const stop = { v: false };
    setRun({ i: 0, n: todo.length, stop });
    let ok = 0, fail = 0;
    for (const [i, s] of todo.entries()) {
      if (stop.v) break;
      const parts = [];
      for (const f of pdfs(s)) {
        setRun(r => r && { ...r, i: i + 1, name: s.code || s.title, page: "" });
        try {
          const { pdfPages } = await import("../../core/PdfView.jsx");
          parts.push(`=== ${f.path.split(/[\\/]/).pop()} ===\n` + joinPages((await pdfPages(f.path, (p, n) => setRun(r => r && { ...r, page: `${p}/${n}` }), Infinity)).map(x => x.text)));
        } catch (e) {
          fail++;
          console.warn("index", f.path, e);
        }
      }
      // an empty text (scanned PDF without a text layer) is stored too, so it is not tried again every time
      await api.writeFile("standards", s.id, "txt", parts.join("\n\n"));
      await api.save("standards", { id: s.id, ft: { at: Date.now(), sig: sigOf(s), chars: parts.join("").length } });
      ok++;
    }
    setRun(null);
    actions.toast("✓ " + t("lbFtDone", { n: ok }) + (fail ? " · ⚠ " + t("lbFtFail", { n: fail }) : ""));
  };
  if (!list.length) return null;
  return (
    <div className="lib-ft">
      <span className="muted">🔤 {t("lbFtState", { a: list.length - todo.length, b: list.length })}</span>
      {run ? (
        <>
          <span className="lib-ft-run">{t("lbFtRun", { i: run.i, n: run.n })} · {run.name} {run.page && `(${run.page})`}</span>
          <button className="ghost sm" onClick={() => (run.stop.v = true)}>{t("cancel")}</button>
        </>
      ) : todo.length > 0 && <button className="sm" title={t("lbFtHint")} onClick={index}>🔤 {t("lbFtIndex", { n: todo.length })}</button>}
    </div>
  );
}

/** hits in the text of the PDFs (q ≥ 3 characters) */
export function FullTextHits({ data, q, onOpen }) {
  const [hits, setHits] = useState(null);
  const needle = q.trim();
  useEffect(() => {
    if (needle.length < 3) return setHits(null);
    let live = true;
    const tm = setTimeout(() => api.searchFiles("standards", "txt", needle).then(r => live && setHits(r || [])).catch(() => live && setHits([])), 250);
    return () => { live = false; clearTimeout(tm); };
  }, [needle]);
  if (!hits) return null;
  const byId = Object.fromEntries((data.standards || []).map(s => [s.id, s]));
  const list = hits.filter(h => byId[h.id]);
  const mark = txt => {
    const i = txt.toLowerCase().indexOf(needle.toLowerCase().split(/\s+/)[0]);
    if (i < 0) return txt;
    const n = needle.split(/\s+/)[0].length;
    return <>{txt.slice(0, i)}<mark>{txt.slice(i, i + n)}</mark>{txt.slice(i + n)}</>;
  };
  return (
    <div className="lib-fth">
      <div className="lib-fth-h">🔤 {t("lbFtHits", { n: list.length })}</div>
      {list.slice(0, 50).map(h => (
        <button key={h.id} className="lib-fth-row" onClick={() => onOpen(h.id)}>
          <b>{byId[h.id].code || "—"}</b> <span>{byId[h.id].title}</span>
          <small>…{mark(String(h.snippet || "").replace(/\s+/g, " "))}…</small>
        </button>
      ))}
    </div>
  );
}
