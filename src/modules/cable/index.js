// Module "cable": cable parameters for PowerFactory (R′, X′, C′, zero sequence, neutral / coupling) – runs in the app
import MANUAL from "./manual.md?raw";
import { lazy } from "react";
import { cableCalc } from "./calc.js";
import { geoCalc, GEO_DEFAULT } from "./geo.js";

const CB = [["R", "R′", "Ω/km"], ["X", "X′", "Ω/km"], ["C", "C′", "µF/km"], ["R0", "R0′", "Ω/km"], ["X0", "X0′", "Ω/km"], ["Rn", "Rn′ (Z_NE)", "Ω/km"], ["Xn", "Xn′ (Z_NE)", "Ω/km"], ["Rpn", "Rpn′ (Z_earth)", "Ω/km"], ["Xpn", "Xpn′ (Z_earth)", "Ω/km"]];
const GEO = [["R1", "R′ AC", "Ω/km"], ["X1", "X′", "Ω/km"], ["C", "C′", "µF/km"], ["B", "B′", "µS/km"], ["R0", "R0′", "Ω/km"], ["X0", "X0′", "Ω/km"], ["C0", "C0′", "µF/km"], ["R20", "R′ DC 20 °C", "Ω/km"]];

export default {
  id: "cable",
  // Settings → Modules
  pkg: "basic", title: { sk: "Výpočet káblov", en: "Cable calculation" }, desc: { sk: "Parametre káblov pre PowerFactory", en: "Cable parameters for PowerFactory" },
  manual: [{ order: 31, id: "cable", title: "Výpočet káblov", md: MANUAL }],
  collections: ["presets"],
  presetRows: {
    cable: v => { const r = cableCalc(v); return [["", `${r.material} ${r.s} mm², k = ${r.k}`, ""], ...CB.map(([k, l, u]) => [l, r[k], u])]; },
    "cable-geo": v => { const r = geoCalc({ ...GEO_DEFAULT, ...v }); return GEO.map(([k, l, u]) => [l, r[k], u]); },
  },
  order: 78,
  nav: { section: "tools", order: 97.5, icon: "cable", label: "cable", desc: "cableDesc", view: lazy(() => import("./Cable.jsx")) },
  i18n: {
    sk: { cable: "Výpočet káblov", cableDesc: "R′, X′, C′ a nulová zložka kábla pre PowerFactory", cbZ0E: "Nulová zložka Z0E (návrat zemou / plášťom)", cbZ0k: "Pomer k", cbRLHint: "polomer vodiča (IEC 60909-2, tab. 12)", cbDHint: "stredná vzdialenosť vodičov (IEC 60909-2, tab. 12)", cbRsmHint: "stredný polomer plášťa / koncentrického vodiča (IEC 60909-2, tab. 14)", cbRsHint: "odpor plášťa / koncentrického vodiča (IEC 60909-2, tab. 14)", cbRhoE: "Rezistivita zeme",
      cbIecHint: "Viacžilový kábel s koncentrickým plášťom (napr. NYCWY), návrat zemou + plášťom – DIgSILENT FAQ, krok 2.", cbNeutral: "Neutrál", cbNRatio: "Pomer prierezov", cbKNHint: "Z0N/Z1 pri návrate len neutrálom (Oeding, tab. A.14) – 4 pri rovnakom priereze neutrálu a fázy.", cbDelta: "hĺbka zemného prúdu",
      cbTable: "Z tabuľky (IEC 60228)", cbTableHint: "Prierez z tabuľky / R′ X′ z datasheetu, nulová zložka cez k = Z0/Z1, neutrál a väzba (4-vodič)", cbGeo: "Z geometrie kábla", cbGeoHint: "Rozmery z datasheetu → R′ (AC), X′, C′, R0′, X0′ – jednožilové tienené káble v systéme",
      cbgConductor: "Jadro", cbgByStrands: "Drôty × priemer", cbgByArea: "Prierez", cbgStrands: "Počet drôtov", cbgStrandsHint: "napr. 61 (1+6+12+18+24) – priemer jadra sa vypočíta z vrstiev", cbgWire: "Priemer drôtu",
      cbgDc: "Priemer jadra", cbgDcHint: "z datasheetu; prázdne = odhad (vrstvy drôtov alebo kompaktné jadro, plnenie 0,92)", cbgKlay: "Faktor stáčania", cbgKlayHint: "zvýšenie R pre lanko (1,02 podľa skriptu; IEC 60228 max. hodnoty sú vyššie)",
      cbgR20: "R′ DC 20 °C (vlastné)", cbgR20Hint: "z datasheetu – má prednosť pred výpočtom", cbgT: "Prevádzková teplota", cbgUseIec: "R′ 20 °C z IEC 60228 (max. hodnota pre menovitý prierez)",
      cbgInsulation: "Izolácia", cbgTIns: "Hrúbka izolácie", cbgTScr: "Polovodivá vrstva na jadre", cbgTScrHint: "vnútorný polomer izolácie = dc/2 + táto hrúbka", cbgLayout: "Uloženie",
      cbgTrefoil: "Trojuholník", cbgFlat: "Vedľa seba", cbgOd: "Vonkajší priemer kábla", cbgSpacing: "Osová vzdialenosť", cbgSpacingPh: "= priemer (dotyk)", cbgSpacingHint: "stred–stred susedných káblov; prázdne = káble sa dotýkajú",
      cbgF: "Frekvencia", cbgSheath: "Tienenie / plášť", cbgShArea: "Prierez tienenia", cbgShDia: "Stredný priemer tienenia", cbgShDiaHint: "prázdne = odhad (nad izoláciou + 1 mm)",
      cbgBonding: "Uzemnenie tienenia", cbgBoth: "Oba konce", cbgCross: "Cross-bonding", cbgSingle: "Jeden koniec",
      cbgBond_both: "Tienenie uzemnené na oboch koncoch – cirkulačné prúdy zvyšujú R′ a mierne znižujú X′; nulová zložka sa vracia tienením a zemou.",
      cbgBond_cross: "Ideálne cross-bonding – bez cirkulačných prúdov v ustálenom stave; nulová zložka ako pri uzemnení na oboch koncoch.",
      cbgBond_single: "Uzemnené na jednom konci – tienením netečie prúd; nulová zložka len so spätnou cestou zemou (v praxi býva súbežný zemniaci vodič – potom zadaj jeho parametre ručne).",
      cbgRhoE: "Rezistivita zeme", cbgMissing: "Chýba vstup", cbgDetails: "Medzivýsledky", cbgNoSheath: "(bez vplyvu tienenia)", cbgSheathMutual: "vzájomná jadro–tienenie", cbgSheathR: "tienenie",
      cbgLambdaHint: "straty v tienení / straty v jadre (cirkulačné prúdy)", cbgNote_dcEst: "Priemer jadra je odhadnutý – pre presné X′ a C′ zadaj hodnotu z datasheetu.",
      cbgNote_dsEst: "Stredný priemer tienenia je odhadnutý.", cbgNote_single: "Uzemnenie na jednom konci: R0′/X0′ sú bez spätnej cesty tienením.", cbgNote_noIec: "Prierez nie je v tabuľke IEC 60228 – R′ je vypočítané.",
      cbgDisclaimer: "Zjednodušený analytický model (IEC 60287, Carson). Pre plný model vrstiev použi v PowerFactory TypCabsys (pozri Zdroje → TechRef). Výsledky si over s datasheetom.", cbInputs: "Vstupy", cbSection: "Prierez", cbFromTable: "z tabuľky", cbRXHint: "Prázdne R′ / X′ → hodnoty z tabuľky pre zvolený prierez. Keď zadáš R′ aj X′, vyberie sa najbližší prierez podľa impedancie.",
      cbN: "n-faktor (neutrál)", cbAuto: "auto", cbNHint: "Auto: Cu ≤ 16 mm² → 1,0, inak 0,5; Al ≤ 25 mm² → 1,0, inak 0,5.", cbLen: "Dĺžka (km, voliteľné – celkové hodnoty)",
      cbResult: "Parametre pre PowerFactory", cb_basic: "Basic Data", cb_detail: "Detailed Data (konštrukčné)", cbNearest: "Prierez vybraný podľa najbližšej impedancie R′ + jX′.",
      cbInterp: "C′ pre 240 mm² v pôvodnej tabuľke chýbalo – 0,70 µF/km je interpolované medzi 185 a 300 mm².", cbCopy: "Kopírovať", cbCopied: "Hodnoty skopírované (pre Excel)", cbParam: "Parameter", cbValue: "Hodnota", cbUnit: "Jednotka" },
    en: { cable: "Cable calculation", cableDesc: "Cable R′, X′, C′ and zero sequence for PowerFactory", cbZ0E: "Zero sequence Z0E (earth / sheath return)", cbZ0k: "Ratio k", cbRLHint: "conductor radius (IEC 60909-2, Table 12)", cbDHint: "mean distance of the conductors (IEC 60909-2, Table 12)", cbRsmHint: "mean radius of the sheath / concentric conductor (IEC 60909-2, Table 14)", cbRsHint: "resistance of the sheath / concentric conductor (IEC 60909-2, Table 14)", cbRhoE: "Earth resistivity",
      cbIecHint: "Multi-core cable with a concentric sheath (e.g. NYCWY), earth + sheath return – DIgSILENT FAQ, step 2.", cbNeutral: "Neutral", cbNRatio: "Cross-section ratio", cbKNHint: "Z0N/Z1 with return via the neutral only (Oeding, Table A.14) – 4 for a neutral as large as the phase.", cbDelta: "earth current depth",
      cbTable: "From the table (IEC 60228)", cbTableHint: "Cross-section from the table / R′ X′ from the datasheet, zero sequence via k = Z0/Z1, neutral and coupling (4-wire)", cbGeo: "From the cable geometry", cbGeoHint: "Datasheet dimensions → R′ (AC), X′, C′, R0′, X0′ – single-core screened cables in a system",
      cbgConductor: "Conductor", cbgByStrands: "Strands × diameter", cbgByArea: "Cross-section", cbgStrands: "Number of strands", cbgStrandsHint: "e.g. 61 (1+6+12+18+24) – the conductor diameter follows from the layers", cbgWire: "Strand diameter",
      cbgDc: "Conductor diameter", cbgDcHint: "from the datasheet; empty = estimate (strand layers or compact conductor, fill 0.92)", cbgKlay: "Lay factor", cbgKlayHint: "R increase for stranding (1.02 as in the script; IEC 60228 max. values are higher)",
      cbgR20: "R′ DC 20 °C (own)", cbgR20Hint: "from the datasheet – overrides the calculation", cbgT: "Operating temperature", cbgUseIec: "R′ 20 °C from IEC 60228 (max. value of the nominal cross-section)",
      cbgInsulation: "Insulation", cbgTIns: "Insulation thickness", cbgTScr: "Conductor screen", cbgTScrHint: "inner insulation radius = dc/2 + this thickness", cbgLayout: "Laying",
      cbgTrefoil: "Trefoil", cbgFlat: "Flat", cbgOd: "Cable outer diameter", cbgSpacing: "Axial spacing", cbgSpacingPh: "= diameter (touching)", cbgSpacingHint: "centre to centre of adjacent cables; empty = touching",
      cbgF: "Frequency", cbgSheath: "Screen / sheath", cbgShArea: "Screen cross-section", cbgShDia: "Mean screen diameter", cbgShDiaHint: "empty = estimate (over the insulation + 1 mm)",
      cbgBonding: "Screen bonding", cbgBoth: "Both ends", cbgCross: "Cross-bonding", cbgSingle: "Single point",
      cbgBond_both: "Screens earthed at both ends – circulating currents increase R′ and slightly reduce X′; zero sequence returns through the screens and earth.",
      cbgBond_cross: "Ideal cross-bonding – no circulating currents in steady state; zero sequence as with both-end bonding.",
      cbgBond_single: "Single-point bonded – no screen current; zero sequence with earth return only (usually there is a parallel earth continuity conductor – enter its effect manually).",
      cbgRhoE: "Earth resistivity", cbgMissing: "Missing input", cbgDetails: "Intermediate results", cbgNoSheath: "(without screen effect)", cbgSheathMutual: "core–screen mutual", cbgSheathR: "screen",
      cbgLambdaHint: "screen losses / conductor losses (circulating currents)", cbgNote_dcEst: "The conductor diameter is estimated – enter the datasheet value for accurate X′ and C′.",
      cbgNote_dsEst: "The mean screen diameter is estimated.", cbgNote_single: "Single-point bonding: R0′/X0′ have no return path through the screens.", cbgNote_noIec: "Cross-section not in the IEC 60228 table – R′ is calculated.",
      cbgDisclaimer: "Simplified analytical model (IEC 60287, Carson). For the full layer model use TypCabsys in PowerFactory (see Sources → TechRef). Check the results against the datasheet.", cbInputs: "Inputs", cbSection: "Cross-section", cbFromTable: "from table", cbRXHint: "Empty R′ / X′ → table values for the chosen cross-section. With R′ and X′ entered, the nearest cross-section by impedance is chosen.",
      cbN: "n-factor (neutral)", cbAuto: "auto", cbNHint: "Auto: Cu ≤ 16 mm² → 1.0, else 0.5; Al ≤ 25 mm² → 1.0, else 0.5.", cbLen: "Length (km, optional – totals)",
      cbResult: "Parameters for PowerFactory", cb_basic: "Basic Data", cb_detail: "Detailed Data", cbNearest: "Cross-section chosen by the nearest impedance R′ + jX′.",
      cbInterp: "The original table had no C′ for 240 mm² – 0.70 µF/km is interpolated between 185 and 300 mm².", cbCopy: "Copy", cbCopied: "Values copied (for Excel)", cbParam: "Parameter", cbValue: "Value", cbUnit: "Unit" },
  },
};
