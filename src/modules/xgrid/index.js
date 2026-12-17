// Module "xgrid": PowerFactory External Grid parameters (min / max) from DNO short-circuit data
import MANUAL from "./manual.md?raw";
import { lazy } from "react";
import { calc } from "./calc.js";
const XG = [["Sk", "Sk''", "MVA"], ["Ik3", "Ik'' 3ph", "kA"], ["c", "c", ""], ["XR", "X/R", ""], ["X0X1", "X0/X1", ""], ["R0X0", "R0/X0", ""], ["R1", "R1", "Ω"], ["X1", "X1", "Ω"], ["R0", "R0", "Ω"], ["X0", "X0", "Ω"]];

export default {
  id: "xgrid",
  // Settings → Modules
  pkg: "basic", title: { sk: "External Grid", en: "External Grid" }, desc: { sk: "Skratové parametre siete pre PF", en: "Grid short-circuit data for PF" },
  manual: [{ order: 32, id: "xgrid", title: "External Grid (PF)", md: MANUAL }],
  collections: ["presets"],
  presetRows: { xgrid: v => (v.cases || []).flatMap(cs => { const r = calc(v, cs); return [["", `${cs.name} (U = ${v.U} kV)`, ""], ...XG.map(([k, l, u]) => [l, r[k], u])]; }) },
  order: 79,
  nav: { section: "tools", order: 97.6, icon: "xgrid", label: "xgrid", desc: "xgridDesc", view: lazy(() => import("./XGrid.jsx")) },
  i18n: {
    sk: { xgrid: "External Grid (PF)", xgridDesc: "Min / max skratové parametre externej siete pre PF", xgName: "Projekt / uzol (voliteľné)", xgReset: "Vrátiť vzorové hodnoty?", xgDno: "Údaje od DNO", xgInput: "Zadávam", xgMethod: "Výpočet nulovej zložky",
      xgMSheet: "ako v Exceli (približne)", xgMExact: "presne z X/R (1f)", xgCase: "Prípad", xgAddCase: "Pridať prípad",
      xgSheet: "X0/X1 = 3·Ik3/Ik1 − 2 (R zanedbané), R0/X0 = koef. / (X/R)3f – postup z PF_external_grid_calcs.xlsx. * X/R (1f) sa tu nepoužíva.",
      xgExact: "Zo slučky 1f poruchy: |2Z1 + Z0| = √3·c·U / Ik1, uhol z X/R (1f) → X0 = Xslučky − 2·X1, R0 = Rslučky − 2·R1.",
      xgPF: "PowerFactory – External Grid", xgImp: "Impedancie (napr. pre Voltage Source)",
      xgPfHint: "PF zadáva R/X (nie X/R). Max prípad → Sk''max, c max; Min prípad → Sk''min, c min (karta Short-Circuit VDE/IEC). Z2/Z1, X0/X1, R0/X0 vyplň pre max aj min.",
      xgW_ik1: "Ik1 > 1,5·Ik3 → X0/X1 vychádza záporné.", xgW_neg: "Záporné X0 alebo R0 – skontroluj vstupy." },
    en: { xgrid: "External Grid (PF)", xgridDesc: "Min / max short-circuit data of the external grid for PF", xgName: "Project / node (optional)", xgReset: "Restore sample values?", xgDno: "DNO data", xgInput: "Input as", xgMethod: "Zero sequence",
      xgMSheet: "as in the Excel (approx.)", xgMExact: "exact from X/R (1ph)", xgCase: "Case", xgAddCase: "Add case",
      xgSheet: "X0/X1 = 3·Ik3/Ik1 − 2 (R neglected), R0/X0 = coef. / (X/R)3ph – method of PF_external_grid_calcs.xlsx. * X/R (1ph) is not used here.",
      xgExact: "From the 1ph fault loop: |2Z1 + Z0| = √3·c·U / Ik1, angle from X/R (1ph) → X0 = Xloop − 2·X1, R0 = Rloop − 2·R1.",
      xgPF: "PowerFactory – External Grid", xgImp: "Impedances (e.g. for a Voltage Source)",
      xgPfHint: "PF takes R/X (not X/R). Max case → Sk''max, c max; Min case → Sk''min, c min (Short-Circuit VDE/IEC page). Fill Z2/Z1, X0/X1, R0/X0 for max and min.",
      xgW_ik1: "Ik1 > 1.5·Ik3 → X0/X1 becomes negative.", xgW_neg: "Negative X0 or R0 – check the inputs." },
  },
};
