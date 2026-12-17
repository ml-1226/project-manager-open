// Grid-code formulas of the calculator.
// fields: [key, label (i18n key "clc…" or a plain symbol), unit, example, only in mode] · run(numbers, mode, variant) → rows [name, value, unit]
import { text } from "./engine.js";

const num = v => (v === "" || v == null ? NaN : Number(String(v).replace(",", ".")));
const outside = (d, db) => (Math.abs(d) <= db ? 0 : d - Math.sign(d) * db); // what is left of a deviation behind the deadband

export const FORMULAS = {
  droopf: {
    icon: "〰️", name: "clcDroopF", modes: [["find", "ΔP"], ["s", "s"]],
    eq: "Δf = f − fₙ (− deadband) · ΔP = −(Δf/fₙ)/(s/100)·P_ref · s = −(Δf/fₙ)/(ΔP/P_ref)·100",
    fields: [["fn", "fₙ", "Hz", "50"], ["f", "f", "Hz", "50.5"], ["db", "clcDeadband", "± Hz", "0.2"], ["s", "clcDroop", "%", "5", "find"], ["dpm", "clcDpMeas", "MW", "", "s"], ["pref", "P_ref (Pmax)", "MW", "100"], ["p0", "P₀ (setpoint)", "MW", "80"]],
    run: (v, mode) => {
      const df = outside(v.f - v.fn, v.db || 0);
      if (mode === "s") return [["Δf", df, "Hz"], ["clcDroop", (-(df / v.fn) / (v.dpm / v.pref)) * 100, "%"], ["P", v.p0 + v.dpm, "MW"]];
      const dp = (-(df / v.fn) / (v.s / 100)) * v.pref;
      return [["Δf", df, "Hz"], ["ΔP", dp, "MW"], ["ΔP / P_ref", (dp / v.pref) * 100, "%"], ["P = P₀ + ΔP", v.p0 + dp, "MW"]];
    },
  },
  droopu: {
    icon: "⚡", name: "clcDroopU", modes: [["find", "ΔQ"], ["s", "s"]],
    eq: "ΔU = U − U_set (− deadband) · ΔQ = −(ΔU/Uₙ)/(s/100)·Q_ref · s = −(ΔU/Uₙ)/(ΔQ/Q_ref)·100", note: "clcSignQ",
    fields: [["un", "Uₙ", "kV", "110"], ["u", "U", "kV", "113.3"], ["uset", "U_set", "kV", "110"], ["db", "clcDeadband", "± kV", "0"], ["s", "clcDroop", "%", "4", "find"], ["dqm", "clcDqMeas", "Mvar", "", "s"], ["qref", "Q_ref (Qmax)", "Mvar", "33"], ["q0", "Q₀", "Mvar", "0"], ["qlim", "clcQlim", "± Mvar", ""]],
    run: (v, mode) => {
      const du = outside(v.u - v.uset, v.db || 0), q0 = v.q0 || 0;
      const head = [["ΔU", du, "kV"], ["ΔU / Uₙ", (du / v.un) * 100, "%"]];
      if (mode === "s") return [...head, ["clcDroop", (-(du / v.un) / (v.dqm / v.qref)) * 100, "%"], ["Q", q0 + v.dqm, "Mvar"]];
      const dq = (-(du / v.un) / (v.s / 100)) * v.qref;
      let q = q0 + dq;
      const lim = v.qlim > 0 && Math.abs(q) > v.qlim;
      if (lim) q = Math.sign(q) * v.qlim;
      return [...head, ["ΔQ", dq, "Mvar"], [lim ? "clcQlimited" : "Q = Q₀ + ΔQ", q, "Mvar"]];
    },
  },
  kfactor: {
    icon: "🎯", name: "clcK", modes: [["find", "ΔIq"], ["k", "k"]], variants: [["full", "clcKfull"], ["minus", "clcKminus"]],
    eq: "ΔU = U_pre − U (p.u.) · ΔIq = k·ΔU · Iq = Iq₀ + ΔIq (± I_max) · k = ΔIq/ΔU", note: "clcKnote",
    fields: [["upre", "U_pre", "p.u.", "1"], ["u", "U (retained)", "p.u.", "0.5"], ["db", "clcDeadband", "p.u.", "0.1"], ["k", "k", "–", "2", "find"], ["diqm", "clcDiqMeas", "p.u.", "", "k"], ["iq0", "Iq₀", "p.u.", "0"], ["imax", "I_max", "p.u.", "1"], ["sn", "Sₙ", "MVA", ""], ["un", "Uₙ", "kV", ""]],
    run: (v, mode, variant) => {
      const du = v.upre - v.u, db = v.db || 0, active = Math.abs(du) > db;
      const dueff = !active ? 0 : variant === "minus" ? outside(du, db) : du;
      const iq0 = v.iq0 || 0, inom = v.sn > 0 && v.un > 0 ? (v.sn * 1000) / (Math.sqrt(3) * v.un) : NaN;
      const head = [["ΔU", du, "p.u."], ["clcActive", active ? "clcYes" : "clcNo", ""], ["clcDuUsed", dueff, "p.u."]];
      if (mode === "k") return [...head, ["k", v.diqm / dueff, "–"], ["Iq", iq0 + v.diqm, "p.u."]];
      const diq = v.k * dueff;
      let iq = iq0 + diq;
      const lim = v.imax > 0 && Math.abs(iq) > v.imax;
      if (lim) iq = Math.sign(iq) * v.imax;
      return [...head, ["ΔIq", diq, "p.u."], [lim ? "clcIqLimited" : "Iq = Iq₀ + ΔIq", iq, "p.u."], ...(Number.isFinite(inom) ? [["Iₙ", inom, "A"], ["Iq", iq * inom, "A"]] : [])];
    },
  },
  power: {
    icon: "🔺", name: "clcPower", modes: [["cos", "P + cos φ"], ["q", "P + Q"]], given: true,
    eq: "S = √(P² + Q²) · Q = P·tan(acos cos φ) · I = S/(√3·U)",
    fields: [["p", "P", "MW", "50"], ["cos", "cos φ", "–", "0.95", "cos"], ["q", "Q", "Mvar", "16.4", "q"], ["u", "U", "kV", "110"]],
    run: (v, mode) => {
      const q = mode === "q" ? v.q : v.p * Math.tan(Math.acos(v.cos)), s = Math.hypot(v.p, q);
      return [["S", s, "MVA"], ["Q", q, "Mvar"], ["cos φ", v.p / s, "–"], ["φ", (Math.atan2(q, v.p) * 180) / Math.PI, "°"], ["I", (s * 1000) / (Math.sqrt(3) * v.u), "A"]];
    },
  },
  grid: {
    icon: "🏗️", name: "clcGrid",
    eq: "Z = U²/Sk · R = Z·cos ψ, X = Z·sin ψ, ψ = atan(X/R) · ΔU ≈ (R·ΔP + X·ΔQ)/U² · SCR = Sk/Pₙ · Ik = Sk/(√3·U)", note: "clcGridNote",
    fields: [["sk", "Sk″", "MVA", "1500"], ["xr", "X/R", "–", "10"], ["u", "U", "kV", "110"], ["pn", "Pₙ", "MW", "100"], ["dp", "ΔP", "MW", "100"], ["dq", "ΔQ", "Mvar", "0"]],
    run: v => {
      const z = (v.u * v.u) / v.sk, psi = Math.atan(v.xr), r = z * Math.cos(psi), x = z * Math.sin(psi);
      return [["SCR", v.sk / v.pn, "–"], ["Ik″", v.sk / (Math.sqrt(3) * v.u), "kA"], ["R", r, "Ω"], ["X", x, "Ω"], ["|Z|∠ψ", text({ re: r, im: x }, { form: "polar", digits: 5 }), "Ω"], ["ΔU / U", ((r * (v.dp || 0) + x * (v.dq || 0)) / (v.u * v.u)) * 100, "%"]];
    },
  },
  quad: {
    icon: "𝑥²", name: "clcQuad",
    eq: "a·x² + b·x + c = 0 · x = (−b ± √(b² − 4ac)) / 2a",
    fields: [["a", "a", "", "1"], ["b", "b", "", "2"], ["c", "c", "", "5"]],
    run: v => {
      if (!v.a) return [["x", v.b ? -v.c / v.b : NaN, ""]];
      const d = v.b * v.b - 4 * v.a * v.c, r = Math.sqrt(Math.abs(d)) / (2 * v.a), m = -v.b / (2 * v.a) || 0;
      const x = sign => (d >= 0 ? m + sign * r : text({ re: m, im: sign * r }, { digits: 8 }));
      return [["D = b² − 4ac", d, ""], ["x₁", x(1), ""], ["x₂", x(-1), ""]];
    },
  },
};

export const defaults = k => Object.fromEntries(FORMULAS[k].fields.map(f => [f[0], f[3]]));
export const runFormula = (k, inputs, mode, variant) => {
  const F = FORMULAS[k];
  const v = Object.fromEntries(F.fields.map(([key]) => [key, num(inputs[key])]));
  return F.run(v, mode || F.modes?.[0][0], variant || F.variants?.[0][0]);
};
