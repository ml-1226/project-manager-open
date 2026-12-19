// Checks of a newly added input file – plain rules, no AI, nothing is changed by itself (tests/checks.test.js):
//  1. DUPLICATE: the same file (path / identical text / same size + name) or a very similar one (same name apart from the revision) is already in the project;
//  2. SUSPICIOUS CHANGE: a value found in the file (fault level, X/R, impedance, voltage, frequency, clearing time – findCandidates() of extract.js, i.e. numbers
//     that really stand in the text) differs a lot from the value of the same quantity in an earlier file / saved key value of the project (×2 and more; ×10 = "strong";
//     ≈ ×1000 = probably a unit slip MVA ↔ GVA, ms ↔ s); a minimum fault level above the maximum in one document;
//  Only the warning is stored (doc "input-checks"): who, what, where – the user dismisses it. Pure functions, the runner is guard.js.
import { toNum } from "./extract.js";

const REV = /\b(?:rev(?:ision)?[\s._-]*([a-z]|\d{1,3}[a-z]?)|v\s?(\d+(?:\.\d+)*)|issue[\s._-]*([a-z]|\d{1,3}))\b/i;
const REV_G = new RegExp(REV.source, "gi");
const extOf = n => (String(n || "").match(/\.([^.\\/]{1,6})$/)?.[1] || "").toLowerCase();
const baseOf = p => String(p || "").split(/[\\/]/).pop();

