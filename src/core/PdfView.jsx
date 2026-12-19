// PDF viewer building block (pdf.js by Mozilla, Apache-2.0): pages, zoom, fit, rotate, search with highlights,
// text selection, internal links; open in Windows / show in Files. Loaded on demand (lazy) – pdf.js is large.
// <PdfView path="%OneDriveCommercial%\…\IEC60228.pdf" height={640} />  (%VAR% are expanded by the backend)
import React, { useEffect, useRef, useState } from "react";
import "pdfjs-dist/web/pdf_viewer.css";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { t } from "./i18n.js";

let libP = null;
const loadLib = () => (libP ||= (async () => {
  const lib = await import("pdfjs-dist");
  lib.GlobalWorkerOptions.workerSrc = workerUrl;
  globalThis.pdfjsLib = lib; // the viewer components expect it
  const v = await import("pdfjs-dist/web/pdf_viewer.mjs");
  return { lib, v };
})());

/** text of every page: [{ n, text }]; onPage(i, n) reports progress; max = the first pages only (large documents) */
export async function pdfPages(path, onPage, max = 120) {
  const [{ lib }, r] = await Promise.all([loadLib(), window.pm.call("fs_read_b64", { path })]);
  const bytes = new Uint8Array(await (await fetch("data:application/pdf;base64," + r.b64)).arrayBuffer());
  const task = lib.getDocument({ data: bytes });
  try {
    const doc = await task.promise;
    const out = [], n = Math.min(doc.numPages, max);
    for (let i = 1; i <= n; i++) {
      const pg = await doc.getPage(i);
      const tc = await pg.getTextContent();
      out.push({ n: i, text: tc.items.map(x => x.str + (x.hasEOL ? "\n" : " ")).join("").replace(/[ \t]+/g, " ") });
      pg.cleanup();
      onPage?.(i, doc.numPages);
    }
    return out;
  } finally {
    task.destroy();
  }
}

/** plain text of a PDF (for full-text indexes); onPage(i, n) reports progress; maxPages = only the first pages (a quick look for the AI sorting) */
export async function pdfText(path, onPage, maxPages = Infinity) {
  return (await pdfPages(path, onPage, maxPages)).map(p => p.text).join("\n");
}

/** bare pages of a PDF that exists only in memory (live preview of an export) */
export function PdfPages({ bytes }) {
  const box = useRef(null);
  useEffect(() => {
    if (!bytes) return;
    let dead = false, task = null;
    (async () => {
      const { lib } = await loadLib();
      task = lib.getDocument({ data: bytes.slice() }); // pdf.js takes the buffer over
      const doc = await task.promise;
      const pages = [];
      const width = Math.max(200, box.current.clientWidth - 2);
      for (let i = 1; i <= doc.numPages && !dead; i++) {
        const page = await doc.getPage(i);
        const scale = width / page.getViewport({ scale: 1 }).width;
        const view = page.getViewport({ scale: scale * (window.devicePixelRatio || 1) });
        const canvas = document.createElement("canvas");
        canvas.width = view.width;
        canvas.height = view.height;
        await page.render({ canvas, viewport: view }).promise;
        pages.push(canvas);
      }
      if (!dead) box.current.replaceChildren(...pages); // swap at once: no flicker while typing
    })().catch(() => {});
    return () => { dead = true; try { task?.destroy?.(); } catch { /* already gone */ } };
  }, [bytes]);
  return <div className="pdf-pages" ref={box} />;
}

const ZOOMS = [["page-width", "pdfFitWidth"], ["page-fit", "pdfFitPage"], ["0.5", "50 %"], ["0.75", "75 %"], ["1", "100 %"], ["1.25", "125 %"], ["1.5", "150 %"], ["2", "200 %"], ["3", "300 %"]];

