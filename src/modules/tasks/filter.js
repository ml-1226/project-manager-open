// Task filter (search, priority, due date, flags) – pure functions, shared by the Tasks page and the project tab.
import { isoDay, DAY } from "../../core/util.js";

export const EMPTY = { q: "", prios: [], due: "", mail: false, myDay: false, hideDone: false };
export const DUES = ["late", "today", "week", "none"];

/** "PPC, FRT" → "#PPC #FRT" (searchable as #frt) */
const tagList = s => String(s || "").split(/[,;#]/).map(x => x.trim()).filter(Boolean).map(x => "#" + x).join(" ");
const norm = s => String(s || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export const isActive = f => !!f && (!!(f.q || "").trim() || (f.prios || []).length > 0 || !!f.due || !!f.mail || !!f.myDay || !!f.hideDone);

/** how many conditions are set (badge on the filter button) */
export const activeCount = f => (f ? ((f.q || "").trim() ? 1 : 0) + ((f.prios || []).length ? 1 : 0) + (f.due ? 1 : 0) + (f.mail ? 1 : 0) + (f.myDay ? 1 : 0) + (f.hideDone ? 1 : 0) : 0);

/** all words of q must be found in title / notes / mail subject / project name (diacritics and case ignored) */
export function applyFilter(tasks, f, { today = isoDay(Date.now()), projects = [] } = {}) {
  if (!isActive(f)) return tasks;
  const words = norm(f.q).split(/\s+/).filter(Boolean);
  const pname = id => projects.find(p => p.id === id)?.name || "";
  const week = isoDay(new Date(today + "T12:00:00").getTime() + 7 * DAY);
  return tasks.filter(x => {
    if (f.hideDone && x.status === "done") return false;
    if ((f.prios || []).length && !f.prios.includes(x.priority ?? 1)) return false;
    if (f.mail && !x.mail) return false;
    if (f.myDay && x.myDay !== today) return false;
    if (f.due) {
      const open = x.status !== "done";
      if (f.due === "none" && x.due) return false;
      if (f.due === "late" && !(open && x.due && x.due < today)) return false;
      if (f.due === "today" && x.due !== today) return false;
      if (f.due === "week" && !(x.due && x.due >= today && x.due <= week)) return false;
    }
    if (words.length) {
      const hay = norm(`${x.title} ${x.notes || ""} ${x.mail?.subject || ""} ${pname(x.projectId)} ${tagList(x.tags)}`);
      if (!words.every(w => hay.includes(w))) return false;
    }
    return true;
  });
}

/** hours logged on a task (time collection records with taskId) */
const hoursByTask = new WeakMap(); // time array → Map(taskId → hours); the array is replaced when the data changes
export function loggedHours(time, taskId) {
  if (!time || !taskId) return 0;
  let m = hoursByTask.get(time);
  if (!m) {
    m = new Map();
    for (const r of time) if (r.taskId) m.set(r.taskId, (m.get(r.taskId) || 0) + (Number(r.hours) || 0));
    hoursByTask.set(time, m);
  }
  return Math.round((m.get(taskId) || 0) * 100) / 100;
}

/** estimate "2,5" / "2.5" / "2h" → hours or 0 */
export function estHours(est) {
  const n = parseFloat(String(est ?? "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : 0;
}
