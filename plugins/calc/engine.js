// The calculator's math: expression → tree → complex value (no eval), plus fraction / polar / engineering formats.
//   numbers 1.5 1,5 2e-3 · + - * × / ÷ ^ ! % ( ) · r∠θ (polar) · j or i · π e · ans · variables A B C D M x y
//   sin cos tan asin acos atan sinh cosh tanh asinh acosh atanh sqrt √ cbrt root(x;n) ln log logn(x;base) exp
//   abs arg conj re im ncr(n;r) npr(n;r) · "2π", "3(4+1)", "4j" multiply · a missing ")" at the end is fine
// "/" is a fraction (shown stacked), "÷" the same value written in a line.

const C = (re, im = 0) => ({ re, im });
const isReal = z => z.im === 0;
const tidy = z => {
  const m = Math.max(Math.abs(z.re), Math.abs(z.im), 1);
  return C(Math.abs(z.re) < 1e-12 * m ? 0 : z.re, Math.abs(z.im) < 1e-12 * m ? 0 : z.im);
};
// rounding dust next to a much bigger part (e^(jπ) = −1 + 1e-16j) – small values on their own stay
const snap = z => C(Math.abs(z.re) < 1e-13 * Math.abs(z.im) ? 0 : z.re, Math.abs(z.im) < 1e-13 * Math.abs(z.re) ? 0 : z.im);
const add = (a, b) => C(a.re + b.re, a.im + b.im);
const sub = (a, b) => C(a.re - b.re, a.im - b.im);
const mul = (a, b) => C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
function div(a, b) {
  if (isReal(a) && isReal(b)) { if (!b.re) throw new Error("÷0"); return C(a.re / b.re); }
  const d = b.re * b.re + b.im * b.im;
  if (!d) throw new Error("÷0");
  return C((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d);
}
const abs = z => Math.hypot(z.re, z.im);
const arg = z => Math.atan2(z.im, z.re);
const J = C(0, 1), ONE = C(1);
const exp = z => (isReal(z) ? C(Math.exp(z.re)) : C(Math.exp(z.re) * Math.cos(z.im), Math.exp(z.re) * Math.sin(z.im)));
function ln(z) {
  if (!z.re && !z.im) throw new Error("ln 0");
  return C(Math.log(abs(z)), arg(z));
}
function sqrt(z) {
  if (isReal(z)) return z.re >= 0 ? C(Math.sqrt(z.re)) : C(0, Math.sqrt(-z.re));
  const r = abs(z);
  return C(Math.sqrt((r + z.re) / 2), Math.sign(z.im) * Math.sqrt((r - z.re) / 2));
}
function pow(a, b) {
  if (isReal(a) && isReal(b) && (a.re >= 0 || Number.isInteger(b.re))) return C(a.re ** b.re);
  if (!a.re && !a.im) { if (b.re > 0) return C(0); throw new Error("0^"); }
  if (isReal(b) && Number.isInteger(b.re) && Math.abs(b.re) <= 64) {
    let r = ONE;
    for (let i = 0; i < Math.abs(b.re); i++) r = mul(r, a);
    return b.re < 0 ? div(ONE, r) : r;
  }
  return exp(mul(b, ln(a)));
}
function root(x, n) {
  if (isReal(x) && isReal(n) && x.re < 0 && Number.isInteger(n.re) && n.re % 2) return C(-((-x.re) ** (1 / n.re)));
  return pow(x, div(ONE, n));
}
const sin = z => (isReal(z) ? C(Math.sin(z.re)) : C(Math.sin(z.re) * Math.cosh(z.im), Math.cos(z.re) * Math.sinh(z.im)));
const cos = z => (isReal(z) ? C(Math.cos(z.re)) : C(Math.cos(z.re) * Math.cosh(z.im), -Math.sin(z.re) * Math.sinh(z.im)));
const sinh = z => (isReal(z) ? C(Math.sinh(z.re)) : C(Math.sinh(z.re) * Math.cos(z.im), Math.cosh(z.re) * Math.sin(z.im)));
const cosh = z => (isReal(z) ? C(Math.cosh(z.re)) : C(Math.cosh(z.re) * Math.cos(z.im), Math.sinh(z.re) * Math.sin(z.im)));
const inRange = z => isReal(z) && Math.abs(z.re) <= 1;
const asin = z => (inRange(z) ? C(Math.asin(z.re)) : mul(C(0, -1), ln(add(mul(J, z), sqrt(sub(ONE, mul(z, z)))))));
const acos = z => (inRange(z) ? C(Math.acos(z.re)) : sub(C(Math.PI / 2), asin(z)));
const atan = z => (isReal(z) ? C(Math.atan(z.re)) : mul(C(0, 0.5), ln(div(add(J, z), sub(J, z)))));
const asinh = z => (isReal(z) ? C(Math.asinh(z.re)) : ln(add(z, sqrt(add(mul(z, z), ONE)))));
const acosh = z => (isReal(z) && z.re >= 1 ? C(Math.acosh(z.re)) : ln(add(z, mul(sqrt(add(z, ONE)), sqrt(sub(z, ONE))))));
const atanh = z => (isReal(z) && Math.abs(z.re) < 1 ? C(Math.atanh(z.re)) : mul(C(0.5), ln(div(add(ONE, z), sub(ONE, z)))));
function whole(z, max = 170) {
  if (!isReal(z) || z.re < 0 || z.re > max || !Number.isInteger(z.re)) throw new Error("n!");
  return z.re;
}
const fact = n => { let f = 1; for (let i = 2; i <= n; i++) f *= i; return f; };
function npr(n, r) {
  const a = whole(n, 1e6), b = whole(r, 1e6);
  if (b > a) throw new Error("r > n");
  let p = 1;
  for (let i = 0; i < b; i++) p *= a - i;
  return p;
}

/** radians per unit of the chosen angle mode */
export const UNITS = { deg: Math.PI / 180, rad: 1, grad: Math.PI / 200 };

const FN = {
  sin: [1, (k, z) => tidy(sin(mul(z, C(k))))], cos: [1, (k, z) => tidy(cos(mul(z, C(k))))],
  tan: [1, (k, z) => { const a = mul(z, C(k)), c = tidy(cos(a)); return div(tidy(sin(a)), c); }],
  asin: [1, (k, z) => div(asin(z), C(k))], acos: [1, (k, z) => div(acos(z), C(k))], atan: [1, (k, z) => div(atan(z), C(k))],
  sinh: [1, (k, z) => sinh(z)], cosh: [1, (k, z) => cosh(z)], tanh: [1, (k, z) => div(sinh(z), cosh(z))],
  asinh: [1, (k, z) => asinh(z)], acosh: [1, (k, z) => acosh(z)], atanh: [1, (k, z) => atanh(z)],
  sqrt: [1, (k, z) => sqrt(z)], "√": [1, (k, z) => sqrt(z)], cbrt: [1, (k, z) => root(z, C(3))], root: [2, (k, x, n) => root(x, n)],
  ln: [1, (k, z) => ln(z)], exp: [1, (k, z) => exp(z)],
  log: [1, (k, z) => (isReal(z) && z.re > 0 ? C(Math.log10(z.re)) : div(ln(z), C(Math.LN10)))], logn: [2, (k, x, b) => div(ln(x), ln(b))],
  abs: [1, (k, z) => C(abs(z))], arg: [1, (k, z) => C(arg(z) / k)], conj: [1, (k, z) => C(z.re, -z.im)], re: [1, (k, z) => C(z.re)], im: [1, (k, z) => C(z.im)],
  npr: [2, (k, n, r) => C(npr(n, r))], ncr: [2, (k, n, r) => C(Math.round(npr(n, r) / fact(whole(r, 1e6))))],
};
const WORDS = [...Object.keys(FN).filter(w => w !== "√"), "ans", "pi"].sort((a, b) => b.length - a.length);
const WORD = new RegExp("^(" + WORDS.join("|") + ")", "i");

function tokenize(src) {
  const s = String(src).replace(/−/g, "-");
  const out = [];
  for (let i = 0; i < s.length; ) {
    if (/\s/.test(s[i])) { i++; continue; }
    const rest = s.slice(i);
    let m = rest.match(/^(\d+([.,]\d*)?|[.,]\d+)([eE][-+]?\d+)?/);
    if (m) { out.push({ n: Number(m[0].replace(",", ".")), src: m[0].replace(",", "."), at: i, end: (i += m[0].length) }); continue; }
    m = rest.match(WORD);
    if (m) { out.push({ w: m[0].toLowerCase(), at: i, end: (i += m[0].length) }); continue; }
    m = rest.match(/^([-+*×/÷^!%();∠√πejiABCDMxy])/);
    if (!m) throw new Error(rest[0]);
    out.push({ w: m[0], at: i, end: ++i });
  }
  return out;
}

/** places the cursor can stand: between tokens, but not between a function name and its "(" */
export function stops(src) {
  let tk;
  try { tk = tokenize(src); } catch { return [...Array(String(src).length + 1).keys()]; }
  const out = new Set([0, String(src).length]);
  tk.forEach((x, i) => {
    if (!(x.w in FN && tk[i + 1]?.w === "(")) out.add(x.end);
    if (x.n !== undefined) for (let c = x.at + 1; c < x.end; c++) out.add(c);
  });
  return [...out].sort((a, b) => a - b);
}

/** expression → tree. Unfinished input ("2+", "()/()") parses into "empty" boxes, so it can be shown while typing.
 *  Every node knows where it stands in the text (from, to) – the display puts the cursor there. */
export function parse(src) {
  const tk = tokenize(src);
  let p = 0;
  const is = w => tk[p]?.w === w;
  const eat = w => (is(w) ? (p++, true) : false);
  const CONST = { π: "π", pi: "π", e: "e", j: "j", i: "j", ans: "ans" };
  const VARS = ["A", "B", "C", "D", "M", "x", "y"];
  const startsAtom = () => { const x = tk[p]; return !!x && (x.n !== undefined || x.w === "(" || x.w in FN || x.w in CONST || VARS.includes(x.w)); };
  const pos = () => (p ? tk[p - 1].end : 0);
  const node = (o, from) => ({ ...o, from, to: Math.max(from, pos()) });
  const empty = () => ({ t: "empty", from: pos(), to: pos() });
  const two = (o, a, b, extra) => node({ t: "bin", o, a, b, ...extra }, a.from);
  const sum = () => { let a = product(); for (;;) { if (eat("+")) a = two("+", a, product()); else if (eat("-")) a = two("-", a, product()); else return a; } };
  const product = () => {
    let a = polar();
    for (;;) {
      const o = tk[p]?.w;
      if (o === "*" || o === "×" || o === "/" || o === "÷") { p++; a = two(o === "×" ? "*" : o, a, polar()); }
      else if (startsAtom()) a = two("*", a, polar(), { imp: true });
      else return a;
    }
  };
  const polar = () => { const a = unary(); return eat("∠") ? two("∠", a, unary()) : a; };
  const unary = () => {
    const from = tk[p]?.at ?? pos();
    if (eat("-")) { const a = unary(); return node({ t: "neg", a }, from); }
    return eat("+") ? unary() : power();
  };
  const power = () => { const a = postfix(); return eat("^") ? two("^", a, unary()) : a; };
  const postfix = () => { let a = atom(); for (;;) { if (eat("!")) a = node({ t: "post", o: "!", a }, a.from); else if (eat("%")) a = node({ t: "post", o: "%", a }, a.from); else return a; } };
  const atom = () => {
    const x = tk[p];
    if (!x || x.w === ")" || x.w === ";" || x.w === "∠") return empty();
    p++;
    const from = x.at;
    if (x.n !== undefined) return node({ t: "num", v: x.n, src: x.src }, from);
    if (x.w === "(") {
      const v = sum();
      if (!eat(")") && p < tk.length) throw new Error(")");
      return node({ t: "par", a: v }, from);
    }
    if (x.w in CONST) return node({ t: "const", n: CONST[x.w] }, from);
    if (VARS.includes(x.w)) return node({ t: "var", n: x.w }, from);
    if (x.w in FN) {
      if (x.w === "√" && !is("(")) { const a = unary(); return node({ t: "fn", n: "√", args: [a] }, from); }
      const args = [];
      if (eat("(")) {
        do args.push(sum()); while (eat(";"));
        if (!eat(")") && p < tk.length) throw new Error(")");
      } else args.push(unary());
      if (args.length > FN[x.w][0]) throw new Error(x.w + "( ; )");
      while (args.length < FN[x.w][0]) args.push(empty());
      return node({ t: "fn", n: x.w, args }, from);
    }
    throw new Error(x.w);
  };
  if (!tk.length) return empty();
  const tree = sum();
  if (p < tk.length) throw new Error(tk[p].w ?? tk[p].src);
  return tree;
}

export const complex = v => (typeof v === "number" ? C(v) : v && typeof v === "object" ? C(v.re || 0, v.im || 0) : C(0));

/** tree → complex {re, im}; throws on unfinished input, division by zero … */
export function compute(tree, { unit = "deg", ans = 0, vars = {} } = {}) {
  const k = UNITS[unit] || UNITS.deg;
  const ev = n => {
    switch (n.t) {
      case "num": return C(n.v);
      case "const": return n.n === "π" ? C(Math.PI) : n.n === "e" ? C(Math.E) : n.n === "j" ? J : complex(ans);
      case "var": return complex(vars[n.n]);
      case "par": return ev(n.a);
      case "neg": { const a = ev(n.a); return C(a.re ? -a.re : 0, a.im ? -a.im : 0); }
      case "post": { const a = ev(n.a); return n.o === "%" ? div(a, C(100)) : C(fact(whole(a))); }
      case "fn": return snap(FN[n.n][1](k, ...n.args.map(ev)));
      case "bin": {
        const a = ev(n.a), b = ev(n.b);
        if (n.o === "+") return add(a, b);
        if (n.o === "-") return sub(a, b);
        if (n.o === "*") return mul(a, b);
        if (n.o === "/" || n.o === "÷") return div(a, b);
        if (n.o === "∠") { const t = b.re * k; return mul(a, tidy(C(Math.cos(t), Math.sin(t)))); }
        return pow(a, b);
      }
      default: throw new Error("…");
    }
  };
  const v = snap(ev(tree));
  if (!Number.isFinite(v.re) || !Number.isFinite(v.im)) throw new Error("∞");
  return v;
}

/** text → number, or {re, im} when the result is complex */
export function evaluate(src, opt) {
  const v = compute(parse(src), opt);
  return v.im === 0 ? v.re : v;
}

// ---------- formats ----------
export function fmt(v, digits = 10, eng = false) {
  if (!Number.isFinite(v)) return "—";
  if (eng && v) {
    const e = Math.floor(Math.log10(Math.abs(v)) / 3) * 3;
    const m = Number((v / 10 ** e).toPrecision(digits));
    return e ? `${m}e${e}` : String(m);
  }
  return String(Number(v.toPrecision(digits)));
}

/** [numerator, denominator] when x is a "nice" fraction, else null */
export function fraction(x, maxDen = 10000) {
  if (!Number.isFinite(x) || Math.abs(x) > 1e9) return null;
  let h0 = 0, h1 = 1, k0 = 1, k1 = 0, v = Math.abs(x);
  for (let i = 0; i < 32; i++) {
    const a = Math.floor(v);
    [h0, h1] = [h1, a * h1 + h0];
    [k0, k1] = [k1, a * k1 + k0];
    if (k1 > maxDen) return null;
    if (Math.abs(Math.abs(x) - h1 / k1) <= 1e-11 * Math.max(1, Math.abs(x))) return [Math.sign(x) * h1 || 0, k1];
    v = 1 / (v - a);
  }
  return null;
}

/** one real number as { s: "0.5" } or { p, q, pi } for a stacked fraction (pi: p·π / q) */
export function realParts(v, { frac = false, eng = false, digits = 10 } = {}) {
  if (frac && v && !Number.isInteger(v)) {
    const f = fraction(v);
    if (f && f[1] > 1) return { p: f[0], q: f[1] };
    const g = fraction(v / Math.PI, 360);
    if (g && Math.abs(g[0]) <= 1000) return { p: g[0], q: g[1], pi: true };
  }
  return { s: fmt(v, digits, eng) };
}

const flat = r => {
  if (r.s !== undefined) return r.s;
  const top = r.pi ? (Math.abs(r.p) === 1 ? (r.p < 0 ? "-π" : "π") : r.p + "π") : String(r.p);
  return r.q === 1 ? top : `${top}/${r.q}`;
};

/** the value as parts to draw: [{ sign, num (realParts), suffix }] – rectangular "a + bj" or polar "r∠θ" */
export function valueParts(v, { form = "rect", unit = "deg", ...f } = {}) {
  const z = complex(v);
  if (form === "polar" && (z.im !== 0 || z.re < 0)) {
    return [{ num: realParts(abs(z), f) }, { sign: "∠", num: realParts(Number((arg(z) / UNITS[unit]).toPrecision(12)), f), suffix: unit === "deg" ? "°" : unit === "grad" ? "g" : "" }];
  }
  if (z.im === 0) return [{ num: realParts(z.re, f) }];
  const im = realParts(Math.abs(z.im), f);
  if (im.s === "1") im.s = "";
  if (z.re === 0) return [{ sign: z.im < 0 ? "-" : "", num: im, suffix: "j" }];
  return [{ num: realParts(z.re, f) }, { sign: z.im < 0 ? " − " : " + ", num: im, suffix: "j" }];
}

/** the value as plain text (copy, history, saved records) */
export const text = (v, opt) => valueParts(v, opt).map(x => `${x.sign || ""}${flat(x.num)}${x.suffix || ""}`).join("");

// ---------- exact results with roots, like a "natural display" calculator: (9√3 + 2√2) / 6 ----------
// a value = Map(radicand → rational coefficient), rationals as [numerator, denominator] in BigInt
const gcd = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };
const BIG = 10n ** 15n;
const rat = (n, d = 1n) => {
  if (!d) throw 0;
  const g = gcd(n, d) || 1n, s = d < 0n ? -1n : 1n;
  const r = [(s * n) / g, (s * d) / g];
  if (r[1] > BIG || r[0] > BIG || r[0] < -BIG) throw 0;
  return r;
};
const one = (r, rad = 1n) => new Map(r[0] ? [[rad, r]] : []);
const xadd = (a, b, sign = 1n) => {
  const out = new Map(a);
  for (const [rad, [n, d]] of b) {
    const o = out.get(rad) || [0n, 1n], r = rat(o[0] * d + sign * n * o[1], o[1] * d);
    if (r[0]) out.set(rad, r); else out.delete(rad);
  }
  return out;
};
const xmul = (a, b) => {
  let out = new Map();
  for (const [ra, [na, da]] of a) for (const [rb, [nb, db]] of b) {
    const g = gcd(ra, rb); // √a·√b = g·√(ab/g²) for square-free a, b
    out = xadd(out, one(rat(na * nb * g, da * db), (ra / g) * (rb / g)));
  }
  return out;
};
const xdiv = (a, b) => {
  if (!b.size || b.size > 2) throw 0;
  const terms = [...b];
  // multiply by the conjugate until the denominator has no root
  const conj = terms.length === 1 ? one([1n, 1n], terms[0][0]) : xadd(one(terms[0][1], terms[0][0]), one(terms[1][1], terms[1][0]), -1n);
  const den = xmul(b, conj);
  if (den.size !== 1 || !den.has(1n)) throw 0;
  const [n, d] = den.get(1n);
  return xmul(xmul(a, conj), one(rat(d, n)));
};
const rational = a => { if (!a.size) return [0n, 1n]; if (a.size === 1 && a.has(1n)) return a.get(1n); throw 0; };
const xsqrt = a => {
  const [n, d] = rational(a);
  if (n < 0n || n * d > 10n ** 12n) throw 0;
  let m = n * d, out = 1n;
  for (let f = 2n; f * f <= m; f++) while (m % (f * f) === 0n) { m /= f * f; out *= f; }
  return m ? one(rat(out, d), m) : new Map();
};
const fromNumber = v => { const f = fraction(v); if (!f) throw 0; return one(rat(BigInt(f[0]), BigInt(f[1]))); };
// sin / cos / tan of the usual angles
const SPECIAL = [[0.5, [[1n, 1n, 2n]]], [Math.SQRT2 / 2, [[2n, 1n, 2n]]], [Math.sqrt(3) / 2, [[3n, 1n, 2n]]], [1, [[1n, 1n, 1n]]], [Math.sqrt(3), [[3n, 1n, 1n]]], [Math.sqrt(3) / 3, [[3n, 1n, 3n]]],
  [(Math.sqrt(6) - Math.SQRT2) / 4, [[6n, 1n, 4n], [2n, -1n, 4n]]], [(Math.sqrt(6) + Math.SQRT2) / 4, [[6n, 1n, 4n], [2n, 1n, 4n]]]];
