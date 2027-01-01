// Files dragged from Windows into the app (desktop): the webview reports the paths + the drop point; the element under
// it with data-drop receives a "pm-drop" event ({ detail: { paths } }). useFileDrop(fn) wires a page to it.
// A project anywhere in the app (card, sidebar entry, tab) carries data-drop data-drop-project="<id>": dropping on it calls
// onProject(paths, projectId); a drop on nothing at all calls onProject(paths, "") – the module decides (ask which project).
import { useEffect, useRef } from "react";
import { t } from "./i18n.js";

const at = p => { const r = window.devicePixelRatio || 1; return document.elementFromPoint(p.x / r, p.y / r)?.closest("[data-drop]"); };
let over = null;
const mark = el => { if (over === el) return; over?.classList.remove("drop-on"); over = el; el?.classList.add("drop-on"); };

/** installed once by the shell; returns a cleanup */
export function installDrop(toast, onProject) {
  const pm = window.pm;
  // dispatch on the element (also testable in the browser: el.dispatchEvent(new CustomEvent("pm-drop", { detail: { paths } })))
  const viaEvent = e => {
    const el = e.target?.closest?.("[data-drop-project]");
    if (el && onProject) { e.stopPropagation(); onProject(e.detail.paths, el.dataset.dropProject); }
  };
  document.addEventListener("pm-drop", viaEvent, true);
  const off = () => document.removeEventListener("pm-drop", viaEvent, true);
  if (!pm.native) return off;
  const offs = [
    off,
    pm.on("tauri://drag-over", e => e?.position && mark(at(e.position))),
    pm.on("tauri://drag-leave", () => mark(null)),
    pm.on("tauri://drag-drop", e => {
      mark(null);
      const paths = e?.paths || [];
      if (!paths.length) return;
      const el = e.position && at(e.position);
      if (el) el.dispatchEvent(new CustomEvent("pm-drop", { detail: { paths } }));
      else if (onProject) onProject(paths, "");
      else toast("📎 " + t("dropWhere"));
    }),
  ];
  return () => offs.forEach(f => f && f());
}

/** ref for the element that accepts dropped files: <div ref={useFileDrop(paths => …)} data-drop> */
export function useFileDrop(fn) {
  const ref = useRef(null);
  const cb = useRef(fn);
  cb.current = fn;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const h = e => cb.current(e.detail.paths);
    el.addEventListener("pm-drop", h);
    return () => el.removeEventListener("pm-drop", h);
  }, []);
  return ref;
}
