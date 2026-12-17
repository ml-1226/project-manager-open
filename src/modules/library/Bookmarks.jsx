// PDF of a standard in the app (opens at a page) + bookmarks: "IEC 60909 p. 32 – Z0 equation" saved once, opened
// from the library, the standard, a project or anything linked to it.
import React, { Suspense, lazy, useEffect } from "react";
import { t } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { askText, ask } from "../../core/dialog.jsx";

const PdfView = lazy(() => import("../../core/PdfView.jsx"));

export function PdfAt({ path, page = 1, title, stdId, data, actions, close }) {
  useEffect(() => { const k = e => e.key === "Escape" && close(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [close]);
  const std = stdId || (data.standards || []).find(s => (s.files || []).some(f => f.path === path))?.id || "";
  const mark = async (pg, real) => {
    const label = await askText(t("bmLabelQ", { p: pg }), "");
    if (label == null) return;
    await api.save("bookmarks", { path: real || path, page: pg, label: label.trim() || t("bmPage", { p: pg }), stdId: std });
    await actions.refresh();
    actions.toast("🔖 " + t("bmSaved"));
  };
  return (
    <div className="overlay pdf-overlay" onMouseDown={close}>
      <div className="modal pdf-modal" onMouseDown={e => e.stopPropagation()}>
        <div className="inline"><b>📖 {title || path.split(/[\\/]/).pop()}</b><span className="sp" /><button className="ghost" onClick={close}>✕</button></div>
        <Suspense fallback={null}><PdfView path={path} page={page} height="calc(88vh - 70px)" onBookmark={mark} /></Suspense>
      </div>
    </div>
  );
}

export const openBookmark = (b, actions) => actions.open("pdfAt", { path: b.path, page: b.page, title: b.label, stdId: b.stdId });

export function BookmarkList({ data, actions, stdId, compact }) {
  const list = (data.bookmarks || []).filter(b => !stdId || b.stdId === stdId).sort((a, b) => (a.stdId || "").localeCompare(b.stdId || "") || a.page - b.page);
  if (!list.length) return stdId ? null : <p className="muted">{t("bmEmpty")}</p>;
  const std = id => (data.standards || []).find(s => s.id === id);
  return (
    <div className={"bm-list" + (compact ? " compact" : "")}>
      {list.map(b => (
        <div key={b.id} className="bm-row" onClick={() => openBookmark(b, actions)}>
          <span>🔖</span>
          <span className="bm-tx"><b>{b.label}</b><small>{!stdId && std(b.stdId) ? (std(b.stdId).code || std(b.stdId).title) + " · " : ""}{t("bmPage", { p: b.page })}</small></span>
          <button className="ghost sm danger" title={t("delete")} onClick={async e => { e.stopPropagation(); if (await ask(t("deleteConfirm") + " „" + b.label + "“")) await api.remove("bookmarks", b.id); }}>✕</button>
        </div>
      ))}
    </div>
  );
}
