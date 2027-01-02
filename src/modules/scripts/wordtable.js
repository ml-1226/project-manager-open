// "Copy as a Word table": a result table of a script run (csv / xlsx / json) → a tidy report table.
// Pure functions (no UI, no Tauri) – tested in tests/wordtable.test.js. The UI is WordTable.jsx.
//   • units are read from the header ("U [kV]", "P (MW)", "Q_Mvar", "f / Hz") and written as "U [kV]" (or a unit row)
//   • numbers are rounded per column (default by unit: kV 2, MW 2, A 0, % 1, p.u. 3 …) with the decimal comma or point
//   • output: HTML (pastes into Word as a real table with borders and a shaded header) + tab-separated plain text
import { num } from "./compare.js";

/** lower-case → how the unit is written in a report */
export const UNITS = {
  kv: "kV", v: "V", mv: "MV",
  mw: "MW", kw: "kW", w: "W", gw: "GW",
  mvar: "Mvar", kvar: "kvar", var: "var",
  mva: "MVA", kva: "kVA", va: "VA",
  a: "A", ka: "kA",
  hz: "Hz", pu: "p.u.", "p.u.": "p.u.", "%": "%", percent: "%",
  deg: "°", "°": "°", rad: "rad",
  ohm: "Ω", "Ω": "Ω", mohm: "mΩ", "ohm/km": "Ω/km",
  km: "km", m: "m", s: "s", ms: "ms", min: "min", h: "h",
  mwh: "MWh", kwh: "kWh", mvarh: "Mvarh",
  uf: "µF", "µf": "µF", mf: "mF", mh: "mH", "µh": "µH", uh: "µH",
  "°c": "°C", degc: "°C",
};
/** default number of decimals by unit (canonical) */
const DEC = {
  kV: 2, V: 1, MV: 3, MW: 2, kW: 1, W: 0, GW: 3, Mvar: 2, kvar: 1, var: 0, MVA: 2, kVA: 1, VA: 0,
  A: 0, kA: 2, Hz: 3, "p.u.": 3, "%": 1, "°": 1, rad: 3, "Ω": 3, "mΩ": 1, "Ω/km": 3, km: 2, m: 1, s: 2, ms: 0, min: 1, h: 2,
  MWh: 2, kWh: 1, Mvarh: 2, "µF": 2, mF: 2, mH: 2, "µH": 2, "°C": 1,
};

const AMBIG = new Set(["a", "v", "w", "m", "s", "h", "min", "var", "mv", "gw"]);
const esc = s => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const canon = u => UNITS[String(u).trim().toLowerCase()] || null;

/** header text → { name, unit } ("U [kV]", "U (kV)", "U_kV", "U / kV", "U, kV"); unit "" when none is recognised.
 *  In brackets any text is a unit ("Loading [% of Ir]"); without brackets only the known units (so "Bus B" stays "Bus B"). */
export function splitHeader(h) {
  const s = String(h ?? "").trim();
  let m = s.match(/^(.*?)\s*[[(]\s*([^\])]+?)\s*[\])]\s*$/);
  if (m && m[1]) return { name: tidy(m[1]), unit: canon(m[2]) || m[2].trim() };
  m = s.match(/^(.*?\S)\s*(\/|,|_|\s)\s*([^\s/,_]+)$/);
  if (m) {
    const u = canon(m[3]);
    // one-letter units ("Case A", "Bus V") only behind _ or / – a plain space would eat ordinary words
    const loose = AMBIG.has(m[3].toLowerCase()) && !["_", "/"].includes(m[2]);
    if (u && !loose && /[A-Za-z0-9)]$/.test(m[1])) return { name: tidy(m[1]), unit: u };
  }
  return { name: tidy(s), unit: "" };
}
const tidy = s => String(s).replace(/_+/g, " ").replace(/\s+/g, " ").trim();

