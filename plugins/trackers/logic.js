// Input tracker + comment tracker across all projects – pure functions (no UI), tested in tests/trackers.test.js.
export const DAY = 864e5;
export const IN_OPEN = ["missing", "requested", "partial"];
export const IN_ALL = ["missing", "requested", "partial", "received", "na"];
export const CM_OPEN = ["open", "work"];
export const CM_ALL = ["open", "work", "answered", "closed"];
/** a requested input nobody answered for this many days needs a reminder */
export const CHASE_DAYS = 7;

const NAME = new Intl.Collator(undefined, { sensitivity: "base" }); // one collator – localeCompare with options builds a new one per comparison
const iso = ms => new Date(ms - new Date(ms).getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((new Date(b + "T12:00") - new Date(a + "T12:00")) / DAY);

/** records of finished projects stay out of the trackers, unless that project is picked explicitly */
const shown = (proj, id, f) => proj.has(id) && (proj.get(id).status !== "done" || f.project === id);

export const emptyFilter = () => ({ project: "", status: "", q: "", openOnly: true, late: false, chase: false, round: "", provider: "" });

/** inputs of all projects → rows with project name + aging, filtered */
export function inputRows(data, f = emptyFilter(), today = iso(Date.now())) {
  const proj = new Map((data.projects || []).map(p => [p.id, p]));
  const q = String(f.q || "").toLowerCase().trim();
  const rows = (data.inputs || []).filter(i => shown(proj, i.projectId, f)).map(i => {
    const st = IN_ALL.includes(i.status) ? i.status : "missing";
    const open = IN_OPEN.includes(st);
    const waiting = st === "requested" && i.requested ? Math.max(0, daysBetween(i.requested, today)) : 0;
    return { ...i, status: st, open, project: proj.get(i.projectId), waiting, late: open && !!i.due && i.due < today, chase: st === "requested" && waiting >= CHASE_DAYS };
  });
  return rows.filter(r => (!f.project || r.projectId === f.project) && (f.status ? r.status === f.status : !f.openOnly || r.open)
    && (!f.late || r.late) && (!f.chase || r.chase) && (!f.provider || (r.provider || "") === f.provider)
    && (!q || `${r.name} ${r.description || ""} ${r.provider || ""} ${r.category || ""} ${r.notes || ""} ${r.project.name}`.toLowerCase().includes(q)))
    .sort((a, b) => NAME.compare(a.project.name, b.project.name) || (b.late - a.late) || (a.due || "9").localeCompare(b.due || "9") || (a.order || 0) - (b.order || 0));
}

export function inputSummary(rows) {
  const total = rows.filter(r => r.status !== "na").length;
  const received = rows.filter(r => r.status === "received").length;
  return { total, open: rows.filter(r => r.open).length, received, late: rows.filter(r => r.late).length, chase: rows.filter(r => r.chase).length, pct: total ? received / total : 0,
    oldest: rows.reduce((m, r) => Math.max(m, r.waiting), 0) };
}

/** comments of all projects → rows with project, round and age in days */
export function commentRows(data, f = emptyFilter(), now = Date.now()) {
  const proj = new Map((data.projects || []).map(p => [p.id, p]));
  const q = String(f.q || "").toLowerCase().trim();
  return (data.comments || []).filter(c => shown(proj, c.projectId, f)).map(c => {
    const st = CM_ALL.includes(c.status) ? c.status : "open";
    const open = CM_OPEN.includes(st);
    return { ...c, status: st, round: c.round || 1, open, project: proj.get(c.projectId), age: c.created ? Math.max(0, Math.floor((now - c.created) / DAY)) : 0, noAnswer: open && !String(c.response || "").trim() };
  }).filter(r => (!f.project || r.projectId === f.project) && (f.status ? r.status === f.status : !f.openOnly || r.open) && (!f.round || r.round === Number(f.round))
    && (!q || `${r.ref || ""} ${r.clause || ""} ${r.by || ""} ${r.comment || ""} ${r.response || ""} ${r.project.name}`.toLowerCase().includes(q)))
    .sort((a, b) => NAME.compare(a.project.name, b.project.name) || a.round - b.round || (a.order || 0) - (b.order || 0));
}

export function commentSummary(rows) {
  const n = s => rows.filter(r => r.status === s).length;
  const total = rows.length, answered = n("answered") + n("closed");
  return { total, open: n("open"), work: n("work"), answered: n("answered"), closed: n("closed"), pct: total ? answered / total : 0, oldest: rows.filter(r => r.open).reduce((m, r) => Math.max(m, r.age), 0) };
}

/** [{ project, rows }] in the order of the rows */
export function groupByProject(rows) {
  const out = [];
  for (const r of rows) {
    let g = out[out.length - 1];
    if (!g || g.project.id !== r.project.id) out.push((g = { project: r.project, rows: [] }));
    g.rows.push(r);
  }
  return out;
}

/** status change of an input: the dates follow, like in the project's Inputs tab */
export function inputPatch(row, status, today = iso(Date.now())) {
  const o = { id: row.id, status };
  if (status === "requested" && !row.requested) o.requested = today;
  if ((status === "received" || status === "partial") && !row.received) o.received = today;
  return o;
}

/** selected inputs → one mail per (project, provider) */
export function requestGroups(rows) {
  const m = new Map();
  for (const r of rows.filter(x => IN_OPEN.includes(x.status))) {
    const k = r.projectId + "\u0000" + (r.provider || "");
    if (!m.has(k)) m.set(k, { project: r.project, provider: r.provider || "", rows: [] });
    m.get(k).rows.push(r);
  }
  return [...m.values()];
}
