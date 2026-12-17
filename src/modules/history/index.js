// Module "history": versions of records and note texts – before a change is saved, the previous version is kept
// (at most one every 10 minutes per record, 30 per record, 90 days). "🕘 History" restores any of them.
// Also: OneDrive conflict copies of the data files are detected and shown on Today / in Settings.
import MANUAL from "./manual.md?raw";
import { setHistory } from "../../core/api.js";
import { t } from "../../core/i18n.js";
import { HistoryModal, ConflictBanner, PresetCompare } from "./History.jsx";

const GAP = 10 * 60e3, KEEP = 30, DAYS = 90;
const SKIP = new Set(["history", "trash", "presets-tmp"]);
let last = null; // "col:id" → time of the newest snapshot

async function lastMap(pm) {
  if (last) return last;
  last = {};
  const d = await pm.getData(["history"], []);
  for (const h of d.history || []) { const k = h.col + ":" + h.rid + (h.ext ? "." + h.ext : ""); last[k] = Math.max(last[k] || 0, h.at || 0); }
  return last;
}

export default {
  id: "history",
  manual: [{ order: 96, id: "history", title: "História zmien", md: MANUAL }],
  pkg: "basic", title: { sk: "História zmien", en: "Change history" }, desc: { sk: "Predošlé verzie záznamov a poznámok, konflikty OneDrive", en: "Previous versions of records and notes, OneDrive conflicts" }, core: true,
  order: 96,
  i18n: {
    sk: { hiTitle: "História zmien", hiBtn: "História zmien (predošlé verzie)", hiNone: "Zatiaľ žiadne predošlé verzie – ukladajú sa najviac raz za 10 minút pri zmene.", hiRestore: "Obnoviť túto verziu", hiRestoreQ: "Vrátiť záznam do verzie z {d}? Aktuálny stav sa uloží do histórie.", hiRestored: "Verzia obnovená", hiNow: "teraz", hiChanged: "zmenené", hiText: "text poznámky",
      cfTitle: "Konflikt synchronizácie OneDrive", cfHelp: "V priečinku dát sú kópie súborov, ktoré OneDrive vytvoril pri súčasnej úprave na dvoch počítačoch. Aplikácia používa pôvodné súbory – skontroluj kópie a nepotrebné vymaž.", cfOpen: "Otvoriť priečinok dát", cfHide: "Skryť",
      cmpTitle: "Porovnať výpočty", cmpWith: "Porovnať s…", cmpSame: "rovnaké", cmpOnlyDiff: "Len rozdiely", cmpParam: "Parameter" },
    en: { hiTitle: "Change history", hiBtn: "Change history (previous versions)", hiNone: "No previous versions yet – they are kept at most every 10 minutes on a change.", hiRestore: "Restore this version", hiRestoreQ: "Restore the record to the version from {d}? The current state is saved to the history.", hiRestored: "Version restored", hiNow: "now", hiChanged: "changed", hiText: "note text",
      cfTitle: "OneDrive sync conflict", cfHelp: "The data folder contains copies OneDrive made when the same file was changed on two computers. The app uses the original files – check the copies and delete the ones you do not need.", cfOpen: "Open the data folder", cfHide: "Hide",
      cmpTitle: "Compare calculations", cmpWith: "Compare with…", cmpSame: "same", cmpOnlyDiff: "Differences only", cmpParam: "Parameter" },
  },
  overlays: { history: HistoryModal, presetCompare: PresetCompare },
  today: [{ order: 1, view: ConflictBanner }],
  actions: ctx => ({ history: (col, id, ext) => ctx.open("history", { col, id, ext }) }),
  init: ctx => {
    const pm = window.pm;
    // before a record / note text is overwritten: keep the old version (throttled per record)
    setHistory(async (kind, col, arg) => {
      if (SKIP.has(col)) return;
      const m = await lastMap(pm);
      const now = Date.now();
      if (kind === "file") {
        const k = `${col}:${arg.id}.${arg.ext}`;
        if (now - (m[k] || 0) < GAP) return;
        const old = await pm.fileRead(col, arg.id, arg.ext).catch(() => null);
        if (old == null || old === arg.text) return;
        m[k] = now;
        await pm.colSave("history", { col, rid: arg.id, ext: arg.ext, at: now, text: old });
        return;
      }
      const items = arg.items.filter(x => x && x.id);
      if (!items.length) return;
      const ids = items.filter(x => now - (m[col + ":" + x.id] || 0) >= GAP).map(x => x.id);
      if (!ids.length) return;
      const d = await pm.getData([col], []);
      const snaps = (d[col] || []).filter(r => ids.includes(r.id)).filter(r => { const n = items.find(x => x.id === r.id); return Object.keys(n).some(k => k !== "updated" && JSON.stringify(n[k]) !== JSON.stringify(r[k])); });
      for (const r of snaps) m[col + ":" + r.id] = now;
      if (snaps.length) await pm.colUpsert("history", snaps.map(r => ({ col, rid: r.id, at: now, rec: r })));
    });
    // housekeeping once per start: max KEEP versions per record, nothing older than DAYS
    setTimeout(async () => {
      const d = await pm.getData(["history"], []);
      const by = {};
      for (const h of d.history || []) (by[h.col + ":" + h.rid + (h.ext || "")] ||= []).push(h);
      const lim = Date.now() - DAYS * 864e5;
      const drop = Object.values(by).flatMap(l => l.sort((a, b) => b.at - a.at).filter((h, i) => i >= KEEP || h.at < lim)).map(h => h.id);
      if (drop.length) await pm.colRemove("history", drop);
    }, 20000);
    return () => setHistory(null);
  },
};
