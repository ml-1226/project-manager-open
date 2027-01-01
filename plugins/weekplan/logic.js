// Pure logic of the module "weekplan" (tested in tests/weekplan.test.js): what belongs to which day of a week, how loaded each day is.
// Nothing here changes data – the page only reads this and saves through the normal task / calendar actions.

export const DAY_H = 7, LATE_MAX = 40;
const pad = n => String(n).padStart(2, "0");
export const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const at = iso => new Date(iso + "T12:00:00");
export const addDays = (iso, n) => { const d = at(iso); d.setDate(d.getDate() + n); return isoOf(d); };
/** Monday (ISO day) of the week that holds `iso` */
export const mondayOf = iso => addDays(iso, -((at(iso).getDay() + 6) % 7));
export const r1 = h => Math.round(h * 10) / 10;
export const estOf = est => { const n = parseFloat(String(est ?? "").replace(",", ".")); return Number.isFinite(n) && n > 0 ? n : 0; };
const num = v => { const n = parseFloat(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? n : 0; };

/** days of the leaves (without days the user clicked off) → Set of ISO days; rangeDays(from, to) → [{ iso }] comes from the calendar module */
export function leaveSet(leave, rangeDays) {
  const s = new Set();
  for (const l of leave || []) {
    const skip = new Set(l.skip || []);
    for (const x of rangeDays(l.from, l.to || l.from)) if (!skip.has(x.iso)) s.add(x.iso);
  }
  return s;
}

/** meeting hours per ISO day (calendar mirror) */
export function meetingHours(meetings) {
  const out = {};
  for (const m of meetings || []) if (m.end > m.start) { const d = isoOf(new Date(m.start)); out[d] = (out[d] || 0) + (m.end - m.start) / 36e5; }
  return out;
}

/**
 * The week as data. opts: { monday, today, dayHours, projectId, holidays: { iso: { name, off } }, leave: Set, weekend: bool }
 * → { days: [{ iso, we, off, holiday, leave, free, meet, est, noEst, logged, over, tasks, time }], late, nodate, totals }
 * Days are Mon–Fri, plus Sat/Sun when `weekend` or when something is planned / logged there.
 */
export function buildWeek(data, opts) {
  const { monday, today, projectId = "", holidays = {}, leave = new Set(), weekend = false } = opts;
  const dayH = Number(opts.dayHours) > 0 ? Number(opts.dayHours) : DAY_H;
  const active = new Set((data.projects || []).filter(p => p.status !== "done").map(p => p.id));
  const fit = x => !projectId || x.projectId === projectId;
  const tasks = (data.tasks || []).filter(fit);
  const time = (data.time || []).filter(fit);
  const meet = meetingHours(data.mirror?.meetings);
  const loggedOn = id => time.reduce((a, x) => a + (x.taskId === id ? num(x.hours) : 0), 0);
  const all = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const built = all.map((iso, i) => {
    const we = i > 4, h = holidays[iso];
    const off = we || !!h?.off || leave.has(iso);
    const list = tasks.filter(x => x.due === iso).sort((a, b) => (a.status === "done") - (b.status === "done") || num(b.priority ?? 1) - num(a.priority ?? 1) || num(a.order) - num(b.order));
    const open = list.filter(x => x.status !== "done");
    const est = open.reduce((a, x) => a + Math.max(0, estOf(x.est) - loggedOn(x.id)), 0);
    const entries = time.filter(x => x.date === iso);
    const logged = entries.reduce((a, x) => a + num(x.hours), 0);
    const m = r1(meet[iso] || 0);
    const free = off ? 0 : Math.max(0, r1(dayH - m));
    // only days that are not over: what is logged today already used part of the day
    const load = iso === today ? est + logged : iso > today ? est : 0;
    return { iso, we, off, holiday: h?.name || "", leave: leave.has(iso), free, meet: m, est: r1(est), noEst: open.filter(x => !estOf(x.est)).length, logged: r1(logged), over: iso >= today && load > free + 0.01 && (est > 0), tasks: list, time: entries };
  });
  const days = built.filter((d, i) => i < 5 || weekend || d.tasks.length || d.time.length);
  const late = tasks.filter(x => x.status !== "done" && x.due && x.due < monday && (!x.projectId || active.has(x.projectId))).sort((a, b) => a.due.localeCompare(b.due)).slice(0, LATE_MAX);
  const nodate = tasks.filter(x => x.status !== "done" && !x.due && (!x.projectId || active.has(x.projectId))).sort((a, b) => num(b.priority ?? 1) - num(a.priority ?? 1) || num(b.order) - num(a.order));
  return {
    days, late, nodate,
    totals: { free: r1(days.reduce((a, d) => a + d.free, 0)), est: r1(days.reduce((a, d) => a + d.est, 0)), logged: r1(days.reduce((a, d) => a + d.logged, 0)), over: days.filter(d => d.over).map(d => d.iso) },
  };
}

/** task after a drop on a day (iso) or on the "no date" tray (iso = "") */
export const dropTask = (task, iso) => ({ ...task, due: iso });

/** "3,5" – Slovak decimal comma, "3.5" in English */
export const fmtH = (h, lang = "sk") => { const s = String(r1(h)); return lang === "en" ? s : s.replace(".", ","); };
