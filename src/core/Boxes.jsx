// Boxes: the panels of a page (Today, project overview, Settings, tools) as a List (one column, default) or
// a Grid (masonry columns). Unlocked, every box gets a handle: drag to change the order, in Grid choose its
// width (1–3 columns). Locked by default. Remembered per page id.
// <BoxesBar id="today" />  … toolbar for the page head
// <Boxes id="today" min={330} defaults={{ calendar: 2 }}>{children with keys}</Boxes>
// tiles: (Today) editing also lets you hide a box (✕ – bring it back with "+ Add tile" in the bar) and cap its
// height (↕ auto / S / M / L, the content scrolls); together with order + width this is the tile dashboard.
import React, { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { t } from "./i18n.js";
import { scaleGap } from "./density.js";

const DEF = { mode: "list", locked: true, order: [], spans: {}, folded: {}, hidden: {}, heights: {} };
// pages that start as a grid (a dashboard) until the user chooses otherwise
const START_GRID = new Set(["today"]);
export const HEIGHTS = ["", "s", "m", "l"];
const cache = {};
const subs = new Set();
const read = id => {
  if (!cache[id]) {
    try { cache[id] = { ...DEF, ...(START_GRID.has(id) ? { mode: "grid" } : {}), ...(JSON.parse(localStorage.getItem("pm-boxes-" + id) || "null") || {}) }; } catch { cache[id] = { ...DEF }; }
  }
  return cache[id];
};
const write = (id, o) => {
  cache[id] = { ...read(id), ...o };
  try { localStorage.setItem("pm-boxes-" + id, JSON.stringify(cache[id])); } catch { /* ignore */ }
  subs.forEach(f => f());
};
// the user has changed something on this page (order, width, hidden tile, height) – a layout he arranged is never touched by new defaults
export const isArranged = s => s.order.length > 0 || Object.keys(s.spans || {}).length > 0 || Object.keys(s.hidden || {}).length > 0 || Object.keys(s.heights || {}).length > 0;
export const useBoxes = id => useSyncExternalStore(f => (subs.add(f), () => subs.delete(f)), () => read(id));
// max. columns in Grid: per page (s.maxCols), otherwise the default from Settings → Appearance; 0 = as many as fit
const DEFAULT_ID = "__default";
export const setDefaultMaxCols = n => write(DEFAULT_ID, { maxCols: n });
export const useDefaultMaxCols = () => useBoxes(DEFAULT_ID).maxCols || 0;
const maxColsOf = s => (s.maxCols != null ? s.maxCols : read(DEFAULT_ID).maxCols || 0);
const keyOf = el => String(el.key ?? "").replace(/^\.\$?/, "");

export function BoxesBar({ id, className = "" }) {
  const s = useBoxes(id);
  const hid = Object.entries(s.hidden || {});
  const custom = isArranged(s);
  return (
    <div className={"bx-bar " + className}>
      <div className="seg sm">
        <button className={s.mode !== "grid" ? "on" : ""} title={t("bxList")} onClick={() => write(id, { mode: "list" })}>☰ <span>{t("bxList")}</span></button>
        <button className={s.mode === "grid" ? "on" : ""} title={t("bxGrid")} onClick={() => write(id, { mode: "grid" })}>▦ <span>{t("bxGrid")}</span></button>
      </div>
      {s.mode === "grid" && (
        <select className="sm bx-cols" title={t("bxMaxCols")} value={s.maxCols == null ? "" : String(s.maxCols)}
          onChange={e => write(id, { maxCols: e.target.value === "" ? null : Number(e.target.value) })}>
          <option value="">{t("bxColsDefault")}</option>
          <option value="0">{t("bxColsAuto")}</option>
          {[1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{t("bxColsMax", { n })}</option>)}
        </select>
      )}
      {!s.locked && hid.length > 0 && (
        <select className="sm bx-cols" title={t("bxAddHint")} value="" onChange={e => {
          if (!e.target.value) return;
          const h = { ...s.hidden }; delete h[e.target.value]; write(id, { hidden: h });
        }}>
          <option value="">{t("bxAdd", { n: hid.length })}</option>
          {hid.map(([k, title]) => <option key={k} value={k}>{title}</option>)}
        </select>
      )}
      <button className={"ghost sm" + (s.locked ? "" : " on")} title={s.locked ? t("bxUnlockHint") : t("bxLockHint")} onClick={() => write(id, { locked: !s.locked })}>{s.locked ? "🔒" : "🔓 " + t("bxEditing")}</button>
      {!s.locked && custom && <button className="ghost sm" title={t("bxResetHint")} onClick={() => write(id, { order: [], spans: {}, maxCols: null, hidden: {}, heights: {} })}>↺</button>}
    </div>
  );
}

// foldable: a click on the title of a panel folds it to its title (remembered); fold = key prefixes folded at the start
export default function Boxes({ id, min = 340, gap: gap0 = 16, defaults = {}, className = "", foldable = false, fold = [], tiles = false, children }) {
  const gap = scaleGap(gap0); // the space between boxes follows Settings → Density
  const gapRef = useRef(gap); gapRef.current = gap;
  const s = useBoxes(id);
  const hiddenMap = tiles ? s.hidden || {} : {};
  const raw = React.Children.toArray(children).filter(Boolean).filter(el => !(keyOf(el) in hiddenMap));
  const keys = raw.map(keyOf);
  // saved order first, new boxes keep their natural place
  const pos = k => { const i = s.order.indexOf(k); return i < 0 ? 1000 + keys.indexOf(k) : i; };
  const items = raw.slice().sort((a, b) => pos(keyOf(a)) - pos(keyOf(b)));
  const ref = useRef(null);
  const isFolded = k => (s.folded && s.folded[k] != null ? s.folded[k] : fold.some(f => k.startsWith(f)));
  // mark foldable panels (title = first child h2) and the folded ones
  useLayoutEffect(() => {
    if (!foldable || !ref.current) return;
    for (const c of ref.current.children) {
      const pn = c.firstElementChild;
      const ok = pn && pn.classList.contains("panel") && pn.firstElementChild?.tagName === "H2";
      if (!ok) continue;
      pn.classList.add("foldable");
      const f = isFolded(c.dataset.k);
      // unfolding: the content fades in (CSS, motion.css); folding stays instant so nothing is clipped
      if (!f && pn.classList.contains("folded")) { pn.classList.add("unfolding"); setTimeout(() => pn.classList.remove("unfolding"), 450); }
      pn.classList.toggle("folded", f);
    }
  });
  const onFold = e => {
    if (!foldable || !s.locked) return;
    const h = e.target.closest?.("h2");
    if (!h || e.target.closest("button, a, input, select, textarea, label")) return;
    const pn = h.parentElement;
    if (!pn?.classList.contains("foldable") || pn.firstElementChild !== h) return;
    const k = pn.parentElement.dataset.k;
    write(id, { folded: { ...(s.folded || {}), [k]: !isFolded(k) } });
  };
  const [w, setW] = useState(0);
  const [rows, setRows] = useState({});
  const [drag, setDrag] = useState(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // row span from the height of the panel inside each wrapper.
  // The observer lives as long as the component; after a render only the panels that came or went are (un)observed –
  // re-creating it on every render made it measure every panel again (a forced layout of the whole page each time).
  const obs = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const body = c => c.querySelector(":scope > :not(.bx-ctl)");
    if (!obs.current) {
      const ro = new ResizeObserver(() => {
        const next = {};
        for (const c of el.children) {
          const b = body(c);
          const h = b ? b.getBoundingClientRect().height : 0;
          next[c.dataset.k] = h > 0 ? Math.ceil((h + gapRef.current) / 4) : 0;
        }
        setRows(r => (JSON.stringify(r) === JSON.stringify(next) ? r : next));
      });
      obs.current = { ro, seen: new Set() };
    }
    const { ro, seen } = obs.current;
    const now = new Set();
    for (const c of el.children) { const b = body(c); if (b) now.add(b); }
    for (const b of now) if (!seen.has(b)) ro.observe(b);
    for (const b of seen) if (!now.has(b)) ro.unobserve(b);
    obs.current.seen = now;
  });
  useLayoutEffect(() => () => { obs.current?.ro.disconnect(); obs.current = null; }, []);
  // move animation (FLIP): a box whose place changed (reorder, other column count, a box above grew) glides there
  // Not while the window changes size (maximize, resize): gliding then looks laggy and jumpy – boxes just snap.
  const prevPos = useRef({});
  const prevW = useRef(0);
  const still = useRef(0);
  const sig = useRef("");
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // positions can only have changed when the order, the width, a panel height, the mode or a width choice changed –
    // otherwise skip reading offsetLeft / clientWidth (each read forces a layout of the whole page)
    const now = [keys.join("|"), w, JSON.stringify(rows), s.mode, JSON.stringify(s.spans), s.maxCols].join("#");
    if (now === sig.current) return;
    sig.current = now;
    if (prevW.current && el.clientWidth !== prevW.current) still.current = performance.now() + 400;
    prevW.current = el.clientWidth;
    const resizing = performance.now() < still.current;
    const anim = document.documentElement.dataset.anim !== "off" && !matchMedia("(prefers-reduced-motion: reduce)").matches && !resizing;
    const next = {};
    for (const c of el.children) {
      const k = c.dataset.k, x = c.offsetLeft, y = c.offsetTop; // layout position, not changed by a running glide
      next[k] = { x, y };
      const p = prevPos.current[k];
      if (resizing && c.style.transform) { c.style.transition = "none"; c.style.transform = ""; }
      if (!anim || !p || c.classList.contains("bx-drag")) continue;
      const dx = p.x - x, dy = p.y - y;
      if (Math.abs(dx) < 2 && Math.abs(dy) < 2) continue;
      c.style.transition = "none";
      c.style.transform = `translate(${dx}px, ${dy}px)`;
      requestAnimationFrame(() => { c.style.transition = "transform .32s cubic-bezier(.22, 1, .36, 1)"; c.style.transform = ""; });
    }
    prevPos.current = next;
  });
  const hideBox = k => {
    const c = [...(ref.current?.children || [])].find(x => x.dataset.k === k);
    const title = (c?.querySelector("h2")?.textContent || "").trim() || k;
    write(id, { hidden: { ...(s.hidden || {}), [k]: title } });
  };
  const cycleHeight = k => {
    const cur = (s.heights || {})[k] || "";
    const nx = HEIGHTS[(HEIGHTS.indexOf(cur) + 1) % HEIGHTS.length];
    const h = { ...(s.heights || {}) };
    if (nx) h[k] = nx; else delete h[k];
    write(id, { heights: h });
  };
  const grid = s.mode === "grid";
  const visible = items.filter(it => rows[keyOf(it)] !== 0).length || items.length;
  const cap = maxColsOf(s);
  useBoxes(DEFAULT_ID); // re-render when the default changes
  const cols = grid ? Math.max(1, Math.min(visible, Math.floor((w + gap) / (min + gap)) || 1, cap || Infinity)) : 1;
  const spanOf = k => Math.max(1, Math.min(cols, s.spans[k] ?? defaults[k] ?? 1));

  // drag to reorder (pointer based, live preview)
  const startDrag = (e, k) => {
    if (e.button !== 0) return;
    e.preventDefault();
    let order = items.map(keyOf);
    setDrag(k);
    const move = ev => {
      const hit = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.(".bx-root > .m-item");
      if (!hit || !ref.current?.contains(hit)) return;
      const over = hit.dataset.k;
      if (!over || over === k) return;
      const r = hit.getBoundingClientRect();
      const after = grid ? ev.clientX > r.left + r.width / 2 || ev.clientY > r.top + r.height * 0.75 : ev.clientY > r.top + r.height / 2;
      const next = order.filter(x => x !== k);
      next.splice(next.indexOf(over) + (after ? 1 : 0), 0, k);
      if (next.join("|") !== order.join("|")) { order = next; write(id, { order }); }
    };
    const up = () => { setDrag(null); removeEventListener("pointermove", move); removeEventListener("pointerup", up); document.body.classList.remove("bx-dragging"); };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    document.body.classList.add("bx-dragging");
  };

  return (
    <div ref={ref} onClick={onFold} className={"masonry bx-root " + (grid ? "bx-grid " : "bx-list ") + (s.locked ? "" : "bx-edit ") + className}
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, columnGap: gap }}>
      {items.map(it => {
        const k = keyOf(it), hidden = rows[k] === 0, sp = spanOf(k);
        return (
          <div key={it.key} data-k={k} className={"m-item" + (drag === k ? " bx-drag" : "") + (tiles && (s.heights || {})[k] ? " bx-h-" + s.heights[k] : "")}
            style={{ gridRowEnd: `span ${Math.max(1, rows[k] ?? 60)}`, gridColumn: sp > 1 ? `span ${sp}` : undefined, display: hidden ? "contents" : undefined }}>
            {it}
            {!s.locked && !hidden && (
              <div className="bx-ctl">
                <button className="bx-handle" title={t("bxDrag")} onPointerDown={e => startDrag(e, k)}>⠿</button>
                {grid && cols > 1 && [1, 2, 3].filter(n => n <= cols).map(n => (
                  <button key={n} className={sp === n ? "on" : ""} title={t("bxWidth", { n })} onClick={() => write(id, { spans: { ...s.spans, [k]: n } })}>{n}</button>
                ))}
                {tiles && <button className={(s.heights || {})[k] ? "on" : ""} title={t("bxHeight")} onClick={() => cycleHeight(k)}>↕{((s.heights || {})[k] || "").toUpperCase()}</button>}
                {tiles && <button title={t("bxHide")} onClick={() => hideBox(k)}>✕</button>}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
