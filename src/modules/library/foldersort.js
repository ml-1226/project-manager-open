// Filing standards into library folders: rules first (designation → folder, flags.js), the local AI for the rest, and the AI may propose a NEW folder.
// Pure planning functions (tested in tests/folders.test.js); the UI (Library.jsx → FolderSort) shows the plan and only a click on "Apply" changes data.
import { suggestFlags } from "./flags.js";
import { folderKey, shortOf } from "../ai/folders.js";

export const PALETTE = ["#0ea5e9", "#16a34a", "#ea580c", "#9333ea", "#e11d48", "#0d9488", "#ca8a04", "#64748b"];

/** standards that have no folder yet */
export const unfiled = list => list.filter(s => !(s.flags || []).length);

/** rule proposal: ids of existing folders from the designation (suggestFlags knows the built-in ones; a deleted folder is skipped) */
export const ruleFolders = (s, flags) => suggestFlags(s).filter(id => flags.some(f => f.id === id));

/** what the model sees about a folder: its name + a few designations already in it (helps it to learn what the folder means) */
export function folderOptions(flags, list, extra = []) {
  const opts = flags.map(f => ({ id: f.id, name: f.name, short: f.short, hint: list.filter(s => (s.flags || []).includes(f.id) && s.code).slice(0, 3).map(s => s.code).join(", ") }));
  return [...opts, ...extra.map(e => ({ id: e.id, name: e.name, short: e.short, hint: e.codes.slice(0, 3).join(", ") }))];
}

/** registry of folders proposed during one run (the same name from several standards = ONE new folder; existing folders win) */
export function newFolderBook(flags) {
  const items = new Map(); // key → { id, name, short, color, codes }
  const taken = new Set(flags.flatMap(f => [folderKey(f.name), f.short ? folderKey(f.short) : ""]).filter(Boolean));
  return {
    items,
    /** → the pending folder for `name`, or null when it duplicates an existing folder (the caller then uses that one) */
    add(name, code = "") {
      const k = folderKey(name);
      if (!k || taken.has(k)) return null;
      let e = items.get(k);
      if (!e) { e = { id: "new:" + k, name, short: shortOf(name), color: PALETTE[(flags.length + items.size) % PALETTE.length], codes: [] }; items.set(k, e); }
      if (code && !e.codes.includes(code)) e.codes.push(code);
      return e;
    },
    list: () => [...items.values()],
  };
}

/** one row of the plan: { std, target: folderId | "new:<key>" | "", src: "rules" | "ai", conf: "high" | "medium" | "low" } or null */
export function planRow(std, rules, ai) {
  if (rules.length) return { std, target: rules[0], extra: rules.slice(1), src: "rules", conf: "high" };
  if (!ai) return null;
  const conf = ai.certainty === "low" ? "low" : "medium";        // the model alone is never "high" (it says "high" far too often)
  if (ai.id) return { std, target: ai.id, extra: [], src: "ai", conf };
  if (ai.name) return { std, target: "new:" + folderKey(ai.name), extra: [], src: "ai", conf, fresh: true };
  return null;
}

/** apply a confirmed plan → { flags (the full folder list incl. the created ones), updates: [standard], created: n }
 *  rows: [{ std, target, extra? }] that the user left on; pending: [{ id: "new:key", name, short, color }] (only used ones are created) */
export function applyPlan(rows, pending, flags, now = Date.now()) {
  const used = new Set(rows.map(r => r.target).filter(x => String(x).startsWith("new:")));
  const made = new Map();
  pending.filter(p => used.has(p.id)).forEach((p, i) => made.set(p.id, { id: "f" + now.toString(36) + i, name: p.name.trim(), short: (p.short || shortOf(p.name)).trim().slice(0, 5), color: p.color }));
  const updates = rows.filter(r => r.target).map(r => {
    const id = made.get(r.target)?.id || r.target;
    return { ...r.std, flags: [...new Set([...(r.std.flags || []), id, ...(r.extra || [])])] };
  }).filter(s => s.flags.every(id => flags.some(f => f.id === id) || [...made.values()].some(m => m.id === id)));
  return { flags: [...flags, ...made.values()], updates, created: made.size };
}