const roundHalfUp = (x, d) => {
  const a = Math.abs(x), str = String(a);
  let r;
  if (/e/i.test(str) || d > 12) r = Number(a.toFixed(d));
  else { const k = Math.round(Number(str + "e" + d)); r = /e/i.test(String(k)) ? Number(a.toFixed(d)) : Number(k + "e-" + d); }
  return (x < 0 ? -r : r);
};
/** number → text with a fixed number of decimals; decimal comma or point; optional thin-space grouping of thousands; "−0,00" → "0,00" */
export function fmtNumber(x, dec = 2, { comma = true, group = false } = {}) {
  if (!Number.isFinite(x)) return "";
  const d = Math.max(0, Math.min(10, dec | 0));
  const r = roundHalfUp(x, d);
  let s = Math.abs(r).toFixed(d);
  let [i, f = ""] = s.split(".");
  if (group && i.length > 4) i = i.replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");
  const neg = r < 0 && Number(s) !== 0;
  return (neg ? "−" : "") + i + (f ? (comma ? "," : ".") + f : "");
}

/** the column is numeric when more than half of its non-empty cells are numbers ("n/a" in a numeric column stays text) */
export function isNumericCol(table, i) {
  let n = 0, k = 0;
  for (const r of table.rows) { const v = String(r[i] ?? "").trim(); if (v === "") continue; k++; if (!Number.isNaN(num(v))) n++; }
  return k > 0 && n / k > 0.5;
}

/** decimals for a column when the user did not choose: by unit, else from the values (integers → 0, |x|<1 → 3, <100 → 2, else 1) */
export function autoDecimals(unit, values = []) {
  if (unit && unit in DEC) return DEC[unit];
  const v = values.map(num).filter(Number.isFinite);
  if (!v.length) return 0;
  if (v.every(x => Number.isInteger(x))) return 0;
  const mx = Math.max(...v.map(Math.abs));
  return mx < 1 ? 3 : mx < 100 ? 2 : 1;
}

/** the table → one line per column for the settings of the dialog: { idx, col, name, unit, numeric, dec: "auto" } */
export function planColumns(table) {
  return table.cols.map((col, idx) => ({ idx, col, ...splitHeader(col), numeric: isNumericCol(table, idx), dec: "auto", on: true }));
}

/** builds the report table.
 *  cfg = { [column name]: { on?: bool, title?: text, unit?: text, dec?: "auto" | 0..8 } }
 *  opts = { comma = true, group = false, unitRow = false, align = "right" | "center" | "left", maxRows = Infinity, empty = "" }
 *  → { head: [{ text, align }], units: [text] | null, rows: [[{ text, align, num }]], cols: [{ col, dec }], cut } */
export function buildTable(table, cfg = {}, opts = {}) {
  const { comma = true, group = false, unitRow = false, align = "right", maxRows = Infinity, empty = "" } = opts;
  const plan = planColumns(table).filter(p => cfg[p.col]?.on !== false);
  const cols = plan.map(p => {
    const c = cfg[p.col] || {};
    const unit = c.unit != null ? String(c.unit).trim() : p.unit;
    const title = c.title != null && String(c.title).trim() !== "" ? String(c.title).trim() : p.name;
    const vals = table.rows.map(r => r[p.idx]);
    const dec = c.dec == null || c.dec === "auto" || c.dec === "" ? autoDecimals(unit, p.numeric ? vals : []) : Math.max(0, Math.min(8, Number(c.dec) | 0));
    return { ...p, unit, title, dec, al: p.numeric ? align : "left" };
  });
  const head = cols.map(c => ({ text: c.unit && !unitRow ? `${c.title} [${c.unit}]` : c.title, align: c.numeric ? align : "left" }));
  const units = unitRow && cols.some(c => c.unit) ? cols.map(c => c.unit) : null;
  const src = table.rows.slice(0, maxRows);
  const rows = src.map(r => cols.map(c => {
    const raw = String(r[c.idx] ?? "").trim();
    if (raw === "") return { text: empty, align: c.al, num: false };
    const x = c.numeric ? num(raw) : NaN;
    return Number.isNaN(x) ? { text: raw, align: c.al, num: false } : { text: fmtNumber(x, c.dec, { comma, group }), align: c.al, num: true };
  }));
  return { head, units, rows, cols: cols.map(c => ({ col: c.col, dec: c.dec, unit: c.unit, title: c.title })), cut: Math.max(0, table.rows.length - src.length) };
}

