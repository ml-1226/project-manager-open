// "Where I stopped" – pure helpers (tests/resume.test.js).
// A stop (collection "stops"): { id, projectId, date: "YYYY-MM-DD", text, created }. One per project and day.
const DAY = 864e5;
const iso = ms => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const dayMs = s => new Date(s + "T12:00:00").getTime();

export const daysBetween = (a, b) => Math.round((dayMs(b) - dayMs(a)) / DAY);

/** next working day after an ISO date (Saturday / Sunday skipped; public holidays are not known here) */
export function nextWorkday(today) {
  let d = dayMs(today) + DAY;
  while ([0, 6].includes(new Date(d).getDay())) d += DAY;
  return iso(d);
}

export const stopFor = (stops, projectId, date) => (stops || []).find(s => s && s.projectId === projectId && s.date === date) || null;

/** the newest stop of every active project (at most maxAge days old), newest first */
export function latestByProject(stops, projects, today, { maxAge = 14 } = {}) {
  const best = new Map();
  for (const s of stops || []) {
    if (!s || !s.projectId || !String(s.text || "").trim() || !s.date || s.date > today) continue;
    const cur = best.get(s.projectId);
    if (!cur || s.date > cur.date || (s.date === cur.date && (s.created || 0) > (cur.created || 0))) best.set(s.projectId, s);
  }
  const out = [];
  for (const [pid, stop] of best) {
    const project = (projects || []).find(p => p.id === pid);
    const days = daysBetween(stop.date, today);
    if (!project || project.status === "done" || project.status === "archived" || days > maxAge) continue;
    out.push({ stop, project, days });
  }
  return out.sort((a, b) => a.days - b.days || String(a.project.name).localeCompare(String(b.project.name)));
}

/** projects worked on today: logged hours, tasks changed today, plus the one that is open now – in that order, without duplicates */
export function touchedToday(data, today, { openProjectId = "" } = {}) {
  const from = new Date(today + "T00:00:00").getTime();
  const ids = [];
  const add = id => { if (id && !ids.includes(id) && (data.projects || []).some(p => p.id === id && p.status !== "done" && p.status !== "archived")) ids.push(id); };
  const hours = {};
  for (const x of data.time || []) if (x.date === today) hours[x.projectId] = (hours[x.projectId] || 0) + (Number(x.hours) || 0);
  Object.entries(hours).sort((a, b) => b[1] - a[1]).forEach(([id]) => add(id));
  for (const x of (data.tasks || []).slice().sort((a, b) => (b.updated || 0) - (a.updated || 0))) if ((x.updated || 0) >= from) add(x.projectId);
  add(openProjectId);
  return ids;
}

/** tasks from "My day" that are not finished */
export const carryOver = (tasks, today) => (tasks || []).filter(x => x.myDay === today && x.status !== "done");

export const hoursOn = (time, today) => Math.round((time || []).filter(x => x.date === today).reduce((s, x) => s + (Number(x.hours) || 0), 0) * 100) / 100;

export function ageLabel(days, lang = "sk") {
  if (days <= 0) return lang === "en" ? "today" : "dnes";
  if (days === 1) return lang === "en" ? "yesterday" : "včera";
  return lang === "en" ? `${days} d ago` : `pred ${days} d`;
}

/** lines for the morning summary: the two newest stops of the last 3 days */
export const morningLines = (stops, projects, today) => latestByProject(stops, projects, today, { maxAge: 3 }).slice(0, 2).map(x => `↩ ${x.project.name}: ${String(x.stop.text).replace(/\s+/g, " ").trim().slice(0, 140)}`);
