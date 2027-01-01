// Quick answers for Ctrl+K: arithmetic ("33*1.1/sqrt(3)") and grid quantities ("50 MVA 33 kV" → I, Zbase;
// "5 MW cos 0.95" → S, Q; "8 % 100 MVA 33 kV" → Z in ohm; "2500 kVA in MVA"). Pure – no UI, no data (tests/qcalc.test.js).
// Three-phase, balanced, U = line-to-line voltage. The math of arithmetic comes from the caller (`ev`), so the module
// runs also when loaded from a modules folder.

const SQ3 = Math.sqrt(3);
const KIND = { VA: "S", W: "P", var: "Q", V: "U", A: "I", ohm: "Z" };
// prefixes a result may get (largest first); the value is shown with the biggest one that keeps it ≥ 1
const SCALES = { VA: [["G", 1e9], ["M", 1e6], ["k", 1e3], ["", 1]], W: [["G", 1e9], ["M", 1e6], ["k", 1e3], ["", 1]], var: [["G", 1e9], ["M", 1e6], ["k", 1e3], ["", 1]],
  V: [["k", 1e3], ["", 1], ["m", 1e-3]], A: [["k", 1e3], ["", 1], ["m", 1e-3]], ohm: [["M", 1e6], ["k", 1e3], ["", 1], ["m", 1e-3]] };
const UNIT_TXT = { ohm: "Ω" };

/** "874.8" – four significant digits, locale decimal mark */
export const num = (x, loc = "en-US") => {
  const v = Number(Number(x).toPrecision(4));
  return v.toLocaleString(loc, { maximumFractionDigits: 9, useGrouping: Math.abs(v) >= 10000 });
};

/** value in the base unit → { n, u } with a fitting prefix, e.g. 0.8748 kA → 874.8 A */
export function scaled(v, base) {
  const list = SCALES[base] || [["", 1]];
  const a = Math.abs(v);
  // milli only for really small values (0.87 Ω stays 0.87 Ω)
  const s = list.find(([p, f]) => a >= f && (p !== "m" || a < 0.1)) || list.find(([p]) => p === "") || list[list.length - 1];
  return { n: v / s[1], u: s[0] + (UNIT_TXT[base] || base) };
}
export const show = (v, base, loc) => { const s = scaled(v, base); return `${num(s.n, loc)} ${s.u}`; };

// one quantity: number + unit (prefix case matters: M = mega, m = milli for V / A / Ω, but mega for VA / W / var)
const UNIT = "(?:[GMkKgm]?(?:VA|var|W|V|A)|[GMkKm]?(?:Ω|ohm\\w*)|pu|p\\.u\\.|%)";
const NUM = "[-+]?(?:\\d+(?:[.,]\\d+)?|[.,]\\d+)";
const QTY = new RegExp(`(?<![\\w.,])(${NUM})\\s*(${UNIT})(?![A-Za-zΩ])`, "gi");
const PF = new RegExp(`(?:cos\\s*[φϕ]?|[φϕ]|pf|účinník\\w*|ucinnik\\w*|power\\s*factor)\\s*[=:]?\\s*(${NUM})`, "i");
const TARGET = new RegExp(`\\s(?:in|to|na|->|→)\\s*([GMkKgm]?(?:VA|var|W|V|A)|[GMkKm]?(?:Ω|ohm\\w*))\\s*$`, "i");
const toNum = s => Number(String(s).replace(",", "."));

/** "MVA" → { base: "VA", mult: 1e6 } · null when it is not a unit (or a bare lowercase "a" / "v" / "w": Slovak words) */
export function unitOf(raw) {
  const low = raw.toLowerCase();
  let base, pre;
  if (low.endsWith("var")) (base = "var", pre = raw.slice(0, -3));
  else if (low.endsWith("va")) (base = "VA", pre = raw.slice(0, -2));
  else if (/(?:ω|ohm\w*)$/.test(low)) (base = "ohm", pre = raw.replace(/(?:Ω|ohm\w*)$/i, ""));
  else if (low.endsWith("w")) (base = "W", pre = raw.slice(0, -1));
  else if (low.endsWith("v")) (base = "V", pre = raw.slice(0, -1));
  else if (low.endsWith("a")) (base = "A", pre = raw.slice(0, -1));
  else return null;
  if (!pre && ["V", "A", "W"].includes(base) && raw !== raw.toUpperCase()) return null;
  const power = base === "VA" || base === "var" || base === "W";
  const mult = pre === "" ? 1 : pre === "k" || pre === "K" ? 1e3 : pre === "M" ? 1e6 : pre === "G" || pre === "g" ? 1e9 : pre === "m" ? (power ? 1e6 : 1e-3) : null;
  return mult == null ? null : { base, mult };
}

