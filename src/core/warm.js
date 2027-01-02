// Warm-up of pages that load their code on demand (lazy chunks). Right after the start, when the window is quiet,
// the code of the pages people open most is loaded one chunk at a time – the first click on Notes / Documents /
// Scripts then does not wait for it (first open of Scripts: ~210 → ~90 ms, Notes: ~650 → ~550 ms at 4× slower CPU). Nothing is rendered and
// no data is read; a switched-off module is skipped; a hidden window (tray) waits until it is shown.
import { registry } from "./registry.js";

// only the pages whose first open was measurably slower because of loading their code (the others spend their time rendering)
const JOBS = [
  ["notes", () => import("../modules/notes/Notes.jsx")],
  ["media", () => import("../modules/media/RichText.jsx")],
  ["scripts", () => import("../modules/scripts/Scripts.jsx")],
];
const idle = cb => (window.requestIdleCallback ? requestIdleCallback(cb, { timeout: 4000 }) : setTimeout(cb, 300));

/** start the warm-up after `delay` ms; returns a function that stops it */
export function warmPages(delay = 2500) {
  let stop = false;
  const on = new Set(registry.modules.map(m => m.id));
  const todo = JOBS.filter(([id]) => on.has(id)).map(([, f]) => f);
  const next = () => {
    if (stop || !todo.length) return;
    if (document.hidden) { setTimeout(next, 5000); return; }
    idle(async () => {
      if (stop) return;
      try { await todo.shift()(); } catch { /* a chunk that cannot be loaded now is loaded on the click, as before */ }
      setTimeout(next, 150);
    });
  };
  const tm = setTimeout(next, delay);
  return () => { stop = true; clearTimeout(tm); };
}
