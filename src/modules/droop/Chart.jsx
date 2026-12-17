// Live P(f) characteristic: expected response, tolerance band, deadband shading, measured points (PowerFactory-like style)
import React, { forwardRef } from "react";
import { pExp, num } from "./calc.js";
import { refLinesSvg, refValues } from "../../core/RefLines.jsx";

const nice = (a, b, k = 7) => {
  const raw = (b - a) / k, mag = 10 ** Math.floor(Math.log10(raw || 1));
  const st = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => (b - a) / s <= k) || mag * 10;
  const out = []; for (let v = Math.ceil(a / st) * st; v <= b + st * 1e-9; v += st) out.push(+v.toFixed(10));
  return out;
};

export default forwardRef(function DroopChart({ c, rows, width = 760, height = 440, labels = false, refs = [] }, ref) {
  const fs = rows.map(r => r.f).filter(Number.isFinite);
  const fn = num(c.fn);
  const ks = [num(c.dbL), num(c.dbH), fn, ...fs, ...refValues(refs, "x")].filter(Number.isFinite);
  let f0 = Math.min(...ks) - 0.5, f1 = Math.max(...ks) + 0.5;
  const dL = Number.isFinite(num(c.dbL)) ? Math.max(f0, num(c.dbL)) : f0, dH = Number.isFinite(num(c.dbH)) ? Math.min(f1, num(c.dbH)) : f1;
  const xs = Array.from({ length: 241 }, (_, i) => f0 + ((f1 - f0) * i) / 240);
  const tolMW = rows[0]?.tolMW ?? 0;
  const ps = xs.map(f => pExp(c, f));
  const all = [...ps.map(p => p + tolMW), ...ps.map(p => p - tolMW), ...rows.map(r => r.Pm).filter(Number.isFinite), num(c.Pmax), ...refValues(refs, "y")].filter(Number.isFinite);
  let p0 = Math.min(...all), p1 = Math.max(...all); const pad = (p1 - p0 || 1) * 0.08; p0 -= pad; p1 += pad;
  const M = { l: 62, r: 18, t: 30, b: 84 }, W = width - M.l - M.r, H = height - M.t - M.b;
  const X = f => M.l + ((f - f0) / (f1 - f0)) * W, Y = p => M.t + H - ((p - p0) / (p1 - p0)) * H;
  const line = arr => arr.map((p, i) => `${i ? "L" : "M"}${X(xs[i]).toFixed(1)},${Y(p).toFixed(1)}`).join("");
  const band = `${line(ps.map(p => p + tolMW))}L${[...xs].reverse().map((f, i) => `${X(f).toFixed(1)},${Y(ps[ps.length - 1 - i] - tolMW).toFixed(1)}`).join("L")}Z`;
  const tx = nice(f0, f1, 8), ty = nice(p0, p1, 6);
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${width} ${height}`} width="100%" className="pq-svg" style={{ background: "#fff" }} fontFamily="Calibri, Carlito, Arial, sans-serif">
      <rect width={width} height={height} fill="#fff" />
      {ty.map(v => <line key={"y" + v} x1={M.l} x2={M.l + W} y1={Y(v)} y2={Y(v)} stroke="#e6e6e6" />)}
      {tx.map(v => <line key={"x" + v} y1={M.t} y2={M.t + H} x1={X(v)} x2={X(v)} stroke="#e6e6e6" />)}
      <rect x={X(dL)} width={Math.max(0, X(dH) - X(dL))} y={M.t} height={H} fill="#94a3b8" opacity="0.12" />
      {Number.isFinite(fn) && <line x1={X(fn)} x2={X(fn)} y1={M.t} y2={M.t + H} stroke="#94a3b8" strokeDasharray="4 4" />}
      <path d={band} fill="#4472C4" opacity="0.13" stroke="none" />
      <path d={line(ps.map(p => p + tolMW))} fill="none" stroke="#4472C4" strokeWidth="1" strokeDasharray="5 4" />
      <path d={line(ps.map(p => p - tolMW))} fill="none" stroke="#4472C4" strokeWidth="1" strokeDasharray="5 4" />
      <path d={line(ps)} fill="none" stroke="#4472C4" strokeWidth="1.6" />
      {refLinesSvg(refs, { X, Y, left: M.l, top: M.t, width: W, height: H })}
      {rows.filter(r => Number.isFinite(r.Pm)).map((r, i) => <g key={i}>
        <circle cx={X(r.f)} cy={Y(r.Pm)} r="5" fill={r.ok ? "#70AD47" : "#C00000"} stroke="#fff" strokeWidth="1.2" />
        <text x={X(r.f) + 8} y={Y(r.Pm) - 7} fontSize="11" fill="#333" stroke="#fff" strokeWidth="3" paintOrder="stroke">{[labels ? `${r.f.toFixed(3)} Hz; ${r.Pm.toFixed(2)} MW` : "", r.sReal ? `s = ${r.sReal.toFixed(2)} %` : ""].filter(Boolean).join(" · ")}</text>
      </g>)}
      {rows.map((r, i) => Number.isFinite(r.P) && <g key={"e" + i}><circle cx={X(r.f)} cy={Y(r.P)} r="3.5" fill="#fff" stroke="#4472C4" strokeWidth="1.5" />
        {labels && <text x={X(r.f) + 7} y={Y(r.P) + 15} fontSize="10" fill="#4472C4" stroke="#fff" strokeWidth="3" paintOrder="stroke">{r.P.toFixed(2)} MW</text>}</g>)}
      <line x1={M.l} x2={M.l} y1={M.t} y2={M.t + H} stroke="#333" /><line x1={M.l} x2={M.l + W} y1={M.t + H} y2={M.t + H} stroke="#333" />
      {tx.map(v => <text key={"tx" + v} x={X(v)} y={M.t + H + 16} fontSize="11" textAnchor="middle" fill="#333">{v.toFixed(2).replace(/0$/, "")}</text>)}
      {ty.map(v => <text key={"ty" + v} x={M.l - 6} y={Y(v) + 4} fontSize="11" textAnchor="end" fill="#333">{+v.toFixed(3)}</text>)}
      <text x={M.l + W / 2} y={M.t + H + 36} fontSize="12" textAnchor="middle" fill="#333">f [Hz]</text>
      <text transform={`translate(16 ${M.t + H / 2}) rotate(-90)`} fontSize="12" textAnchor="middle" fill="#333">P [MW]</text>
      <g fontSize="11" fill="#333" transform={`translate(${M.l} ${height - 12})`}>
        <line x1="0" x2="22" y1="-4" y2="-4" stroke="#4472C4" strokeWidth="1.6" /><text x="27" y="0">P exp</text>
        <rect x="80" y="-9" width="22" height="10" fill="#4472C4" opacity="0.2" /><text x="107" y="0">± tol</text>
        <circle cx="160" cy="-4" r="4" fill="#70AD47" /><text x="168" y="0">OK</text>
        <circle cx="200" cy="-4" r="4" fill="#C00000" /><text x="208" y="0">FAIL</text>
        <rect x="250" y="-9" width="22" height="10" fill="#94a3b8" opacity="0.25" /><text x="277" y="0">deadband</text>
      </g>
    </svg>
  );
});
