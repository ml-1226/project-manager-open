// Cable parameters for PowerFactory (TypLne) from the cable geometry – single-core screened cables, 3 in a system.
// Based on cables.py (R from the conductor area, X from GMR / GMD), extended and checked against the
// PowerFactory Technical Reference "Cable System" and IEC 60287-1-1:
//   R_DC(20 °C) = ρ20 / A · k_lay                       (TechRef 2.1.1: R_DC = ρ / (π(r²−q²)·Cf))
//   R(T)        = R20 · (1 + α (T − 20))                (TechRef 2.1.2)
//   R_AC        = R(T) · (1 + ys + yp)                  (IEC 60287-1-1 2.1.2 / 2.1.4, skin + proximity, trefoil / flat)
//   X1          = ω · 0.2 mH/km · ln(GMD / GMR)         (cables.py; GMR of stranded conductors from the strand count)
//   C           = 2π ε0 εr / ln(r_ins / q_ins)          (TechRef eq. 19, r/q = outer / inner radius of the insulation)
//   sheath both-end bonded: ΔR = Rs·Xm²/(Rs²+Xm²), ΔX = −Xm³/(Rs²+Xm²), Xm = ω·0.2·ln(GMD/rs)
//   zero sequence: core / sheath groups with earth return (Carson, De = 658.5·√(ρe/f), Re = π²·f·1e-4 Ω/km),
//                  Z0 = Zc0 − Zm0² / Zs0 (sheaths earthed at both ends / cross-bonded), Zc0 (single-point bonded)
// Result per km for one phase. For the full layer-by-layer model use TypCabsys in PowerFactory.

export const MAT = {
  Cu: { rho: 1.7241e-8, alpha: 0.00393, name: "Cu" },   // IEC 60228 / IEC 60287 annealed copper
  Al: { rho: 2.8264e-8, alpha: 0.00403, name: "Al" },
  Pb: { rho: 21.4e-8, alpha: 0.004, name: "Pb" },
};
export const INSUL = { XLPE: 2.5, EPR: 3.0, PVC: 8.0 }; // εr, IEC 60287-1-1 Table 3 (PVC up to 3 kV)
// GMR / r for concentric stranded conductors (solid = e^-1/4)
const GMR_K = { 1: 0.7788, 7: 0.726, 19: 0.758, 37: 0.768, 61: 0.772, 91: 0.774, 127: 0.776 };
const MU = 2e-7; // µ0 / 2π in H/m
const E0 = 8.854e-12;