function special(v) {
  if (v === 0) return new Map();
  const hit = SPECIAL.find(([x]) => Math.abs(Math.abs(v) - x) < 1e-12);
  if (!hit) throw 0;
  const s = v < 0 ? -1n : 1n;
  return new Map(hit[1].map(([rad, n, d]) => [rad, [s * n, d]]));
}

/** exact value of the tree as { terms: [[radicand, numerator]], den } (numbers), or null when there is no exact form */
export function exact(tree, opt = {}) {
  const ev = n => {
    switch (n.t) {
      case "num": {
        const m = n.src.match(/^(\d*)\.?(\d*)$/);
        if (!m || (m[1] + m[2]).length > 12) throw 0;
        return one(rat(BigInt((m[1] + m[2]) || "0"), 10n ** BigInt(m[2].length)));
      }
      case "var": case "const": { if (n.t === "const" && n.n !== "ans") throw 0; const v = compute(n, opt); if (v.im) throw 0; return fromNumber(v.re); }
      case "par": return ev(n.a);
      case "neg": return xmul(ev(n.a), one([-1n, 1n]));
      case "post": return n.o === "%" ? xdiv(ev(n.a), one([100n, 1n])) : fromNumber(compute(n, opt).re);
      case "fn": {
        if (n.n === "sqrt" || n.n === "√") return xsqrt(ev(n.args[0]));
        if (n.n === "abs") { const v = ev(n.args[0]); return compute(n.args[0], opt).re < 0 ? xmul(v, one([-1n, 1n])) : v; }
        if (n.n === "sin" || n.n === "cos" || n.n === "tan") { const v = compute(n, opt); if (v.im) throw 0; return special(v.re); }
        throw 0;
      }
      case "bin": {
        if (n.o === "+") return xadd(ev(n.a), ev(n.b));
        if (n.o === "-") return xadd(ev(n.a), ev(n.b), -1n);
        if (n.o === "*") return xmul(ev(n.a), ev(n.b));
        if (n.o === "/" || n.o === "÷") return xdiv(ev(n.a), ev(n.b));
        if (n.o === "^") {
          const e = rational(ev(n.b));
          if (e[1] !== 1n || e[0] > 10n || e[0] < -10n) throw 0;
          const a = ev(n.a);
          let r = one([1n, 1n]);
          for (let i = 0n; i < (e[0] < 0n ? -e[0] : e[0]); i++) r = xmul(r, a);
          return e[0] < 0n ? xdiv(one([1n, 1n]), r) : r;
        }
        throw 0;
      }
      default: throw 0;
    }
  };
  try {
    const v = ev(tree);
    if (v.size > 3) return null;
    let den = 1n;
    for (const [, [, d]] of v) den = (den / gcd(den, d)) * d;
    const terms = [...v].map(([rad, [n, d]]) => [Number(rad), Number(n * (den / d))]).sort((a, b) => (a[0] === 1 ? -1 : b[0] === 1 ? 1 : b[0] - a[0]));
    if (den > 1000000n || terms.some(([rad, c]) => rad > 1e6 || Math.abs(c) > 1e6)) return null;
    return { terms, den: Number(den) };
  } catch (e) {
    if (e !== 0 && !(e instanceof Error)) throw e;
    return null;
  }
}

/** the numerator of an exact value as text: "9√3 + 2√2" */
export const exactTop = x => x.terms.length ? x.terms.map(([rad, c], i) => (i ? (c < 0 ? " − " : " + ") : c < 0 ? "−" : "") + (rad === 1 ? Math.abs(c) : (Math.abs(c) === 1 ? "" : Math.abs(c)) + "√" + rad)).join("") : "0";
export const exactText = x => (x.den === 1 ? exactTop(x) : `${x.terms.length > 1 ? `(${exactTop(x)})` : exactTop(x)}/${x.den}`);
