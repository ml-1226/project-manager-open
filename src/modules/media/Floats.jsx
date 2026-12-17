// Free-floating stickers over a rich-text document: placed anywhere, not in the text flow.
// Stored next to the text (note / project record) as floats: [{ id, src, x, y, w, rot }]
//   x = left edge as a fraction of the document width (stays in place when the window gets wider / narrower)
//   y = top in px from the start of the document, w = width in px, rot = rotation in degrees.
// Drag = move · corner = size · top dot = rotate (Shift = 15° steps) · Del = remove · ↧ = back into the text.
import React, { useEffect, useRef, useState } from "react";
import { t } from "../../core/i18n.js";
import { mediaUrl } from "./media.js";

const PFX = "sticker:";
export const newFloat = (src, o = {}) => ({ id: "f" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), src, x: 0.62, y: 24, w: 120, rot: 0, ...o });

function FloatImg({ src, data }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let off = false;
    if (String(src).startsWith(PFX)) mediaUrl(src.slice(PFX.length), data).then(u => !off && setUrl(u));
    else setUrl(src);
    return () => { off = true; };
  }, [src]); // eslint-disable-line
  return url ? <img src={url} alt="" draggable={false} /> : <span className="rt-float-ph">🖼</span>;
}

export default function Floats({ items, onChange, boxRef, data, toInline }) {
  const [sel, setSel] = useState("");
  const [W, setW] = useState(0);
  const live = useRef(items);
  live.current = items;
  // the layer follows the document width
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, [boxRef]);
  // click outside a sticker = deselect; Del / Backspace removes the selected one
  useEffect(() => {
    if (!sel) return;
    const down = e => !e.target.closest?.(".rt-float") && setSel("");
    const key = e => {
      if (e.target.closest?.("[contenteditable=true], input, textarea")) return;
      if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); onChange(live.current.filter(f => f.id !== sel)); setSel(""); }
      if (e.key === "Escape") setSel("");
    };
    addEventListener("pointerdown", down);
    addEventListener("keydown", key);
    return () => { removeEventListener("pointerdown", down); removeEventListener("keydown", key); };
  }, [sel]); // eslint-disable-line

  const patch = (id, o) => onChange(live.current.map(f => (f.id === id ? { ...f, ...o } : f)));
  const drag = (e, f, mode) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    setSel(f.id);
    const el = e.currentTarget.closest(".rt-float");
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const sx = e.clientX, sy = e.clientY, start = { ...f };
    let cur = start;
    const move = ev => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (mode === "move") cur = { ...start, x: Math.max(-0.1, Math.min(0.98, start.x + dx / Math.max(1, W))), y: Math.max(0, start.y + dy) };
      if (mode === "size") cur = { ...start, w: Math.max(36, Math.min(900, Math.round(start.w + (dx + dy) / 1.4))) };
      if (mode === "rot") {
        let a = (Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) / Math.PI + 90;
        if (ev.shiftKey) a = Math.round(a / 15) * 15;
        cur = { ...start, rot: Math.round(((a + 540) % 360) - 180) };
      }
      el.style.left = cur.x * W + "px";
      el.style.top = cur.y + "px";
      el.style.width = cur.w + "px";
      el.firstElementChild.style.transform = `rotate(${cur.rot || 0}deg)`;
    };
    const up = () => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      document.body.classList.remove("rt-float-dragging");
      if (cur !== start) patch(f.id, { x: cur.x, y: cur.y, w: cur.w, rot: cur.rot });
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    document.body.classList.add("rt-float-dragging");
  };

  if (!W) return null;
  return (
    <div className="rt-floats">
      {items.map(f => {
        // the button bar stays level below the rotated sticker (rotated square ≈ w · (|sin| + |cos|))
        const a = ((f.rot || 0) * Math.PI) / 180, extra = (f.w * (Math.abs(Math.sin(a)) + Math.abs(Math.cos(a)) - 1)) / 2;
        return (
        <div key={f.id} className={"rt-float" + (sel === f.id ? " sel" : "")} style={{ left: f.x * W, top: f.y, width: f.w, zIndex: sel === f.id ? 3 : 2 }}
          onPointerDown={e => drag(e, f, "move")} title={t("rtFloatHint")}>
          <div className="rt-float-in" style={{ transform: `rotate(${f.rot || 0}deg)` }}>
            <FloatImg src={f.src} data={data} />
            {sel === f.id && <>
              <span className="rt-fh rot" title={t("rtFloatRot")} onPointerDown={e => drag(e, f, "rot")} />
              <span className="rt-fh size" title={t("rtFloatSize")} onPointerDown={e => drag(e, f, "size")} />
            </>}
          </div>
          {sel === f.id && <>
            <div className="rt-fbar" style={{ bottom: -(38 + extra) }} onPointerDown={e => e.stopPropagation()}>
              {toInline && <button type="button" title={t("rtToInline")} onClick={() => { toInline(f); onChange(live.current.filter(x => x.id !== f.id)); setSel(""); }}>↧</button>}
              <button type="button" title={t("rtFloatReset")} onClick={() => patch(f.id, { rot: 0 })}>⟲</button>
              <button type="button" title={t("rtFloatDup")} onClick={() => { const n = newFloat(f.src, { w: f.w, rot: f.rot, x: Math.min(0.9, f.x + 0.04), y: f.y + 20 }); onChange([...live.current, n]); setSel(n.id); }}>⧉</button>
              <button type="button" className="danger" title={t("rtFloatDel")} onClick={() => { onChange(live.current.filter(x => x.id !== f.id)); setSel(""); }}>✕</button>
            </div>
          </>}
        </div>
        );
      })}
    </div>
  );
}
