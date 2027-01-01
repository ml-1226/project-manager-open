// A module's tool in its own small window ("#tool=<name>", opened by the `tool_window` command): frameless, on top of
// other programs. The module declares it in `windows: { name: { title, view } }`; the view gets { data, actions }.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { t, setLang } from "./i18n.js";
import { registry } from "./registry.js";
import { setOnWrite } from "./api.js";
import { applyDensity } from "./density.js";

export default function ToolWindow({ name }) {
  const tool = registry.windows[name];
  const [data, setData] = useState(null);
  const [onTop, setOnTop] = useState(true);
  const [toast, setToast] = useState("");
  const timer = useRef(null);
  const refresh = useCallback(async () => {
    const d = await window.pm.getData(registry.collections, registry.docs);
    setLang(d.settings.lang || "sk");
    const dark = d.settings.theme === "dark" || (d.settings.theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
    const root = document.documentElement;
    root.dataset.theme = dark ? "dark" : "light";
    root.dataset.anim = d.settings.anim === false ? "off" : "on";
    applyDensity(root, d.settings.density);
    root.style.setProperty("--accent", d.settings.accent || "#6366f1");
    setData(d);
  }, []);
  useEffect(() => {
    refresh();
    setOnWrite(refresh);
    return window.pm.on("data-changed", p => (!p?.from || p.from !== window.pm.label) && refresh());
  }, [refresh]);
  useEffect(() => {
    if (data) requestAnimationFrame(() => window.pm.call?.("window_ready").catch(() => {}));
  }, [!!data]); // eslint-disable-line
  if (!data) return <div className="sticky-window" />;
  const actions = {
    refresh, data: () => data, route: () => ({}), go: () => {},
    toast: msg => { setToast(msg); clearTimeout(timer.current); timer.current = setTimeout(() => setToast(""), 2200); },
  };
  const ctl = a => window.pm.call("window_ctl", { action: a });
  const View = tool?.view;
  return (
    <div className="sticky-window">
      <div className="sw-bar" data-tauri-drag-region>
        <b data-tauri-drag-region>{tool ? t(tool.title) : name}</b>
        <span className="sp" data-tauri-drag-region />
        <button className={"sw-btn" + (onTop ? " on" : "")} title={t("stOnTop")} onClick={() => { setOnTop(!onTop); ctl(onTop ? "top-off" : "top-on"); }}>📌</button>
        <button className="sw-btn" title={t("winMin")} onClick={() => ctl("min")}>–</button>
        <button className="sw-btn x" title={t("close")} onClick={() => ctl("close")}>✕</button>
      </div>
      {View && <View data={data} actions={actions} />}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
