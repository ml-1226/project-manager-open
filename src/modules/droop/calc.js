// Frequency response (LFSM-O / LFSM-U / FSM) – expected ΔP from the droop, tolerance band, real droop from a
// measured response. The droop base is selectable: Pmax (Pregistered / P_POC rated) or the setpoint (P initial).
//   Δf  = f − f_db,high (f above) | f − f_db,low (f below) | 0 inside the deadband
//   ΔP  = −(Δf / fn) / (s / 100) · P_base
//   P_exp = P_set + ΔP (optionally limited to Pmin … Pmax); band = P_exp ± tol% · P_tolbase
//   s_real = −(Δf / fn) / (ΔP_real / P_base) · 100
export const DEF = {
  name: "", fn: 50, dbH: 50.2, dbL: 49.8, s: 5, base: "pmax", tolBase: "pmax", tol: 5,
  Pmax: 64.93, Pset: 58.44, Pmin: "", limit: true,
  steps: [{ f: 50.5, Pm: 51.36 }, { f: 51.5, Pm: 27.76 }, { f: 49.5, Pm: "" }],
};
const n = v => (v === "" || v == null ? NaN : Number(String(v).replace(",", ".")));
export const num = n;

export function dfOf(c, f) {
  if (f > n(c.dbH)) return f - n(c.dbH);
  if (f < n(c.dbL)) return f - n(c.dbL);
  return 0;
}
export function pExp(c, f) {
  const base = c.base === "pset" ? n(c.Pset) : n(c.Pmax);
  let p = n(c.Pset) - (dfOf(c, f) / n(c.fn)) / (n(c.s) / 100) * base;
  if (c.limit) { p = Math.min(p, n(c.Pmax)); if (Number.isFinite(n(c.Pmin))) p = Math.max(p, n(c.Pmin)); }
  return p;
}
export function step(c, st) {
  const f = n(st.f), Pm = n(st.Pm);
  const base = c.base === "pset" ? n(c.Pset) : n(c.Pmax);
  const tolMW = (n(c.tol) / 100) * (c.tolBase === "pset" ? n(c.Pset) : n(c.Pmax));
  const df = dfOf(c, f), dfpu = df / n(c.fn);
  const dPpu = -dfpu / (n(c.s) / 100);
  const P = pExp(c, f), dP = P - n(c.Pset);
  const out = { f, df, dfpu, dPpu, dPraw: dPpu * base, dP, dPpct: (dP / base) * 100, P, Y1: P + tolMW, Y2: P - tolMW, tolMW, base, limited: Math.abs(dP - dPpu * base) > 1e-9 };
  if (Number.isFinite(Pm)) {
    const dPr = Pm - n(c.Pset);
    Object.assign(out, { Pm, dPr, dPrpct: (dPr / base) * 100, sReal: dPr && dfpu ? (-dfpu / (dPr / base)) * 100 : NaN, ok: Math.abs(Pm - P) <= tolMW + 1e-12 });
  }
  return out;
}
