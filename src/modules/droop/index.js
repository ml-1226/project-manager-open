// Module "droop": LFSM-O / LFSM-U / FSM droop – expected response, tolerance band, real droop from measurement
import MANUAL from "./manual.md?raw";
import { lazy } from "react";
import { step, DEF } from "./calc.js";

export default {
  id: "droop",
  // Settings → Modules
  pkg: "basic", title: { sk: "Droop / LFSM", en: "Droop / LFSM" }, desc: { sk: "Statika LFSM-O / LFSM-U / FSM", en: "LFSM-O / LFSM-U / FSM droop" },
  manual: [{ order: 33, id: "droop", title: "Droop / LFSM", md: MANUAL }],
  collections: ["presets"],
  presetRows: { droop: v0 => { const v = { ...DEF, ...v0 }; return [["s", v.s, "%"], ["f deadband", `${v.dbL} – ${v.dbH}`, "Hz"], ["Pmax", v.Pmax, "MW"], ...(v.steps || []).map(st => { const r = step(v, st); return [`f = ${r.f} Hz → P exp`, r.P, "MW"]; })]; } },
  order: 79.5,
  nav: { section: "tools", order: 97.7, icon: "droop", label: "droop", desc: "droopDesc", view: lazy(() => import("./Droop.jsx")) },
  i18n: {
    sk: { droop: "Droop / LFSM", drPtLabels: "Hodnoty bodov", droopDesc: "Statika LFSM-O / LFSM-U / FSM s grafom P(f)", drSetup: "Nastavenie", drPreset: "Predvoľba pásma necitlivosti", drS: "Statika s [%]", drDbH: "f necitl. horná [Hz]", drDbL: "f necitl. dolná [Hz]",
      drPmax: "Pmax / Preg / P_POC rated [MW]", drPset: "P setpoint / P initial [MW]", drBase: "Droop sa počíta z", drTol: "Tolerancia [%]", drTolBase: "Tolerancia z",
      drBaseHint: "Pmax: ΔP = Δf/fn / s · Pmax (Pregistered, P_POC rated). P setpoint: ΔP = Δf/fn / s · P_initial (ako hárok LFSMO podľa ELIA).",
      drLimit: "Obmedziť P exp na Pmin … Pmax", drPmin: "Pmin [MW] (prázdne = bez dolnej hranice)", drSteps: "Frekvenčné skoky", drAddStep: "Skok", drPm: "P namerané [MW]",
      drFormula: "Δf = f − f_necitl.; ΔP = −(Δf/fn)/(s/100)·P_base; P exp = P_set + ΔP; pásmo = P exp ± tol; s real = −(Δf/fn)/(ΔP_real/P_base)·100. ⤓ = obmedzené na Pmin/Pmax." },
    en: { droop: "Droop / LFSM", drPtLabels: "Point values", droopDesc: "LFSM-O / LFSM-U / FSM droop with a P(f) chart", drSetup: "Setup", drPreset: "Deadband preset", drS: "Droop s [%]", drDbH: "Deadband high [Hz]", drDbL: "Deadband low [Hz]",
      drPmax: "Pmax / Preg / P_POC rated [MW]", drPset: "P setpoint / P initial [MW]", drBase: "Droop based on", drTol: "Tolerance [%]", drTolBase: "Tolerance of",
      drBaseHint: "Pmax: ΔP = Δf/fn / s · Pmax (Pregistered, P_POC rated). P setpoint: ΔP = Δf/fn / s · P_initial (as in the ELIA LFSMO sheet).",
      drLimit: "Limit P exp to Pmin … Pmax", drPmin: "Pmin [MW] (empty = no lower limit)", drSteps: "Frequency steps", drAddStep: "Step", drPm: "P measured [MW]",
      drFormula: "Δf = f − f_deadband; ΔP = −(Δf/fn)/(s/100)·P_base; P exp = P_set + ΔP; band = P exp ± tol; s real = −(Δf/fn)/(ΔP_real/P_base)·100. ⤓ = limited to Pmin/Pmax." },
  },
};
