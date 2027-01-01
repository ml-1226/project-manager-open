// Small, safe formula language for computed columns (no eval):
//   numbers 1.5 2e-3, names (column keys / parameters), + - * / ^, unary -, ( ), comparisons < <= > >= == !=,
//   functions: sqrt abs min max round floor ceil exp ln log10 sin cos tan atan atan2 pi() if(c,a,b) def(a,b)
//   def(a, b) = a when a is not empty, else b (e.g. def(p, P): row P, else the diagram's P)
// parse(src) → AST · evaluate(ast, vars) → number | null · toExcel(ast, ref) → Excel formula text · names(ast)

import { t } from "./i18n.js";

const FN = {
  sqrt: [1, Math.sqrt, "SQRT"], abs: [1, Math.abs, "ABS"], exp: [1, Math.exp, "EXP"], ln: [1, Math.log, "LN"], log10: [1, Math.log10, "LOG10"],
  sin: [1, Math.sin, "SIN"], cos: [1, Math.cos, "COS"], tan: [1, Math.tan, "TAN"], atan: [1, Math.atan, "ATAN"], atan2: [2, Math.atan2, null],
  floor: [1, Math.floor, null], ceil: [1, Math.ceil, null], round: [-1, (a, d = 0) => Math.round(a * 10 ** d) / 10 ** d, "ROUND"],
  min: [-1, Math.min, "MIN"], max: [-1, Math.max, "MAX"], pi: [0, () => Math.PI, "PI"], if: [3, null, "IF"], def: [2, null, null],
};
export const FUNCTIONS = Object.keys(FN);

function tokenize(s) {
  const out = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    const num = s.slice(i).match(/^(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/);
    if (num) { out.push({ t: "n", v: Number(num[0]) }); i += num[0].length; continue; }
    const id = s.slice(i).match(/^[A-Za-z_][A-Za-z0-9_]*/);
    if (id) { out.push({ t: "id", v: id[0] }); i += id[0].length; continue; }
    const op = s.slice(i).match(/^(<=|>=|==|!=|[-+*/^(),<>])/);
    if (op) { out.push({ t: "op", v: op[0] }); i += op[0].length; continue; }
    throw new Error(t("exUnknownChar", { c }));
  }
  return out;
}

export function parse(src) {
  const tk = tokenize(String(src ?? ""));
  let p = 0;
  const peek = () => tk[p], eat = v => { if (tk[p]?.v === v) { p++; return true; } return false; };
  const need = v => { if (!eat(v)) throw new Error(t("exMissing", { v })); };
  const cmp = () => {
    let a = add();
    for (;;) {
      const o = peek()?.v;
      if (["<", "<=", ">", ">=", "==", "!="].includes(o)) { p++; a = { k: "bin", o, a, b: add() }; } else return a;
    }
  };
  const add = () => {
    let a = mul();
    for (;;) {
      if (eat("+")) a = { k: "bin", o: "+", a, b: mul() };
      else if (eat("-")) a = { k: "bin", o: "-", a, b: mul() };
      else return a;
    }
  };
  const mul = () => {
    let a = unary();
    for (;;) {
      if (eat("*")) a = { k: "bin", o: "*", a, b: unary() };
      else if (eat("/")) a = { k: "bin", o: "/", a, b: unary() };
      else return a;
    }
  };
  const unary = () => (eat("-") ? { k: "neg", a: unary() } : eat("+") ? unary() : pow());
  const pow = () => { const a = atom(); return eat("^") ? { k: "bin", o: "^", a, b: unary() } : a; };
  const atom = () => {
    const x = peek();
    if (!x) throw new Error(t("exIncomplete"));
    if (x.t === "n") { p++; return { k: "num", v: x.v }; }
    if (eat("(")) { const e = cmp(); need(")"); return e; }
    if (x.t === "id") {
      p++;
      if (eat("(")) {
        const name = x.v.toLowerCase();
        if (!FN[name]) throw new Error(t("exUnknownFn", { f: x.v }));
        const args = [];
        if (!eat(")")) { do args.push(cmp()); while (eat(",")); need(")"); }
        const n = FN[name][0];
        if (n >= 0 && args.length !== n) throw new Error(t("exArgs", { f: name, n }));
        return { k: "fn", n: name, args };
      }
      return { k: "var", v: x.v };
    }
    throw new Error(t("exUnexpected", { v: x.v }));
  };
  if (!tk.length) return null;
  const e = cmp();
  if (p < tk.length) throw new Error(t("exUnexpected", { v: tk[p].v }));
  return e;
}