/** quantities found in the text: [{ kind, v (base unit) }], the power factor and what is left of the text */
export function quantities(text) {
  let s = String(text);
  let pf = null;
  const pm = s.match(PF);
  if (pm) { const x = toNum(pm[1]); if (x > 0 && x <= 1) { pf = x; s = s.replace(pm[0], " "); } }
  const out = [];
  s = s.replace(QTY, (all, n, u) => {
    const x = toNum(n), low = u.toLowerCase();
    if (low === "%") { out.push({ kind: "rel", v: x / 100 }); return " "; }
    if (low === "pu" || low === "p.u.") { out.push({ kind: "rel", v: x }); return " "; }
    const un = unitOf(u);
    if (!un) return all;
    out.push({ kind: KIND[un.base], v: x * un.mult, base: un.base });
    return " ";
  });
  // symbols and words around the values ("Sk = 250 MVA at 33 kV", "Z: 21 ohm") are not left-overs
  const rest = s.replace(/\b(?:Sk|Sn|Sb|Un|Ub|Ik|Zb|Zk|Ikk)\b|\b[SPQUIZ]\b|[=:@]|\b(?:pri|at|and|a)\b/g, " ").replace(/\s+/g, " ").replace(/^[\s,;]+|[\s,;]+$/g, "");
  // "5 MW 0.95": a lone number between 0 and 1 next to a power is the power factor
  if (pf == null && /^(?:0?[.,]\d+|1)$/.test(rest) && out.some(q => ["S", "P", "Q"].includes(q.kind))) { pf = toNum(rest); return { list: out, pf, rest: "" }; }
  return { list: out, pf, rest };
}

const pick = (list, kind) => list.find(q => q.kind === kind)?.v;

/** what the quantities say: [{ key, sym, v, base, how }] – v in the base unit */
export function derive({ list, pf }) {
  const S = pick(list, "S"), P = pick(list, "P"), Q = pick(list, "Q"), U = pick(list, "U"), I = pick(list, "I"), Z = pick(list, "Z"), R = pick(list, "rel");
  if ([S, P, Q, U, I, Z].some(x => x != null && !(Math.abs(x) >= 0))) return [];
  const o = [];
  const add = (key, sym, v, base, how) => Number.isFinite(v) && o.push({ key, sym, v, base, how });
  // power triangle
  let s = S, p = P, q = Q;
  if (s == null && p != null && q != null) s = Math.hypot(p, q);
  if (s == null && p != null && pf) s = p / pf;
  if (s != null && p == null && pf) p = s * pf;
  if (q == null && s != null && p != null && s >= Math.abs(p)) q = Math.sqrt(s * s - p * p);
  const pfOut = pf ?? (s && p != null ? Math.abs(p) / s : null);
  if (S == null && s != null && (P != null || pf)) add("S", "S", s, "VA", P != null && Q != null ? "√(P² + Q²)" : "P / cos φ");
  if (P == null && p != null) add("P", "P", p, "W", "S · cos φ");
  if (Q == null && q != null && (S != null || P != null || pf)) add("Q", "Q", q, "var", "√(S² − P²)");
  if (pf == null && pfOut != null && [S, P, Q].filter(x => x != null).length >= 2) o.push({ key: "pf", sym: "cos φ", plain: pfOut, how: "P / S" });
  // current, impedance
  if (s != null && U) {
    add("I", "I", s / (SQ3 * U), "A", "S / (√3 · U)");
    add("Zb", "Zbase", U * U / s, "ohm", "U² / S");
  } else if (P != null && U && pf == null) add("I", "I", P / (SQ3 * U), "A", "P / (√3 · U), cos φ = 1");
  if (I != null && U && S == null) add("S", "S", SQ3 * U * I, "VA", "√3 · U · I");
  if (Z != null && U && S == null && I == null) add("S", "S", U * U / Z, "VA", "U² / Z");
  if (Z != null && U && S != null) { const zb = U * U / S; o.push({ key: "zpu", sym: "Z", plain: Z / zb, how: "Z / Zbase", pu: true }); }
  if (R != null && S != null && U != null) add("Zr", "Z", R * U * U / S, "ohm", "z · U² / S");
  return o;
}