// alt = further places to look for the same document (first one that exists wins)
// page = open at this page; onBookmark(page) shows 🔖 (save the current page)
export default function PdfView({ path, alt = [], height = 640, page: startPage = 1, onBookmark }) {
  const box = useRef(null);
  const ctl = useRef({});
  const [st, setSt] = useState({ loading: true });
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [zoom, setZoom] = useState("page-width");
  const [q, setQ] = useState("");
  const [hits, setHits] = useState(null);
  const [real, setReal] = useState("");

  useEffect(() => {
    let dead = false, task = null; // pdf.js 6: the loading task owns the document (task.destroy() frees it)
    setSt({ loading: true });
    (async () => {
      try {
        const read = async () => {
          let last;
          for (const p of [path, ...alt]) { try { return await window.pm.call("fs_read_b64", { path: p }); } catch (e) { last = e; } }
          throw last;
        };
        const [{ lib, v }, r] = await Promise.all([loadLib(), read()]);
        if (dead) return;
        setReal(r.path);
        const bytes = new Uint8Array(await (await fetch("data:application/pdf;base64," + r.b64)).arrayBuffer());
        const eventBus = new v.EventBus();
        const linkService = new v.PDFLinkService({ eventBus });
        const findController = new v.PDFFindController({ eventBus, linkService });
        const viewer = new v.PDFViewer({ container: box.current, viewer: box.current.firstElementChild, eventBus, linkService, findController, removePageBorders: false });
        linkService.setViewer(viewer);
        eventBus.on("pagesinit", () => { viewer.currentScaleValue = "page-width"; if (startPage > 1) viewer.currentPageNumber = Math.min(startPage, viewer.pagesCount); });
        eventBus.on("pagechanging", e => setPage(e.pageNumber));
        eventBus.on("scalechanging", e => setZoom(e.presetValue || String(Math.round(e.scale * 100) / 100)));
        eventBus.on("updatefindmatchescount", e => setHits(e.matchesCount));
        // state 3 = still searching (count not final yet) – keep the last real count
        eventBus.on("updatefindcontrolstate", e => e.state !== 3 && e.matchesCount && setHits(h => (e.matchesCount.total || !h ? e.matchesCount : h)));
        task = lib.getDocument({ data: bytes });
        const doc = await task.promise;
        if (dead) return;
        viewer.setDocument(doc);
        linkService.setDocument(doc, null);
        setPages(doc.numPages);
        ctl.current = { viewer, eventBus };
        setSt({});
      } catch (e) {
        if (!dead) setSt({ error: String(e?.message || e) });
      }
    })();
    return () => { dead = true; ctl.current = {}; try { task?.destroy?.(); } catch { /* already gone */ } };
  }, [path]);

  const { viewer, eventBus } = ctl.current;
  const go = n => viewer && (viewer.currentPageNumber = Math.max(1, Math.min(pages, n)));
  const setScale = z => { if (!viewer) return; viewer.currentScaleValue = z; setZoom(z); };
  const step = d => viewer && (viewer.currentScale = Math.max(0.25, Math.min(5, Math.round((viewer.currentScale + d) * 100) / 100)));
  const find = (again, back) => eventBus?.dispatch("find", { source: null, type: again ? "again" : "", query: q, caseSensitive: false, entireWord: false, highlightAll: true, findPrevious: !!back, matchDiacritics: false });
  useEffect(() => { if (!q) setHits(null); const tm = setTimeout(() => q && find(false), 250); return () => clearTimeout(tm); }, [q]); // eslint-disable-line

  return (
    <div className="pdfv" style={{ height }}>
      <div className="pdfv-bar">
        <button className="ghost sm" disabled={page <= 1} title={t("pdfPrev")} onClick={() => go(page - 1)}>‹</button>
        <input className="pdfv-page" value={page} onChange={e => go(Number(e.target.value) || 1)} /> <span className="muted">/ {pages || "…"}</span>
        <button className="ghost sm" disabled={page >= pages} title={t("pdfNext")} onClick={() => go(page + 1)}>›</button>
        <i className="pdfv-sep" />
        <button className="ghost sm" title={t("pdfZoomOut")} onClick={() => step(-0.1)}>−</button>
        <select className="sm" value={ZOOMS.some(z => z[0] === zoom) ? zoom : ""} onChange={e => setScale(e.target.value)}>
          {!ZOOMS.some(z => z[0] === zoom) && <option value="">{Math.round(Number(zoom) * 100) || "…"} %</option>}
          {ZOOMS.map(([v, l]) => <option key={v} value={v}>{l.startsWith("pdf") ? t(l) : l}</option>)}
        </select>
        <button className="ghost sm" title={t("pdfZoomIn")} onClick={() => step(0.1)}>+</button>
        <button className="ghost sm" title={t("pdfRotate")} onClick={() => viewer && (viewer.pagesRotation = (viewer.pagesRotation + 90) % 360)}>⟳</button>
        <i className="pdfv-sep" />
        <input className="pdfv-find" value={q} placeholder={t("pdfFind")} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === "Enter" && find(true, e.shiftKey)} />
        {hits && q && <small className="muted">{hits.total ? `${hits.current}/${hits.total}` : t("pdfNoHits")}</small>}
        <button className="ghost sm" disabled={!q} title={t("pdfFindPrev")} onClick={() => find(true, true)}>↑</button>
        <button className="ghost sm" disabled={!q} title={t("pdfFindNext")} onClick={() => find(true, false)}>↓</button>
        <span className="sp" />
        {onBookmark && real && <button className="ghost sm" title={t("bmAdd")} onClick={() => onBookmark(page, real)}>🔖</button>}
        {real && <button className="ghost sm" title={t("pdfOpenWin")} onClick={() => window.pm.openPath(real)}>↗</button>}
        {real && <button className="ghost sm" title={t("pdfReveal")} onClick={() => window.pm.call("reveal_path", { p: real })}>📂</button>}
      </div>
      <div className="pdfv-wrap">
        {st.loading && <div className="pdfv-msg muted">{t("pdfLoading")}</div>}
        {st.error && <div className="pdfv-msg"><p className="warn-note">⚠ {t("pdfError")}</p><small className="muted">{st.error}</small></div>}
        <div ref={box} className="pdfv-scroll"><div className="pdfViewer" /></div>
      </div>
    </div>
  );
}
