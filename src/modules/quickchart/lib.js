// One-click chart: a table (CSV / xlsx / result of a script) → the best guess of X and Y columns → a diagram of the Diagrams module.
// Pure functions (no DOM, no Tauri), tested in tests/quickchart.test.js.
import { num } from "../scripts/compare.js";
import { newDiagram, newSeries, newCol } from "../diagrams/model.js";

export const MAX_POINTS = 2000;   // longer series are thinned (first and last point stay)
export const MAX_AUTO_Y = 6;      // how many Y columns are ticked by default
const TIME = /^(\d{1,3}):([0-5]?\d)(?::([0-5]?\d(?:[.,]\d+)?))?$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?/;

/** "hh:mm[:ss]" → seconds, NaN otherwise */
export function timeSec(s) {
  const m = TIME.exec(String(s ?? "").trim());
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number((m[3] || "0").replace(",", ".")) : NaN;
}
/** "2026-01-31" / "2026-01-31 10:30" → days since 1970 (fraction = time of day), NaN otherwise */
export function dateDays(s) {
  const m = DATE.exec(String(s ?? "").trim());
  if (!m) return NaN;
  const d = Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5;
  return Number.isNaN(d) ? NaN : d + ((+m[4] || 0) * 3600 + (+m[5] || 0) * 60 + (+m[6] || 0)) / 86400;
}
/** unit from a header: "U [pu]" / "P (MW)" → "pu" / "MW" */
export const unitOf = name => (/[[(]([^\])[(]{1,12})[\])]\s*$/.exec(String(name ?? "")) || [])[1] || "";
const median = a => { const s = a.filter(Number.isFinite).map(Math.abs).filter(v => v > 0).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };

/** every column: { i, name, kind: "num" | "time" | "date" | "text", vals (numbers, NaN = empty / not a number), n, mono, flat, scale } */
export function analyse(table) {
  const { cols = [], rows = [] } = table || {};
  return cols.map((name, i) => {
    const cells = rows.map(r => String(r[i] ?? "").trim());
    const filled = cells.filter(c => c !== "");
    const test = f => filled.length >= 2 && filled.filter(c => Number.isFinite(f(c))).length >= 0.8 * filled.length;
    const kind = test(num) ? "num" : test(timeSec) ? "time" : test(dateDays) ? "date" : "text";
    const f = kind === "num" ? num : kind === "time" ? timeSec : kind === "date" ? dateDays : () => NaN;
    const vals = cells.map(c => (c === "" ? NaN : f(c)));
    const ok = vals.filter(Number.isFinite);
    let up = 0;
    for (let k = 1; k < ok.length; k++) if (ok[k] >= ok[k - 1]) up++;
    return { i, name, kind, vals, n: ok.length, mono: ok.length > 2 && up >= 0.95 * (ok.length - 1) && ok[ok.length - 1] > ok[0], flat: ok.length > 0 && ok.every(v => v === ok[0]), scale: median(ok) };
  });
}

/** best guess: { x: column index | -1 (row number), ys: [column index], off: [numeric columns left unticked], info } */
export function autoPick(table) {
  const info = analyse(table);
  const x = info.find(c => c.kind === "time" || c.kind === "date")
    ?? (info[0]?.kind === "num" && info[0].mono && !info[0].flat ? info[0] : null);   // a number X only from the first column
  const cand = info.filter(c => c.kind === "num" && c !== x && c.n >= 2);
  const varying = cand.filter(c => !c.flat);
  const pool = varying.length ? varying : cand;
  // columns of a similar size go on one chart (U ≈ 1 next to P ≈ 100 would flatten the small one)
  const first = pool[0];
  const same = pool.filter(c => !first?.scale || !c.scale || (c.scale / first.scale < 10 && first.scale / c.scale < 10));
  const ys = same.slice(0, MAX_AUTO_Y);
  return { x: x ? x.i : -1, ys: ys.map(c => c.i), off: cand.filter(c => !ys.includes(c)).map(c => c.i), info };
}

/** thins an array of points to at most `max` (always keeps the first and the last) */
export function thin(pts, max = MAX_POINTS) {
  if (pts.length <= max) return pts;
  const out = [];
  for (let k = 0; k < max; k++) out.push(pts[Math.round((k * (pts.length - 1)) / (max - 1))]);
  return out;
}

/** diagram of the Diagrams module from a table; x = column index or -1 (row number), ys = column indexes */
export function buildDiagram(table, { x = -1, ys = [], title = "", name = "", info = analyse(table) } = {}) {
  const xc = x >= 0 ? info[x] : null;
  const xUnit = xc ? (xc.kind === "time" ? "s" : xc.kind === "date" ? "d" : unitOf(xc.name)) : "";
  let x0 = 0;
  if (xc?.kind === "date") x0 = Math.min(...xc.vals.filter(Number.isFinite));
  const series = ys.map((yi, k) => {
    const yc = info[yi];
    const pts = [];
    for (let r = 0; r < (table.rows || []).length; r++) {
      const a = xc ? xc.vals[r] : r + 1, b = yc.vals[r];
      if (Number.isFinite(a) && Number.isFinite(b)) pts.push([xc?.kind === "date" ? a - x0 : a, b]);
    }
    const p = thin(pts);
    const s = newSeries(k, {
      name: yc.name,
      cols: [newCol("x", xc ? xc.name : "#", xUnit), newCol("y", yc.name, unitOf(yc.name))],
      rows: p.map(([a, b]) => ({ x: a, y: b })),
    });
    s.marker = p.length <= 60;
    return s;
  });
  const units = [...new Set(ys.map(i => unitOf(info[i].name)))];
  const xLabel = !xc ? "#" : xc.kind === "time" ? `${xc.name} [s]` : xc.kind === "date" ? `${xc.name} [d]` : xc.name;
  const yLabel = ys.length === 1 ? info[ys[0]].name : units.length === 1 && units[0] ? `[${units[0]}]` : "";
  return newDiagram({
    name: name || title || "Chart", title: title || name || "", template: "",
    x: { label: xLabel, min: "", max: "", step: "" }, y: { label: yLabel, min: "", max: "", step: "" },
    legend: ys.length > 1 ? "bottom" : "none", series,
  });
}

/** name of a file without folder and extension */
export const baseName = p => String(p || "").split(/[\\/]/).pop().replace(/\.[^.]+$/, "");

/** the files of a run that can be charted */
export const CHART_EXT = ["csv", "tsv", "xlsx", "txt"];
export const chartable = files => (files || []).filter(f => CHART_EXT.includes(String(f.ext || "").toLowerCase()));
