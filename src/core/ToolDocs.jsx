// "Sources" panel for a tool (building block): the standards / PDFs a calculation is based on, collapsed by
// default; opened it shows the chosen PDF in the built-in viewer. The list is stored per tool in
// settings.toolDocs[id] (paths may use %VAR%, e.g. %OneDriveCommercial%, so they work on colleagues' PCs too).
// <ToolDocs id="cable" defaults={[{ path: "%OneDriveCommercial%\\…\\IEC60228_ENG.pdf", name: "IEC 60228" }]} data actions />
import React, { Suspense, lazy } from "react";
import { t } from "./i18n.js";
import { usePref } from "./ui.jsx";

const PdfView = lazy(() => import("./PdfView.jsx"));
const baseName = p => String(p).split(/[\\/]/).pop().replace(/\.pdf$/i, "");

export default function ToolDocs({ id, defaults = [], data, actions, height = 680 }) {
  const [open, setOpen] = usePref("tooldocs-open-" + id, false);
  const [cur, setCur] = usePref("tooldocs-cur-" + id, 0);
  const all = data.settings?.toolDocs || {};
  const docs = all[id] ?? defaults;
  const save = async list => { await window.pm.saveSettings({ toolDocs: { ...all, [id]: list } }); actions.refresh(); };
  const add = async () => {
    const p = await window.pm.pickFile("");
    if (!p) return;
    if (!/\.pdf$/i.test(p)) return actions.toast("⚠ " + t("tdOnlyPdf"));
    await save([...docs, { path: p, name: baseName(p) }]);
    setCur(docs.length);
  };
  const remove = i => { save(docs.filter((_, k) => k !== i)); setCur(0); };
  const i = Math.min(cur, Math.max(0, docs.length - 1));
  return (
    <section className={"panel tdocs" + (open ? " open" : "")}>
      <h2 className="tdocs-h" role="button" tabIndex={0} onClick={() => setOpen(!open)} onKeyDown={e => e.key === "Enter" && setOpen(!open)}>
        <span className="tdocs-arrow">{open ? "▾" : "▸"}</span> 📕 {t("tdTitle")}
        <small className="muted">{docs.map(d => d.name || baseName(d.path)).join(" · ") || t("tdNone")}</small>
      </h2>
      {open && <>
        <div className="tdocs-tabs">
          {docs.map((d, k) => (
            <span key={d.path + k} className={"tdocs-tab" + (k === i ? " on" : "")} title={d.path}>
              <button className="ghost sm" onClick={() => setCur(k)}>📄 {d.name || baseName(d.path)}</button>
              <button className="ghost sm tdocs-x" title={t("tdRemove")} onClick={() => remove(k)}>✕</button>
            </span>
          ))}
          <button className="ghost sm" onClick={add}>＋ {t("tdAdd")}</button>
          {all[id] && defaults.length > 0 && <button className="ghost sm" title={t("tdResetHint")} onClick={() => save(undefined)}>↺</button>}
        </div>
        {docs[i] ? <Suspense fallback={<div className="pdfv-msg muted">{t("pdfLoading")}</div>}><PdfView key={docs[i].path} path={docs[i].path} alt={docs[i].alt || []} height={height} /></Suspense>
          : <p className="muted">{t("tdNoneHint")}</p>}
      </>}
    </section>
  );
}