const n = v => (v === "" || v == null || Number.isNaN(Number(v)) ? null : Number(v));
// strand count n = 3k(k+1)+1 → conductor diameter (2k+1)·d
const layers = count => { for (let k = 0; k < 12; k++) if (3 * k * (k + 1) + 1 === count) return k; return null; };
const cx = (a, b) => ({ re: a, im: b });
const mul = (a, b) => cx(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const div = (a, b) => { const d = b.re * b.re + b.im * b.im; return cx((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d); };
const sub = (a, b) => cx(a.re - b.re, a.im - b.im);

export const GEO_DEFAULT = {
  material: "Cu", by: "strands", strands: 61, wire: 2.52, area: 300, dc: "", klay: 1.02,
  ins: "XLPE", eps: "", tIns: 8.0, tScr: 0.8, od: 66, layout: "trefoil", spacing: "",
  shMat: "Cu", shArea: 35, shDia: "", bonding: "both", rhoE: 100, f: 50, T: 90, R20: "",
};

export function geoCalc(v) {
  const f = n(v.f) || 50, w = 2 * Math.PI * f, T = n(v.T) ?? 20;
  const m = MAT[v.material] || MAT.Cu;
  const notes = [];
  // --- conductor
  let A, dc;
  const k = layers(n(v.strands));
  if (v.by === "strands") {
    if (!n(v.strands) || !n(v.wire)) throw new Error("strands × wire diameter");
    A = n(v.strands) * Math.PI * (n(v.wire) / 2) ** 2;
    dc = n(v.dc) ?? (k != null ? (2 * k + 1) * n(v.wire) : 2 * Math.sqrt(A / Math.PI) * 1.15);
    if (k == null && n(v.dc) == null) notes.push("dcEst");
  } else {
    A = n(v.area);
    if (!A) throw new Error("cross-section");
    dc = n(v.dc) ?? 2 * Math.sqrt(A / (Math.PI * 0.92)); // compact round conductor, fill ≈ 0.92
    if (n(v.dc) == null) notes.push("dcEst");
  }
  const rc = dc / 2000; // m
  const R20calc = (m.rho / (A * 1e-6)) * 1000 * (n(v.klay) ?? 1.02); // Ω/km
  // R20: own value > IEC 60228 max. value of the nominal cross-section (option) > calculated from the strands / area
  const iecRow = v.useIec ? (v.iecTable?.[v.material] || []).find(r => r[3] === Math.round(n(v.area) ?? A)) : null;
  if (v.useIec && !iecRow) notes.push("noIec");
  const R20 = n(v.R20) ?? (iecRow ? iecRow[0] : R20calc);
  const RT = R20 * (1 + m.alpha * (T - 20));
  // --- layout: GMD and conductor spacing s (m)
  const od = n(v.od);
  if (!od) throw new Error("cable outer diameter");
  const s = (n(v.spacing) ?? od) / 1000;
  const GMD = v.layout === "flat" ? Math.cbrt(2) * s : s;
  // --- skin + proximity (IEC 60287-1-1, round stranded: ks = kp = 1)
  const Rm = RT / 1000; // Ω/m
  const x4 = (8 * Math.PI * f / Rm * 1e-7) ** 2; // xs⁴ = xp⁴
  const ys = x4 / (192 + 0.8 * x4);
  // flat formation: IEC 60287 uses s = √(s1·s2) = s·√2 for equal spacing
  const dcs = dc / 1000 / (v.layout === "flat" ? s * Math.SQRT2 : s);
  const yp = ys * dcs ** 2 * (0.312 * dcs ** 2 + 1.18 / (ys + 0.27));
  const Rac = RT * (1 + ys + yp);
  // --- reactance
  const gk = GMR_K[v.by === "strands" ? n(v.strands) : 0] ?? 0.7788;
  const GMR = gk * rc;
  const X1core = w * MU * 1000 * Math.log(GMD / GMR); // Ω/km
  // --- capacitance (insulation between conductor screen and insulation screen)
  const eps = n(v.eps) ?? INSUL[v.ins] ?? 2.5;
  const q = dc / 2 + (n(v.tScr) ?? 0), r = q + (n(v.tIns) ?? 0);
  if (!(r > q)) throw new Error("insulation thickness");
  const C = (2 * Math.PI * E0 * eps) / Math.log(r / q) * 1e3 * 1e6; // µF/km
  // --- sheath / screen
  const sm = MAT[v.shMat] || MAT.Cu;
  const shA = n(v.shArea);
  const ds = (n(v.shDia) ?? (2 * r + 2 * (n(v.tScr) ?? 0) + 1)) / 1000; // mean sheath diameter, m
  if (n(v.shDia) == null) notes.push("dsEst");
  const Rs = shA ? (sm.rho / (shA * 1e-6)) * 1000 * (1 + sm.alpha * ((T - 20) * 0.85)) : Infinity; // sheath runs a bit cooler
  const rs = ds / 2;
  const Xm = w * MU * 1000 * Math.log(GMD / rs);
  let R1 = Rac, X1 = X1core, lambda = 0;
  if (v.bonding === "both" && Number.isFinite(Rs)) {
    const d = Rs * Rs + Xm * Xm;
    R1 = Rac + (Rs * Xm * Xm) / d;
    X1 = X1core - (Xm ** 3) / d;
    lambda = (Rs * Xm * Xm) / d / Rac;
  }
  // --- zero sequence with earth return
  const rhoE = n(v.rhoE) || 100;
  const De = 658.5 * Math.sqrt(rhoE / f); // m
  const Re = Math.PI ** 2 * f * 1e-4; // Ω/km
  const L = g => 3 * w * MU * 1000 * Math.log(De / g); // 3·ω·0.2mH/km·ln(De/g)
  const gC = Math.cbrt(GMR * GMD * GMD), gS = Math.cbrt(rs * GMD * GMD);
  const Zc0 = cx(Rac + 3 * Re, L(gC));
  const Zs0 = cx((Number.isFinite(Rs) ? Rs : 1e9) + 3 * Re, L(gS));
  const Zm0 = cx(3 * Re, L(gS));
  const Z0 = v.bonding === "single" || !Number.isFinite(Rs) ? Zc0 : sub(Zc0, div(mul(Zm0, Zm0), Zs0));
  if (v.bonding === "single") notes.push("single");
  return {
    A, dc, R20, R20calc, RT, ys, yp, Rac, GMR: GMR * 1000, GMD: GMD * 1000, X1core, Xm, Rs, lambda, eps, C, B: w * C,
    R1, X1, R0: Z0.re, X0: Z0.im, C0: C, k: Math.hypot(Z0.re, Z0.im) / Math.hypot(R1, X1), De, notes, layers: k,
  };
}