const FONT = "font-family:Calibri,Arial,sans-serif;font-size:10pt";
/** HTML that Word pastes as a real table: thin borders, shaded bold header, numbers aligned, no wrapping inside numbers.
 *  opts = { caption = "", lines = "grid" | "horizontal" } */
export function toHtml(b, { caption = "", lines = "grid" } = {}) {
  const bd = lines === "horizontal" ? "border:none;border-bottom:0.5pt solid #7f7f7f" : "border:0.5pt solid #7f7f7f";
  const cell = (tag, c, extra = "") => `<${tag} style="${bd};padding:2pt 6pt;text-align:${c.align};vertical-align:middle;${extra}">${esc(c.text)}</${tag}>`;
  const th = "background:#d9e2f3;font-weight:bold;", thu = "background:#d9e2f3;font-style:italic;";
  const out = [];
  if (caption) out.push(`<p style="${FONT};margin:0 0 4pt 0;font-weight:bold">${esc(caption)}</p>`);
  out.push(`<table style="border-collapse:collapse;${FONT}">`);
  out.push("<thead><tr>" + b.head.map(c => cell("th", c, th)).join("") + "</tr>");
  if (b.units) out.push("<tr>" + b.head.map((c, i) => cell("th", { text: b.units[i], align: c.align }, thu)).join("") + "</tr>");
  out.push("</thead><tbody>");
  for (const r of b.rows) out.push("<tr>" + r.map(c => cell("td", c, c.num ? "white-space:nowrap;" : "")).join("") + "</tr>");
  out.push("</tbody></table>");
  return out.join("");
}

/** plain text (tab-separated – pastes into Excel / a text editor); caption on the first line */
export function toText(b, { caption = "" } = {}) {
  const line = a => a.map(x => String(x ?? "").replace(/[\t\r\n]+/g, " ")).join("\t");
  return [caption, line(b.head.map(h => h.text)), b.units && line(b.units), ...b.rows.map(r => line(r.map(c => c.text)))].filter(x => x !== "" && x != null && x !== false).join("\n");
}

/** the built table (buildTable) as a sheet of the export window (preview, Excel, PDF, 🖨 Print): title, caption, shaded header that repeats
 *  on every printed page, numbers aligned as chosen, light stripes, column widths from the content.
 *  opts = { title, caption, name, cutNote } – cutNote = text of the last line when rows were left out (b.cut > 0) */
export function tableSheet(b, { title = "", caption = "", name = "Results", cutNote = "" } = {}) {
  const cells = [];
  let r = 0;
  const put = (col, v, fmt) => cells.push({ r, c: col, v, fmt });
  if (title) { put(0, title, { bold: true, size: 16 }); r++; }
  if (caption) { put(0, caption, { italic: true }); r++; }
  if (title || caption) r++;
  const from = r;
  b.head.forEach((h, i) => put(i, h.text, { bold: true, border: true, bg: "1F3B73", color: "FFFFFF", wrap: true, align: h.align === "right" ? "right" : h.align === "center" ? "center" : "left" }));
  r++;
  if (b.units) { b.head.forEach((h, i) => put(i, b.units[i] || "", { border: true, italic: true, align: h.align === "right" ? "right" : h.align === "center" ? "center" : "left" })); r++; }
  const to = r;
  b.rows.forEach((row, k) => {
    row.forEach((c, i) => put(i, c.text, { border: true, align: c.align, ...(k % 2 ? { bg: "F3F6FB" } : {}) }));
    r++;
  });
  if (b.cut > 0 && cutNote) { put(0, cutNote, { italic: true }); r++; }
  // width of a column: the longest text (header words may wrap), 7–45 characters
  const cols = b.head.map((h, i) => {
    const w = Math.max(Math.min(String(h.text).length, 14), String(b.units?.[i] || "").length, ...b.rows.map(x => String(x[i]?.text ?? "").length));
    return Math.max(7, Math.min(45, Math.ceil(w * 1.15) + 2));
  });
  return { name: String(name).replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || "Results", cols, cells, repeatRows: [from, to] };
}
