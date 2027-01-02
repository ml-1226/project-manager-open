// Module "library": general library of standards (not per project) – manual entries + folder sweep, linked to projects
import MANUAL from "./manual.md?raw";
import { lazy } from "react";
import { api } from "../../core/api.js";
import { t } from "../../core/i18n.js";
import { PdfAt } from "./Bookmarks.jsx";
import { ProjectStandards, mainFile } from "./Library.jsx";
import { detectStandards, standardOf } from "./stdnames.js";

export default {
  id: "library",
  // Settings → Modules
  pkg: "basic", title: { sk: "Knižnica noriem", en: "Standards library" }, desc: { sk: "Normy, vydania, súbory, priradenie k projektom", en: "Standards, editions, files, project links" },
  manual: [{ order: 15, id: "library", title: "Knižnica noriem", md: MANUAL }],
  order: 55,
  collections: ["standards", "bookmarks"],
  overlays: { pdfAt: PdfAt },
  services: { mainFile, detectStandards, standardOf },
  commands: a => [{ id: "bm-list", icon: "🔖", label: t("bmTitle"), keys: "bookmark záložka norma standard pdf page strana", run: () => a.go({ view: "library" }) }],
  // full text of the PDFs (indexed in the library) – also found by Ctrl+K
  searchAsync: async (d, q) => {
    if (q.trim().length < 3) return [];
    const hits = await api.searchFiles("standards", "txt", q.trim());
    const by = Object.fromEntries((d.standards || []).map(s => [s.id, s]));
    return (hits || []).filter(h => by[h.id]).slice(0, 15).map(h => ({ key: "ft" + h.id, icon: "🔤", title: `${by[h.id].code || ""} ${by[h.id].title || ""}`.trim(), snippet: "…" + String(h.snippet || "").replace(/\s+/g, " ") + "…", route: { view: "library" } }));
  },
  docs: ["library-folders", "library-flags"],
  i18n: {
    sk: { lbFtState: "Text PDF: {a}/{b} noriem", lbFtIndex: "Indexovať text PDF ({n})", lbFtHint: "Načíta text zo všetkých PDF noriem (raz) – potom vyhľadávanie hľadá aj v obsahu noriem", lbFtRun: "Indexujem {i}/{n}", lbFtDone: "Zaindexované normy: {n}", lbFtFail: "nepodarilo sa: {n}", lbFtHits: "V texte noriem: {n}", lbUntagged: "Bez štítku", library: "Knižnica noriem", lbCount: "noriem", lbAdd: "Norma", lbNewStd: "Nová norma", lbSweep: "Prehľadať priečinok…", lbCode: "Označenie", lbEdition: "Vydanie / revízia",
      lbYear: "Rok", lbTags: "Štítky", lb_current: "platná", lb_superseded: "nahradená", lb_draft: "návrh", lbEmpty: "Knižnica je prázdna. Prehľadaj priečinok s normami – súbory jednej normy (vydania, zmeny, časti) sa zoskupia pod jednu položku.",
      lbSweepTitle: "Nájdené normy", lbFound: "{n} noriem v {f} súboroch", lbAll: "Všetky", lbNone: "Žiadne", lbSweepHelp: "Označenie aj názov môžeš pred importom opraviť; rovnaké označenie = jedna norma.",
      lbExisting: "existujúca", lbKnown: "už v knižnici", lbNew: "nová", lbChosen: "Vybraté: {n}", lbImport: "Importovať", lbImported: "{n} noriem, {f} súborov",
      lbTruncated: "Priečinok je veľmi veľký – načítaných prvých 20 000 súborov", lbProject: "Normy projektu", lbLink: "Priradiť normu z knižnice…",
      lbShelf: "Knižnica", lbFolders: "Zložky", lbAllStd: "Všetky normy", lbNoFolder: "Bez zložky", lbNewFolder: "Nová zložka", lbFolderName: "Názov zložky (napr. UK)",
      lbAuto: "Roztriediť automaticky", lbAutoHelp: "Normám bez zložky navrhne zložky podľa označenia (BS/ENA/G99 → UK, Synergrid → BE, EN → EU …) a s AI aj novú zložku; potvrdzuješ ty", lbAutoDone: "Roztriedené: {n}",
      fsTitle: "Roztriediť do zložiek", fsHelp: "Normy bez zložky: {n}. Návrh z označenia (💡) a od AI (✨); AI môže navrhnúť aj novú zložku. Nič sa nezmení, kým nepotvrdíš.", fsAskAi: "Opýtať sa AI na zvyšok", fsNoAi: "AI je vypnutá – navrhnú sa iba zložky podľa označenia (Nastavenia → AI).",
      fsNewFolders: "Nové zložky (vytvoria sa po potvrdení)", fsNew: "nová", fsNothing: "Všetky normy už zložku majú.", fsWillCreate: "vytvorí sa {n}: {x}", fsApply: "Zaradiť", fsCreated: "nových zložiek: {n}",
      fsAiOne: "AI zložka", fsCreateIn: "Nová zložka „{x}“ a zaradiť", fsNone: "AI nenašla vhodnú zložku",
      lbDragHint: "Tip: kartu normy potiahni na zložku.", lbSuggest: "Navrhnúť", lbMain: "Hlavný dokument (otvorí sa z projektu)", lbMainHelp: "★ = hlavný dokument",
      lbMove: "Presunúť do…", lbMoveNew: "Nová norma z tohto súboru", lbMoved: "Súbor presunutý", lbNewest: "Naposledy pridané",
      pdfAskTitle: "Opýtať sa v PDF", pdfAskPh: "Kde je limit napätia v G99?", pdfAskGo: "Nájsť stranu", pdfAskBusy: "Hľadám…", pdfAskPage: "str. {p}", pdfAskBest: "najlepšia zhoda", pdfAskOpen: "Otvoriť PDF na tejto strane",
      xrTitle: "Vysvetliť článok normy", xrPh: "Napr. RfG čl. 20, G99 clause 10.4, Art. 13(2)", xrGo: "Vysvetliť", xrBusy: "Hľadám…", xrAsking: "AI číta článok…", xrNoRef: "Doplň číslo článku, napr. „RfG čl. 20“, „Art. 13(2)“ alebo „G99 clause 10.4“.", xrOpen: "Otvoriť stranu", xrWhole: "Odsek {p} sa v texte nenašiel – ukázaný je celý článok.",
      xrNoIndex: "Text normy nie je v knižnici zaindexovaný (alebo norma v knižnici nie je) – článok {ref} sa nedá nájsť. Zaindexuj PDF v Knižnici noriem.", xrNotFound: "Článok {ref} sa v texte noriem nenašiel. Skontroluj číslo alebo označenie normy.",
      xrNoAi: "Pre vysvetlenie zapni AI v Nastaveniach → AI. Nájdený text článku je vyššie.", xrExplain: "AI vysvetlenie", xrGeneral: "Text článku sa v tvojej knižnici nenašiel – toto je všeobecné vysvetlenie, NIE z tvojej kópie normy. Over ho v norme.", xrUnsure: "AI si nie je istá, čo tento článok obsahuje – bez textu normy nič nevymýšľa.", xrNone: "AI nenapísala nič použiteľné – skús znova.", xrFrom: "Z textu: {d}, s. {p}.", xrCut: "Vynechané {n} vety s číslom, ktoré nie je v texte článku.",
      pdfAskNone: "Nenašla sa žiadna strana. Skús iné slová, skratku alebo anglický výraz.", pdfAskNoIndex: "Najprv zaindexuj text PDF (tlačidlo „Indexovať text PDF“ nižšie) – bez neho nie je v čom hľadať.",
      pdfAskOld: "{n} noriem má starý index bez čísel strán – zaindexuj ich znova (tlačidlo nižšie).", pdfAskStat: "Prehľadaných {p} strán v {d} normách", pdfAskAi: "AI pridala slová a zoradila strany", pdfAskNoAi: "bez AI (pravidlá a synonymá)", pdfAskSkip: "{n} noriem sa do pamäte nezmestilo – hľadá sa v ostatných." },
    en: { lbFtState: "PDF text: {a}/{b} standards", lbFtIndex: "Index PDF text ({n})", lbFtHint: "Reads the text of all standard PDFs (once) – the search then also looks inside the standards", lbFtRun: "Indexing {i}/{n}", lbFtDone: "Standards indexed: {n}", lbFtFail: "failed: {n}", lbFtHits: "In the text of standards: {n}", lbUntagged: "Untagged", library: "Standards library", lbCount: "standards", lbAdd: "Standard", lbNewStd: "New standard", lbSweep: "Scan folder…", lbCode: "Designation", lbEdition: "Edition / revision",
      lbYear: "Year", lbTags: "Tags", lb_current: "current", lb_superseded: "superseded", lb_draft: "draft", lbEmpty: "The library is empty. Scan a folder with standards – files of one standard (editions, amendments, parts) are grouped under one entry.",
      lbSweepTitle: "Standards found", lbFound: "{n} standards in {f} files", lbAll: "All", lbNone: "None", lbSweepHelp: "Fix the designation or title before importing; same designation = one standard.",
      lbExisting: "existing", lbKnown: "already in library", lbNew: "new", lbChosen: "Selected: {n}", lbImport: "Import", lbImported: "{n} standards, {f} files",
      lbTruncated: "Very large folder – the first 20,000 files were read", lbProject: "Project standards", lbLink: "Link a standard from the library…",
      lbShelf: "Library", lbFolders: "Folders", lbAllStd: "All standards", lbNoFolder: "No folder", lbNewFolder: "New folder", lbFolderName: "Folder name (e.g. UK)",
      lbAuto: "Sort automatically", lbAutoHelp: "Proposes folders for standards without one, from the designation (BS/ENA/G99 → UK, Synergrid → BE, EN → EU …) and, with the AI, a new folder; you confirm", lbAutoDone: "Sorted: {n}",
      fsTitle: "Sort into folders", fsHelp: "Standards without a folder: {n}. Proposals from the designation (💡) and from the AI (✨); the AI may also propose a new folder. Nothing changes until you confirm.", fsAskAi: "Ask the AI about the rest", fsNoAi: "The AI is off – only folders from the designation are proposed (Settings → AI).",
      fsNewFolders: "New folders (created when you confirm)", fsNew: "new", fsNothing: "Every standard already has a folder.", fsWillCreate: "creates {n}: {x}", fsApply: "File them", fsCreated: "new folders: {n}",
      fsAiOne: "AI folder", fsCreateIn: "Create folder “{x}” and file here", fsNone: "The AI found no suitable folder",
      lbDragHint: "Tip: drag a standard card onto a folder.", lbSuggest: "Suggest", lbMain: "Main document (opened from the project)", lbMainHelp: "★ = main document",
      lbMove: "Move to…", lbMoveNew: "New standard from this file", lbMoved: "File moved", lbNewest: "Recently added",
      pdfAskTitle: "Ask your PDFs", pdfAskPh: "Where is the voltage limit in G99?", pdfAskGo: "Find the page", pdfAskBusy: "Searching…", pdfAskPage: "p. {p}", pdfAskBest: "best match", pdfAskOpen: "Open the PDF at this page",
      xrTitle: "Explain a clause of a standard", xrPh: "E.g. RfG Art. 20, G99 clause 10.4, Art. 13(2)", xrGo: "Explain", xrBusy: "Looking…", xrAsking: "The AI is reading the clause…", xrNoRef: "Add the clause number, e.g. “RfG Art. 20”, “Art. 13(2)” or “G99 clause 10.4”.", xrOpen: "Open the page", xrWhole: "Paragraph {p} was not found in the text – the whole clause is shown.",
      xrNoIndex: "The text of the standard is not indexed in the library (or the standard is not in it) – {ref} cannot be found. Index the PDFs in the Standards library.", xrNotFound: "Clause {ref} was not found in the text of the standards. Check the number or the designation of the standard.",
      xrNoAi: "Turn on the AI in Settings → AI for an explanation. The text of the clause found is above.", xrExplain: "AI explanation", xrGeneral: "The text of this clause was not found in your library – this is a general explanation, NOT from your copy of the standard. Check it in the standard.", xrUnsure: "The AI is not sure what this clause contains – it does not make things up without the text of the standard.", xrNone: "The AI wrote nothing usable – try again.", xrFrom: "From the text: {d}, p. {p}.", xrCut: "{n} sentence(s) left out: they had a number that is not in the clause text.",
      pdfAskNone: "No page found. Try other words, an abbreviation or the Slovak / English term.", pdfAskNoIndex: "Index the PDF text first (the “Index PDF text” button below) – there is nothing to search yet.",
      pdfAskOld: "{n} standards have an old index without page numbers – index them again (button below).", pdfAskStat: "Searched {p} pages in {d} standards", pdfAskAi: "the AI added words and ordered the pages", pdfAskNoAi: "without AI (rules and synonyms)", pdfAskSkip: "{n} standards did not fit into memory – the others are searched." },
  },
  nav: { hub: "notes", rare: true, order: 72, icon: "library", label: "library", view: lazy(() => import("./Library.jsx")) },
  overview: [{ order: 27, view: ProjectStandards }],
  search: (d, q) => (d.standards || []).filter(s => `${s.code} ${s.title} ${s.tags}`.toLowerCase().includes(q.toLowerCase()))
    .map(s => ({ key: "std" + s.id, icon: "📚", title: `${s.code} ${s.title}`.trim(), snippet: [s.edition, s.year].filter(Boolean).join(" · "), route: { view: "library" } })),
};
