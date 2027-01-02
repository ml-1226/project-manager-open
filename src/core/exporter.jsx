// The export window of the whole app: a live preview of the sheets as Excel or as PDF, then save.
//   const path = await exportSheets("name", { sheets: [...] });   → saved path, "" when cancelled
// opts.format: "pdf" | "xlsx" – which preview opens first (default: the last one used); opts.title: text of the PDF footer
// (default: the file name). 🖨 Print makes the PDF and opens it in the system PDF viewer (its print dialog).
// opts.xlsx: () => path – an own, richer Excel writer; the spec is then only the preview and the PDF.
// <ExportHost /> is mounted once by the app shell; windows without it save the Excel file directly.
import React, { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import { t, loc } from "./i18n.js";
import { Loading, usePref } from "./ui.jsx";
import SheetView from "./SheetView.jsx";
import { toPdf } from "./pdfexport.js";
import { toB64 } from "./util.js";

const PdfPages = React.lazy(() => import("./PdfView.jsx").then(m => ({ default: m.PdfPages })));

let cur = null, hosts = 0, nr = 0;
const subs = new Set();
const emit = () => subs.forEach(f => f());

export function exportSheets(name, spec, opts = {}) {
  if (!hosts) return opts.xlsx ? opts.xlsx() : window.pm.call("xlsx_save", { name, spec });
  return new Promise(res => {
    cur?.done("");
    cur = { id: ++nr, name, spec, opts, done: path => { cur = null; emit(); res(path); } };
    emit();
  });
}

export function ExportHost({ settings, toast }) {
  const x = useSyncExternalStore(f => (subs.add(f), () => subs.delete(f)), () => cur);
  useEffect(() => { hosts++; return () => { hosts--; }; }, []);
  return x ? <ExportWindow key={x.id} x={x} settings={settings} toast={toast} /> : null;
}

function ExportWindow({ x, settings, toast }) {
  const [saved, setSaved] = usePref("export-format", "xlsx");
  const [forced, setForced] = useState(x.opts.format || "");
  const format = forced || saved;
  const setFormat = f => { setForced(f); setSaved(f); };
  const footer = `${x.opts.title || x.name} · ${new Date().toLocaleDateString(loc())}`;
  const [tab, setTab] = useState(0);
  const [pdf, setPdf] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const sheets = x.spec.sheets || [];
  const sheet = sheets[tab] || sheets[0];
  useEffect(() => {
    if (format !== "pdf" || pdf) return;
    let gone = false;
    toPdf(sheets, settings, { footer }).then(b => !gone && setPdf(b)).catch(e => !gone && setErr(String(e?.message || e)));
    return () => { gone = true; };
  }, [format]); // eslint-disable-line
  // Escape closes even when the focus left the window (e.g. the Save button got disabled)
  useEffect(() => {
    const esc = e => e.key === "Escape" && x.done("");
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, []); // eslint-disable-line
  const save = async () => {
    setBusy(true);
    try {
      const path = format === "pdf" ? await window.pm.call("save_b64", { name: x.name, ext: "pdf", b64: toB64(pdf) })
        : x.opts.xlsx ? await x.opts.xlsx() : await window.pm.call("xlsx_save", { name: x.name, spec: x.spec });
      if (path) return x.done(path); // the save dialog was cancelled → the preview stays
    } catch (e) { toast("⚠ " + e); }
    setBusy(false);
  };
  // print = the PDF in the system viewer (opened from the scratch folder); the print dialog is one Ctrl+P away
  const print = async () => {
    setBusy(true);
    try {
      const bytes = pdf || await toPdf(sheets, settings, { footer });
      setPdf(bytes);
      await window.pm.call("print_pdf", { name: x.name, b64: toB64(bytes) });
      toast("🖨 " + t("expPrinted"));
    } catch (e) { toast("⚠ " + t("expPdfErr", { e: String(e?.message || e) })); }
    setBusy(false);
  };
  return (
    <div className="overlay exp-overlay" onMouseDown={() => x.done("")}>
      <div className="modal exp-modal" role="dialog" onMouseDown={e => e.stopPropagation()}>
        <div className="exp-head">
          <b title={x.name}>{x.name}</b>
          <div className="seg">
            <button className={format === "xlsx" ? "on" : ""} onClick={() => setFormat("xlsx")}>Excel</button>
            <button className={format === "pdf" ? "on" : ""} onClick={() => setFormat("pdf")}>PDF</button>
          </div>
          {format === "xlsx" && sheets.length > 1 && (
            <div className="seg exp-tabs">{sheets.map((s, i) => <button key={i} className={s === sheet ? "on" : ""} onClick={() => setTab(i)}>{s.name}</button>)}</div>
          )}
          <span className="sp" />
          <button onClick={() => x.done("")}>{t("cancel")}</button>
          <button disabled={busy} title={t("expPrintHint")} onClick={print}>🖨 {t("expPrint")}</button>
          <button className="primary" autoFocus disabled={busy || (format === "pdf" && !pdf)} onClick={save}>⬇ {t("expSave", { f: format === "pdf" ? "PDF" : "Excel" })}</button>
        </div>
        {sheets.some(s => s.charts?.length) && <small className="muted">{t("expCharts")}</small>}
        <div className="exp-view">
          {format === "xlsx" ? <SheetView sheet={sheet} settings={settings} />
            : err ? <p className="muted">⚠ {t("expPdfErr", { e: err })}</p>
            : <Suspense fallback={<Loading />}>{pdf ? <PdfPages bytes={pdf} /> : <Loading />}</Suspense>}
        </div>
      </div>
    </div>
  );
}
