// Pure logic of the module "autohours" (tested in tests/autohours.test.js): what the app saw → proposed hour entries.
// What is recorded (locally, in one small record of the data folder): per day and project the SECONDS the app was in use on that project
// (its page open, the window in front, the keyboard / mouse used in the last 3 minutes) and the SECONDS after a file of the project's folder was
// opened from the app (PowerFactory, Excel … run outside the app – counted for at most 90 minutes after the opening, while the app is not in front),
// plus the names of those files. No titles, no content, no screenshots. The record never logs anything: it only feeds a proposal the user confirms.

export const TICK_S = 30, IDLE_MS = 3 * 60e3, EXT_MS = 90 * 60e3, MIN_H = 0.25, MIN_RAW = 0.2, KEEP_DAYS = 45, MAX_FILES = 6;
const pad = n => String(n).padStart(2, "0");
export const isoOf = ms => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const num = v => Number(v) || 0;
export const roundQ = h => Math.round(num(h) * 4) / 4;
export const fh = h => String(Math.round(num(h) * 100) / 100).replace(".", ",");
export const baseName = p => String(p || "").split(/[\\/]/).filter(Boolean).pop() || "";

export const emptyLedger = () => ({ v: 1, days: {}, dismissed: {} });

/** add `secs` to day/project; kind "app" | "ext"; `file` = name of an opened file */
export function credit(l, date, pid, kind, secs = 0, file = "") {
  if (!pid) return l;
  const day = (l.days[date] ||= {});
  const p = (day[pid] ||= { app: 0, ext: 0, files: [] });
  if (kind === "app" || kind === "ext") p[kind] = num(p[kind]) + secs;
  const f = baseName(file);
  if (f && !p.files.includes(f) && p.files.length < MAX_FILES) p.files.push(f);
  return l;
}

/** two records (e.g. from two PCs through OneDrive) → one: the larger value per day / project, union of files and dismissals */
export function mergeLedger(a, b) {
  const out = emptyLedger();
  for (const l of [a, b]) {
    if (!l || typeof l !== "object") continue;
    for (const [d, ps] of Object.entries(l.days || {})) for (const [pid, v] of Object.entries(ps || {})) {
      const o = ((out.days[d] ||= {})[pid] ||= { app: 0, ext: 0, files: [] });
      o.app = Math.max(o.app, num(v.app)); o.ext = Math.max(o.ext, num(v.ext));
      for (const f of v.files || []) if (!o.files.includes(f) && o.files.length < MAX_FILES) o.files.push(f);
    }
    Object.assign(out.dismissed, l.dismissed || {});
  }
  return out;
}

/** drop days older than KEEP_DAYS */
export function trimLedger(l, today, keep = KEEP_DAYS) {
  const lim = isoOf(Date.parse(today + "T12:00:00") - keep * 864e5);
  for (const d of Object.keys(l.days)) if (d < lim) delete l.days[d];
  for (const k of Object.keys(l.dismissed)) if (k.split("|")[0] < lim) delete l.dismissed[k];
  return l;
}

const norm = p => String(p || "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
/** project whose folder contains the path (the deepest folder wins) */
export function projectOfPath(path, projects) {
  const f = norm(path);
  let best = null;
  for (const p of projects || []) {
    const d = norm(p.folderPath);
    if (d.length > 2 && (f === d || f.startsWith(d + "/")) && (!best || d.length > norm(best.folderPath).length)) best = p;
  }
  return best;
}

/** one tick (every TICK_S seconds): what to credit, or null.
 *  focused = window in front, idleMs = time since the last key / mouse, route = current page, ext = { pid, at } of the last opened file, timerOn = the stopwatch runs */
export function decide({ focused, idleMs, route, ext, now, timerOn = false, projects = [] }) {
  if (timerOn) return null;                                                  // the stopwatch already logs this time
  const active = new Set(projects.filter(p => p.status !== "done").map(p => p.id));
  if (focused && idleMs < IDLE_MS) {
    const pid = route?.view === "project" ? route.projectId : "";
    return pid && active.has(pid) ? { pid, kind: "app" } : null;
  }
  if (!focused && ext && now - ext.at <= EXT_MS && active.has(ext.pid)) return { pid: ext.pid, kind: "ext" };
  return null;
}

/** note proposed for an entry: tasks of the project changed that day + files opened */
export function noteFor(data, pid, date, files = []) {
  const tasks = (data.tasks || []).filter(x => x.projectId === pid && x.updated && isoOf(x.updated) === date).slice(0, 3).map(x => String(x.title || "").trim()).filter(Boolean);
  return [...tasks, ...files.slice(0, 3)].join("; ").slice(0, 160);
}

/** proposed entries for the last `days` days: tracked − already logged for that project and day, in quarters of an hour (from 12 min, at least 15 min) */
export function proposals(data, ledger, { today, days = 7 } = {}) {
  const out = [];
  const active = new Map((data.projects || []).map(p => [p.id, p]));
  for (let i = 0; i < days; i++) {
    const date = isoOf(Date.parse(today + "T12:00:00") - i * 864e5);
    for (const [pid, v] of Object.entries(ledger?.days?.[date] || {})) {
      if (!active.has(pid) || ledger.dismissed?.[date + "|" + pid]) continue;
      const tracked = (num(v.app) + num(v.ext)) / 3600;
      const logged = (data.time || []).filter(x => x.projectId === pid && x.date === date).reduce((a, x) => a + num(x.hours), 0);
      if (tracked - logged < MIN_RAW) continue;                                // less than 12 minutes is noise
      const hours = Math.max(MIN_H, roundQ(tracked - logged));
      out.push({ key: date + "|" + pid, date, projectId: pid, app: num(v.app), ext: num(v.ext), files: v.files || [], tracked: Math.round(tracked * 100) / 100, logged, hours, note: noteFor(data, pid, date, v.files || []) });
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || b.hours - a.hours);
}
