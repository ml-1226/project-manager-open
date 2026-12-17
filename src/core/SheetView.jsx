// A sheet description (the one of the Excel export) drawn the way Excel shows it: column letters, row numbers,
// merged cells, colours and the logo – the live preview of an export. Scales to the width of its box.
import React, { useLayoutEffect, useRef, useState } from "react";
import { brandSpec } from "./brand.js";
import { cellText, colsOf } from "./cellfmt.js";

const px = w => Math.floor(w * 7 + 5);
const PT = 4 / 3;
const letter = i => (i >= 26 ? letter(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));

export default function SheetView({ sheet, settings }) {
  const box = useRef(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  const s = brandSpec({ sheets: [sheet] }, settings).sheets[0];
  const cols = colsOf(s).map(px);
  const heights = new Map((s.rows || []).map(([r, h]) => [r, h * PT]));
  const at = new Map(), covered = new Set();
  for (const c of s.cells || []) at.set(c.r + ":" + c.c, { ...c, rs: 1, cs: 1 });
  for (const m of s.merges || []) {
    at.set(m.r1 + ":" + m.c1, { ...m, rs: m.r2 - m.r1 + 1, cs: m.c2 - m.c1 + 1 });
    for (let r = m.r1; r <= m.r2; r++) for (let c = m.c1; c <= m.c2; c++) if (r !== m.r1 || c !== m.c1) covered.add(r + ":" + c);
  }
  const nRows = Math.max(0, ...[...at.keys(), ...covered].map(k => Number(k.split(":")[0]) + 1));
  const total = cols.reduce((a, w) => a + w, 34);
  const style = f => ({
    background: f.bg ? "#" + f.bg : undefined, color: f.color ? "#" + f.color : undefined,
    fontWeight: f.bold ? 700 : 400, fontSize: (f.size || 11) * PT, fontFamily: f.font ? `"${f.font}", sans-serif` : undefined,
    textAlign: f.align || "left", textDecoration: f.underline ? "underline" : undefined,
    whiteSpace: f.wrap ? "pre-wrap" : "nowrap", border: f.border ? "1px solid #333" : undefined,
  });
  const logo = s.images?.[0];
  let top = 0;
  for (let r = 0; logo && r < logo.r; r++) top += heights.get(r) || 20;
  return (
    <div className="sheetv" ref={box}>
      <div style={{ zoom: width ? Math.max(0.6, Math.min(1, width / total)) : 1, width: total, position: "relative" }}>
        <table style={{ width: total }}>
          <colgroup><col style={{ width: 34 }} />{cols.map((w, i) => <col key={i} style={{ width: w }} />)}</colgroup>
          <thead><tr><th />{cols.map((_, i) => <th key={i}>{letter(i)}</th>)}</tr></thead>
          <tbody>
            {Array.from({ length: nRows }, (_, r) => (
              <tr key={r} style={{ height: heights.get(r) || 20 }}>
                <th>{r + 1}</th>
                {cols.map((_, c) => {
                  if (covered.has(r + ":" + c)) return null;
                  const x = at.get(r + ":" + c);
                  if (!x) return <td key={c} />;
                  const f = x.fmt || {};
                  return <td key={c} rowSpan={x.rs} colSpan={x.cs} style={style(typeof x.v === "number" && !f.align ? { ...f, align: "right" } : f)}>{cellText(x)}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {logo && <img src={logo.data} alt="" style={{ position: "absolute", left: 34 + cols.slice(0, logo.c).reduce((a, w) => a + w, 0) + (logo.dx || 0), top: 21 + top + (logo.dy || 0), width: logo.w, height: logo.h }} />}
      </div>
    </div>
  );
}
