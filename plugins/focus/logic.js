// Focus session: one task, a countdown, a place to park stray thoughts. Pure parts (the window and the bar are in module.js;
// tests/focus.test.js). A session is a plain object kept in the document "focus-session" so it survives a restart.
//   { kind: "work" | "break", minutes, total (ms), end (ms, running) | left (ms, paused), projectId, taskId, title, started, thoughts: n, over }

export const MIN = 60000;
export const PRESETS = [25, 50, 90];

export function newSession({ minutes = 25, kind = "work", projectId = "", taskId = "", title = "" } = {}, now = Date.now()) {
  const m = Math.min(480, Math.max(1, Math.round(Number(minutes)) || 25));
  return { kind, minutes: m, total: m * MIN, end: now + m * MIN, projectId, taskId, title, started: now, thoughts: 0, over: false };
}
/** ms left (negative = overtime) */
export const remaining = (s, now = Date.now()) => (s.left != null ? s.left : s.end - now);
/** ms worked: planned − left (counts also the overtime) */
export const worked = (s, now = Date.now()) => Math.max(0, s.total - remaining(s, now));
export const isPaused = s => s.left != null;
export const pause = (s, now = Date.now()) => (isPaused(s) ? s : { ...s, left: s.end - now, end: null });
export const resume = (s, now = Date.now()) => (isPaused(s) ? { ...s, end: now + s.left, left: null } : s);
/** "+10 min": longer plan, later end (a finished session is running again) */
export const extend = (s, min, now = Date.now()) => {
  const add = min * MIN;
  const next = { ...s, total: s.total + add, minutes: s.minutes + min, over: false };
  if (isPaused(s)) return { ...next, left: s.left + add };
  return { ...next, end: Math.max(s.end, now) + add };
};
export const progress = (s, now = Date.now()) => Math.min(1, Math.max(0, worked(s, now) / s.total));
export const isOver = (s, now = Date.now()) => remaining(s, now) <= 0;

/** 24:59 · 1:05:00 · overtime "+2:10" */
export function clock(ms) {
  const over = ms < 0, a = Math.ceil(Math.abs(ms) / 1000);
  const h = Math.floor(a / 3600), m = Math.floor((a % 3600) / 60), s = a % 60;
  const body = h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
  return over ? "+" + body : body;
}

/** worked time → hours for the time sheet: quarter hours, at least 15 min (the same rule as the stopwatch) */
export const hoursFor = ms => Math.max(0.25, Math.round((ms / 36e5) * 4) / 4);
/** worth offering to log / keeping as a block: at least a minute */
export const counts = ms => ms >= MIN;
export const minutesOf = ms => Math.round(ms / MIN);

/** blocks of a day: { n, minutes } (work blocks only) */
export function dayStats(blocks, day) {
  const b = (blocks || []).filter(x => x.date === day && x.kind !== "break");
  return { n: b.length, minutes: b.reduce((s, x) => s + (x.minutes || 0), 0) };
}
export const fmtMinutes = (m, lang = "sk") => {
  const h = Math.floor(m / 60), r = m % 60;
  return h ? (r ? `${h} h ${r} min` : `${h} h`) : `${r} min`;
};

/** tasks worth focusing on, best first: My day today, in progress, overdue, due soon, rest of the open project (≤ 30, no done tasks) */
export function taskChoices(data, today, projectId = "") {
  const open = (data.tasks || []).filter(x => x.status !== "done");
  const live = new Set((data.projects || []).filter(p => p.status !== "done").map(p => p.id));
  const soon = new Date(today + "T12:00:00"); soon.setDate(soon.getDate() + 3);
  const soonIso = `${soon.getFullYear()}-${String(soon.getMonth() + 1).padStart(2, "0")}-${String(soon.getDate()).padStart(2, "0")}`;
  const rank = x => {
    if (x.myDay === today) return 0;
    if (x.status === "doing") return 1;
    if (x.due && x.due < today) return 2;
    if (x.due && x.due <= soonIso) return 3;
    if (projectId && x.projectId === projectId) return 4;
    return 9;
  };
  return open.filter(x => rank(x) < 9 && (live.has(x.projectId) || !x.projectId))
    .sort((a, b) => rank(a) - rank(b) || (b.priority ?? 1) - (a.priority ?? 1) || (a.due || "9").localeCompare(b.due || "9") || (a.order || 0) - (b.order || 0))
    .slice(0, 30);
}
