// Module "files": the app's own file manager (folders open here instead of Windows Explorer).
// Places (projects, data folder, favourites, known folders, drives), list / grid, preview, copy / move / rename,
// delete to the Recycle Bin with Undo. Native part: src-tauri/src/fsx.rs.
import MANUAL from "./manual.md?raw";
import { lazy } from "react";
import { t } from "../../core/i18n.js";
import { FilesSettings } from "./Settings.jsx";
import { PickerHost, requestPick } from "./Picker.jsx";

const FilesPage = lazy(() => import("./Files.jsx"));
const ProjectFiles = lazy(() => import("./Files.jsx").then(m => ({ default: m.ProjectFiles })));

const parentOf = p => String(p).replace(/[\\/]+$/, "").replace(/[\\/][^\\/]*$/, "") || p;

export default {
  id: "files",
  hotkeys: [
    { keys: "↑ / ↓", label: "kbFmMove", group: "kbgFiles" }, { keys: "Enter", label: "kbFmOpen", group: "kbgFiles" },
    { keys: "Backspace / Alt+↑", label: "kbFmUp", group: "kbgFiles" }, { keys: "Alt+← / Alt+→", label: "kbFmHist", group: "kbgFiles" },
    { keys: "F2", label: "kbFmRename", group: "kbgFiles" }, { keys: "Delete", label: "kbFmDel", group: "kbgFiles" }, { keys: "F5", label: "kbFmReload", group: "kbgFiles" },
    { keys: "Ctrl+A", label: "kbFmAll", group: "kbgFiles" }, { keys: "Ctrl+C / X / V", label: "kbFmCopy", group: "kbgFiles" },
  ],
  // Settings → Modules
  pkg: "basic", title: { sk: "Súbory", en: "Files" }, desc: { sk: "Vlastný správca súborov a okná výberu", en: "Own file manager and file dialogs" },
  order: 47,
  manual: [{ order: 18, id: "files", title: "Súbory", md: MANUAL }],
  nav: { hub: "notes", order: 70, icon: "files", label: "files", view: FilesPage, full: true },
  projectTab: { order: 45, label: () => t("files"), view: ProjectFiles, full: true },
  settings: [{ order: 45, view: FilesSettings }],
  floating: [{ order: 90, view: PickerHost }],
  // every "open folder" / "show in folder" of the app goes to this file manager (Settings → Files can switch
  // back to Windows Explorer). Files still open in their Windows program.
  init: ctx => {
    const pm = window.pm;
    if (!pm || pm.label && pm.label !== "main") return null;
    const inApp = () => (ctx.settings().fileOpenIn || "app") === "app";
    const origOpen = pm.openPath, origCall = pm.call;
    pm.openNative = origOpen; // the file manager's own "Show in Explorer" bypasses the redirect
    const isDir = async p => {
      try { return !!(await origCall("file_stats", { paths: [p] }))?.[0]?.dir; } catch { return false; }
    };
    pm.openPath = async p => {
      if (p && inApp() && (await isDir(p))) return ctx.go({ view: "files", path: p, at: Date.now() });
      return origOpen(p);
    };
    // every "choose a folder / file" and "save as" of the app uses the app's own dialog (Picker.jsx)
    const origPickFolder = pm.pickFolder, origPickFile = pm.pickFile;
    pm.pickFolder = async def => (inApp() ? (await requestPick({ mode: "folder", def })) || "" : origPickFolder(def));
    pm.pickFile = async def => (inApp() ? (await requestPick({ mode: "file", def })) || "" : origPickFile(def));
    const saveAs = async (args, name, ext, cmd) => {
      const path = await requestPick({ mode: "save", name: name ? `${name}.${ext}` : "", exts: [ext] });
      return path ? origCall(cmd, { ...args, path }) : "";
    };
    pm.call = async (cmd, args) => {
      if (cmd === "reveal_path" && args?.p && !args.native && inApp()) {
        return isDir(args.p).then(d => ctx.go(d ? { view: "files", path: args.p, at: Date.now() } : { view: "files", path: parentOf(args.p), select: args.p, at: Date.now() }));
      }
      if (inApp() && !args?.path) {
        if (cmd === "pick_files") return (await requestPick({ mode: "files", def: args?.def })) || [];
        if (cmd === "open_text") {
          const p = await requestPick({ mode: "file", exts: args?.exts || [] });
          if (!p) return null;
          const r = await origCall("fs_read_text", { path: p, max: 20 * 1024 * 1024 });
          return { path: p, name: p.split(/[\\/]/).pop(), text: r.text };
        }
        if (cmd === "save_text" || cmd === "save_b64") return saveAs(args, args.name, args.ext, cmd);
        if (cmd === "xlsx_save") return saveAs(args, args.name, "xlsx", cmd);
        if (cmd === "export_inputs") return saveAs(args, args.fileName, "xlsx", cmd);
      }
      return origCall(cmd, args);
    };
    return () => { pm.openPath = origOpen; pm.call = origCall; pm.pickFolder = origPickFolder; pm.pickFile = origPickFile; delete pm.openNative; };
  },
  i18n: {
    sk: {
      files: "Súbory", fmPlaces: "Miesta", fmProjects: "Projekty", fmFavs: "Obľúbené", fmData: "Dáta appky", fmDrives: "Disky",
      fm_home: "Domov", fm_desktop: "Plocha", fm_documents: "Dokumenty", fm_downloads: "Stiahnuté",
      fmBack: "Späť (Alt+←)", fmFwd: "Dopredu (Alt+→)", fmUp: "O úroveň vyššie (Backspace)", fmReload: "Obnoviť (F5)", fmPathPh: "Cesta k priečinku – Enter",
      fmFilter: "Filtrovať…", fmSearchSub: "Hľadať aj v podpriečinkoch", fmName: "Názov", fmSize: "Veľkosť", fmModified: "Zmenené", fmType: "Typ", fmFolder: "Priečinok",
      fmEmpty: "Priečinok je prázdny.", fmNoMatch: "Nič nezodpovedá filtru.", fmNotFound: "Priečinok sa nenašiel alebo k nemu nie je prístup.", fmPick: "Vyber priečinok vľavo.",
      fmItems: "{n} položiek", fmSel: "vybraté: {n}", fmTrunc: "Zobrazených prvých 20 000 položiek.",
      fmOpen: "Otvoriť", fmOpenWin: "Otvoriť v programe Windows", fmExplorer: "Ukázať v Prieskumníku", fmNewFolder: "Nový priečinok", fmNewFolderName: "Nový priečinok",
      fmRename: "Premenovať", fmCopy: "Kopírovať", fmCut: "Vystrihnúť", fmPaste: "Vložiť", fmPasteN: "Vložiť ({n})", fmTrash: "Do Koša", fmCopyPath: "Kopírovať cestu",
      fmFavHint: "⋯ / pravý klik na priečinok", fmFav: "Pridať do Obľúbených", fmUnfav: "Odobrať z Obľúbených", fmHidden: "Zobraziť skryté súbory", fmPreview: "Náhľad", fmPreviewEmpty: "Vyber súbor",
      fmTrashQ: "Presunúť do Koša: {n}?", fmTrashHint: "Z Koša ich obnovíš aj neskôr (alebo hneď cez Späť).", fmTrashed: "V Koši: {n}", fmRestored: "Obnovené: {n}",
      fmCopied: "Skopírované: {n}", fmMoved: "Presunuté: {n}", fmRenamed: "Premenované", fmErrN: "Nepodarilo sa: {n}", fmExists: "Taký názov už existuje", fmBadName: "Neplatný názov",
      fmUndo: "Späť", fmClipCopy: "Kopírované: {n} – Ctrl+V vloží", fmClipCut: "Vystrihnuté: {n} – Ctrl+V presunie", fmNoPreview: "Náhľad pre tento typ nie je – otvor ho dvojklikom.",
      fmBinary: "Binárny súbor – bez náhľadu.", fmPrevTrunc: "… (zobrazený je iba začiatok súboru)", fmPathCopied: "Cesta skopírovaná", fmNoProjectFolder: "Projekt nemá nastavený priečinok.",
      fmSetFolder: "Nastaviť priečinok projektu", fmOpenIn: "Priečinky a výber súborov", fmOpenIn_app: "v appke (Súbory)", fmOpenIn_explorer: "cez Windows",
      fmSettingsHelp: "Tlačidlá 📂 v celej appke otvoria priečinok tu v Súboroch a každý výber súboru / priečinka aj „Uložiť ako“ (exporty) používa okno appky namiesto dialógu Windows. Súbory sa vždy otvárajú v ich programe vo Windows.",
      fmSearching: "Hľadám…", fmResults: "Výsledky v podpriečinkoch: {n}",
      fpTitle_folder: "Vybrať priečinok", fpTitle_file: "Vybrať súbor", fpTitle_files: "Vybrať súbory", fpTitle_save: "Uložiť ako", fpName: "Názov súboru", fpNone: "nič nevybraté",
      fpExists: "Súbor už existuje", fpOverwrite: "Prepísať", fpSave: "Uložiť", fpWill: "Vyberie sa:", fpPickNamed: "Vybrať „{n}“", fpChoose: "Vybrať",
    },
    en: {
      files: "Files", fmPlaces: "Places", fmProjects: "Projects", fmFavs: "Favourites", fmData: "App data", fmDrives: "Drives",
      fm_home: "Home", fm_desktop: "Desktop", fm_documents: "Documents", fm_downloads: "Downloads",
      fmBack: "Back (Alt+←)", fmFwd: "Forward (Alt+→)", fmUp: "Up one level (Backspace)", fmReload: "Reload (F5)", fmPathPh: "Folder path – Enter",
      fmFilter: "Filter…", fmSearchSub: "Search subfolders too", fmName: "Name", fmSize: "Size", fmModified: "Modified", fmType: "Type", fmFolder: "Folder",
      fmEmpty: "The folder is empty.", fmNoMatch: "Nothing matches the filter.", fmNotFound: "The folder was not found or cannot be read.", fmPick: "Pick a folder on the left.",
      fmItems: "{n} items", fmSel: "selected: {n}", fmTrunc: "Only the first 20,000 items are shown.",
      fmOpen: "Open", fmOpenWin: "Open in its Windows program", fmExplorer: "Show in Explorer", fmNewFolder: "New folder", fmNewFolderName: "New folder",
      fmRename: "Rename", fmCopy: "Copy", fmCut: "Cut", fmPaste: "Paste", fmPasteN: "Paste ({n})", fmTrash: "Move to Recycle Bin", fmCopyPath: "Copy path",
      fmFavHint: "⋯ / right-click a folder", fmFav: "Add to Favourites", fmUnfav: "Remove from Favourites", fmHidden: "Show hidden files", fmPreview: "Preview", fmPreviewEmpty: "Select a file",
      fmTrashQ: "Move to the Recycle Bin: {n}?", fmTrashHint: "You can restore them from the Recycle Bin later (or right away with Undo).", fmTrashed: "In the Recycle Bin: {n}", fmRestored: "Restored: {n}",
      fmCopied: "Copied: {n}", fmMoved: "Moved: {n}", fmRenamed: "Renamed", fmErrN: "Failed: {n}", fmExists: "That name already exists", fmBadName: "Invalid name",
      fmUndo: "Undo", fmClipCopy: "Copied: {n} – Ctrl+V pastes", fmClipCut: "Cut: {n} – Ctrl+V moves", fmNoPreview: "No preview for this type – double-click to open it.",
      fmBinary: "Binary file – no preview.", fmPrevTrunc: "… (only the beginning of the file is shown)", fmPathCopied: "Path copied", fmNoProjectFolder: "The project has no folder set.",
      fmSetFolder: "Set the project folder", fmOpenIn: "Folders and file dialogs", fmOpenIn_app: "in the app (Files)", fmOpenIn_explorer: "via Windows",
      fmSettingsHelp: "The 📂 buttons everywhere open the folder here in Files, and every file / folder choice and \"Save as\" (exports) uses the app's own dialog instead of the Windows one. Files always open in their Windows program.",
      fmSearching: "Searching…", fmResults: "Results in subfolders: {n}",
      fpTitle_folder: "Choose a folder", fpTitle_file: "Choose a file", fpTitle_files: "Choose files", fpTitle_save: "Save as", fpName: "File name", fpNone: "nothing selected",
      fpExists: "The file already exists", fpOverwrite: "Overwrite", fpSave: "Save", fpWill: "Will choose:", fpPickNamed: "Choose “{n}”", fpChoose: "Choose",
    },
  },
};
