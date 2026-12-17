// Live SVG chart of a diagram (GridMan / PowerFactory style: left + bottom spines, light grid, frameless legend).
import React, { forwardRef } from "react";
import { points } from "./model.js";

const FONT = "Calibri, Carlito, Segoe UI, Arial, sans-serif";
const num = v => (v === "" || v == null || Number.isNaN(Number(v)) ? null : Number(v));
function ticks(min, max, n, step) {
  const span = max - min || 1;
  let st = num(step);
  if (!st || st <= 0 || span / st > 60) {
    const raw = span / n, mag = 10 ** Math.floor(Math.log10(raw));
    st = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => span / s <= n) || 10 * mag;
  }
  const out = [];
  for (let v = Math.ceil(min / st - 1e-9) * st; v <= max + st * 1e-9; v += st) out.push(Math.round(v / st) * st);
  return { list: out, step: st };
}
const fmt = (v, st) => {
  if (Math.abs(v) < 1e-12) return "0";
  const d = Math.max(0, Math.min(6, -Math.floor(Math.log10(st) + 1e-9) + (String(+(st / 10 ** Math.floor(Math.log10(st))).toFixed(6)).includes(".") ? 1 : 0)));
  return v.toFixed(d);
};

/** point values of a series: ticked at the series (true), or on for the whole chart unless the series is unticked */
export const showPt = (d, s) => s.ptLabels === true || ((d.ptLabels || "none") !== "none" && s.ptLabels !== false);

