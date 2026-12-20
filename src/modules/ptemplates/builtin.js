// Built-in study templates (pure data, no React): milestones, tasks, required inputs and the folder structure for each study type.
// Days count from the project start. Everything here is a starting point – "Copy to my templates" makes an editable version.
import { cleanTemplate } from "./tpl.js";

// folder structure shared by the compliance studies (English names: they are real folders, shared with colleagues)
const STUDY_FOLDERS = ["01 Inputs/Grid", "01 Inputs/Equipment", "01 Inputs/Protection", "02 Model", "03 Simulations/RMS", "03 Simulations/Results", "04 Report", "05 Correspondence"];

/** sk = Slovak texts, else English. Returns clean templates flagged builtin. */
export function builtinTemplates(sk = false) {
  const L = (a, b) => (sk ? a : b);
  const inG = L("Sieť", "Grid"), inEq = L("Zariadenia", "Equipment"), inPr = L("Ochrany", "Protection"), inMo = L("Model", "Model");
  const list = [
    {
      id: "b-g99", icon: "🇬🇧", name: L("Grid compliance štúdia (G99)", "Grid compliance study (G99)"), framework: "G99", phase: L("Vstupy a model", "Inputs and model"),
      milestones: [["PPC / PF model rev 1", 21], [L("Simulácie RMS – draft", "RMS simulations – draft"), 42], ["Compliance report draft", 56], [L("Pripomienky DNO zapracované", "DNO comments addressed"), 84]],
      tasks: [[L("Vyžiadať vstupné podklady (SLD, meniče, trafá)", "Request inputs (SLD, inverters, transformers)"), 2, 3], [L("Skratové pomery v PoC od DNO", "Fault levels at the PoC from the DNO"), 7, 2], ["PowerFactory model + PPC", 21, 2],
        ["Load flow / reactive capability (P-Q)", 28, 1], ["Voltage control Q(U), PF, Q setpoint", 32, 1], ["FRT (LVRT / HVRT)", 38, 2], ["LFSM-O / LFSM-U / FSM", 40, 1], [L("Harmonické / kvalita napätia", "Harmonics / power quality"), 45, 1], ["Compliance report", 56, 2]],
      inputs: [
        [inG, L("Jednopólová schéma (SLD)", "Single line diagram (SLD)"), "", L("Klient", "Client"), 5], [inG, L("Skratové pomery v PoC (max / min, X/R)", "Fault levels at the PoC (max / min, X/R)"), "", "DNO", 10],
        [inG, L("Napäťové a frekvenčné rozsahy, podmienky pripojenia", "Voltage and frequency ranges, connection offer"), "", "DNO", 10], [inG, L("Parametre pripojovacieho vedenia / káblov", "Connection line / cable data"), "", L("Klient", "Client"), 10],
        [inEq, L("Údaje meničov / generátorov (datasheet, P-Q diagram)", "Inverter / generator data (datasheet, P-Q diagram)"), "", L("Dodávateľ", "Supplier"), 7], [inEq, L("Údaje transformátorov (S, uk, straty, odbočky)", "Transformer data (S, uk, losses, taps)"), "", L("Dodávateľ", "Supplier"), 7],
        [inEq, L("Údaje BESS / batérií (ak sú)", "BESS / battery data (if any)"), "", L("Dodávateľ", "Supplier"), 7], [inMo, L("Dynamický model meniča (PF / DLL)", "Inverter dynamic model (PF / DLL)"), "", L("Výrobca", "OEM"), 14],
        [inMo, L("Nastavenia regulátora elektrárne (PPC)", "Power plant controller (PPC) settings"), "", L("Dodávateľ", "Supplier"), 14], [inPr, L("Nastavenia ochrán (U, f, ROCOF / vector shift)", "Protection settings (U, f, ROCOF / vector shift)"), "", L("Klient", "Client"), 14],
        [inG, L("Formulár G99 (žiadosť o pripojenie)", "G99 application form"), "", L("Klient", "Client"), 5],
      ],
      outputs: ["Compliance report"],
      folders: STUDY_FOLDERS,
    },
    {
      id: "b-rfg", icon: "🇪🇺", name: L("RfG / Synergrid štúdia (Type C/D)", "RfG / Synergrid study (Type C/D)"), framework: "NC RfG / Synergrid C10/11", phase: L("Vstupy a model", "Inputs and model"),
      milestones: [[L("Model odovzdaný TSO", "Model submitted to the TSO"), 28], [L("Validácia RMS modelu", "RMS model validation"), 49], [L("Záverečná správa", "Final report"), 70]],
      tasks: [[L("Vstupné dáta + parametre meničov", "Input data + inverter parameters"), 3, 3], ["RMS model + PPC", 21, 2], [L("Validácia voči meraniam / FAT", "Validation against measurements / FAT"), 45, 2], ["FRT, FSM, LFSM-O/U", 52, 1], [L("Správa + kontrola", "Report + review"), 70, 2]],
      inputs: [
        [inG, L("Jednopólová schéma (SLD)", "Single line diagram (SLD)"), "", L("Klient", "Client"), 5], [inG, L("Skratové pomery v bode pripojenia", "Fault levels at the connection point"), "", "TSO", 10],
        [inG, L("Požiadavky TSO na model a štúdiu", "TSO requirements for the model and the study"), "", "TSO", 7], [inEq, L("Údaje meničov / generátorov (P-Q diagram, FRT schopnosť)", "Inverter / generator data (P-Q diagram, FRT capability)"), "", L("Dodávateľ", "Supplier"), 7],
        [inEq, L("Údaje transformátorov", "Transformer data"), "", L("Dodávateľ", "Supplier"), 7], [inMo, L("Dynamický RMS model meniča (PF / DLL)", "Inverter RMS dynamic model (PF / DLL)"), "", L("Výrobca", "OEM"), 14],
        [inMo, L("Nastavenia regulátora elektrárne (PPC)", "Power plant controller (PPC) settings"), "", L("Dodávateľ", "Supplier"), 14], [inPr, L("Nastavenia ochrán", "Protection settings"), "", L("Klient", "Client"), 14],
        [inMo, L("Meranie / FAT protokoly na validáciu", "Measurements / FAT records for validation"), "", L("Dodávateľ", "Supplier"), 35],
      ],
      outputs: [L("Záverečná správa", "Final report")],
      folders: STUDY_FOLDERS,
    },
    {
      id: "b-small", icon: "⚡", name: L("Malá štúdia / posudok", "Small study / assessment"), phase: "",
      milestones: [[L("Odovzdanie", "Delivery"), 14]],
      tasks: [[L("Podklady", "Inputs"), 2, 2], [L("Výpočet", "Calculation"), 9, 1], [L("Správa", "Report"), 14, 1]],
      inputs: [[inG, L("Podklady od klienta", "Inputs from the client"), "", L("Klient", "Client"), 3]],
      outputs: [L("Správa", "Report")],
      folders: ["01 Inputs", "02 Calculation", "03 Report"],
    },
  ];
  return list.map(x => ({
    ...cleanTemplate({ ...x, milestones: x.milestones.map(([title, d]) => ({ title, d })), tasks: x.tasks.map(([title, d, priority]) => ({ title, d, priority })),
      inputs: (x.inputs || []).map(([category, name, description, provider, d]) => ({ category, name, description, provider, d })) }), id: x.id, builtin: true,
  }));
}
