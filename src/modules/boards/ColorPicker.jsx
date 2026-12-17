// Color picker for the whiteboard: spectrum (saturation/value square + hue), HEX, RGB, eyedropper, own saved palette.
// Applies to the selected elements and becomes the current stroke / fill color for new shapes.
import React, { useEffect, useRef, useState } from "react";
import { t } from "../../core/i18n.js";

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const hexToRgb = hex => {
  let h = String(hex || "").trim().replace(/^#/, "");
  if (h.length === 3) h = h.split("").map(c => c + c).join("");
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
};
export const rgbToHex = ([r, g, b]) => "#" + [r, g, b].map(x => clamp(Math.round(x), 0, 255).toString(16).padStart(2, "0")).join("");
export const rgbToHsv = ([r, g, b]) => {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, mx ? d / mx : 0, mx];
};
export const hsvToRgb = ([h, s, v]) => {
  const f = n => {
    const k = (n + h / 60) % 6;
    return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)));
  };
  return [f(5), f(3), f(1)];
};

function useDrag(onMove) {
  return e => {
    const el = e.currentTarget;
    const move = ev => {
      const r = el.getBoundingClientRect();
      onMove(clamp((ev.clientX - r.left) / r.width, 0, 1), clamp((ev.clientY - r.top) / r.height, 0, 1));
    };
    move(e);
    const up = () => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
  };
}

export default function ColorPicker({ getApi, swatches, setSwatches, close }) {
  const [target, setTarget] = useState("stroke");
  const [hsv, setHsv] = useState([240, 0.6, 0.8]);
  const [hexIn, setHexIn] = useState("");
  const timer = useRef(null);
  const rgb = hsvToRgb(hsv);
  const hex = rgbToHex(rgb);
  const key = target === "stroke" ? "currentItemStrokeColor" : "currentItemBackgroundColor";

  // start from the current color of the selection / tool
  useEffect(() => {
    const a = getApi();
    if (!a) return;
    const st = a.getAppState();
    const sel = a.getSceneElements().find(e => st.selectedElementIds?.[e.id]);
    const cur = sel ? (target === "stroke" ? sel.strokeColor : sel.backgroundColor) : st[key];
    const c = hexToRgb(cur);
    if (c) setHsv(rgbToHsv(c));
  }, [target]); // eslint-disable-line
  useEffect(() => setHexIn(hex), [hex]);

  const apply = color => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const a = getApi();
      if (!a) return;
      const st = a.getAppState();
      const sel = st.selectedElementIds || {};
      const prop = target === "stroke" ? "strokeColor" : "backgroundColor";
      const els = a.getSceneElementsIncludingDeleted().map(e =>
        sel[e.id] || (e.containerId && sel[e.containerId] && prop === "strokeColor")
          ? { ...e, [prop]: color, version: e.version + 1, versionNonce: Math.floor(Math.random() * 2 ** 31), updated: Date.now() }
          : e);
      a.updateScene({ elements: els, appState: { [key]: color }, captureUpdate: "IMMEDIATELY" });
    }, 90);
  };
  const set = next => {
    setHsv(next);
    apply(rgbToHex(hsvToRgb(next)));
  };
  const setRgb = (i, val) => {
    const c = rgb.slice();
    c[i] = clamp(Number(val) || 0, 0, 255);
    set(rgbToHsv(c));
  };
  const fromHex = v => {
    setHexIn(v);
    const c = hexToRgb(v);
    if (c) set(rgbToHsv(c));
  };
  const svDrag = useDrag((x, y) => set([hsv[0], x, 1 - y]));
  const hueDrag = useDrag(x => set([x * 360, hsv[1], hsv[2]]));
  const pick = async () => {
    try {
      const r = await new window.EyeDropper().open();
      fromHex(r.sRGBHex);
    } catch (e) {
      /* cancelled */
    }
  };

  return (
    <div className="cp-pop" onPointerDown={e => e.stopPropagation()}>
      <div className="cp-head">
        <div className="seg">
          <button className={target === "stroke" ? "on" : ""} onClick={() => setTarget("stroke")}>✏️ {t("cpStroke")}</button>
          <button className={target === "bg" ? "on" : ""} onClick={() => setTarget("bg")}>🪣 {t("cpFill")}</button>
        </div>
        <button className="ghost" onClick={close}>✕</button>
      </div>
      <div className="cp-sv" style={{ background: `hsl(${hsv[0]} 100% 50%)` }} onPointerDown={svDrag}>
        <div className="cp-sv-w" /><div className="cp-sv-b" />
        <i style={{ left: `${hsv[1] * 100}%`, top: `${(1 - hsv[2]) * 100}%`, background: hex }} />
      </div>
      <div className="cp-hue" onPointerDown={hueDrag}><i style={{ left: `${(hsv[0] / 360) * 100}%` }} /></div>
      <div className="cp-vals">
        <span className="cp-prev" style={{ background: hex }} />
        <label>HEX<input value={hexIn} spellCheck={false} onChange={e => fromHex(e.target.value)} /></label>
        {["R", "G", "B"].map((n, i) => (
          <label key={n}>{n}<input type="number" min="0" max="255" value={Math.round(rgb[i])} onChange={e => setRgb(i, e.target.value)} /></label>
        ))}
      </div>
      <div className="cp-code">
        <code>{hex.toUpperCase()}</code><code>rgb({rgb.map(Math.round).join(", ")})</code>
        <button className="ghost sm" title={t("copy")} onClick={() => navigator.clipboard?.writeText(hex.toUpperCase())}>📋</button>
        {"EyeDropper" in window && <button className="ghost sm" title={t("cpEyedropper")} onClick={pick}>💧</button>}
      </div>
      <div className="cp-sw">
        {swatches.map(c => (
          <button key={c} style={{ background: c }} title={c} onClick={() => fromHex(c)}
            onContextMenu={e => (e.preventDefault(), setSwatches(swatches.filter(x => x !== c)))} />
        ))}
        <button className="cp-add" title={t("cpSave")} onClick={() => setSwatches([hex, ...swatches.filter(x => x !== hex)].slice(0, 24))}>＋</button>
      </div>
      <small className="muted">{t("cpHelp")}</small>
    </div>
  );
}