/** { key, tokens, rev, ext } of a file name: no extension, diacritics, "copy", "(1)", dates and the revision mark ("rev C", "v2", "issue 3") */
export function nameInfo(name) {
  const base = baseOf(name), ext = extOf(base);
  let s = base.replace(/\.[^.\\/]{1,6}$/, "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/_/g, " ");
  const m = s.match(REV);
  const rev = m ? String(m[1] || m[2] || m[3]).toUpperCase() : "";
  s = s.replace(REV_G, " ").replace(/\(\d+\)|\b(?:copy|kopia|final|signed|draft)\b/g, " ").replace(/\b\d{6,8}\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
  const tokens = s ? s.split(" ") : [];
  return { key: tokens.join(" "), tokens, rev, ext };
}

const jaccard = (a, b) => {
  const A = new Set(a), B = new Set(b);
  if (!A.size || !B.size) return 0;
  let n = 0; for (const x of A) if (B.has(x)) n++;
  return n / (A.size + B.size - n);
};

/** short fingerprint of the text of a document (letters and digits only, so layout / spacing does not matter); "" when there is not enough text */
export function fingerprint(pages) {
  const s = (pages || []).map(p => String(p.text || "")).join(" ").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  if (s.length < 200) return "";
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return s.length + ":" + h.toString(16);
}

const WHY_RANK = { path: 0, content: 1, same: 2, size: 3, samerev: 4, version: 5, similar: 6 };

/** rec = { path, name, size, fp } against the files already in the project [{ path, name, size, fp, inputId, inputName }]
 *  → [{ level: "high"|"medium", why: "path"|"content"|"same"|"size"|"samerev"|"version"|"similar", other, rev: [old, new] }] best first, at most 3 */
export function findDuplicates(rec, others) {
  const a = nameInfo(rec.name || rec.path), pl = String(rec.path || "").toLowerCase();
  const out = [];
  for (const o of others) {
    if (String(o.path || "").toLowerCase() === pl && (!o.inputId || o.inputId === rec.inputId)) continue;     // the file itself
    const b = nameInfo(o.name || o.path), sameExt = a.ext === b.ext, hasSize = rec.size > 0 && o.size > 0;
    const sim = jaccard(a.tokens, b.tokens), sameSize = hasSize && rec.size === o.size;
    let why = "", level = "medium";
    if (String(o.path || "").toLowerCase() === pl) { why = "path"; level = "high"; }
    else if (rec.fp && o.fp && rec.fp === o.fp) { why = "content"; level = "high"; }
    else if (sameSize && sameExt && sim >= 0.5) { why = "same"; level = "high"; }
    else if (sameSize && sameExt && rec.size >= 4096) why = "size";
    else if (sameExt && a.key && a.key === b.key) why = a.rev && a.rev === b.rev ? "samerev" : "version";
    else if (sameExt && a.tokens.length >= 3 && sim >= 0.8) why = "similar";
    if (why) out.push({ level, why, other: { path: o.path, name: baseOf(o.name || o.path), inputId: o.inputId || "", inputName: o.inputName || "" }, rev: [b.rev, a.rev] });
  }
  return out.sort((x, y) => (x.level === y.level ? 0 : x.level === "high" ? -1 : 1) || WHY_RANK[x.why] - WHY_RANK[y.why]).slice(0, 3);
}

// ---------- values ----------

/** quantity + number + unit → { dim, v } in a common unit, or null (unit unknown for the quantity) */
export function norm(key, num, unit) {
  const u = String(unit || "").toLowerCase().replace(/\./g, "");
  if (!Number.isFinite(num)) return null;
  if (key === "xr") return { dim: "-", v: num };
  if (key === "sc" || key === "sc_max" || key === "sc_min") {
    if (u === "mva") return { dim: "MVA", v: num };
    if (u === "gva") return { dim: "MVA", v: num * 1000 };
    if (u === "ka") return { dim: "kA", v: num };
    if (u === "a") return { dim: "kA", v: num / 1000 };
    return null;
  }
  if (key === "z") return u === "ω" || u === "ohm" || u === "ohms" ? { dim: "ohm", v: num } : u === "pu" ? { dim: "pu", v: num } : u === "%" ? { dim: "%", v: num } : null;
  if (key === "un") return u === "kv" ? { dim: "kV", v: num } : u === "v" ? { dim: "kV", v: num / 1000 } : null;
  if (key === "f") return u === "hz" ? { dim: "Hz", v: num } : null;
  if (key === "tclear") return u === "ms" ? { dim: "ms", v: num } : u === "s" ? { dim: "ms", v: num * 1000 } : null;
  return null;
}

/** saved key values of an input [{ key, value, unit, file, page }] → the same shape as findCandidates() ({ key, num, unit, value, page, file, src: "fact" }) */
export const factsToCands = (facts, inputName = "") => (facts || []).map(f => ({ key: f.key, num: toNum(f.value), unit: f.unit || "", value: String(f.value), page: f.page || 0, file: f.file || inputName, src: "fact" })).filter(c => c.key && Number.isFinite(c.num));

/** what is worth remembering from a document: the values with a quantity (≤ 24), trimmed to what the checks need */
export const keepCands = cands => (cands || []).filter(c => c.key && norm(c.key, c.num, c.unit)).slice(0, 24).map(c => ({ key: c.key, num: c.num, unit: c.unit, value: c.value, page: c.page }));

/** the quantities of the GRID (network operator data) whose change between two files of one project is worth a warning – voltage, frequency and clearing time differ
 *  legitimately from document to document (busbar, relay), so they are only extracted, not compared */
export const JUMP_KEYS = new Set(["sc_max", "sc_min", "sc", "xr", "z"]);

/** is a (new) against b (old) a jump? → null | { level, ratio, slip } */
function judge(a, b) {
  if (a === b) return null;
  if (a <= 0 || b <= 0) return { level: "high", ratio: 0, slip: false };
  const r = a / b, big = Math.max(r, 1 / r);
  if (big < 2) return null;
  const slip = big >= 900 && big <= 1100;
  return { level: big >= 10 ? "high" : "medium", ratio: r, slip };
}

/** values of the new file against the earlier ones (other files of the project, saved key values) – only values of the SAME quantity in the SAME unit
 *  family. A new value is a jump only when NO earlier value of that quantity is close to it (a document with several busbars lists several values).
 *  → [{ key, level, ratio, slip, now: cand, was: cand }] one per quantity (the biggest deviation) */
export function compareValues(now, before) {
  const best = new Map();
  for (const c of now || []) {
    const n = JUMP_KEYS.has(c.key) && norm(c.key, c.num, c.unit);
    if (!n) continue;
    const olds = (before || []).map(o => ({ o, n: norm(o.key, o.num, o.unit) })).filter(x => x.o.key === c.key && x.n && x.n.dim === n.dim);
    if (!olds.length) continue;
    let near = null;
    for (const x of olds) {
      const j = judge(n.v, x.n.v);
      if (!j) { near = null; break; }                                  // some earlier value is close → fine
      const dist = Math.abs(Math.log((n.v || 1e-9) / (x.n.v || 1e-9)));
      if (!near || dist < near.dist) near = { ...j, dist, was: x.o };
    }
    if (!near) continue;
    const score = near.dist;
    const cur = best.get(c.key);
    if (!cur || score > cur.score) best.set(c.key, { key: c.key, level: near.level, ratio: near.ratio, slip: near.slip, now: c, was: near.was, score });
  }
  return [...best.values()].map(({ score, ...r }) => r);
}

/** one document alone: the smallest "minimum fault level" larger than the largest "maximum" → { min, max } | null */
export function inconsistent(cands) {
  const vals = k => (cands || []).filter(c => c.key === k).map(c => ({ c, n: norm(k, c.num, c.unit) })).filter(x => x.n);
  for (const dim of ["MVA", "kA"]) {
    const mins = vals("sc_min").filter(x => x.n.dim === dim), maxs = vals("sc_max").filter(x => x.n.dim === dim);
    if (!mins.length || !maxs.length) continue;
    const lo = mins.reduce((a, x) => (x.n.v < a.n.v ? x : a)), hi = maxs.reduce((a, x) => (x.n.v > a.n.v ? x : a));
    if (lo.n.v > hi.n.v) return { min: lo.c, max: hi.c };
  }
  return null;
}

// ---------- the document of warnings ----------

export const DOC = "input-checks";
const MAX_WARN = 200, MAX_VALS = 300;
export const emptyDoc = () => ({ vals: {}, warns: [] });

/** one remembered file: its fingerprint and values (the baseline for the next file) */
export const valsKey = p => String(p || "").toLowerCase();

/** adds warnings (an id that exists – also a dismissed one – is not added again) and trims the document to a fixed size */
export function mergeDoc(doc, { vals = {}, warns = [] } = {}) {
  const d = { vals: { ...(doc?.vals || {}), ...vals }, warns: [...(doc?.warns || [])] };
  const have = new Set(d.warns.map(w => w.id));
  for (const w of warns) if (!have.has(w.id)) { d.warns.push(w); have.add(w.id); }
  if (d.warns.length > MAX_WARN) {
    const open = d.warns.filter(w => !w.dismissed), shut = d.warns.filter(w => w.dismissed);
    d.warns = [...shut.slice(Math.max(0, shut.length - Math.max(0, MAX_WARN - open.length))), ...open].slice(-MAX_WARN);
  }
  const keys = Object.keys(d.vals);
  if (keys.length > MAX_VALS) for (const k of keys.sort((a, b) => (d.vals[a].at || 0) - (d.vals[b].at || 0)).slice(0, keys.length - MAX_VALS)) delete d.vals[k];
  return d;
}

/** open warnings (not dismissed) of a project, worst first */
export const openWarns = (doc, projectId) => (doc?.warns || []).filter(w => w.projectId === projectId && !w.dismissed).sort((a, b) => (a.level === b.level ? (b.at || 0) - (a.at || 0) : a.level === "high" ? -1 : 1));