/** the whole thing: text → [{ key, title, how, copy }] (best first); `ev(src)` evaluates arithmetic → number | null */
export function quick(text, { ev, loc = "en-US" } = {}) {
  const q = String(text || "").replace(/\s+/g, " ").trim();
  if (q.length < 2 || q.length > 120 || !/\d/.test(q)) return [];

  // 1) "2500 kVA in MVA"
  const tm = q.match(TARGET);
  if (tm) {
    const tu = unitOf(tm[1]);
    const { list, rest } = quantities(q.slice(0, tm.index));
    if (tu && list.length === 1 && !rest && list[0].base === tu.base) {
      const txt = `${num(list[0].v / tu.mult, loc)} ${tm[1].trim()}`;
      return [{ key: "cv", title: txt, how: "", copy: txt }];
    }
  }

  // 2) quantities: 50 MVA 33 kV · 5 MW cos 0.95 · 8 % 100 MVA 33 kV
  const qs = quantities(q);
  const kinds = qs.list.map(x => x.kind);
  if (qs.list.length && !qs.rest && new Set(kinds).size === kinds.length) {
    const out = [];
    for (const d of derive(qs)) {
      if (d.plain != null) out.push({ key: d.key, title: `${d.sym} = ${d.pu ? `${num(d.plain, loc)} pu (${num(d.plain * 100, loc)} %)` : num(d.plain, loc)}`, how: d.how, copy: num(d.plain, loc) });
      else { const txt = show(d.v, d.base, loc); out.push({ key: d.key, title: `${d.sym} = ${txt}`, how: d.how, copy: txt }); }
    }
    if (out.length) return out.sort((a, b) => (b.key === "Zr") - (a.key === "Zr")).slice(0, 5);
    // one quantity alone: the same value in the neighbouring units
    if (qs.list.length === 1 && qs.list[0].base && !qs.pf) {
      const { v, base } = qs.list[0];
      const all = (SCALES[base] || []).filter(([pre, f]) => pre === "" || (Math.abs(v / f) >= 0.01 && Math.abs(v / f) < 1e5)).map(([pre, f]) => `${num(v / f, loc)} ${pre}${UNIT_TXT[base] || base}`);
      return all.length > 1 ? [{ key: "units", title: all.join("  =  "), how: "", copy: all[0] }] : [];
    }
    return [];
  }

  // 3) arithmetic – also with one kind of unit: "33 kV * 1.1" → 36.3 kV
  if (!ev) return [];
  let expr = q, base = null;
  if (qs.list.length) {
    const bases = new Set(qs.list.map(x => x.base || ""));
    if (bases.size !== 1 || !qs.list[0].base) return [];
    base = qs.list[0].base;
    expr = q.replace(QTY, (all, n, u) => { const un = unitOf(u); return un ? `(${toNum(n) * un.mult})` : all; });
  }
  const fn = /\b(?:sqrt|abs|ln|log10|sin|cos|tan|atan|exp|min|max|round)\s*\(/i.test(expr);
  if (!fn && !/[-+*/^×÷√²]/.test(expr.replace(/^\s*[-+]/, ""))) return [];
  if (/^\d{1,4}[-./]\d{1,2}[-./]\d{1,4}$/.test(expr.trim())) return [];           // a date, not a subtraction
  const src = expr.replace(/×/g, "*").replace(/÷/g, "/").replace(/√\s*(\d+(?:[.,]\d+)?|\([^)]*\))/g, "sqrt($1)").replace(/²/g, "^2").replace(/(\d),(\d)/g, "$1.$2");
  if (/[^0-9a-z_+\-*/^().,\s]/i.test(src)) return [];
  let v;
  try { v = ev(src); } catch { return []; }
  if (v == null || !Number.isFinite(v)) return [];
  const res = base ? show(v, base, loc) : num(v, loc);
  return [{ key: "calc", title: `${q} = ${res}`, how: "", copy: res }];
}
