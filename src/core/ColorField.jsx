// Reusable colour field: swatch → popover with palettes (menu), spectrum (saturation/value + hue), HEX and RGB.
import React, { useEffect, useRef, useState } from "react";
import { t } from "./i18n.js";

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const hexToRgb = hex => {
  let h = String(hex || "").trim().replace(/^#/, "");
  if (h.length === 3) h = h.split("").map(c => c + c).join("");
  return /^[0-9a-f]{6}$/i.test(h) ? [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)) : null;
};
const rgbToHex = c => "#" + c.map(x => clamp(Math.round(x), 0, 255).toString(16).padStart(2, "0")).join("");
const rgbToHsv = ([r, g, b]) => {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, mx ? d / mx : 0, mx];
};
const hsvToRgb = ([h, s, v]) => [5, 3, 1].map(n => { const k = (n + h / 60) % 6; return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))); });

export const PALETTES = {
  office: ["#4472C4", "#ED7D31", "#A5A5A5", "#FFC000", "#5B9BD5", "#70AD47", "#264478", "#9E480E", "#636363", "#997300"],
  powerfactory: ["#0000FF", "#FF0000", "#008000", "#FF00FF", "#00A0A0", "#808000", "#000080", "#800000", "#000000", "#FF8000"],
  tableau: ["#1F77B4", "#FF7F0E", "#2CA02C", "#D62728", "#9467BD", "#8C564B", "#E377C2", "#7F7F7F", "#BCBD22", "#17BECF"],
  report: ["#1F3B73", "#E46C0A", "#2E7D32", "#C00000", "#7030A0", "#00A0B0", "#595959", "#BF9000", "#0070C0", "#000000"],
};

function drag(onMove) {
  return e => {
    const el = e.currentTarget;
    const go = ev => { const r = el.getBoundingClientRect(); onMove(clamp((ev.clientX - r.left) / r.width, 0, 1), clamp((ev.clientY - r.top) / r.height, 0, 1)); };
    go(e);
    const up = () => { removeEventListener("pointermove", go); removeEventListener("pointerup", up); };
    addEventListener("pointermove", go);
    addEventListener("pointerup", up);
  };
}

export default function ColorField({ value, onChange, title }) {
  const [open, setOpen] = useState(false);
  const [hsv, setHsv] = useState(() => rgbToHsv(hexToRgb(value) || [0, 0, 0]));
  const [hex, setHex] = useState(value);
  const box = useRef(null);
  useEffect(() => { setHex(value); const c = hexToRgb(value); if (c) setHsv(h => (rgbToHex(hsvToRgb(h)).toLowerCase() === value.toLowerCase() ? h : rgbToHsv(c))); }, [value]);
  useEffect(() => {
    if (!open) return;
    const k = e => !box.current?.contains(e.target) && setOpen(false);
    const esc = e => e.key === "Escape" && setOpen(false);
    setTimeout(() => addEventListener("pointerdown", k));
    addEventListener("keydown", esc);
    return () => { removeEventListener("pointerdown", k); removeEventListener("keydown", esc); };
  }, [open]);
  const rgb = hexToRgb(value) || [0, 0, 0];
  const setFromHsv = h => { setHsv(h); onChange(rgbToHex(hsvToRgb(h))); };
  const pure = rgbToHex(hsvToRgb([hsv[0], 1, 1]));
  return (
    <span className="cf" ref={box}>
      <button type="button" className="cf-sw" title={title || t("cfPick")} style={{ background: value }} onClick={() => setOpen(!open)} />
      {open && (
        <div className="cf-pop">
          {Object.entries(PALETTES).map(([k, cols]) => (
            <div key={k} className="cf-pal">
              <small>{t("cfPal_" + k)}</small>
              <div>{cols.map(c => <button key={c} type="button" className={"cf-c" + (c.toLowerCase() === value.toLowerCase() ? " on" : "")} style={{ background: c }} title={c} onClick={() => onChange(c)} />)}</div>
            </div>
          ))}
          <div className="cf-sv" style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${pure})` }} onPointerDown={drag((x, y) => setFromHsv([hsv[0], x, 1 - y]))}>
            <i style={{ left: `${hsv[1] * 100}%`, top: `${(1 - hsv[2]) * 100}%` }} />
          </div>
          <div className="cf-hue" onPointerDown={drag(x => setFromHsv([x * 359.9, hsv[1], hsv[2]]))}><i style={{ left: `${(hsv[0] / 360) * 100}%` }} /></div>
          <div className="cf-vals">
            <label>HEX<input value={hex} onChange={e => { setHex(e.target.value); const c = hexToRgb(e.target.value); if (c) onChange(rgbToHex(c)); }} /></label>
            {["R", "G", "B"].map((n, i) => (
              <label key={n}>{n}<input type="number" min="0" max="255" value={rgb[i]} onChange={e => { const c = rgb.slice(); c[i] = clamp(Number(e.target.value) || 0, 0, 255); onChange(rgbToHex(c)); }} /></label>
            ))}
          </div>
        </div>
      )}
    </span>
  );
}
