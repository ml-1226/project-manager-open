// Module "updater": updates from GitHub Releases (pill in the sidebar footer, settings section)
import MANUAL from "./manual.md?raw";
import { UpdatePill, UpdateSettings, openUpdate, checkNow } from "./Updater.jsx";
import { t } from "../../core/i18n.js";

export default {
  id: "updater",
  // Settings → Modules
  pkg: "basic", title: { sk: "Aktualizácie", en: "Updates" }, desc: { sk: "Nové verzie z GitHubu", en: "New versions from GitHub" },
  manual: [{ order: 90, id: "updater", title: "Aktualizácie", md: MANUAL }],
  order: 99,
  sideFoot: [{ order: 5, view: UpdatePill }],
  settings: [{ order: 95, view: UpdateSettings }],
  commands: a => [{ id: "upd", icon: "⬆", label: t("updCmd"), keys: "update aktualizácia aktualizovať verzia version", run: async () => { const d = a.data(); await checkNow({ ...d.settings, __version: d.version }, true); openUpdate(); } }],
  i18n: {
    sk: { updAvail: "Nová verzia {v} – klikni pre aktualizáciu", updShort: "Aktualizácia {v}", updTitle: "Nová verzia {v}", updCurrent: "Teraz máš {v}", updNoNotes: "Bez poznámok k verzii.",
      updZip: "celý balík", updNoAsset: "Release nemá .exe / .zip (Windows) ani .AppImage (Linux) – aktualizuj ručne z GitHubu.", updSkip: "Preskočiť túto verziu", updLater: "Neskôr", updNow: "Aktualizovať a reštartovať",
      updDownloading: "Sťahujem…", updInstalling: "Inštalujem…", updSettings: "Aktualizácie (GitHub)",
      updHelp: "Appka si raz za čas pozrie najnovší Release v tvojom GitHub repozitári. Keď je novšia verzia, vľavo dole sa ukáže nenápadné tlačidlo – aktualizuje sa až po tvojom potvrdení (stiahne .exe / .zip, na Linuxe .AppImage, overí SHA-256 ak je priložený, vymení súbory a reštartuje sa). Nič iné sa neodosiela.",
      updRepo: "Repozitár (vlastník/názov)", updToken: "Token (len pre súkromný repozitár)", updTokenSaved: "Token je uložený v Správcovi poverení Windows / Secret Service na Linuxe (nie v OneDrive)", updTokenDel: "Vymazať token", updTokenPh: "fine-grained token s právom Contents: read", updAuto: "Kontrolovať automaticky (pri štarte a každých 6 h)",
      updPre: "Aj testovacie verzie (pre-release)", updCheck: "Skontrolovať teraz", updLatest: "Máš najnovšiu", updNowTo: "Aktualizovať na {v}", updCmd: "Aktualizovať aplikáciu" },
    en: { updAvail: "New version {v} – click to update", updShort: "Update {v}", updTitle: "New version {v}", updCurrent: "You have {v}", updNoNotes: "No release notes.",
      updZip: "full package", updNoAsset: "The release has no .exe / .zip (Windows) or .AppImage (Linux) – update manually from GitHub.", updSkip: "Skip this version", updLater: "Later", updNow: "Update and restart",
      updDownloading: "Downloading…", updInstalling: "Installing…", updSettings: "Updates (GitHub)",
      updHelp: "The app checks the latest Release of your GitHub repository now and then. When there is a newer version, a small button appears bottom left – it updates only after you confirm (downloads the .exe / .zip, the .AppImage on Linux, verifies SHA-256 if attached, swaps the files and restarts). Nothing else is sent.",
      updRepo: "Repository (owner/name)", updToken: "Token (private repository only)", updTokenSaved: "The token is stored in the Windows Credential Manager / Linux Secret Service (not in OneDrive)", updTokenDel: "Delete the token", updTokenPh: "fine-grained token with Contents: read", updAuto: "Check automatically (at start and every 6 h)",
      updPre: "Include test versions (pre-release)", updCheck: "Check now", updLatest: "You have the latest", updNowTo: "Update to {v}", updCmd: "Update the app" },
  },
};
