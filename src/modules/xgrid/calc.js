// External grid (PowerFactory ElmXnet) from DNO short-circuit data, per case (Min / Max / Min s.s. …).
// sheet   = method of PF_external_grid_calcs.xlsx: X0/X1 = 3·Ik3/Ik1 − 2 (R neglected), R0/X0 = coef / (X/R)3ph
// exact   = from the 1-phase loop: |2Z1+Z0| = √3·c·U/Ik1 with angle from X/R (1ph) → X0, R0 directly
export const DEF = {
  name: "", U: 33, coef: 3, z2z1: 1, method: "sheet", input: "ik",
  cases: [
    { name: "Min", Ik3: 17.12, XR3: 13.35, Ik1: 1.12, XR1: 4.03, Sk: "", c: 1 },
    { name: "Max", Ik3: 22.13, XR3: 13.51, Ik1: 1.67, XR1: 6.39, Sk: "", c: 1.1 },
    { name: "Min (s.s)", Ik3: 15.02, XR3: 12.76, Ik1: 1.338, XR1: 1.29, Sk: "", c: 1 },
  ],
};
const n = v => (v === "" || v == null ? NaN : Number(String(v).replace(",", ".")));

export function calc(g, cs) {
  const U = n(g.U), c = n(cs.c) || 1, XR = n(cs.XR3), coef = n(g.coef), z2 = n(g.z2z1) || 1;
  let Ik3 = n(cs.Ik3), Sk = n(cs.Sk);
  if (g.input === "sk") Ik3 = Sk / (Math.sqrt(3) * U); else Sk = Math.sqrt(3) * U * Ik3;
  const Ik1 = n(cs.Ik1), XR1 = n(cs.XR1);
  const Zk = (c * U * U) / Sk;                       // Ω
  const X1 = Zk / Math.sqrt(1 + 1 / (XR * XR)), R1 = X1 / XR;
  const warn = [];
  let X0, R0, X0X1, R0X0;
  if (g.method === "exact" && Ik1 > 0 && XR1 > 0) {
    const Zl = (Math.sqrt(3) * c * U) / Ik1;          // |2Z1 + Z0| in Ω
    const Xl = Zl / Math.sqrt(1 + 1 / (XR1 * XR1)), Rl = Xl / XR1;
    X0 = Xl - 2 * X1; R0 = Rl - 2 * R1;
    X0X1 = X0 / X1; R0X0 = R0 / X0;
  } else {
    X0X1 = (3 * Ik3) / Ik1 - 2;
    R0X0 = coef / XR;
    X0 = X0X1 * X1; R0 = R0X0 * X0;
  }
  if (Ik1 > 1.5 * Ik3) warn.push("ik1");
  if (X0 < 0 || R0 < 0) warn.push("neg");
  return { Sk, Ik3, c, XR, RX: 1 / XR, z2, X0X1, R0X0, Zk, X1, R1, X2: z2 * X1, R2: z2 * R1, X0, R0, Ik1, XR1, warn };
}
