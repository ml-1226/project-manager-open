// Module "gridcalc": quick grid calculator (base values, Ω ↔ p.u., Sk'' ↔ Ik'', SCR, X/R, transformer uk → Ω)
import MANUAL from "./manual.md?raw";
import GridCalc from "./GridCalc.jsx";

export default {
  id: "gridcalc",
  manual: [{ order: 34, id: "gridcalc", title: "Prepočty sietí", md: MANUAL }],
  pkg: "basic", title: { sk: "Prepočty sietí", en: "Grid calculator" }, desc: { sk: "p.u. ↔ Ω, Sk ↔ Ik, SCR, X/R, transformátor", en: "p.u. ↔ Ω, Sk ↔ Ik, SCR, X/R, transformer" },
  order: 79.8,
  nav: { section: "tools", order: 97.8, icon: "M4 4h16v16H4zM8 8h3M9.5 6.5v3M13 9h3M8 15l3 3M11 15l-3 3M13 16h3M13 14h3", label: "gridcalc", desc: "gridcalcDesc", view: GridCalc },
  i18n: {
    sk: { gridcalc: "Prepočty sietí", gridcalcDesc: "p.u. ↔ Ω, Sk'' ↔ Ik'', SCR, X/R, transformátor uk → Ω", gcHelp: "Rýchle prepočty – počíta sa hneď pri písaní. Desatinná čiarka aj bodka fungujú.", gcBase: "Základné hodnoty a p.u.", gcSc: "Skrat a SCR", gcOrIk: "alebo Ik''", gcSkHint: "Skratový výkon v mieste pripojenia (PoC)", gcCHint: "napäťový faktor c (IEC 60909: 1,1 max / 1,0 min)", gcTr: "Transformátor" },
    en: { gridcalc: "Grid calculator", gridcalcDesc: "p.u. ↔ Ω, Sk'' ↔ Ik'', SCR, X/R, transformer uk → Ω", gcHelp: "Quick conversions – calculated as you type. Decimal comma or point both work.", gcBase: "Base values and p.u.", gcSc: "Short circuit and SCR", gcOrIk: "or Ik''", gcSkHint: "Short-circuit power at the point of connection (PoC)", gcCHint: "voltage factor c (IEC 60909: 1.1 max / 1.0 min)", gcTr: "Transformer" },
  },
};
