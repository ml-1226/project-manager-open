// Cable parameters for PowerFactory (port of PF_cable_calcs_auto.py).
// Table rows: [R @20 °C (Ω/km), X trefoil (Ω/km), C typ. (µF/km), cross-section (mm²)]
// 240 mm²: the original table had no C value (3-item row) – 0.70 µF/km is interpolated between 185 and 300 mm².
export const DB = {
  Cu: [[12.1, 0.119, 0.25, 1.5], [7.41, 0.112, 0.28, 2.5], [4.61, 0.105, 0.32, 4], [3.08, 0.098, 0.35, 6], [1.83, 0.094, 0.38, 10], [1.15, 0.090, 0.42, 16],
    [0.727, 0.086, 0.45, 25], [0.524, 0.083, 0.48, 35], [0.387, 0.082, 0.50, 50], [0.268, 0.081, 0.52, 70], [0.193, 0.079, 0.55, 95], [0.153, 0.078, 0.58, 120],
    [0.124, 0.077, 0.60, 150], [0.0991, 0.076, 0.65, 185], [0.0754, 0.075, 0.70, 240], [0.0601, 0.073, 0.75, 300], [0.0470, 0.072, 0.80, 400],
    [0.0366, 0.072, 0.85, 500], [0.0283, 0.072, 0.90, 630], [0.0221, 0.071, 0.95, 800], [0.0176, 0.070, 1.05, 1000]],
  Al: [[3.08, 0.094, 0.35, 10], [1.91, 0.090, 0.42, 16], [1.20, 0.086, 0.45, 25], [0.868, 0.083, 0.48, 35], [0.641, 0.082, 0.50, 50], [0.443, 0.081, 0.52, 70],
    [0.320, 0.079, 0.55, 95], [0.253, 0.078, 0.58, 120], [0.206, 0.077, 0.60, 150], [0.164, 0.076, 0.65, 185], [0.125, 0.075, 0.70, 240], [0.100, 0.073, 0.75, 300],
    [0.0778, 0.072, 0.80, 400], [0.0605, 0.072, 0.85, 500], [0.0469, 0.072, 0.90, 630], [0.0367, 0.071, 0.95, 800], [0.0291, 0.070, 1.05, 1000]],
};
export const INTERPOLATED = 240;

const num = v => (v === "" || v == null || Number.isNaN(Number(v)) ? null : Number(v));

// 4-wire cables in TypLne (DIgSILENT FAQ "Cable modelling with neutral", 2023):
//   Z0E = Z1 + 3·Z_earth (1)  →  phase-neutral coupling input = Z_earth = (Z0E − Z1) / 3
//   Z_NE = Z_earth + Z_neutral (2)  →  neutral input
//   Z0N = Z1 + 3·Z_neutral (3)  →  Z_neutral = (Z0N − Z1) / 3   (Z0N/Z1 = 4 for a full-size neutral)
// Z0E: either k = Z0/Z1, or IEC 60909-2 eq. (32) – multi-core cable with a concentric sheath, earth + sheath return:
//   Z0,SE = RL + 3ωµ0/8 + jωµ0/2π·(1/4 + 3·ln(δ / ∛(rL·d²))) − 3·Zm² / (RS + ωµ0/8 + jωµ0/2π·ln(δ/rsm)),
//   Zm = ωµ0/8 + jωµ0/2π·ln(δ/rsm), δ = 1.851 / √(ωµ0/ρ)
function z0Iec({ R1, X1, f = 50, rL, d, rsm, Rs, rhoE = 100 }) {
  const w = 2 * Math.PI * f, mu = 4e-7 * Math.PI, km = 1000;
  const a = (w * mu / 8) * km, b = (w * mu / (2 * Math.PI)) * km; // Ω/km
  const delta = 1.851 / Math.sqrt(w * mu / rhoE); // m
  const rLm = rL / 1000, dm = d / 1000, rs = rsm / 1000;
  const Zc = { re: R1 + 3 * a, im: b * (0.25 + 3 * Math.log(delta / Math.cbrt(rLm * dm * dm))) };
  const Zm = { re: a, im: b * Math.log(delta / rs) };
  const Zs = { re: Rs + a, im: Zm.im };
  const m2 = { re: Zm.re * Zm.re - Zm.im * Zm.im, im: 2 * Zm.re * Zm.im };
  const q = Zs.re * Zs.re + Zs.im * Zs.im;
  const frac = { re: (m2.re * Zs.re + m2.im * Zs.im) / q, im: (m2.im * Zs.re - m2.re * Zs.im) / q };
  return { re: Zc.re - 3 * frac.re, im: Zc.im - 3 * frac.im, delta };
}

