// Run one script for several cases (variants of its inputs) and put the results of all cases into ONE table.
// Pure logic (tested in tests/batch.test.js); the dialog is Batch.jsx, the runs go through runner.js.
//  - a case = { id, name, vals: { [inputKey]: text } } – only the inputs that differ between the cases (the "columns"); everything else comes from the form of the script
//  - the result values of a case are the "label = number" / "label: number" pairs of the script output (the last one of a label wins)
import { parseLimits, scanLog } from "./summary.js";
import { condOk } from "./spec.js";

const NUMRE = String.raw`[-+]?\d+(?:[.,]\d+)?(?:[eE][-+]?\d+)?`;
const LABEL_VAL = new RegExp(String.raw`([\p{L}][\p{L}\d_ .'/%()-]{0,40}?)\s*[:=]\s*(${NUMRE})`, "gu");
export const MAX_CASES = 200;
export const MAX_LABELS = 40;

const uid = () => "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const newCase = (name, vals = {}) => ({ id: uid(), name, vals: { ...vals } });

/** folder-safe name of a case */
export const sanitize = s => String(s || "").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "").slice(0, 60) || "case";

const decimals = x => { const m = String(x).toLowerCase().match(/(?:\.(\d+))?(?:e([-+]?\d+))?$/); return Math.max(0, (m?.[1] || "").length - (Number(m?.[2]) || 0)); };
/** from, to, step → numbers as text ("0.1, 0.2, 0.3"); step sign is fixed automatically, at most MAX_CASES values, no float noise */
export function rangeValues(from, to, step) {
  [from, to, step] = [from, to, step].map(x => String(x).trim().replace(",", "."));
  const a = Number(from), b = Number(to), s0 = Number(step);
  if (![a, b, s0].every(Number.isFinite) || s0 === 0) return [];
  const s = Math.abs(s0) * (b >= a ? 1 : -1), d = Math.max(decimals(from), decimals(to), decimals(step));
  const out = [];
  for (let i = 0; i < MAX_CASES; i++) {
    const x = a + i * s;
    if (s > 0 ? x > b + Math.abs(s) * 1e-9 : x < b - Math.abs(s) * 1e-9) break;
    out.push(String(Number(x.toFixed(d))));
  }
  return out;
}

const cell = v => String(v ?? "").trim();
const lc = s => cell(s).toLowerCase();
const NAME_HEAD = /^(name|názov|nazov|case|prípad|pripad|variant)$/i;

/** pasted table (from Excel: tab separated; also ; or ,) with a header row → { cols: [key], rows: [{ name, vals }], unknown: [header] }.
 *  Header = key or label of an input; a first column that is no input (or is called name / case / prípad) holds the case names. */
export function parsePaste(text, params) {
  const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n").filter(l => l.trim());
  if (lines.length < 2) return { cols: [], rows: [], unknown: [] };
  const sep = ["\t", ";", ","].find(c => lines[0].includes(c)) || "\t";
  const grid = lines.map(l => l.split(sep).map(cell));
  const head = grid[0];
  const byHead = h => params.find(p => lc(p.key) === lc(h) || lc(p.label) === lc(h));
  let nameAt = head.findIndex((h, i) => NAME_HEAD.test(h) || (i === 0 && !byHead(h)));
  if (nameAt > 0 && !NAME_HEAD.test(head[nameAt])) nameAt = -1;
  const colAt = [], unknown = [];
  head.forEach((h, i) => {
    if (i === nameAt) return;
    const p = byHead(h);
    if (p && !colAt.some(c => c.key === p.key)) colAt.push({ key: p.key, i });
    else if (h) unknown.push(h);
  });
  const rows = grid.slice(1, MAX_CASES + 1).map((r, n) => ({ name: (nameAt >= 0 && r[nameAt]) || "", vals: Object.fromEntries(colAt.map(c => [c.key, cell(r[c.i])])), n }));
  return { cols: colAt.map(c => c.key), rows, unknown };
}

const TRUE = /^(1|true|yes|áno|ano|x|✓|y)$/i;
/** the typed text of a case → value for applyValues (+ problems the user should see BEFORE the run: applyValues would silently keep the script's own value) */
export function coerce(p, raw) {
  const s = cell(raw);
  switch (p.type) {
    case "bool": return { v: TRUE.test(s) };
    case "float": case "int": {
      if (s === "") return p.optional ? { v: "" } : { problem: "empty" };
      const n = Number(s.replace(",", "."));
      return Number.isFinite(n) ? { v: n } : { problem: "number" };
    }
    case "floats": {
      const parts = s.split(s.includes(";") ? /[;\s]+/ : /[,\s]+/).filter(Boolean);
      return parts.length && parts.every(x => Number.isFinite(Number(x.replace(",", ".")))) ? { v: parts.map(x => x.replace(",", ".")).join(", ") } : { problem: "number" };
    }
    case "multi": case "plots": return { v: s.split(/[,;|]/).map(cell).filter(Boolean) };
    case "choice": {
      const o = (p.options || []).find(o => o.v === s || lc(o.l) === lc(s));
      return o ? { v: o.v } : (p.options || []).length ? { problem: "option" } : { v: s };
    }
    default: return { v: s };
  }
}

