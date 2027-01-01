// Custom title bar (window without the Windows frame): drag area, page breadcrumb, search, window buttons.
import React, { useEffect, useState } from "react";
import { t } from "./i18n.js";
import { Icon } from "./ui.jsx";
import { DENSITY_ICON } from "./density.js";

let win = null;
const getWin = async () => (win ||= (await import("@tauri-apps/api/window")).getCurrentWindow());

export default function TitleBar({ crumb, onSearch, onBack, right, density, onDensity }) {
  const [max, setMax] = useState(false);
  useEffect(() => {
    let off = null, tm = null;
    getWin().then(async w => {
      setMax(await w.isMaximized());
      // only once the size settles – asking on every step of a resize / maximize animation slows it down
      off = await w.onResized(() => { clearTimeout(tm); tm = setTimeout(async () => setMax(await w.isMaximized()), 150); });
    });
    return () => { clearTimeout(tm); off?.(); };
  }, []);
  const act = f => getWin().then(f);
  return (
    <header className="titlebar" data-tauri-drag-region onDoubleClick={e => e.target.hasAttribute("data-tauri-drag-region") && act(w => w.toggleMaximize())}>
      <div className="tb-left" data-tauri-drag-region>
        <button className="tb-back" title={t("back")} disabled={!onBack} onClick={onBack || undefined}>‹ <span>{t("back")}</span></button>
        <img src="./cat.svg" alt="" draggable={false} />
        <b data-tauri-drag-region>Project Manager</b>
        {crumb && <span className="tb-crumb" data-tauri-drag-region>/ {crumb}</span>}
      </div>
      <button className="tb-search" onClick={onSearch}><Icon name="search" size={14} /><span>{t("search")}</span><kbd>Ctrl K</kbd></button>
      <div className="tb-right" data-tauri-drag-region>
        {right}
        {onDensity && <button className="wbtn tb-dens" title={t("densTitle") + ": " + t("dens_" + density) + "  (Ctrl+Shift+D)"} aria-label={t("densTitle")} onClick={onDensity}><Icon name={DENSITY_ICON[density]} size={15} /></button>}
        <button className="wbtn" title={t("winMin")} onClick={() => act(w => w.minimize())}>
          <svg width="10" height="10" viewBox="0 0 10 10"><path d="M0 5h10" stroke="currentColor" /></svg>
        </button>
        <button className="wbtn" title={max ? t("winRestore") : t("winMax")} onClick={() => act(w => w.toggleMaximize())}>
          {max ? <svg width="10" height="10" viewBox="0 0 10 10"><path d="M2.5 2.5V.5h7v7h-2M.5 2.5h7v7h-7z" fill="none" stroke="currentColor" /></svg>
            : <svg width="10" height="10" viewBox="0 0 10 10"><rect x=".5" y=".5" width="9" height="9" fill="none" stroke="currentColor" /></svg>}
        </button>
        <button className="wbtn close" title={t("close")} onClick={() => act(w => w.close())}>
          <svg width="10" height="10" viewBox="0 0 10 10"><path d="M0 0l10 10M10 0L0 10" stroke="currentColor" /></svg>
        </button>
      </div>
    </header>
  );
}
