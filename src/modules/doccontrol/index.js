// Module "doccontrol": document control (revision tables) per project – report layout, Excel export, copy to Word
import MANUAL from "./manual.md?raw";
import { t } from "../../core/i18n.js";
import { lazy } from "react";
import ProjectDocControl, { DocControlPanel } from "./DocControl.jsx";

export default {
  id: "doccontrol",
  // Settings → Modules
  pkg: "basic", title: { sk: "Document control", en: "Document control" }, desc: { sk: "Revízie dokumentov a register odovzdaných", en: "Document revisions and the submission register" },
  manual: [{ order: 20, id: "doccontrol", title: "Document control", md: MANUAL }],
  order: 45,
  collections: ["docctl", "submissions"],
  nav: { hub: "notes", rare: true, order: 71, icon: "register", label: "register", view: lazy(() => import("./Register.jsx")) },
  i18n: {
    sk: { dcIdExt: "Externé označenie (klient)", dcIdExtPh: "podľa projektu, napr. UK-PLY-PSS-G99-REP-001", dcIdInt: "Interné označenie", dcIdIntPh: "napr. TR2026-12-01", dcSuggest: "Navrhnúť ďalšie (rok-mesiac-číslo)",
      dcTpl: "Formát revízie", dcTplHint: "{id} = externé označenie, {rev} = revízia; napr. {id}_REV-{rev} alebo {id} - v{rev}", dcSubmitted: "Odovzdané", dcLabel: "Označenie odovzdaného dokumentu", dcNote: "Poznámka",
      register: "Odovzdané dokumenty", rgAdd: "Odovzdanie", rgEdit: "Upraviť záznam", rgLabel: "Označenie dokumentu", rgDate: "Dátum odovzdania", rgAllYears: "Všetky roky (hárok na rok)",
      rgPaste: "Vložiť zo schránky", rgPasteHint: "Skopíruj riadky zo starého Excelu (Označenie · Dátum · Interné · Poznámka) a klikni sem", rgPasteNone: "V schránke nie sú riadky s dátumom", rgPasteQ: "Pridať {n} záznamov do registra?",
      rgHint: "Všetko odovzdané vo všetkých projektoch: revízie z Document control s dátumom odovzdania, odovzdané míľniky a vlastné záznamy – chronologicky. Klik otvorí projekt.", rgCount: "odovzdaní", rgXNo: "Č.", rgXSource: "Zdroj", rgXFile: "Odovzdane_dokumenty", rgXDateFmt: "dd.mm.yyyy", rgProjects: "projektov", rgSrc_dc: "Document control", rgSrc_ms: "Míľnik", rgSrc_own: "Vlastný", rgOwn: "Vlastný záznam – klik = upraviť",
      rgOwnHint: "Záznam bez Document control (napr. staršie odovzdania). Revízie z projektov sa sem dostanú samé, keď im vyplníš dátum odovzdania.", rgEmpty: "Tento rok zatiaľ nič odovzdané.",
      docControl: "Document control", dcRev: "Rev. No.", dcDesc: "Description", dcAuthor: "Author", dcChecked: "Checked", dcApproved: "Approved",
      dcTitle: "Názov dokumentu", dcScheme: "Číslovanie revízií", dcFirst: "First Issue", dcDescPh: "First Issue / Updated after comments…",
      dcName: "Meno", dcToday: "Dnes", dcAddRev: "Revízia", dcCopy: "Kopírovať do Wordu", dcCopied: "Tabuľka je v schránke – vlož ju do Wordu (Ctrl+V)",
      dcNew: "Nový dokument", dcNewTitle: "Report", dcNoRevs: "bez revízií", dcEmpty: "Pridaj dokument (report, štúdiu…) a veď si jeho revízie.",
      dcExportAll: "Všetky do Excelu", dcPending: "čaká na podpis",
      dcFiles: "Odoslané súbory", dcAddFiles: "Pridať súbory", dcDropHint: "Vyber súbory alebo ich sem potiahni z Windowsu", dcReveal: "Ukázať v priečinku", dcRemoveFile: "Odobrať zo zoznamu (súbor na disku ostane)", dcFileGone: "súbor sa nenašiel", dcFileChanged: "zmenený po odovzdaní", dcMove: "Potiahni a presuň revíziu",
      dcAddLink: "Odkaz", dcLinkHint: "Súbor, ktorý je online (SharePoint, OneDrive…)", dcLinkQ: "Vlož odkaz na online súbor (https://…)", dcLinkName: "Názov súboru", dcLinkSet: "Pridať online odkaz", dcLinkEdit: "Zmeniť online odkaz", dcLinkOpen: "Otvoriť online" },
    en: { dcIdExt: "External ID (client)", dcIdExtPh: "per project, e.g. UK-PLY-PSS-G99-REP-001", dcIdInt: "Internal ID", dcIdIntPh: "e.g. TR2026-12-01", dcSuggest: "Suggest next (year-month-number)",
      dcTpl: "Revision format", dcTplHint: "{id} = external ID, {rev} = revision; e.g. {id}_REV-{rev} or {id} - v{rev}", dcSubmitted: "Submitted", dcLabel: "Submitted document name", dcNote: "Note",
      register: "Submitted documents", rgAdd: "Submission", rgEdit: "Edit entry", rgLabel: "Document", rgDate: "Submitted on", rgAllYears: "All years (sheet per year)",
      rgPaste: "Paste from clipboard", rgPasteHint: "Copy rows from the old Excel (Document · Date · Internal · Note) and click here", rgPasteNone: "No rows with a date in the clipboard", rgPasteQ: "Add {n} entries to the register?",
      rgHint: "Everything submitted in all projects: Document control revisions with a submission date, submitted milestones and own entries – chronological. Click to open the project.", rgCount: "submissions", rgXNo: "No.", rgXSource: "Source", rgXFile: "Submitted_documents", rgXDateFmt: "dd/mm/yyyy", rgProjects: "projects", rgSrc_dc: "Document control", rgSrc_ms: "Milestone", rgSrc_own: "Own", rgOwn: "Own entry – click to edit",
      rgOwnHint: "An entry without Document control (e.g. older submissions). Project revisions appear here by themselves once they have a submission date.", rgEmpty: "Nothing submitted this year yet.",
      docControl: "Document control", dcRev: "Rev. No.", dcDesc: "Description", dcAuthor: "Author", dcChecked: "Checked", dcApproved: "Approved",
      dcTitle: "Document title", dcScheme: "Revision numbering", dcFirst: "First Issue", dcDescPh: "First Issue / Updated after comments…",
      dcName: "Name", dcToday: "Today", dcAddRev: "Revision", dcCopy: "Copy for Word", dcCopied: "Table copied – paste it into Word (Ctrl+V)",
      dcNew: "New document", dcNewTitle: "Report", dcNoRevs: "no revisions", dcEmpty: "Add a document (report, study…) and keep its revisions.",
      dcExportAll: "All to Excel", dcPending: "awaiting sign-off",
      dcFiles: "Sent files", dcAddFiles: "Add files", dcDropHint: "Choose files or drag them here from Windows", dcReveal: "Show in folder", dcRemoveFile: "Remove from the list (the file stays on disk)", dcFileGone: "file not found", dcFileChanged: "changed after submission", dcMove: "Drag to move the revision",
      dcAddLink: "Link", dcLinkHint: "A file that is online (SharePoint, OneDrive …)", dcLinkQ: "Paste the link to the online file (https://…)", dcLinkName: "File name", dcLinkSet: "Add an online link", dcLinkEdit: "Change the online link", dcLinkOpen: "Open online" },
  },
  projectTab: { order: 35, more: true, id: "docctl", label: (d, p) => `${t("docControl")} ${(d.docctl || []).filter(x => x.projectId === p.id).length || ""}`, view: ProjectDocControl },
  overview: [{ order: 40, view: DocControlPanel }],
};
