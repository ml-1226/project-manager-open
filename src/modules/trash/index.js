// Module "trash": deleted records go to the app's trash for 30 days (Settings → Data → Trash) with an Undo toast
// right after deleting (the same Undo is on Ctrl+Z, see core/undo.js – the key handler is installed here); plus automatic daily backups of the whole data folder (desktop app).
import MANUAL from "./manual.md?raw";
import { api, setTrash } from "../../core/api.js";
import { t } from "../../core/i18n.js";
import { TrashPanel, BackupPanel, restoreBatch, purgeOld, labelOf, noteBackup } from "./Trash.jsx";
import { undoToast, undoLast, undoDepth, lastUndoLabel } from "../../core/undo.js";

let batch = null;
const TEXTY = "input, textarea, select, [contenteditable], .cm-editor, .excalidraw, .monaco-editor";

export default {
  id: "trash",
  pkg: "basic", title: { sk: "Kôš a zálohy", en: "Trash and backups" }, desc: { sk: "Vymazané záznamy 30 dní, Späť, denné zálohy", en: "Deleted records for 30 days, Undo, daily backups" }, core: true,
  manual: [{ order: 95, id: "trash", title: "Kôš a zálohy", md: MANUAL }],
  order: 95,
  collections: ["trash"],
  i18n: {
    sk: { trTitle: "Kôš", trHelp: "Vymazané záznamy (úlohy, poznámky, lístky, projekty…) tu zostávajú {d} dní, potom sa zmažú natrvalo.", trEmpty: "Kôš je prázdny.", trRestore: "Obnoviť", trRestored: "Obnovené: {n}", trDeleted: "Vymazané: {n}", trUndo: "Späť", undoDone: "Vrátené: {n}", undoNone: "Nie je čo vrátiť.", undoFail: "Vrátenie zlyhalo: {e}", undoCmd: "Vrátiť poslednú zmenu (Ctrl+Z)", undoNext: "Ctrl+Z vráti: {n}", kbUndo: "Vrátiť posledné zmazanie / presun (nie v textovom poli)", trEmptyAll: "Vyprázdniť kôš", trEmptyQ: "Natrvalo vymazať všetko v koši ({n})? Toto sa nedá vrátiť.", trForeverQ: "Natrvalo vymazať „{n}“? Toto sa nedá vrátiť.", trDays: "Držať v koši", trMore: "+{n} ďalších", trDaysN: "{n} dní",
      buLast: "Posledná záloha", buNever: "zatiaľ žiadna", buOff: "automatické zálohy sú vypnuté", buErr: "Posledný pokus zlyhal: {e}", buStale: "Záloha je staršia, než by mala – skontroluj, či sa aplikácia spúšťa a či je dosť miesta.", buEvery: "Zálohovať", buEvery_1: "každú hodinu", buEvery_6: "každých 6 hodín", buEvery_12: "každých 12 hodín", buEvery_24: "raz denne", buEvery_72: "každé 3 dni", buEvery_168: "raz týždenne", buAgoNow: "pred chvíľou", buAgoH: "pred {n} h", buAgoD: "pred {n} dňami", buMirNo: "nepripojené (USB / disk nie je dostupný)", buMirEmpty: "zatiaľ nič skopírované", buMirList: "Na druhom mieste (obnoviť odtiaľ)", buDir2: "Druhé miesto", buDir2Help: "Najnovšia záloha sa skopíruje aj sem, keď je miesto dostupné: USB / externý disk alebo priečinok, ktorý synchronizuje OneDrive (program nič nenahráva do cloudu – kopíruje len do priečinka, OneDrive ho zosynchronizuje sám). Zálohy odtiaľto sa dajú aj obnoviť.", buTitle: "Automatické zálohy", buHelp: "Podľa nastavenia (predvolene raz denne – pri spustení a potom každú hodinu sa kontroluje, či je záloha na rade) sa celý priečinok dát skopíruje do jeho podpriečinka _backups (program nič nedrží mimo priečinka dát). Ponechá sa posledných N záloh.", buOn: "Zálohovať automaticky každý deň", buKeep: "Ponechať záloh", buNow: "Zálohovať teraz", buOpen: "Otvoriť priečinok záloh", buRestore: "Obnoviť", buRestoreQ: "Obnoviť dáta zo zálohy {n}? Aktuálny stav sa najprv uloží ako záloha „pred-obnovou“.", buRestored: "Obnovené zo zálohy. Predošlý stav: {p}", buNone: "Zatiaľ žiadne zálohy.", buMade: "Záloha vytvorená", buDelQ: "Vymazať zálohu {n}?", buManual: "Kópia vedľa priečinka dát" },
    en: { trTitle: "Trash", trHelp: "Deleted records (tasks, notes, stickies, projects…) stay here for {d} days, then they are deleted for good.", trEmpty: "The trash is empty.", trRestore: "Restore", trRestored: "Restored: {n}", trDeleted: "Deleted: {n}", trUndo: "Undo", undoDone: "Undone: {n}", undoNone: "Nothing to undo.", undoFail: "Undo failed: {e}", undoCmd: "Undo the last change (Ctrl+Z)", undoNext: "Ctrl+Z undoes: {n}", kbUndo: "Undo the last delete / move (not in a text field)", trEmptyAll: "Empty trash", trEmptyQ: "Permanently delete everything in the trash ({n})? This cannot be undone.", trForeverQ: "Permanently delete “{n}”? This cannot be undone.", trDays: "Keep in trash", trMore: "+{n} more", trDaysN: "{n} days",
      buLast: "Last backup", buNever: "none yet", buOff: "automatic backups are off", buErr: "The last attempt failed: {e}", buStale: "The backup is older than it should be – check that the app is started and that there is enough disk space.", buEvery: "Back up", buEvery_1: "every hour", buEvery_6: "every 6 hours", buEvery_12: "every 12 hours", buEvery_24: "once a day", buEvery_72: "every 3 days", buEvery_168: "once a week", buAgoNow: "just now", buAgoH: "{n} h ago", buAgoD: "{n} days ago", buMirNo: "not connected (USB / drive unavailable)", buMirEmpty: "nothing copied yet", buMirList: "On the second place (restore from there)", buDir2: "Second place", buDir2Help: "The newest backup is also copied here when the place is available: a USB / external drive or a folder that OneDrive syncs (the app uploads nothing to a cloud – it only copies into the folder, OneDrive syncs it by itself). Backups can be restored from there too.", buTitle: "Automatic backups", buHelp: "On the schedule you choose (default once a day – checked at start and then every hour whether a backup is due) the whole data folder is copied into its subfolder _backups (the program keeps nothing outside the data folder). The newest N backups are kept.", buOn: "Back up automatically every day", buKeep: "Keep backups", buNow: "Back up now", buOpen: "Open backup folder", buRestore: "Restore", buRestoreQ: "Restore the data from backup {n}? The current state is first saved as a “before restore” backup.", buRestored: "Restored from the backup. Previous state: {p}", buNone: "No backups yet.", buMade: "Backup created", buDelQ: "Delete backup {n}?", buManual: "Copy next to the data folder" },
  },
  commands: ctx => [{ id: "c-undo", icon: "↶", label: t("undoCmd") + (undoDepth() ? " – " + lastUndoLabel() : ""), keys: "undo späť vrátiť back restore obnoviť", run: async () => {
    const done = await undoLast(ctx);
    if (!done) ctx.toast(t("undoNone")); else if (!done.quiet) ctx.toast("↶ " + t("undoDone", { n: done.label }));
  } }],
  settings: [{ order: 10, view: TrashPanel }, { order: 20, view: BackupPanel }],
  init: ctx => {
    const pm = window.pm;
    // what is about to be deleted → one trash record per burst of deletes (a project + its tasks = one entry)
    setTrash(async (kind, col, arg) => {
      if (col === "trash") return;
      let items = [];
      if (kind === "file") {
        const text = await pm.fileRead(col, arg.id, arg.ext).catch(() => null);
        if (text != null && text !== "") items = [{ col, file: { id: arg.id, ext: arg.ext, text } }];
      } else {
        const d = await pm.getData([col], []);
        const ids = arg.ids && new Set(arg.ids);
        const recs = (d[col] || []).filter(r => (ids ? ids.has(r.id) : r[arg.field] === arg.value));
        if (!recs.length) return;
        // "relink": records only lose their link (e.g. tasks of a deleted project) – restoring sets it back
        items = kind === "relink" ? [{ col, relink: { ids: recs.map(r => r.id), field: arg.field, value: arg.value } }] : recs.map(rec => ({ col, rec }));
      }
      if (!items.length) return;
      if (!batch) {
        batch = { items: [] };
        setTimeout(async () => {
          const b = batch;
          batch = null;
          if (!b.items.some(x => x.rec || x.file)) return;
          const rec = await api.save("trash", { at: Date.now(), label: labelOf(b.items), items: b.items });
          // the same Undo by button and by Ctrl+Z; nothing to do when it was already restored from Settings → Trash
          undoToast(ctx, "🗑 " + t("trDeleted", { n: rec.label }), "↶ " + t("trUndo"), rec.label, async () => {
            const d = await pm.getData(["trash"], []);
            if (!(d.trash || []).some(x => x.id === rec.id)) return false;
            await restoreBatch(rec, ctx);
            return true;
          }, { quiet: true });
        }, 600);
      }
      batch.items.push(...items);
    });
    purgeOld(ctx).catch(() => {});
    // Ctrl+Z: undo the last delete / move. Not while typing (the field undoes its text), not over a dialog, and not when
    // a view handled the key itself (script builder) – that is decided after the event has gone through every listener
    const onKey = e => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || String(e.key).toLowerCase() !== "z" || e.isComposing) return;
      if (e.target?.isContentEditable || e.target?.closest?.(TEXTY) || document.querySelector(".overlay, .modal")) return;
      setTimeout(async () => {
        if (e.defaultPrevented) return;
        try {
          const done = await undoLast(ctx);
          if (!done) ctx.toast(t("undoNone"));
          else if (!done.quiet) ctx.toast("↶ " + t("undoDone", { n: done.label }));
        } catch (err) { ctx.toast("⚠ " + t("undoFail", { e: String(err?.message || err).slice(0, 120) })); }
      }, 0);
    };
    addEventListener("keydown", onKey);
    // automatic backup (desktop app): when one is due at start, then checked every hour while the app runs
    const auto = () => {
      const s = ctx.settings();
      if (!pm.native || s.autoBackup === false) return;
      pm.call("backup_auto", { keep: s.backupKeep || 14, mirror: s.backupDir2 || null, everyHours: s.backupEvery || 24 })
        .then(r => { if (!r?.busy) noteBackup(r); })
        .catch(e => { console.warn("backup", e); noteBackup(null, e); });
    };
    auto();
    const iv = setInterval(auto, 36e5);
    return () => { clearInterval(iv); setTrash(null); removeEventListener("keydown", onKey); };
  },
};
