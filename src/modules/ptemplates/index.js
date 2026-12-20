// Module "ptemplates": new project from a template – milestones and tasks with dates relative to the start,
// info fields (framework, grid …), checklist. Built-in templates + your own (saved from any project).
import MANUAL from "./manual.md?raw";
import { t } from "../../core/i18n.js";
import { NewProject, SaveAsTemplate, BUILTIN } from "./Templates.jsx";
import TemplateEditor from "./Editor.jsx";
import { ApplyTemplate, ApplyButton } from "./Apply.jsx";

export default {
  id: "ptemplates",
  manual: [{ order: 13, id: "ptemplates", title: "Šablóny projektov", md: MANUAL }],
  pkg: "basic", title: { sk: "Šablóny projektov", en: "Project templates" }, desc: { sk: "Nový projekt s míľnikmi a úlohami zo šablóny", en: "New project with milestones and tasks from a template" },
  order: 12,
  docs: ["project-templates"],
  i18n: {
    sk: { ptNew: "Nový projekt", ptPick: "Začni zo šablóny", ptEmpty: "Prázdny projekt", ptEmptyDesc: "Bez míľnikov a úloh", ptStart: "Začiatok projektu", ptName: "Názov projektu", ptCreate: "Vytvoriť projekt",
      ptMs: "míľniky", ptTasks: "úlohy", ptOwn: "Moje šablóny", ptBuiltin: "Vstavané", ptSave: "Uložiť ako šablónu", ptSaveHint: "Uložiť tento projekt (info, míľniky, otvorené úlohy) ako šablónu pre nové projekty", ptSaved: "Šablóna uložená: {n}",
      ptInputs: "vstupov", ptInputsN: "{n} vstupov", ptEdit: "Upraviť šablónu", ptManage: "Správca šablón", ptNewTpl: "Nová šablóna", ptDup: "Duplikovať", ptCopyOwn: "Kopírovať do mojich šablón", ptReadonly: "Vstavanú šablónu nemožno meniť – skopíruj si ju.",
      ptNoOwn: "Zatiaľ žiadne – ＋ Nová šablóna alebo 📋 v projekte.", ptTplName: "Názov šablóny", ptIcon: "Ikona", ptRowAdd: "Pridať riadok", ptInputsT: "Požadované vstupy", ptInputsHint: "Vytvoria sa v karte Vstupy nového projektu so stavom „chýba“. Deň je voliteľný termín od začiatku projektu.",
      ptDueDay: "Termín (deň)", ptCat: "Skupina", ptInName: "Vstup", ptProv: "Poskytne", ptFromInputTpl: "Pridať zo šablóny vstupov", ptUnsaved: "Neuložené zmeny sa stratia. Zavrieť?",
      ptFolders: "priečinkov", ptFoldersT: "Priečinky projektu", ptFoldersHint: "Jeden priečinok na riadok, podpriečinky cez / (napr. 01 Vstupy/Sieť). Vytvoria sa pod priečinkom projektu.", ptFoldersN: "{n} priečinkov", ptFoldersFail: "priečinky sa nepodarilo vytvoriť",
      ptMkDirs: "Vytvoriť priečinok projektu so štruktúrou v:", ptRootPh: "D:\\Projects", ptApplyT: "Doplniť zo šablóny", ptApplyHint: "pridá len to, čo projektu chýba (rovnaký názov = už je)", ptApplyDo: "Doplniť projekt", ptWillAdd: "Pridá", ptNothing: "Projekt už všetko z tejto šablóny má.",
      ptNoFolder: "Projekt nemá priečinok – nastav ho v karte Prehľad a priečinky sa dajú doplniť.", ptExistKept: "existujúce sa nemenia", ptApplied: "Doplnené: {m} míľnikov, {n} úloh",
      ptOutputsT: "Očakávané výstupy", ptOutName: "Dokument", ptOutputsHint: "Dokumenty, ktoré má projekt vyprodukovať (napr. Compliance report). Kontrola úplnosti pred odovzdaním ich hľadá v Document control.",
      ptNameQ: "Názov šablóny", ptDel: "Vymazať šablónu", ptDay: "deň", ptCreated: "Projekt vytvorený: {m} míľnikov, {n} úloh" },
    en: { ptNew: "New project", ptPick: "Start from a template", ptEmpty: "Empty project", ptEmptyDesc: "No milestones or tasks", ptStart: "Project start", ptName: "Project name", ptCreate: "Create project",
      ptMs: "milestones", ptTasks: "tasks", ptOwn: "My templates", ptBuiltin: "Built-in", ptSave: "Save as template", ptSaveHint: "Save this project (info, milestones, open tasks) as a template for new projects", ptSaved: "Template saved: {n}",
      ptInputs: "inputs", ptInputsN: "{n} inputs", ptEdit: "Edit template", ptManage: "Template manager", ptNewTpl: "New template", ptDup: "Duplicate", ptCopyOwn: "Copy to my templates", ptReadonly: "A built-in template cannot be changed – copy it.",
      ptNoOwn: "None yet – ＋ New template or 📋 in a project.", ptTplName: "Template name", ptIcon: "Icon", ptRowAdd: "Add row", ptInputsT: "Required inputs", ptInputsHint: "Created in the new project's Inputs tab with the status “missing”. The day is an optional due date counted from the project start.",
      ptDueDay: "Due (day)", ptCat: "Group", ptInName: "Input", ptProv: "Provided by", ptFromInputTpl: "Add from an input template", ptUnsaved: "Unsaved changes will be lost. Close?",
      ptFolders: "folders", ptFoldersT: "Project folders", ptFoldersHint: "One folder per line, sub-folders with / (e.g. 01 Inputs/Grid). Created under the project folder.", ptFoldersN: "{n} folders", ptFoldersFail: "could not create the folders",
      ptMkDirs: "Create the project folder with its structure in:", ptRootPh: "D:\\Projects", ptApplyT: "Fill from a template", ptApplyHint: "adds only what the project is missing (same name = already there)", ptApplyDo: "Fill the project", ptWillAdd: "Will add", ptNothing: "The project already has everything from this template.",
      ptNoFolder: "The project has no folder – set it in the Overview tab and the folders can be added.", ptExistKept: "existing ones stay untouched", ptApplied: "Added: {m} milestones, {n} tasks",
      ptOutputsT: "Expected outputs", ptOutName: "Document", ptOutputsHint: "Documents the project must produce (e.g. Compliance report). The pre-submission completeness check looks for them in Document control.",
      ptNameQ: "Template name", ptDel: "Delete template", ptDay: "day", ptCreated: "Project created: {m} milestones, {n} tasks" },
  },
  overlays: { newProject: NewProject, ptManage: TemplateEditor, ptApply: ApplyTemplate },
  // the templates (own + built-in) for other modules – e.g. the typical next step of a project (plugins/aiplan)
  services: { studyTemplates: data => [...(data?.docs?.["project-templates"] || []), ...BUILTIN()] },
  projectHeader: [{ order: 4, view: ApplyButton }, { order: 5, view: SaveAsTemplate }],
  // replaces the core "new empty project" – the picker offers the empty project too
  actions: ctx => ({ newProject: () => ctx.open("newProject", {}) }),
  commands: a => [{ id: "pt-manage", icon: "⚙", label: t("ptManage"), keys: "template šablóna správca šablón edit upraviť manage", run: () => a.open("ptManage", {}) },
    { id: "pt-new", icon: "📋", label: t("ptPick"), keys: "template šablóna project projekt new nový", run: () => a.newProject() }],
};
