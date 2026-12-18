// Module "history": versions of records and note texts – before a change is saved, the previous version is kept
// (at most one every 10 minutes per record, 30 per record, 90 days). "🕘 History" restores any of them.
// Also: OneDrive conflict copies of the data files are detected and shown on Today / in Settings.
import MANUAL from "./manual.md?raw";
import { setHistory } from "../../core/api.js";
import { t } from "../../core/i18n.js";
import { HistoryModal, ConflictBanner, PresetCompare } from "./History.jsx";
import { WATCH, MERGE_MS, KEEP_DAYS, KEEP_PER_REC, diffRecord, mergeChanges } from "./changes.js";

const GAP = 10 * 60e3, KEEP = 30, DAYS = 90;
const SKIP = new Set(["history", "changes", "trash", "presets-tmp"]);
let last = null; // "col:id" → time of the newest snapshot

async function lastMap(pm) {
  if (last) return last;
  last = {};
  const d = await pm.getData(["history"], []);
  for (const h of d.history || []) { const k = h.col + ":" + h.rid + (h.ext ? "." + h.ext : ""); last[k] = Math.max(last[k] || 0, h.at || 0); }
  return last;
}

// "what changed" timeline: one entry per record and edit, newest entry per record kept in memory for merging
let newest = null; // "col:id" → { id, col, rid, at, ch }
async function newestMap(pm) {
  if (newest) return newest;
  newest = {};
  const d = await pm.getData(["changes"], []);
  for (const c of d.changes || []) { const k = c.col + ":" + c.rid; if (!newest[k] || c.at > newest[k].at) newest[k] = c; }
  return newest;
}
async function logChanges(pm, col, items) {
  if (!WATCH.includes(col)) return;
  items = items.filter(x => x && x.id);
  if (!items.length) return;
  const nw = await newestMap(pm);
  const d = await pm.getData([col], []);
  const old = new Map((d[col] || []).map(r => [r.id, r]));
  const now = Date.now(), out = [];
  for (const it of items) {
    const o = old.get(it.id);
    if (!o) continue; // new record: its creation time is shown from the record itself
    const ch = diffRecord(o, it);
    if (!ch.length) continue;
    const k = col + ":" + it.id, p = nw[k];
    let e;
    if (p && now - p.at < MERGE_MS) { const m = mergeChanges(p.ch, ch); e = { ...p, at: now, ch: m }; }
    else e = { id: "c" + now.toString(36) + Math.random().toString(36).slice(2, 6), col, rid: it.id, at: now, ch };
    nw[k] = e;
    out.push(e);
  }
  if (out.length) await pm.colUpsert("changes", out.filter(e => e.ch.length));
  // everything merged away (edit reverted) → drop the entry
  const gone = out.filter(e => !e.ch.length).map(e => e.id);
  if (gone.length) await pm.colRemove("changes", gone);
}

export default {
  id: "history",
  manual: [{ order: 96, id: "history", title: "História zmien", md: MANUAL }],
  pkg: "basic", title: { sk: "História zmien", en: "Change history" }, desc: { sk: "Predošlé verzie záznamov a poznámok, konflikty OneDrive", en: "Previous versions of records and notes, OneDrive conflicts" }, core: true,
  order: 96,
  i18n: {
    sk: { chToday: "Dnes", chYesterday: "Včera", chEdited: "upravené", chCreated: "Vytvorené", chNone: "Zatiaľ sa nič nezmenilo.", chVersions: "Predošlé verzie (dajú sa vrátiť)",
      chf_name: "Názov", chf_title: "Názov", chf_status: "Stav", chf_priority: "Priorita", chf_due: "Termín", chf_notes: "Poznámky", chf_description: "Popis", chf_projectId: "Projekt", chf_after: "Nadväzuje na", chf_repeat: "Opakovať", chf_est: "Odhad (h)", chf_remindAt: "Pripomienka", chf_myDay: "Môj deň", chf_phase: "Fáza", chf_client: "Klient", chf_grid: "TSO / DSO", chf_framework: "Grid code", chf_folderPath: "Priečinok", chf_color: "Farba", chf_milestones: "Míľniky",
      hiTitle: "História zmien", hiBtn: "História zmien (predošlé verzie)", hiNone: "Zatiaľ žiadne predošlé verzie – ukladajú sa najviac raz za 10 minút pri zmene.", hiRestore: "Obnoviť túto verziu", hiRestoreQ: "Vrátiť záznam do verzie z {d}? Aktuálny stav sa uloží do histórie.", hiRestored: "Verzia obnovená", hiNow: "teraz", hiChanged: "zmenené", hiText: "text poznámky",
      cfTitle: "Konflikt synchronizácie OneDrive", cfHelp: "V priečinku dát sú kópie súborov, ktoré OneDrive vytvoril pri súčasnej úprave na dvoch počítačoch. Aplikácia používa pôvodné súbory – skontroluj kópie a nepotrebné vymaž.", cfOpen: "Otvoriť priečinok dát", cfHide: "Skryť",
      cmpTitle: "Porovnať výpočty", cmpWith: "Porovnať s…", cmpSame: "rovnaké", cmpOnlyDiff: "Len rozdiely", cmpParam: "Parameter" },
    en: { chToday: "Today", chYesterday: "Yesterday", chEdited: "edited", chCreated: "Created", chNone: "Nothing has changed yet.", chVersions: "Previous versions (can be restored)",
      chf_name: "Name", chf_title: "Title", chf_status: "Status", chf_priority: "Priority", chf_due: "Due date", chf_notes: "Notes", chf_description: "Description", chf_projectId: "Project", chf_after: "Follows", chf_repeat: "Repeat", chf_est: "Estimate (h)", chf_remindAt: "Reminder", chf_myDay: "My day", chf_phase: "Phase", chf_client: "Client", chf_grid: "TSO / DSO", chf_framework: "Grid code", chf_folderPath: "Folder", chf_color: "Colour", chf_milestones: "Milestones",
      hiTitle: "Change history", hiBtn: "Change history (previous versions)", hiNone: "No previous versions yet – they are kept at most every 10 minutes on a change.", hiRestore: "Restore this version", hiRestoreQ: "Restore the record to the version from {d}? The current state is saved to the history.", hiRestored: "Version restored", hiNow: "now", hiChanged: "changed", hiText: "note text",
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
      if (kind === "rec") await logChanges(pm, col, arg.items).catch(e => console.warn("changes", e));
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
      // timeline: a year, at most KEEP_PER_REC entries per record
      const c = await pm.getData(["changes"], []);
      const cb = {};
      for (const e of c.changes || []) (cb[e.col + ":" + e.rid] ||= []).push(e);
      const cl = Date.now() - KEEP_DAYS * 864e5;
      const cdrop = Object.values(cb).flatMap(l => l.sort((a, b) => b.at - a.at).filter((e, i) => i >= KEEP_PER_REC || e.at < cl)).map(e => e.id);
      if (cdrop.length) await pm.colRemove("changes", cdrop);
    }, 20000);
    return () => setHistory(null);
  },
};