/** every case → { vals (form values of the whole run), problems: [{ key, problem }] }. `base` = form values of the script, `cols` = keys of the varied inputs */
export function planCases({ params, base, cols, cases }) {
  const by = new Map(params.map(p => [p.key, p]));
  return cases.map(c => {
    const vals = { ...base }, problems = [];
    for (const k of cols) {
      const p = by.get(k);
      if (!p || !condOk(p.when, vals)) continue;
      const r = coerce(p, c.vals?.[k]);
      if (r.problem) problems.push({ key: k, problem: r.problem }); else vals[k] = r.v;
    }
    return { vals, problems };
  });
}

/** output lines ([{t,line}] or strings) → { label: number } – the last value of a label wins, in order of the first appearance */
export function extractValues(log) {
  const out = {};
  for (const l of log || []) {
    if (typeof l === "object" && l && l.t && l.t !== "out") continue;
    const line = String(l?.line ?? l ?? "");
    if (/^[▶✓✗]/.test(line)) continue;
    for (const m of line.matchAll(LABEL_VAL)) {
      const label = m[1].trim().replace(/\s+/g, " ");
      const v = Number(m[2].replace(",", "."));
      if (!label || !Number.isFinite(v)) continue;
      if (!(label in out) && Object.keys(out).length >= MAX_LABELS) continue;
      out[label] = v;
    }
  }
  return out;
}

/** the fixed folder of a case: <output>/<case name>, unique inside the batch */
export function caseFolders(names) {
  const seen = new Map();
  return names.map((n, i) => {
    const b = sanitize(n || `case ${i + 1}`), k = b.toLowerCase(), c = (seen.get(k) || 0) + 1;
    seen.set(k, c);
    return c > 1 ? `${b} (${c})` : b;
  });
}

export const fmtNum = (v, dec = ".") => (typeof v === "number" ? String(Number(v.toPrecision(10))).replace(".", dec) : String(v ?? ""));

/** stored result rows → table { head, body: [[cell]], bad: [[bool]], cols } ; `labels` of the results = union of all rows (order of appearance).
 *  rows: [{ name, inputs: { key: text }, values: { label: n }, ok }]. limitsText (optional): values outside limits are marked. */
export function buildTable({ params, cols, rows, limitsText = "", dec = ".", labels: noLabel = "Case", status = "Status", okText = "OK", failText = "failed" }) {
  const by = new Map(params.map(p => [p.key, p]));
  const labels = [];
  for (const r of rows) for (const k of Object.keys(r.values || {})) if (!labels.includes(k) && labels.length < MAX_LABELS) labels.push(k);
  const { limits } = parseLimits(limitsText);
  const head = [noLabel, ...cols.map(k => by.get(k)?.label || k), ...labels, status];
  const bad = [], body = rows.map(r => {
    const flags = new Array(head.length).fill(false);
    let nBad = 0;
    if (limits.length && r.ok) {
      const res = scanLog(Object.entries(r.values || {}).map(([k, v]) => `${k}: ${v}`), limits);
      for (const f of res.findings) if (!f.ok) { const at = labels.indexOf(f.label); if (at >= 0) { flags[1 + cols.length + at] = true; nBad++; } }
    }
    nBad += r.ok ? r.fileBad || 0 : 0;   // values outside the limits in the CSV / Excel results of the case (details: row.fileBadList)
    if (!r.ok || nBad) flags[head.length - 1] = !r.ok || !!r.fileBad;
    bad.push(flags);
    return [r.name, ...cols.map(k => cell(r.inputs?.[k])), ...labels.map(k => (r.values && k in r.values ? fmtNum(r.values[k], dec) : "")),
      r.ok ? (nBad ? `${okText} (${nBad}⚠)` : okText) : failText];
  });
  return { head, body, bad, labels };
}

/** table → text for the clipboard (tab separated: pastes as a table into Excel and Word) */
export const toTsv = tb => [tb.head, ...tb.body].map(r => r.map(c => String(c).replace(/[\t\r\n]+/g, " ")).join("\t")).join("\n");
/** table → CSV (`sep` ";" with decimal comma for the Slovak Excel) */
export const toCsv = (tb, sep = ";") => [tb.head, ...tb.body].map(r => r.map(c => { const s = String(c); return new RegExp(`[${sep}"\\n\\r]`).test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(sep)).join("\r\n");