const DiagramChart = forwardRef(function DiagramChart({ d }, ref) {
  const width = Math.max(320, num(d.w) || 760), height = Math.max(240, num(d.h) || 480), k = num(d.font) || 1;
  const vis = (d.series || []).filter(s => s.visible !== false);
  const ser = vis.map(s => ({ s, pts: points(d, s) }));
  const all = ser.flatMap(x => x.pts);
  const refs = (d.refs || []).filter(r => num(r.value) != null);
  const xs = [...all.map(p => p[0]), ...refs.filter(r => r.axis === "x").map(r => num(r.value))];
  const ys = [...all.map(p => p[1]), ...refs.filter(r => r.axis !== "x").map(r => num(r.value))];
  let [x0, x1] = xs.length ? [Math.min(...xs), Math.max(...xs)] : [0, 1];
  let [y0, y1] = ys.length ? [Math.min(...ys), Math.max(...ys)] : [0, 1];
  const px = (x1 - x0 || Math.abs(x0) || 1) * 0.06, py = (y1 - y0 || Math.abs(y0) || 1) * 0.08;
  x0 = num(d.x?.min) ?? x0 - px; x1 = num(d.x?.max) ?? x1 + px;
  y0 = num(d.y?.min) ?? y0 - py; y1 = num(d.y?.max) ?? y1 + py;
  if (x1 <= x0) x1 = x0 + 1;
  if (y1 <= y0) y1 = y0 + 1;
  const tx = ticks(x0, x1, 8, d.x?.step), ty = ticks(y0, y1, 6, d.y?.step);
  if (num(d.x?.min) == null && tx.list.length) x0 = Math.min(x0, tx.list[0]);
  if (num(d.x?.max) == null && tx.list.length) x1 = Math.max(x1, tx.list[tx.list.length - 1]);
  if (num(d.y?.min) == null && ty.list.length) y0 = Math.min(y0, ty.list[0]);
  if (num(d.y?.max) == null && ty.list.length) y1 = Math.max(y1, ty.list[ty.list.length - 1]);
  const legend = d.legend || "bottom";
  const legItems = vis.length + refs.filter(r => r.label).length;
  const legW = legend === "right" ? Math.min(260, 70 + Math.max(0, ...vis.map(s => String(s.name).length), ...refs.map(r => String(r.label || "").length)) * 6.2 * k) : 0;
  const legRows = legend === "bottom" ? Math.ceil(legItems / Math.max(1, Math.floor((width - 80) / 230))) : 0;
  // bottom legend sits clearly below the x-axis title (row height 22, gap 16 under the title)
  const LEG_ROW = 22, LEG_GAP = 16;
  const M = { l: 64 * k + 8, r: 18 + legW, t: (d.title ? 40 : 16) * k + (d.subtitle ? 16 * k : 0), b: (46 + (legRows ? LEG_GAP + legRows * LEG_ROW : 6)) * k };
  const W = width - M.l - M.r, H = height - M.t - M.b;
  const X = v => M.l + ((v - x0) / (x1 - x0)) * W;
  const Y = v => M.t + H - ((v - y0) / (y1 - y0)) * H;
  const clip = "dclip-" + (d.id || "x");
  const dash = s => (s.dash ? "6 4" : undefined);
  const legEntries = [
    ...vis.map(s => ({ key: s.id, name: s.name, color: s.color, dash: dash(s), marker: s.marker, line: s.line !== false, fill: s.fill })),
    ...refs.filter(r => r.label).map((r, i) => ({ key: "r" + i, name: r.label, color: r.color || "#7f7f7f", dash: r.dash === false ? undefined : "4 3", line: true })),
  ];
  const fs = v => v * k;
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${width} ${height}`} width="100%" className="pq-svg dg-svg" fontFamily={FONT} style={{ background: "#fff" }}>
      <rect x="0" y="0" width={width} height={height} fill="#fff" />
      {d.title && <text x={M.l + W / 2} y={fs(26)} textAnchor="middle" fontSize={fs(15.5)} fontWeight="700" fill="#222">{d.title}</text>}
      {d.subtitle && <text x={M.l + W / 2} y={fs(d.title ? 44 : 22)} textAnchor="middle" fontSize={fs(11.5)} fill="#555">{d.subtitle}</text>}
      {d.grid !== false && tx.list.filter(v => v >= x0 - 1e-9 && v <= x1 + 1e-9).map(v => <line key={"gx" + v} x1={X(v)} x2={X(v)} y1={M.t} y2={M.t + H} stroke="rgba(193,193,193,0.5)" strokeWidth="0.75" />)}
      {d.grid !== false && ty.list.filter(v => v >= y0 - 1e-9 && v <= y1 + 1e-9).map(v => <line key={"gy" + v} x1={M.l} x2={M.l + W} y1={Y(v)} y2={Y(v)} stroke="rgba(193,193,193,0.5)" strokeWidth="0.75" />)}
      {tx.list.filter(v => v >= x0 - 1e-9 && v <= x1 + 1e-9).map(v => <text key={"tx" + v} x={X(v)} y={M.t + H + fs(16)} textAnchor="middle" fontSize={fs(11)} fill="#444">{fmt(v, tx.step)}</text>)}
      {ty.list.filter(v => v >= y0 - 1e-9 && v <= y1 + 1e-9).map(v => <text key={"ty" + v} x={M.l - 8} y={Y(v) + 4} textAnchor="end" fontSize={fs(11)} fill="#444">{fmt(v, ty.step)}</text>)}
      <line x1={M.l} x2={M.l} y1={M.t} y2={M.t + H} stroke="#000" strokeWidth="0.75" />
      <line x1={M.l} x2={M.l + W} y1={M.t + H} y2={M.t + H} stroke="#000" strokeWidth="0.75" />
      <text x={M.l + W / 2} y={M.t + H + fs(38)} textAnchor="middle" fontSize={fs(12.5)} fontWeight="700" fill="#333">{d.x?.label}</text>
      <text transform={`translate(${fs(18)} ${M.t + H / 2}) rotate(-90)`} textAnchor="middle" fontSize={fs(12.5)} fontWeight="700" fill="#333">{d.y?.label}</text>
      <clipPath id={clip}><rect x={M.l} y={M.t} width={W} height={H} /></clipPath>
      <g clipPath={`url(#${clip})`}>
        {refs.map((r, i) => {
          const v = num(r.value), c = r.color || "#7f7f7f", da = r.dash === false ? undefined : "4 3";
          return r.axis === "x"
            ? <line key={"r" + i} x1={X(v)} x2={X(v)} y1={M.t} y2={M.t + H} stroke={c} strokeWidth="1.2" strokeDasharray={da} />
            : <line key={"r" + i} x1={M.l} x2={M.l + W} y1={Y(v)} y2={Y(v)} stroke={c} strokeWidth="1.2" strokeDasharray={da} />;
        })}
        {ser.map(({ s, pts }) => {
          if (!pts.length) return null;
          const ps = s.closed && pts.length > 2 ? [...pts, pts[0]] : pts;
          const path = ps.map(p => `${X(p[0]).toFixed(2)},${Y(p[1]).toFixed(2)}`).join(" ");
          const w = num(s.width) || 1.6;
          // fill "cut": the own area minus the areas of the other series (mask), e.g. capability minus requirement
          const cut = s.fill && s.fillMode === "cut" && pts.length > 2;
          const others = cut ? ser.filter(o => o.s.id !== s.id && o.pts.length > 2) : [];
          const mask = "dmask-" + (d.id || "x") + "-" + s.id;
          return (
            <g key={s.id}>
              {cut && (
                <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width={width} height={height}>
                  <rect x="0" y="0" width={width} height={height} fill="#fff" />
                  {others.map(o => <polygon key={o.s.id} points={o.pts.map(p => `${X(p[0]).toFixed(2)},${Y(p[1]).toFixed(2)}`).join(" ")} fill="#000" />)}
                </mask>
              )}
              {s.fill && pts.length > 2 && <polygon points={path} fill={s.color} fillOpacity="0.12" stroke="none" mask={cut ? `url(#${mask})` : undefined} />}
              {s.line !== false && <polyline points={path} fill="none" stroke={s.color} strokeWidth={w} strokeDasharray={dash(s)} strokeLinejoin="round" />}
              {s.marker && pts.map((p, i) => <circle key={i} cx={X(p[0])} cy={Y(p[1])} r={Math.max(2.2, w + 1.2)} fill={s.color} />)}
            </g>
          );
        })}
      </g>
      {/* point values (Diagram → Point values; a series can switch them off) – outside the clip so edge labels stay readable */}
      {ser.some(x => showPt(d, x.s)) && (() => {
        const dx = Math.min(6, Math.max(2, -Math.floor(Math.log10(tx.step)) + 1)), dy = Math.min(6, Math.max(2, -Math.floor(Math.log10(ty.step)) + 1));
        // format: the chart setting (Y / X / X;Y); a series switched on by itself shows X; Y
        const mode = (d.ptLabels || "none") === "none" ? "xy" : d.ptLabels;
        const txt = p => (mode === "x" ? p[0].toFixed(dx) : mode === "y" ? p[1].toFixed(dy) : `${p[0].toFixed(dx)}; ${p[1].toFixed(dy)}`);
        const seen = new Set();
        return <g>{ser.filter(x => showPt(d, x.s)).flatMap(({ s, pts }) => pts.map((p, i) => {
          const key = `${p[0].toFixed(6)}|${p[1].toFixed(6)}`;
          if (seen.has(key + s.id)) return null; // closed shapes repeat the first point
          seen.add(key + s.id);
          const cx = X(p[0]), cy = Y(p[1]), right = cx < M.l + W - 70;
          return <text key={s.id + i} x={cx + (right ? 6 : -6)} y={cy - 6} textAnchor={right ? "start" : "end"} fontSize={fs(9.5)} fill={s.color}
            stroke="#fff" strokeWidth="3" paintOrder="stroke" strokeLinejoin="round">{txt(p)}</text>;
        }))}</g>;
      })()}
      {legend !== "none" && legEntries.length > 0 && (() => {
        const item = (e, x, y) => (
          <g key={e.key} transform={`translate(${x} ${y})`}>
            {e.fill && <rect x="0" y={-5} width="26" height="10" fill={e.color} fillOpacity="0.15" />}
            {e.line && <line x1="0" x2="26" y1="0" y2="0" stroke={e.color} strokeWidth="1.6" strokeDasharray={e.dash} />}
            {e.marker && <circle cx="13" cy="0" r="2.8" fill={e.color} />}
            <text x="32" y="4" fontSize={fs(10.5)} fill="#000">{e.name}</text>
          </g>
        );
        if (legend === "right") return <g>{legEntries.map((e, i) => item(e, M.l + W + 16, M.t + 10 + i * 20 * k))}</g>;
        if (legend === "inside") {
          const bw = Math.min(W * 0.6, 50 + Math.max(...legEntries.map(e => String(e.name).length)) * 6 * k);
          return <g><rect x={M.l + W - bw - 8} y={M.t + 8} width={bw} height={legEntries.length * 20 * k + 8} fill="#fff" fillOpacity="0.9" stroke="#ccc" strokeWidth="0.75" />
            {legEntries.map((e, i) => item(e, M.l + W - bw, M.t + 20 + i * 20 * k))}</g>;
        }
        const per = Math.max(1, Math.floor((width - 80) / 230)), colW = (width - M.l - 18) / Math.min(per, legEntries.length);
        const top = M.t + H + fs(46 + LEG_GAP + LEG_ROW / 2);
        return <g>{legEntries.map((e, i) => item(e, M.l + (i % per) * colW, top + Math.floor(i / per) * LEG_ROW * k))}</g>;
      })()}
    </svg>
  );
});
export default DiagramChart;
