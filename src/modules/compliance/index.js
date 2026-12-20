// Module "compliance": grid-code compliance checklist per project (requirement, status, standard + page, note)
import MANUAL from "./manual.md?raw";
import { t } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { ComplianceTab, ComplianceCard } from "./Compliance.jsx";

export default {
  id: "compliance",
  manual: [{ order: 17, id: "compliance", title: "Compliance checklist", md: MANUAL }],
  pkg: "basic", title: { sk: "Compliance checklist", en: "Compliance checklist" }, desc: { sk: "Požiadavky grid code (RfG, G99) so stavom a odkazom na normu", en: "Grid-code requirements (RfG, G99) with status and standard reference" },
  order: 33,
  collections: ["compliance"],
  requires: ["library"],
  i18n: {
    sk: { csTab: "Compliance", csShort: "compliance", csTpl: "Zo šablóny", csAdd: "Požiadavka", csEmpty: "Pridaj požiadavky zo šablóny (RfG, G99) alebo vlastné. Ku každej môžeš priradiť normu a stranu – 📖 otvorí PDF priamo tam.", csSug: "Navrhnúť normy ({n})", csSugHint: "Podľa označenia normy v texte požiadavky (G99, RfG …) priradí položku k norme z knižnice", csSugAiHint: "Označenie v texte + lokálny AI model pre ostatné. Návrh potvrdíš klikom.", csSugFor: "norma:", csNoStd: "Bez normy", csBy: "Zoskupiť", csByTopic: "podľa témy", csByStd: "podľa normy", csReq: "Požiadavka", csRef: "Článok / odkaz", csStd: "Norma z knižnice", csPage: "str.", csOpen: "Otvoriť normu na strane", csExplain: "Čo požaduje tento článok? (vysvetlenie)", csNote: "Poznámka, výsledok simulácie…",
      cs_open: "otvorené", cs_sim: "čaká na simuláciu", cs_ok: "splnené", cs_nok: "nesplnené", cs_na: "netýka sa" },
    en: { csTab: "Compliance", csShort: "compliance", csTpl: "From template", csAdd: "Requirement", csEmpty: "Add requirements from a template (RfG, G99) or your own. Each can point to a standard and page – 📖 opens the PDF right there.", csSug: "Suggest standards ({n})", csSugHint: "Links the item to a library standard by the designation in its text (G99, RfG …)", csSugAiHint: "Designation in the text + the local AI model for the rest. You confirm with a click.", csSugFor: "standard:", csNoStd: "No standard", csBy: "Group by", csByTopic: "by topic", csByStd: "by standard", csReq: "Requirement", csRef: "Clause / reference", csStd: "Standard from the library", csPage: "p.", csOpen: "Open the standard at the page", csExplain: "What does this clause require? (explanation)", csNote: "Note, simulation result…",
      cs_open: "open", cs_sim: "simulation pending", cs_ok: "met", cs_nok: "not met", cs_na: "n/a" },
  },
  projectTab: { order: 45, more: true, label: (d, p) => { const l = (d.compliance || []).filter(x => x.projectId === p.id); return `${t("csTab")} ${l.length ? l.filter(x => ["ok", "na"].includes(x.status)).length + "/" + l.length : ""}`; }, view: ComplianceTab },
  projectCard: [{ order: 30, view: ComplianceCard }],
  onProjectDelete: pid => api.where("compliance", "projectId", pid),
};
