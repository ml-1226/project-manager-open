// Module "scripts": PowerFactory scripts (run inside PowerFactory) and post-processing scripts (run here)
// with all their settings as a form. New built-in script: ./py/<file>.py (+ texts in i18n below).
// Block builder (Blocks.jsx / blocks.js): compose a script from blocks and own blocks – the result is a plain .py in My library.
import MANUAL from "./manual.md?raw";
import { lazy } from "react";
import { PySettings } from "./PySettings.jsx";
import { scriptTools } from "./lib.js";
import BK from "./blocks-i18n.js";
import Jobs from "./Jobs.jsx";
import { CardScripts } from "./ProjectScripts.jsx";
import { startScheduler } from "./scheduler.js";

const mod = {
  id: "scripts",
  // Settings → Modules
  pkg: "basic", title: { sk: "Skripty", en: "Scripts" }, desc: { sk: "Python skripty (PowerFactory aj vyhodnotenie)", en: "Python scripts (PowerFactory and post-processing)" },
  manual: [{ order: 35, id: "scripts", title: "Skripty", md: MANUAL }],
  order: 76,
  settings: [{ order: 70, view: PySettings }],
  // every script can be added to the menu as its own tool (opens just that script)
  toolSource: { label: "scripts", list: scriptTools },
  overlays: { scriptJobs: Jobs },
  projectCard: [{ order: 40, view: CardScripts }],
  init: ctx => startScheduler(ctx),   // scheduled scripts (main window only, while the app is open)
  nav: { order: 75, icon: "scripts", label: "scripts", view: lazy(() => import("./Scripts.jsx")) },
  docs: ["script-blocks", "script-bind", "script-jobs"],   // own blocks of the builder, values per project, scheduled jobs
  i18n: {
    sk: {
      scLibEmpty: "Zatiaľ žiadny skript. Postav prvý z blokov, alebo načítaj vlastný .py.", scPickOne: "Vyber skript zo zoznamu.",
      scSaved: "Uložené", scManage: "Spravovať skript", scProps: "Vlastnosti", scPropsHint: "názov, ikona, popis, balíčky", scRenameFile: "Premenovať súbor", scRenameQ: "Nový názov súboru (.py):",
      scDuplicate: "Duplikovať do Mojej knižnice", scDuplicateHint: "upraviteľná kópia", scReveal: "Ukázať v priečinku", scHide: "Skryť zo zoznamu", scHideHint: "súbor zostane na disku",
      scUnhide: "Zobraziť v zozname", scShowHidden: "Skryté skripty ({n})", scHideHidden: "Neukazovať skryté", scPName: "Názov", scPIcon: "Ikona (emoji)", scPDesc: "Popis",
      scPNeeds: "Potrebné balíčky", scPropsBuiltin: "Vstavaný skript – zmeny sa uložia ako tvoja upravená kópia (↺ Pôvodný ju zmaže).",
      scClipEmpty: "Schránka je prázdna", scNameQ: "Názov skriptu (súbor .py v Mojej knižnici):", scNew: "Nový skript", scImport: "Načítať .py", scPaste: "Vložiť zo schránky", scPasteHint: "Skopíruj kód skriptu (Ctrl+C) a klikni – uloží sa do Mojej knižnice",
      scHelp: "Ako označiť vstupy", scSrc_builtin: "Vstavané", scSrc_library: "Moja knižnica", scSrc_package: "Priečinok scripts (vedľa exe)", scSrc_folder: "Ďalšie priečinky",
      scEdited: "upravený", scUnsaved: "neuložené", scResetQ: "Zahodiť tvoju upravenú verziu a vrátiť pôvodný vstavaný skript?", scScan: "Automatický sken", scScanHint: "Všetky .py v týchto priečinkoch sa načítajú do zoznamu.",
      scAddFolder: "Priečinok", scRescan: "Načítať znova", scResetVals: "Vrátiť hodnoty zo skriptu", scAutoNote: "Skript nemá značky @in – ponúkam všetky konštanty VEĽKÝMI písmenami. V editore ich označíš tlačidlom 🏷 Označiť.",
      scAnnotate: "Označiť", scAnnotateHint: "Doplní značky @in ku všetkým konštantám (typ podľa hodnoty) – potom stačí doplniť popisy", scDiscard: "Zahodiť", scResetBuiltin: "Pôvodný", scResetBuiltinHint: "Vrátiť pôvodný vstavaný skript",
      scCopyRun: "Kopírovať kód s tvojimi hodnotami", scLockEd: "Zamknúť editor", scUnlockBuiltin: "Odomknúť – zmeny sa uložia ako tvoja kópia, pôvodný sa dá vrátiť", scUnlockEd: "Odomknúť editor", scEditing: "Úpravy", scLockedEd: "Zamknuté",
      scBuiltinLocked: "Vstavaný skript je zamknutý. Po odomknutí sa úpravy uložia ako tvoja kópia (↺ Pôvodný ju zmaže).", scNoInputs: "Skript nemá žiadne vstupy.", scCopyTemplate: "Kopírovať šablónu",
      scripts: "Skripty", scriptsDesc: "Knižnica Python skriptov – PowerFactory aj vyhodnotenie", scAddTool: "Pridať ako nástroj", scAddToolHint: "vlastná položka v ľavom menu", scRemoveTool: "Odobrať z nástrojov", scToolAdded: "Pridané do Nástrojov", scToolRemoved: "Odobrané z Nástrojov", scOpenInScripts: "Otvoriť v Skriptoch", scToolMissing: "Tento skript sa nenašiel – bol premenovaný alebo zmazaný.", pyTitle: "Python (vstavaný)", pyHelp: "Aplikácia má vlastný Python so všetkými knižnicami pre Converter a Skripty – nič netreba inštalovať. Tu ho aktualizuješ alebo doplníš balíčky.", pyMissing: "Vstavaný Python sa nenašiel. Converter a skripty použijú Python zo systému. Stiahni nový, alebo skopíruj priečinok python zo staršej verzie.", pyDownload: "Stiahnuť a nainštalovať Python", pyFromFolder: "Skopírovať zo staršej verzie…", pyDownloadQ: "Stiahnuť Python 3.12 (cca 25 MB) a knižnice pre Converter (cca 300 MB z pypi.org)? Môže to trvať niekoľko minút.", pyStep_download: "Sťahujem Python…", pyStep_extract: "Rozbaľujem…", pyStep_packages: "Inštalujem knižnice (pár minút)…", pyStep_copy: "Kopírujem Python…", pyRemove: "Odstrániť tento Python", pyRemoveQ: "Odstrániť Python z dátového priečinka aplikácie? Môžeš ho znova stiahnuť.", pyFolderHelp: "Vyber priečinok „python“ z predošlej verzie (napr. ProjectManager-Desktop-0.21.0-win-x64\\Project Manager\\python).", pyDone: "Hotovo", pyCheck: "Skontrolovať aktualizácie", pyUpdate: "Aktualizovať knižnice", pyUpdateQ: "Aktualizovať knižnice na najnovšie verzie z PyPI? (potrebuje internet; ak by niečo prestalo fungovať, rozbaľ znova priečinok python zo zipu)", pyExtraPh: "ďalší balíček, napr. scipy pandas", pyInstall: "Inštalovať", pyNote: "Balíčky sa sťahujú z PyPI (pypi.org) do priečinka python vedľa aplikácie. Žiadne tvoje dáta sa neodosielajú.",
      scWarnPf: "Skripty označené PF sú určené na spustenie priamo v PowerFactory – treba ich skopírovať alebo definovať v projekte (Python skript / ComPython). PowerFactory musí bežať a projekt musí byť aktivovaný. Bez PowerFactory fungujú: FFCI ploty a U_ret sweep v režime eval (vyhodnotenie CSV).",
      scNoPfHint: "Skripty bez PF bežia vo vstavanom Pythone, nič netreba inštalovať.",
      scRt_pf: "PF", scRt_python: "bez PF", scRt_both: "PF / bez PF",
      scSettings: "Nastavenia", scCode: "Kód", scLog: "Výstup", scNeedDir: "Vyber priečinok s výsledkami – potom sa dá skript spustiť a jeho grafy sa ukážu tu.", scPlots: "Grafy z výstupného priečinka", scPlotsEmpty: "Zatiaľ žiadne obrázky (SVG/PNG) – po spustení sa tu zobrazia.", scLogEmpty: "Zatiaľ nič nebežalo.", scDone: "Hotovo", scExit: "Skončilo s kódom",
      scPfNeeds: "Tento skript beží v PowerFactory: PF musí byť zapnutý a projekt aktivovaný.",
      scPyPh: "prázdne = vstavaný Python (alebo cesta k python.exe)", scPyNo: "Python sa nenašiel", scPyHelp: "Nainštaluj Python z python.org (zaškrtni „Add to PATH“) alebo zadaj cestu k python.exe.",
      scRunHere: "Spustiť tu", scStop: "Zastaviť", scOpenOut: "Otvoriť výstup", scSave: "Uložiť .py", scCopy: "Kopírovať", scCopied: "Skopírované",
      scRunPf: "Spustiť v PowerFactory", scRunnerReady: "Zapísané – v PowerFactory spusti skript Project Manager (Execute)", scPfCode: "Kód pre PowerFactory", scPfCodeHint: "Kód už obsahuje tvoje hodnoty zo vstupov. Vlož ho do Python skriptu (ComPython) v PowerFactory alebo ho ulož ako .py.", scGenCopy: "Kopírovať kód", scGenSave: "Uložiť .py", scRunnerSec: "Prepojenie so skriptom v PF (voliteľné)", scRunnerWrite: "Zapísať do súboru pre PF",
      scRunnerTitle: "Jednorazové nastavenie v PowerFactory", scRunner1: "V Data Manageri v projekte (Scripts / Library): New Object → Python Script (ComPython), nazvi ho napr. „Project Manager“.",
      scRunner2: "Ako Script file nastav tento súbor (klik = skopírovať cestu):", scRunner3: "Odteraz: tu klikni „Zapísať do súboru pre PF“ a v PF spusti ten skript (Execute). Výstup uvidíš v Output Window.",
      scRunnerDone: "Mám nastavené (skryť návod)", scRunnerHow: "Appka zapíše vybraný skript s tvojimi nastaveniami do toho súboru. Spustiť ho musíš v PowerFactory – appka nevie ovládať bežiace PF zvonka.",
      scEngine: "▶ Spustiť v PowerFactory – bez GUI (engine mode, pokročilé)",
      scEngineHint: "Spustí vlastnú inštanciu PowerFactory na pozadí (GetApplicationExt), aktivuje projekt a výstup ukáže tu. Potrebuje Python v rovnakej verzii ako PF a voľnú licenciu – pri jednej licencii najprv zavri PF. Export plotov (SVG) potrebuje GUI.",
      scPfPath: "Priečinok Pythonu PowerFactory (obsahuje powerfactory.pyd)", scPfPython: "Python pre engine mode", scPfPythonPh: "napr. C:\\Python311\\python.exe (verzia ako PF)", scProject: "Projekt (cesta v PF)",
      scRunEngine: "Spustiť v PowerFactory (bez GUI)",
      scg_out: "Priečinok", scg_what: "Čo exportovať", scg_csv: "CSV formát", scg_plot: "Graf", scg_grid: "Sieť / základne", scg_elm: "Prvky v PowerFactory", scg_mode: "Režim", scg_sweep: "Sweep", scg_sim: "Simulácia",
      scp_OUT_DIR: "Cieľový priečinok", scp_EXPORT_DATA: "Exportovať datasety (ElmRes → CSV)", scp_EXPORT_PLOTS: "Exportovať aj ploty (Graphics Board → SVG)", scp_CASE_FILTER: "Filter study cases (regex, prázdne = všetky)",
      scp_RUN_SIM: "Pred exportom spustiť simuláciu (ComInc + ComSim)", scp_SKIP_EMPTY: "Preskočiť prázdne výsledky", scp_COL_SEP: "Oddeľovač stĺpcov", scp_DEC_SEP: "Desatinný oddeľovač",
      scp_ROOT: "Priečinok s CSV exportmi (prehľadá sa aj vnútri)", scp_TRAJ_STEP: "Krok trajektórie (s)", scp_SBASE: "S base (MVA)", scp_UN: "U nominálne (kV)", scp_Q_RATED: "Jalový výkon Q rated (Mvar)",
      scp_POC_TERM: "Uzol POC (ElmTerm)", scp_POC_LINE: "Vedenie k POC (ElmLne)", scp_BUS: "Strana vedenia pri POC", scp_LINE_BUS: "Strana vedenia pri POC",
      scp_MODE: "Režim (sim = v PF, eval = len vyhodnotiť CSV)", scp_EVAL_DIR: "Priečinok s CSV na vyhodnotenie", scp_OUT_BASE: "Výstupný priečinok simulácií", scp_CASE_SUBFOLDER: "Podpriečinok podľa study case",
      scp_U_LIST: "Zostatkové napätia (p.u., čiarkou)", scp_U_PRE: "Napätie pred / po poruche (p.u.)", scp_FAULT_DUR: "Trvanie poruchy (s)", scp_T_EVAL: "Okno priemerovania (s, od, do)",
      scp_SNAP_TO_URET: "V grafe y = nominálne U_ret", scp_T_START: "Začiatok simulácie (s)", scp_T_STOP: "Koniec simulácie (s)", scp_DT: "Krok RMS (s, prázdne = podľa ComInc)",
      scp_NET: "Sieť", scp_RERUN: "Simulovať znova (auto = len chýbajúce)", scp_DISABLE_EXISTING_EVENTS: "Vypnúť existujúce udalosti počas sweepu", scp_ITER_MAX: "Opakovania na korekciu referencie",
      scp_U_TOL: "Tolerancia napätia (p.u.)", scp_DSL_NAME: "DSL model zdroja napätia", scp_DSL_PARENT: "Nadradený composite model",
    },
    en: {
      scLibEmpty: "No scripts yet. Build the first one from blocks, or load your own .py.", scPickOne: "Pick a script from the list.",
      scSaved: "Saved", scManage: "Manage script", scProps: "Properties", scPropsHint: "name, icon, description, packages", scRenameFile: "Rename file", scRenameQ: "New file name (.py):",
      scDuplicate: "Duplicate into My library", scDuplicateHint: "editable copy", scReveal: "Show in folder", scHide: "Hide from the list", scHideHint: "the file stays on disk",
      scUnhide: "Show in the list", scShowHidden: "Hidden scripts ({n})", scHideHidden: "Don't show hidden", scPName: "Name", scPIcon: "Icon (emoji)", scPDesc: "Description",
      scPNeeds: "Required packages", scPropsBuiltin: "Built-in script – changes are saved as your edited copy (↺ Original removes it).",
      scClipEmpty: "The clipboard is empty", scNameQ: "Script name (.py file in My library):", scNew: "New script", scImport: "Load .py", scPaste: "Paste from clipboard", scPasteHint: "Copy the script code (Ctrl+C) and click – it is saved to My library",
      scHelp: "How to mark inputs", scSrc_builtin: "Built-in", scSrc_library: "My library", scSrc_package: "scripts folder (next to the exe)", scSrc_folder: "Other folders",
      scEdited: "edited", scUnsaved: "unsaved", scResetQ: "Discard your edited version and restore the original built-in script?", scScan: "Auto-scan", scScanHint: "Every .py in these folders is loaded into the list.",
      scAddFolder: "Folder", scRescan: "Reload", scResetVals: "Reset values to the script's", scAutoNote: "The script has no @in marks – all UPPER_CASE constants are offered. Mark them in the editor with 🏷 Mark.",
      scAnnotate: "Mark", scAnnotateHint: "Adds @in marks to every constant (type from the value) – then just fill in the labels", scDiscard: "Discard", scResetBuiltin: "Original", scResetBuiltinHint: "Restore the original built-in script",
      scCopyRun: "Copy the code with your values", scLockEd: "Lock the editor", scUnlockBuiltin: "Unlock – changes are saved as your copy, the original can be restored", scUnlockEd: "Unlock the editor", scEditing: "Editing", scLockedEd: "Locked",
      scBuiltinLocked: "Built-in script is locked. Unlocked edits are saved as your copy (↺ Original deletes it).", scNoInputs: "The script has no inputs.", scCopyTemplate: "Copy template",
      scripts: "Scripts", scriptsDesc: "Python script library – PowerFactory and post-processing", scAddTool: "Add as tool", scAddToolHint: "own item in the left menu", scRemoveTool: "Remove from tools", scToolAdded: "Added to Tools", scToolRemoved: "Removed from Tools", scOpenInScripts: "Open in Scripts", scToolMissing: "This script was not found – it was renamed or deleted.", pyTitle: "Python (built-in)", pyHelp: "The app has its own Python with every library the Converter and the Scripts need – nothing to install. Update it or add packages here.", pyMissing: "The built-in Python was not found. The Converter and scripts use the system Python. Download a new one, or copy the python folder of an older version.", pyDownload: "Download and install Python", pyFromFolder: "Copy from an older version…", pyDownloadQ: "Download Python 3.12 (about 25 MB) and the libraries for the Converter (about 300 MB from pypi.org)? It can take a few minutes.", pyStep_download: "Downloading Python…", pyStep_extract: "Unpacking…", pyStep_packages: "Installing the libraries (a few minutes)…", pyStep_copy: "Copying Python…", pyRemove: "Remove this Python", pyRemoveQ: "Remove the Python from the app data folder? You can download it again.", pyFolderHelp: "Choose the \"python\" folder of the previous version (e.g. ProjectManager-Desktop-0.21.0-win-x64\\Project Manager\\python).", pyDone: "Done", pyCheck: "Check for updates", pyUpdate: "Update libraries", pyUpdateQ: "Update the libraries to the latest versions from PyPI? (needs internet; if something breaks, unpack the python folder from the zip again)", pyExtraPh: "another package, e.g. scipy pandas", pyInstall: "Install", pyNote: "Packages are downloaded from PyPI (pypi.org) into the python folder next to the app. None of your data is sent.",
      scWarnPf: "Scripts marked PF are meant to run inside PowerFactory – copy them or define them in the project (Python script / ComPython). PowerFactory must be running and the project active. Without PowerFactory you can run: FFCI plots and the U_ret sweep in eval mode (CSV evaluation).",
      scNoPfHint: "Scripts without PowerFactory run in the bundled Python; they may need numpy and matplotlib.",
      scRt_pf: "PF", scRt_python: "no PF", scRt_both: "PF / no PF",
      scSettings: "Settings", scCode: "Code", scLog: "Output", scNeedDir: "Choose the results folder – then the script can run and its plots show here.", scPlots: "Plots in the output folder", scPlotsEmpty: "No images (SVG/PNG) yet – they appear here after a run.", scLogEmpty: "Nothing has run yet.", scDone: "Done", scExit: "Exited with code",
      scPfNeeds: "This script runs in PowerFactory: PF must be running and the project active.",
      scPyPh: "empty = built-in Python (or a path to python.exe)", scPyNo: "Python not found", scPyHelp: "Install Python from python.org (tick \"Add to PATH\") or enter the path to python.exe.",
      scRunHere: "Run here", scStop: "Stop", scOpenOut: "Open output", scSave: "Save .py", scCopy: "Copy", scCopied: "Copied",
      scRunPf: "Run in PowerFactory", scRunnerReady: "Written – run the Project Manager script in PowerFactory (Execute)", scPfCode: "Code for PowerFactory", scPfCodeHint: "The code already contains your input values. Paste it into a Python script (ComPython) in PowerFactory or save it as .py.", scGenCopy: "Copy code", scGenSave: "Save .py", scRunnerSec: "Link to a script in PF (optional)", scRunnerWrite: "Write the PF file",
      scRunnerTitle: "One-time setup in PowerFactory", scRunner1: "In the Data Manager of the project (Scripts / Library): New Object → Python Script (ComPython), name it e.g. \"Project Manager\".",
      scRunner2: "Set this file as its Script file (click = copy the path):", scRunner3: "From now on: click \"Write the PF file\" here and execute that script in PF. Output appears in the Output Window.",
      scRunnerDone: "Done (hide the steps)", scRunnerHow: "The app writes the chosen script with your settings into that file. It must be executed in PowerFactory – the app cannot drive a running PF from outside.",
      scEngine: "▶ Run in PowerFactory – no GUI (engine mode, advanced)",
      scEngineHint: "Starts its own PowerFactory instance in the background (GetApplicationExt), activates the project and shows the output here. Needs Python of the same version as PF and a free licence – with a single licence close PF first. Plot export (SVG) needs the GUI.",
      scPfPath: "PowerFactory Python folder (contains powerfactory.pyd)", scPfPython: "Python for engine mode", scPfPythonPh: "e.g. C:\\Python311\\python.exe (same version as PF)", scProject: "Project (path in PF)",
      scRunEngine: "Run in PowerFactory (no GUI)",
      scg_out: "Folder", scg_what: "What to export", scg_csv: "CSV format", scg_plot: "Plot", scg_grid: "Grid / bases", scg_elm: "PowerFactory elements", scg_mode: "Mode", scg_sweep: "Sweep", scg_sim: "Simulation",
      scp_OUT_DIR: "Target folder", scp_EXPORT_DATA: "Export data sets (ElmRes → CSV)", scp_EXPORT_PLOTS: "Also export plots (Graphics Board → SVG)", scp_CASE_FILTER: "Study case filter (regex, empty = all)",
      scp_RUN_SIM: "Run the simulation before exporting (ComInc + ComSim)", scp_SKIP_EMPTY: "Skip empty results", scp_COL_SEP: "Column separator", scp_DEC_SEP: "Decimal separator",
      scp_ROOT: "Folder with CSV exports (searched recursively)", scp_TRAJ_STEP: "Trajectory step (s)", scp_SBASE: "S base (MVA)", scp_UN: "U nominal (kV)", scp_Q_RATED: "Rated reactive power (Mvar)",
      scp_POC_TERM: "POC node (ElmTerm)", scp_POC_LINE: "Line to the POC (ElmLne)", scp_BUS: "Line side at the POC", scp_LINE_BUS: "Line side at the POC",
      scp_MODE: "Mode (sim = in PF, eval = evaluate CSV only)", scp_EVAL_DIR: "Folder with CSVs to evaluate", scp_OUT_BASE: "Simulation output folder", scp_CASE_SUBFOLDER: "Subfolder per study case",
      scp_U_LIST: "Retained voltages (p.u., comma separated)", scp_U_PRE: "Voltage before / after the fault (p.u.)", scp_FAULT_DUR: "Fault duration (s)", scp_T_EVAL: "Averaging window (s, from, to)",
      scp_SNAP_TO_URET: "Plot y = nominal U_ret", scp_T_START: "Simulation start (s)", scp_T_STOP: "Simulation stop (s)", scp_DT: "RMS step (s, empty = ComInc)",
      scp_NET: "Network", scp_RERUN: "Simulate again (auto = missing only)", scp_DISABLE_EXISTING_EVENTS: "Disable existing events during the sweep", scp_ITER_MAX: "Re-runs to correct the reference",
      scp_U_TOL: "Voltage tolerance (p.u.)", scp_DSL_NAME: "Voltage source DSL model", scp_DSL_PARENT: "Parent composite model",
    },
  },
};
// block builder + error hints (blocks-i18n.js)
mod.i18n.sk = { ...mod.i18n.sk, ...BK.sk };
mod.i18n.en = { ...mod.i18n.en, ...BK.en };
export default mod;
