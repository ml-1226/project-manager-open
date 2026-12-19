// Comparison of two script runs – pure functions (no UI, no Tauri), tested in tests/compare.test.js.
// A run = { vals, snap: { dir, files:[{rel,size,ext,path}] }, log:[{t,line}] } (see history.js).

export const IMG_EXT = ["png", "svg", "jpg", "jpeg"];
export const TABLE_EXT = ["csv", "tsv", "xlsx"];
export const kindOf = ext => (IMG_EXT.includes(ext) ? "image" : TABLE_EXT.includes(ext) ? "table" : ext === "json" ? "json" : "text");

// ---------- numbers and delimited text ----------
const NUM = /^[-+]?(\d+([.,]\d*)?|[.,]\d+)([eE][-+]?\d+)?$/;
/** "1,25" / "1.25" / "1e-3" → number, anything else → NaN (empty text is NaN too) */
export function num(x) {
  if (typeof x === "number") return x;
  const s = String(x ?? "").replace(/[\s\u00a0]/g, "");
  return NUM.test(s) ? Number(s.replace(",", ".")) : NaN;
}

/** CSV / TSV text → { cols, rows }. Delimiter: ; (then decimal commas stay numbers), tab, or comma. Quotes "…" are respected. */
export function parseDelimited(text, maxRows = 20000) {
  const src = String(text ?? "").replace(/^\ufeff/, "");
  const first = src.split(/\r?\n/).find(l => l.trim()) || "";
  const outside = first.replace(/"[^"]*"/g, "");
  const d = outside.includes(";") ? ";" : outside.includes("\t") ? "\t" : ",";
  const rows = [];
  let row = [], cur = "", q = false;
  const endRow = () => { row.push(cur); cur = ""; if (row.some(c => c !== "")) rows.push(row); row = []; };
  for (let i = 0; i < src.length && rows.length <= maxRows; i++) {
    const c = src[i];
    if (q) {
      if (c === '"') { if (src[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c;
    } else if (c === '"' && cur === "") q = true;
    else if (c === d) { row.push(cur); cur = ""; }
    else if (c === "\n") endRow();
    else if (c !== "\r") cur += c;
  }
  if (cur !== "" || row.length) endRow();
  return tableOf(rows);
}

/** rows of cells (first row = header) → { cols, rows }; empty / duplicate header names get a unique name */
export function tableOf(rows) {
  if (!rows.length) return { cols: [], rows: [] };
  const width = Math.max(...rows.map(r => r.length));
  const seen = new Map();
  const cols = Array.from({ length: width }, (_, i) => {
    const base = String(rows[0][i] ?? "").trim() || "#" + (i + 1);
    const n = seen.get(base) || 0;
    seen.set(base, n + 1);
    return n ? `${base} (${n + 1})` : base;
  });
  return { cols, rows: rows.slice(1).map(r => cols.map((_, i) => (r[i] == null ? "" : String(r[i])))) };
}

/** JSON → table of flat paths: { cols: ["key","value"], rows } (arrays of numbers stay one value) */
export function flattenJson(text, maxRows = 5000) {
  let j;
  try { j = JSON.parse(text); } catch { return null; }
  const rows = [];
  const walk = (v, p) => {
    if (rows.length >= maxRows) return;
    if (v && typeof v === "object") {
      const ent = Array.isArray(v) ? v.map((x, i) => [String(i), x]) : Object.entries(v);
      if (!ent.length) rows.push([p, Array.isArray(v) ? "[]" : "{}"]);
      for (const [k, x] of ent) walk(x, p ? p + "." + k : k);
    } else rows.push([p || "(value)", v == null ? "" : String(v)]);
  };
  walk(j, "");
  return { cols: ["key", "value"], rows };
}

// ---------- table diff ----------
const uniqueCol = (t, i) => {
  const s = new Set();
  for (const r of t.rows) { const v = String(r[i] ?? "").trim(); if (v === "" || s.has(v)) return false; s.add(v); }
  return t.rows.length > 0;
};
/** the column that identifies a row (the first one that is unique in both tables), "" = match rows by position */
export function autoKey(a, b) {
  for (const c of a.cols) {
    const ia = a.cols.indexOf(c), ib = b.cols.indexOf(c);
    if (ib >= 0 && uniqueCol(a, ia) && uniqueCol(b, ib)) return c;
    break; // only the first column is a sensible row name; others are values
  }
  return "";
}

/** cell A → B: { a, b, changed, delta, rel } (numbers: changed when |Δ| > abs and > rel·max(|a|,|b|)) */
export function cellDiff(a, b, { rel = 0, abs = 0 } = {}) {
  const x = num(a), y = num(b);
  if (!Number.isNaN(x) && !Number.isNaN(y)) {
    const delta = y - x;
    const tol = Math.max(abs, rel * Math.max(Math.abs(x), Math.abs(y)));
    return { a, b, changed: Math.abs(delta) > tol, delta, rel: x !== 0 ? delta / Math.abs(x) : null };
  }
  const same = String(a ?? "").trim() === String(b ?? "").trim();
  return { a, b, changed: !same, delta: null, rel: null };
}

/** table A vs table B.
 *  → { key, cols (common, without the key), added[], removed[] (column names), rows:[{k, status, cells:[cell]}], counts } */
export function diffTables(a, b, opts = {}) {
  const key = opts.key === undefined || opts.key === "auto" ? autoKey(a, b) : opts.key;
  const common = a.cols.filter(c => b.cols.includes(c) && c !== key);
  const ia = Object.fromEntries(a.cols.map((c, i) => [c, i])), ib = Object.fromEntries(b.cols.map((c, i) => [c, i]));
  const cellsOf = (ra, rb) => common.map(c => cellDiff(ra[ia[c]], rb[ib[c]], opts));
  const rows = [];
  if (key && key in ia && key in ib) {
    const mb = new Map(b.rows.map(r => [String(r[ib[key]] ?? "").trim(), r]));
    const used = new Set();
    for (const ra of a.rows) {
      const k = String(ra[ia[key]] ?? "").trim();
      const rb = mb.get(k);
      if (!rb) { rows.push({ k, status: "removed", cells: common.map(c => ({ a: ra[ia[c]], b: "", changed: true, delta: null, rel: null })) }); continue; }
      used.add(k);
      const cells = cellsOf(ra, rb);
      rows.push({ k, status: cells.some(c => c.changed) ? "changed" : "same", cells });
    }
    for (const rb of b.rows) {
      const k = String(rb[ib[key]] ?? "").trim();
      if (!used.has(k) && !a.rows.some(r => String(r[ia[key]] ?? "").trim() === k)) rows.push({ k, status: "added", cells: common.map(c => ({ a: "", b: rb[ib[c]], changed: true, delta: null, rel: null })) });
    }
  } else {
    const n = Math.max(a.rows.length, b.rows.length);
    for (let i = 0; i < n; i++) {
      const ra = a.rows[i], rb = b.rows[i];
      if (ra && rb) { const cells = cellsOf(ra, rb); rows.push({ k: String(i + 1), status: cells.some(c => c.changed) ? "changed" : "same", cells }); }
      else if (ra) rows.push({ k: String(i + 1), status: "removed", cells: common.map(c => ({ a: ra[ia[c]], b: "", changed: true, delta: null, rel: null })) });
      else rows.push({ k: String(i + 1), status: "added", cells: common.map(c => ({ a: "", b: rb[ib[c]], changed: true, delta: null, rel: null })) });
    }
  }
  const counts = { same: 0, changed: 0, added: 0, removed: 0, cells: 0 };
  for (const r of rows) { counts[r.status]++; if (r.status === "changed") counts.cells += r.cells.filter(c => c.changed).length; }
  return {
    key: key && key in ia && key in ib ? key : "", cols: common,
    added: b.cols.filter(c => !a.cols.includes(c)), removed: a.cols.filter(c => !b.cols.includes(c)), rows, counts,
    same: !counts.changed && !counts.added && !counts.removed && !b.cols.some(c => !a.cols.includes(c)) && !a.cols.some(c => !b.cols.includes(c)),
  };
}

// ---------- values of inputs ----------
const asText = x => (Array.isArray(x) ? x.join(", ") : x == null ? "" : String(x));
/** form values of two runs → [{ key, label, a, b, changed }] in the order of the script's inputs (params from parseScript) */
export function diffVals(params, a = {}, b = {}) {
  const keys = params.length ? params.map(p => p.key) : [...new Set([...Object.keys(a), ...Object.keys(b)])];
  return keys.map(key => {
    const p = params.find(x => x.key === key);
    const [va, vb] = [a[key], b[key]];
    return { key, label: p?.label || key, group: p?.group || "", type: p?.type || "", a: va, b: vb, changed: asText(va) !== asText(vb) };
  }).filter(r => r.a !== undefined || r.b !== undefined);
}

// ---------- text / log lines ----------
/** line diff (LCS); at most `max` lines per side → [{ t: " " | "-" | "+", line }] */
export function diffLines(a, b, max = 1500) {
  const x = a.slice(-max), y = b.slice(-max);
  const n = x.length, m = y.length, w = m + 1;
  const L = new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i * w + j] = x[i] === y[j] ? L[(i + 1) * w + j + 1] + 1 : Math.max(L[(i + 1) * w + j], L[i * w + j + 1]);
  const out = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) { out.push({ t: " ", line: x[i] }); i++; j++; }
    else if (L[(i + 1) * w + j] >= L[i * w + j + 1]) out.push({ t: "-", line: x[i++] });
    else out.push({ t: "+", line: y[j++] });
  }
  while (i < n) out.push({ t: "-", line: x[i++] });
  while (j < m) out.push({ t: "+", line: y[j++] });
  return out;
}

