// Module "quickchart": a chart for a report in one click – from a CSV / xlsx file or from the result files of a script run.
// X and Y columns are guessed, the chart is drawn by the Diagrams module (same look), copy / PNG / SVG, or keep it as a diagram.
// Entry points: Ctrl+K "Chart from a table", menu ⋯ of a script run (Runs), button on the Diagrams page (overlay "quickChart").
import MANUAL from "./manual.md?raw";
import { lazy } from "react";
import { t } from "../../core/i18n.js";

export default {
  id: "quickchart",
  order: 78,
  requires: ["diagrams"],
  pkg: "basic", title: { sk: "Graf jedným klikom", en: "Chart in one click" }, desc: { sk: "Graf do správy z CSV alebo z výsledku skriptu", en: "A chart for a report from a CSV or a script result" },
  manual: [{ order: 31, id: "quickchart", title: "Graf jedným klikom", md: MANUAL }],
  overlays: { quickChart: lazy(() => import("./QuickChart.jsx")) },
  commands: a => [{ id: "quick-chart", icon: "📈", label: t("qcCmd"), keys: "graf chart plot csv tabuľka table diagram krivka xlsx", run: () => a.open("quickChart", { projectId: a.route().view === "project" ? a.route().projectId : "" }) }],
  i18n: {
    sk: {
      qcTitle: "Graf zo tabuľky", qcNoFiles: "V priečinku s výsledkami nie je žiadny CSV ani Excel – skript ho musí najprv vytvoriť.", qcTable: "Z tabuľky", qcCmd: "Graf z tabuľky (CSV / Excel)…", qcChart: "Graf z výsledku", qcChartHint: "Z tabuľky (CSV / Excel), ktorú skript vytvoril", qcFile: "Súbor", qcSheet: "Hárok", qcOther: "Iný súbor…",
      qcNoNumbers: "V súbore nie sú dva alebo viac čísel v stĺpci – nie je z čoho kresliť. (Prvý riadok má byť hlavička.)", qcPickY: "Zaškrtni aspoň jeden stĺpec do grafu.",
      qcThinned: "Pre {all} riadkov je v grafe {n} bodov (rovnomerne vybraných, prvý a posledný ostáva).", qcChartTitle: "Nadpis", qcX: "Os X", qcRowNo: "# číslo riadku", qcY: "Čo kresliť (os Y)",
      qcOffHint: "Stĺpce s veľmi inou veľkosťou hodnôt sú vypnuté – v jednom grafe by sa menšie zlisovali do čiary.",
      qcProject: "Projekt, ku ktorému sa graf uloží", qcNoProject: "Bez projektu", qcKeep: "Uložiť ako diagram", qcKeepHint: "Uloží graf do Diagramov – tam ho doladíš (osi, farby, čiary limitov) a exportuješ do Excelu",
      qcCopy: "Kopírovať obrázok", qcCopied: "Graf je v schránke – vlož ho do Wordu (Ctrl+V)",
    },
    en: {
      qcTitle: "Chart from a table", qcNoFiles: "There is no CSV or Excel file in the output folder – the script has to create one first.", qcTable: "From a table", qcCmd: "Chart from a table (CSV / Excel)…", qcChart: "Chart from the result", qcChartHint: "From a table (CSV / Excel) the script made", qcFile: "File", qcSheet: "Sheet", qcOther: "Other file…",
      qcNoNumbers: "The file has no column with two or more numbers – nothing to draw. (The first row should be the header.)", qcPickY: "Tick at least one column for the chart.",
      qcThinned: "{all} rows are drawn as {n} points (evenly picked, the first and the last stay).", qcChartTitle: "Title", qcX: "X axis", qcRowNo: "# row number", qcY: "What to draw (Y axis)",
      qcOffHint: "Columns with very different sizes of values are off – on one chart the smaller ones would be squashed into a line.",
      qcProject: "Project the chart is saved to", qcNoProject: "No project", qcKeep: "Save as a diagram", qcKeepHint: "Keeps the chart in Diagrams – tune it there (axes, colours, limit lines) and export to Excel",
      qcCopy: "Copy image", qcCopied: "Chart copied – paste it into Word (Ctrl+V)",
    },
  },
};
