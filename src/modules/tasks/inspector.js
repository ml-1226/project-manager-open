// State of the docked task panel (the task opened on the right of the page) – outside React so cards, the panel and
// the editTask action share it. The panel only shows while the window is wide enough; otherwise the modal is used.
import { useSyncExternalStore } from "react";

let sel = "";
const subs = new Set();
let order = []; // ids in the order the board shows them (‹ › in the panel)

export const inspected = () => sel;
export const openInspector = id => { if (id !== sel) { sel = id || ""; subs.forEach(f => f()); } };
export const closeInspector = () => openInspector("");
export const useInspected = () => useSyncExternalStore(f => (subs.add(f), () => subs.delete(f)), () => sel);
export const setInspectorOrder = ids => { order = ids; };
export const neighbour = (id, step) => {
  const i = order.indexOf(id);
  return i < 0 ? "" : order[i + step] || "";
};

/** the user's choice (Tasks header): "side" panel or "window" */
export const panelPref = () => {
  try { return JSON.parse(localStorage.getItem("pm-pref-task-panel")) || "side"; } catch { return "side"; }
};
/** panel only when the window is wide enough for sidebar + board + panel */
export const panelFits = () => typeof innerWidth === "number" && innerWidth >= 1240;
export const panelOn = () => panelPref() === "side" && panelFits();
