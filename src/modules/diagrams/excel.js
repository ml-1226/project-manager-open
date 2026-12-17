// Excel export of a diagram: parameters, one block of columns per series (inputs as values, formula columns
// as real Excel formulas), and a native scatter chart.
import { calcRows, compile, paramVals } from "./model.js";
import { toExcel } from "../../core/expr.js";

const L = c => { let s = ""; c += 1; while (c > 0) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = Math.floor((c - 1) / 26); } return s; };
const nz = v => (v === "" || v == null || Number.isNaN(Number(v)) ? undefined : Number(v));
const safeSheet = s => (String(s || "Diagram").replace(/[[\]:*?/\\]/g, " ").trim() || "Diagram").slice(0, 31);

export function sheetSpec(d) {
  const cells = [], head = { bold: true, border: true, align: "center", bg: "D9E1F2", wrap: true };
  const unitF = { italic: true, border: true, align: "center", color: "595959" };
  const n4 = { border: true, num: "0.0000", align: "center" }, inF = { ...n4, bg: "FFF2CC" };
  cells.push({ r: 0, c: 0, v: d.title || d.name, fmt: { bold: true, size: 13 } });
  if (d.subtitle) cells.push({ r: 1, c: 0, v: d.subtitle, fmt: { italic: true } });
  // parameters: label | key | value | unit
  const pRow = {}, P = paramVals(d);
  let r = 2;
  (d.params || []).forEach(p => {
    cells.push({ r, c: 0, v: p.label || p.key, fmt: { bold: true } }, { r, c: 1, v: p.key, fmt: { color: "7F7F7F" } },
      { r, c: 2, v: P[p.key] ?? "", fmt: inF }, { r, c: 3, v: p.unit || "" });
    pRow[p.key] = `$C$${r + 1}`;
    r++;
  });
  const top = r + 1;
  let col = 0, maxRows = 0;
  const series = [];
  (d.series || []).forEach(s => {
    const cols = s.cols || [], rows = calcRows(d, s);
    cells.push({ r: top, c: col, v: s.name, fmt: { bold: true, color: String(s.color || "#000").slice(1) } });
    cols.forEach((c, j) => {
      cells.push({ r: top + 1, c: col + j, v: c.label || c.key, fmt: head });
      cells.push({ r: top + 2, c: col + j, v: c.unit || "", fmt: unitF });
    });
    rows.forEach((row, i) => {
      const R = top + 3 + i, ex = R + 1;
      const ref = name => { const j = cols.findIndex(c => c.key === name); return j >= 0 ? L(col + j) + ex : pRow[name] ?? null; };
      cols.forEach((c, j) => {
        const f = String(c.f || "").trim();
        if (f) {
          const { ast } = compile(f);
          cells.push(ast ? { r: R, c: col + j, f: "=" + toExcel(ast, ref), v: row[c.key] ?? undefined, fmt: n4 } : { r: R, c: col + j, v: "", fmt: n4 });
        } else {
          const raw = s.rows[i]?.[c.key];
          cells.push({ r: R, c: col + j, v: raw === "" || raw == null || Number.isNaN(Number(raw)) ? (raw ?? "") : Number(raw), fmt: inF });
        }
      });
    });
    maxRows = Math.max(maxRows, rows.length);
    const xi = cols.findIndex(c => c.key === s.x), yi = cols.findIndex(c => c.key === s.y);
    if (rows.length && xi >= 0 && yi >= 0 && s.visible !== false) {
      const xr = s.closed && rows.length > 2 ? rows.length : rows.length;
      series.push({ name: s.name, x: [top + 3, col + xi, top + 2 + xr, col + xi], y: [top + 3, col + yi, top + 2 + xr, col + yi],
        color: s.color, marker: !!s.marker, dash: !!s.dash, width: Number(s.width) || 1.25 });
    }
    col += cols.length + 1;
  });
  const chart = { title: d.title || d.name, at: [top + 5 + maxRows, 0], w: Number(d.w) || 760, h: Number(d.h) || 480, series,
    x: { name: d.x?.label || "", min: nz(d.x?.min), max: nz(d.x?.max), step: nz(d.x?.step) }, y: { name: d.y?.label || "", min: nz(d.y?.min), max: nz(d.y?.max), step: nz(d.y?.step) } };
  return { name: safeSheet(d.name), cols: Array.from({ length: Math.max(col, 4) }, (_, i) => (i === 0 ? 22 : 13)), cells, charts: series.length ? [chart] : [] };
}
/** several diagrams: unique sheet names */
export function bookSpec(list) {
  const seen = new Map();
  return { sheets: list.map(d => {
    const s = sheetSpec(d);
    let name = s.name, i = 2;
    while (seen.has(name.toLowerCase())) name = s.name.slice(0, 27) + " (" + i++ + ")";
    seen.set(name.toLowerCase(), 1);
    return { ...s, name };
  }) };
}
