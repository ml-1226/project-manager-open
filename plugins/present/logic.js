// Presentation mode – pure helpers (tests/present.test.js). buildSlides() turns one project into a list of slide
// descriptors; the view (module.js) only draws them. Nothing here reads or changes stored data.
const DAY = 864e5;
const dayMs = s => new Date(s + "T12:00:00").getTime();
const iso = ms => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const daysBetween = (a, b) => Math.round((dayMs(b) - dayMs(a)) / DAY);
const num = v => Number(v) || 0;
const round1 = h => Math.round(h * 10) / 10;

/** "- [x] a" / "- [ ] b" lines of a task note → { done, total } (null when there is no checklist) */
export function checklistOf(notes) {
  let done = 0, total = 0;
  for (const m of String(notes || "").matchAll(/^\s*[-*]\s+\[([ xX])\]/gm)) { total++; if (m[1] !== " ") done++; }
  return total ? { done, total } : null;
}

/** milestones sorted by date; state: done | late | next (first open one in the future) | later | undated */
export function milestonesOf(project, today) {
  const list = (project?.milestones || []).filter(m => m && String(m.title || "").trim());
  const sorted = list.slice().sort((a, b) => String(a.date || "9999").localeCompare(String(b.date || "9999")));
  let nextSet = false;
  return sorted.map(m => {
    const done = !!(m.done || m.submitted);
    let state = "undated";
    if (done) state = "done";
    else if (m.date && m.date < today) state = "late";
    else if (m.date) { state = nextSet ? "later" : "next"; nextSet = true; }
    return { id: m.id, title: m.title, date: m.date || "", submitted: m.submitted || "", state, days: m.date ? daysBetween(today, m.date) : null };
  });
}

/** tasks of the project grouped for one board: late / doing / todo / waiting + counts. `limit` rows per group. */
export function tasksOf(data, project, today, limit = 6) {
  const all = (data.tasks || []).filter(x => x && x.projectId === project.id);
  const open = all.filter(x => x.status !== "done");
  const byDue = (a, b) => String(a.due || "9999").localeCompare(String(b.due || "9999")) || num(a.priority || 9) - num(b.priority || 9) || num(a.order) - num(b.order);
  const row = x => ({ id: x.id, title: x.title, due: x.due || "", late: !!x.due && x.due < today && x.status !== "done", status: x.status, check: checklistOf(x.notes) });
  const mk = list => ({ n: list.length, rows: list.slice().sort(byDue).slice(0, limit).map(row), more: Math.max(0, list.length - limit) });
  const late = open.filter(x => x.due && x.due < today);
  const lateIds = new Set(late.map(x => x.id));
  const rest = open.filter(x => !lateIds.has(x.id));
  return {
    total: all.length, done: all.length - open.length, open: open.length,
    late: mk(late), doing: mk(rest.filter(x => x.status === "doing")), todo: mk(rest.filter(x => x.status === "todo" || !x.status)), waiting: mk(rest.filter(x => x.status === "waiting")),
    pct: all.length ? Math.round((100 * (all.length - open.length)) / all.length) : 0,
  };
}

/** inputs (received documents): how many have arrived and which are still open (late first) */
export function inputsOf(data, project, today, limit = 8) {
  const list = (data.inputs || []).filter(x => x && x.projectId === project.id && x.status !== "na");
  const got = list.filter(x => x.status === "received");
  const open = list.filter(x => x.status !== "received").map(x => ({ id: x.id, name: x.name, provider: x.provider || "", status: x.status, due: x.due || "", late: !!x.due && x.due < today }))
    .sort((a, b) => Number(b.late) - Number(a.late) || String(a.due || "9999").localeCompare(String(b.due || "9999")));
  return { total: list.length, received: got.length, pct: list.length ? Math.round((100 * got.length) / list.length) : 0, open: open.slice(0, limit), more: Math.max(0, open.length - limit) };
}

/** hours: used (scope) vs budget, extra work, last `weeks` weeks (Monday-based) */
export function hoursOf(data, project, today, weeks = 6) {
  const list = (data.time || []).filter(x => x && x.projectId === project.id);
  const scope = list.filter(x => x.kind !== "extra").reduce((a, x) => a + num(x.hours), 0);
  const extra = list.filter(x => x.kind === "extra").reduce((a, x) => a + num(x.hours), 0);
  const budget = num(project.hoursBudget);
  const t0 = new Date(today + "T12:00:00"); const mon = (t0.getDay() + 6) % 7;
  const start = dayMs(today) - mon * DAY;
  const bars = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const a = iso(start - i * 7 * DAY), b = iso(start - i * 7 * DAY + 6 * DAY);
    bars.push({ from: a, h: round1(list.filter(x => x.date >= a && x.date <= b).reduce((s, x) => s + num(x.hours), 0)) });
  }
  return { scope: round1(scope), extra: round1(extra), budget, pct: budget ? Math.round((100 * scope) / budget) : 0, bars, any: list.length > 0 };
}

/** assumptions / decisions that still wait for confirmation (module `assume`, collection "assumptions") */
export function openAssumptions(data, project, limit = 8) {
  const list = (data.assumptions || []).filter(x => x && x.projectId === project.id && (x.status || "open") === "open");
  return { n: list.length, rows: list.slice(0, limit).map(x => ({ id: x.id, text: x.text, kind: x.kind || "assumption" })), more: Math.max(0, list.length - limit) };
}

/**
 * The slide list of one project. `client` = client mode: no hours (internal numbers stay out of the meeting).
 * Slides without content are left out, the title slide is always first.
 */
export function buildSlides(data, project, today, { client = false } = {}) {
  if (!project) return [];
  const slides = [{ id: "title" }];
  const ms = milestonesOf(project, today);
  if (ms.length) slides.push({ id: "milestones", items: ms });
  const tk = tasksOf(data, project, today);
  if (tk.total) slides.push({ id: "tasks", tasks: tk });
  const inp = inputsOf(data, project, today);
  if (inp.total) slides.push({ id: "inputs", inputs: inp });
  const as = openAssumptions(data, project);
  if (as.n) slides.push({ id: "assume", assume: as });
  if (!client) { const h = hoursOf(data, project, today); if (h.any || h.budget) slides.push({ id: "hours", hours: h }); }
  return slides;
}

/** key → action for the presentation (pure so it can be tested): "next" | "prev" | "first" | "last" | "exit" | "full" | "client" | "theme" | number (0-based slide) | null */
export function keyAction(key, ctrl = false) {
  if (ctrl) return null;
  if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"].includes(key)) return "next";
  if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(key)) return "prev";
  if (key === "Home") return "first";
  if (key === "End") return "last";
  if (key === "Escape") return "exit";
  if (/^[fF]$/.test(key)) return "full";
  if (/^[cC]$/.test(key)) return "client";
  if (/^[dD]$/.test(key)) return "theme";
  if (/^[1-9]$/.test(key)) return Number(key) - 1;
  return null;
}