/** numbers printed in a log differ (e.g. "losses 1.52 MW" → "losses 1.61 MW") – used to colour the changed lines */
export const changedLines = d => d.filter(l => l.t !== " ").length;

// ---------- files of two runs ----------
/** files of the two snapshots paired by relative name → [{ rel, ext, kind, a, b, status }] (status: both | removed | added) */
export function pairFiles(fa = [], fb = []) {
  const ma = new Map(fa.map(f => [f.rel, f])), mb = new Map(fb.map(f => [f.rel, f]));
  const rels = [...new Set([...ma.keys(), ...mb.keys()])].sort((p, q) => p.localeCompare(q, undefined, { numeric: true }));
  return rels.map(rel => {
    const a = ma.get(rel) || null, b = mb.get(rel) || null;
    const ext = (a || b).ext || (rel.match(/\.([^.]+)$/) || [])[1]?.toLowerCase() || "";
    return { rel, ext, kind: kindOf(ext), a, b, status: a && b ? "both" : a ? "removed" : "added" };
  });
}

/** a short label of a run for selects / lists */
export const runLabel = (r, loc) => new Date(r.at).toLocaleString(loc, { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" }) + (r.name ? " · " + r.name : "");

/** number for display: up to 6 significant digits, no trailing zeros */
export const fmtNum = x => (Number.isFinite(x) ? String(Number(x.toPrecision(6))) : "");
/** "+0.05 (+4.9 %)" */
export function fmtDelta(c) {
  if (c.delta == null) return "";
  const d = (c.delta > 0 ? "+" : "") + fmtNum(c.delta);
  return c.rel == null || !Number.isFinite(c.rel) ? d : `${d} (${c.rel > 0 ? "+" : ""}${(c.rel * 100).toFixed(Math.abs(c.rel) < 0.1 ? 2 : 1)} %)`;
}