const fin = r => (Number.isFinite(r) ? r : null);
const empty = v => v === null || v === undefined || v === "" || (typeof v === "number" && Number.isNaN(v));
/** value or null (empty input, division by zero, unknown name) */
export function evaluate(e, vars) {
  if (!e) return null;
  const ev = x => evaluate(x, vars);
  switch (e.k) {
    case "num": return e.v;
    case "var": { const v = vars && Object.prototype.hasOwnProperty.call(vars, e.v) ? vars[e.v] : null; if (empty(v)) return null; const n = Number(v); return Number.isFinite(n) ? n : null; }
    case "neg": { const a = ev(e.a); return a == null ? null : -a; }
    case "bin": {
      const a = ev(e.a), b = ev(e.b);
      if (a == null || b == null) return null;
      switch (e.o) {
        case "+": return fin(a + b); case "-": return fin(a - b); case "*": return fin(a * b);
        case "/": return b === 0 ? null : fin(a / b);
        case "^": { const r = a ** b; return Number.isFinite(r) ? r : null; }
        case "<": return +(a < b); case "<=": return +(a <= b); case ">": return +(a > b); case ">=": return +(a >= b);
        case "==": return +(a === b); case "!=": return +(a !== b);
      }
      return null;
    }
    case "fn": {
      if (e.n === "def") { const a = ev(e.args[0]); return a == null ? ev(e.args[1]) : a; }
      if (e.n === "if") { const c = ev(e.args[0]); return c == null ? null : c ? ev(e.args[1]) : ev(e.args[2]); }
      const args = e.args.map(ev);
      if (args.some(a => a == null)) return null;
      const r = FN[e.n][1](...args);
      return Number.isFinite(r) ? r : null;
    }
  }
  return null;
}
export const names = (e, out = new Set()) => {
  if (!e) return out;
  if (e.k === "var") out.add(e.v);
  for (const x of [e.a, e.b, ...(e.args || [])]) if (x) names(x, out);
  return out;
};

/** Excel formula (without "="); ref(name) → cell reference or null (unknown → 0) */
export function toExcel(e, ref) {
  const X = x => toExcel(x, ref);
  const P = x => (x.k === "bin" ? `(${X(x)})` : X(x));
  switch (e?.k) {
    case undefined: return '""';
    case "num": return String(e.v);
    case "var": return ref(e.v) ?? "0";
    case "neg": return `-${P(e.a)}`;
    case "bin": {
      const o = { "==": "=", "!=": "<>" }[e.o] || e.o;
      if (e.o === "/") return `IF(${X(e.b)}=0,"",${P(e.a)}/${P(e.b)})`;
      return `${P(e.a)}${o}${P(e.b)}`;
    }
    case "fn": {
      const a = e.args.map(X);
      if (e.n === "def") return `IF(${a[0]}="",${a[1]},${a[0]})`;
      if (e.n === "if") return `IF(${a[0]},${a[1]},${a[2]})`;
      if (e.n === "atan2") return `ATAN2(${a[1]},${a[0]})`; // Excel: ATAN2(x, y)
      if (e.n === "floor") return `ROUNDDOWN(${a[0]},0)`;
      if (e.n === "ceil") return `ROUNDUP(${a[0]},0)`;
      if (e.n === "round" && a.length === 1) return `ROUND(${a[0]},0)`;
      return `${FN[e.n][2]}(${a.join(",")})`;
    }
  }
  return "0";
}
