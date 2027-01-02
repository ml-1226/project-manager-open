// Bulk edit of tasks: the selection (shared by every board on the page) and the pure helpers for the bar (tests/bulk.test.js).
import { isoDay } from "../../core/util.js";
import { addTags, removeTag, tagsOf } from "../../core/tags.js";

// ---- selection -------------------------------------------------------------------------------------------------------
let ids = new Set(), order = [], anchor = "";
const subs = new Set();
const emit = () => subs.forEach(f => f());
export const getSel = () => ids;
export const getOrder = () => order;
export const subSel = f => (subs.add(f), () => subs.delete(f));
export const setSel = (s, a) => { ids = s; if (a !== undefined) anchor = a; emit(); };
export const clearSel = () => { if (ids.size) setSel(new Set(), ""); };

/** the ids of the cards shown now, in reading order; a selected task that is no longer shown (filter, moved away) drops out */
export function setOrder(list) {
  order = list;
  if (ids.size) {
    const shown = new Set(list);
    const keep = [...ids].filter(id => shown.has(id));
    if (keep.length !== ids.size) setSel(new Set(keep));
  }
}
export const toggleSel = id => { const n = new Set(ids); n.has(id) ? n.delete(id) : n.add(id); setSel(n, id); };
/** Shift+click: everything between the last clicked card and this one (in the order of the board) */
export function rangeSel(id) {
  const a = order.indexOf(anchor), b = order.indexOf(id);
  if (a < 0 || b < 0) return toggleSel(id);
  const n = new Set(ids);
  for (const x of order.slice(Math.min(a, b), Math.max(a, b) + 1)) n.add(x);
  setSel(n, id);
}
/** a column: everything selected → deselect it, otherwise select all of it */
export function toggleMany(list) {
  const n = new Set(ids), all = list.length > 0 && list.every(x => n.has(x));
  for (const x of list) all ? n.delete(x) : n.add(x);
  setSel(n, list[0] || "");
}

// ---- due dates -------------------------------------------------------------------------------------------------------
export const addDays = (iso, n) => {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() + n);
  return isoDay(d.getTime());
};
/** next Monday after `today` (a Monday gives the Monday a week later) */
export const nextMonday = today => addDays(today, ((8 - new Date(today + "T12:00:00").getDay()) % 7) || 7);
export const DUE_KINDS = ["today", "tomorrow", "monday", "+1d", "+1w", "+1m", "clear"];
/**
 * the new due date of one task. today / tomorrow / monday are the same for everyone; "+1d / +1w / +1m" postpone
 * from the later of the task's own date and today (an overdue task moves from today, not from last month); a task
 * without a date moves from today too. "clear" removes the date.
 */
export function dueFor(kind, cur, today) {
  if (kind === "today") return today;
  if (kind === "tomorrow") return addDays(today, 1);
  if (kind === "monday") return nextMonday(today);
  if (kind === "clear") return "";
  const base = cur && cur > today ? cur : today;
  if (kind === "+1d") return addDays(base, 1);
  if (kind === "+1w") return addDays(base, 7);
  if (kind === "+1m") {
    const d = new Date(base + "T12:00:00"), day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + 1);
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    return isoDay(d.getTime());
  }
  return cur || "";
}

// ---- patches ---------------------------------------------------------------------------------------------------------
/** tags that at least one of the tasks has, most common first */
export function tagsIn(list) {
  const m = new Map();
  for (const x of list) for (const g of tagsOf(x.tags)) { const k = g.toLowerCase(); const e = m.get(k); if (e) e.n++; else m.set(k, { tag: g, n: 1 }); }
  return [...m.values()].sort((a, b) => b.n - a.n || a.tag.localeCompare(b.tag)).map(x => x.tag);
}
export const tagPatch = (mode, tag) => x => ({ tags: mode === "add" ? addTags(x.tags, tag) : removeTag(x.tags, tag) });

/**
 * From the selected tasks and a function task → patch, work out what to write.
 * `special` go through saveTask one by one (a repeating task that gets done makes the next one; a task that others follow
 * moves them), `rest` are written in one go. Tasks the patch would not change are left out (`skipped`).
 */
export function planBulk(list, all, patchOf) {
  const followed = new Set(all.filter(y => y.after).map(y => y.after));
  const special = [], rest = [];
  let skipped = 0;
  for (const x of list) {
    const p = patchOf(x);
    if (!Object.keys(p).some(k => (p[k] ?? "") !== (x[k] ?? ""))) { skipped++; continue; }
    const needsSave = (p.status === "done" && x.status !== "done" && x.repeat) || (p.due !== undefined && (p.due || "") !== (x.due || "") && followed.has(x.id));
    needsSave ? special.push({ ...x, ...p }) : rest.push({ id: x.id, ...p });
  }
  return { special, rest, skipped };
}
