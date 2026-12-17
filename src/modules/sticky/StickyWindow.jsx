// Separate small window with the sticky notes (opened from the cat widget or the tray), frameless, always on top by default
import React, { useCallback, useEffect, useState } from "react";
import { t, setLang } from "../../core/i18n.js";
import "../../core/registry.js"; // registers module strings
import { StickyBoard } from "./Sticky.jsx";

export default function StickyWindow() {
  const [data, setData] = useState(null);
  const [onTop, setOnTop] = useState(true);
  const refresh = useCallback(async () => {
    const d = await window.pm.getData(["projects", "stickies", "media"], ["media-favs", "media-recent"]);
    setLang(d.settings.lang || "sk");
    const dark = d.settings.theme === "dark" || (d.settings.theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.documentElement.dataset.anim = d.settings.anim === false ? "off" : "on";
    document.documentElement.style.setProperty("--accent", d.settings.accent || "#6366f1");
    setData(d);
  }, []);
  useEffect(() => {
    refresh();
    return window.pm.on("data-changed", p => (!p?.from || p.from !== window.pm.label) && refresh());
  }, [refresh]);
  useEffect(() => {
    if (data) requestAnimationFrame(() => window.pm.call?.("window_ready").catch(() => {}));
  }, [!!data]); // eslint-disable-line
  if (!data) return <div className="sticky-window" />;
  const ctl = a => window.pm.call("window_ctl", { action: a });
  return (
    <div className="sticky-window">
      <div className="sw-bar" data-tauri-drag-region>
        <b data-tauri-drag-region>{t("stTitle")}</b>
        <span className="sp" data-tauri-drag-region />
        <button className={"sw-btn" + (onTop ? " on" : "")} title={t("stOnTop")} onClick={() => { setOnTop(!onTop); ctl(onTop ? "top-off" : "top-on"); }}>📌</button>
        <button className="sw-btn" title="—" onClick={() => ctl("min")}>–</button>
        <button className="sw-btn x" title="✕" onClick={() => ctl("close")}>✕</button>
      </div>
      <StickyBoard data={data} actions={{ refresh }} initialProject="*" />
    </div>
  );
}