/** same logic as estimate_cable_details + verify_pf_cable_final, extended per the DIgSILENT 4-wire FAQ */
export function cableCalc({ R, X, material = "Cu", s, k = 3, n, z0mode = "k", nmode = "ratio", kN = 4, rL, d, rsm, Rs, rhoE, f }) {
  const db = DB[material] || DB.Cu;
  let R1 = num(R), X1 = num(X), S = num(s), row;
  if ((R1 == null || X1 == null) && S != null) {
    row = db.find(r => r[3] === S);
    if (!row) throw new Error(`cross-section ${S} mm² not in the ${material} table`);
  } else if (R1 != null && X1 != null) {
    row = db.reduce((best, r) => (Math.hypot(r[0] - R1, r[1] - X1) < Math.hypot(best[0] - R1, best[1] - X1) ? r : best));
  } else {
    throw new Error("enter R′ and X′, or choose a cross-section");
  }
  R1 = R1 ?? row[0];
  X1 = X1 ?? row[1];
  const sMm2 = row[3], C = row[2];
  const nRatio = num(n) ?? (material === "Cu" ? (sMm2 <= 16 ? 1 : 0.5) : sMm2 <= 25 ? 1 : 0.5);
  // complex helpers
  const z1 = [R1, X1];
  let z0, K, delta = null;
  if (z0mode === "iec") {
    const p = { rL: num(rL), d: num(d), rsm: num(rsm), Rs: num(Rs) };
    if (Object.values(p).some(x => !x)) throw new Error("IEC 60909-2: rL, d, rsm, RS");
    const r = z0Iec({ R1, X1, f: num(f) || 50, rhoE: num(rhoE) || 100, ...p });
    z0 = [r.re, r.im];
    delta = r.delta;
    K = Math.round((Math.hypot(...z0) / Math.hypot(...z1)) * 1000) / 1000;
  } else {
    K = num(k) ?? 3;
    z0 = [K * R1, K * X1];
  }
  const zpn = [(z0[0] - z1[0]) / 3, (z0[1] - z1[1]) / 3]; // Z_earth = coupling input (FAQ eq. 1)
  // Z_neutral: from the neutral / phase cross-section ratio (Z1/n, script) or from Z0N/Z1 (FAQ eq. 3)
  const KN = num(kN) ?? 4;
  const zNeu = nmode === "z0n" ? [((KN - 1) / 3) * z1[0], ((KN - 1) / 3) * z1[1]] : [z1[0] / nRatio, z1[1] / nRatio];
  const zn = [zNeu[0] + zpn[0], zNeu[1] + zpn[1]]; // Z_NE = Z_neutral + Z_earth (FAQ eq. 2)
  const z0chk = [z1[0] + 3 * zpn[0], z1[1] + 3 * zpn[1]];
  const match = Math.hypot(z0chk[0] - z0[0], z0chk[1] - z0[1]) <= 1e-9 * Math.max(1, Math.hypot(...z0));
  return { s: sMm2, material, nRatio, k: K, kN: nmode === "z0n" ? KN : 1 + 3 / nRatio, C, delta, interpolated: sMm2 === INTERPOLATED, R: z1[0], X: z1[1], R0: z0[0], X0: z0[1], Rn: zn[0], Xn: zn[1], Rpn: zpn[0], Xpn: zpn[1], RnN: zNeu[0], XnN: zNeu[1], match, fromTable: R == null || X == null || R === "" || X === "" };
}
