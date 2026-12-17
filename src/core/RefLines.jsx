// Reference lines for any chart (like in PowerFactory): horizontal (y = value) or vertical (x = value) lines with
// label, colour and dash. Building block – the editor + an SVG helper the chart calls with its scales.
//   <RefLinesEditor refs={refs} onChange={setRefs} />
//   {refLinesSvg(refs, { X, Y, left, top, width, height })}   inside the chart's <svg>
import React from "react";
import { t } from "./i18n.js";
import ColorField from "./ColorField.jsx";

const num = v => (v === "" || v == null || Number.isNaN(Number(v)) ? null : Number(v));
const dec = s => String(s).replace(",", ".");
export const newRefLine = () => ({ axis: "y", value: "", label: "", color: "#c00000", dash: true });

export function RefLinesEditor({ refs = [], onChange }) {
  const set = (i, o) => onChange(refs.map((r, j) => (j === i ? { ...r, ...o } : r)));
  return (
    <div className="rl">
      <div className="rl-h"><b>┄ {t("rlTitle")}</b>{refs.length > 0 && <em>{refs.length}</em>}<span className="sp" />
        <button className="ghost sm" onClick={() => onChange([...refs, newRefLine()])}>＋ {t("rlAdd")}</button></div>
      {!refs.length && <small className="muted">{t("rlHint")}</small>}
      {refs.map((r, i) => (
        <div key={i} className="dg-ref">
          <select value={r.axis} onChange={e => set(i, { axis: e.target.value })}><option value="y">y =</option><option value="x">x =</option></select>
          <input className="dg-rv" inputMode="decimal" value={r.value ?? ""} placeholder="0" onChange={e => set(i, { value: dec(e.target.value) })} />
          <input value={r.label || ""} placeholder={t("rlLabel")} onChange={e => set(i, { label: e.target.value })} />
          <ColorField value={r.color || "#7f7f7f"} onChange={c => set(i, { color: c })} />
          <label className="check" title={t("rlDash")}><input type="checkbox" checked={r.dash !== false} onChange={e => set(i, { dash: e.target.checked })} />┄</label>
          <button className="ghost sm" onClick={() => onChange(refs.filter((_, j) => j !== i))}>✕</button>
        </div>
      ))}
    </div>
  );
}

/** SVG lines + labels at the line end; X / Y = the chart's value → pixel functions, the box = plot area */
export function refLinesSvg(refs = [], { X, Y, left, top, width, height, font = 10.5 }) {
  return refs.filter(r => num(r.value) != null).map((r, i) => {
    const v = num(r.value), c = r.color || "#7f7f7f", da = r.dash === false ? undefined : "5 4";
    if (r.axis === "x") {
      const x = X(v);
      if (x < left - 1 || x > left + width + 1) return null;
      return <g key={"rl" + i}><line x1={x} x2={x} y1={top} y2={top + height} stroke={c} strokeWidth="1.3" strokeDasharray={da} />
        {r.label && <text x={x + 4} y={top + 12} fontSize={font} fill={c} stroke="#fff" strokeWidth="3" paintOrder="stroke">{r.label}</text>}</g>;
    }
    const y = Y(v);
    if (y < top - 1 || y > top + height + 1) return null;
    return <g key={"rl" + i}><line x1={left} x2={left + width} y1={y} y2={y} stroke={c} strokeWidth="1.3" strokeDasharray={da} />
      {r.label && <text x={left + width - 4} y={y - 4} textAnchor="end" fontSize={font} fill={c} stroke="#fff" strokeWidth="3" paintOrder="stroke">{r.label}</text>}</g>;
  });
}
/** values of the lines on one axis (charts include them in their range) */
export const refValues = (refs = [], axis) => refs.filter(r => (axis === "x" ? r.axis === "x" : r.axis !== "x")).map(r => num(r.value)).filter(v => v != null);
