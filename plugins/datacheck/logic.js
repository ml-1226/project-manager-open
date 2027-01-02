// Pure logic of the module "datacheck" (tested in tests/datacheck.test.js): finds problems in the user's own data – duplicate tasks / inputs /
// projects, tasks without a project, records that belong to a project that no longer exists, broken links between records, links to files that
// are gone – and builds a PLAN for each fix. Nothing here reads a disk or writes anything: the module shows a finding, the user confirms
// the fix, the module applies the plan (records only; files on disk are never touched) and offers Undo from `plan.back`.
// Self-contained on purpose (modules can be copied to the data folder): the word ranking comes in as `rank` (sdk.suggest.rankByWords).
const A = v => (Array.isArray(v) ? v : []);
const S = v => (typeof v === "string" ? v : v == null ? "" : String(v));
export const norm = s => S(s).toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, " ").trim();
export const baseName = p => S(p).split(/[\\/]/).pop();
const dirName = p => S(p).replace(/[\\/][^\\/]*$/, "");
const pkey = p => S(p).replace(/\//g, "\\").toLowerCase();

/** collections whose records carry a project link but are not "user data" to repair (copies in Trash / History keep old ids on purpose) */
export const SKIP_COLS = new Set(["trash", "history", "settings", "docs"]);

/** a record plan: { up: [{ col, items }], rm: [{ col, ids }], back: [{ col, items }] } – `back` restores the originals (Undo) */
const plan = () => ({ up: [], rm: [], back: [] });
const addUp = (p, col, item, orig) => { p.up.push({ col, items: [item] }); if (orig) p.back.push({ col, items: [orig] }); };
const addRm = (p, col, rec) => { p.rm.push({ col, ids: [rec.id] }); p.back.push({ col, items: [rec] }); };
/** merge the update/remove lists of a plan by collection (fewer writes) */
export function packPlan(p) {
  const by = (list, key) => { const m = new Map(); for (const x of list) m.set(x.col, [...(m.get(x.col) || []), ...x[key]]); return [...m].map(([col, v]) => ({ col, [key]: v })); };
  return { up: by(p.up, "items"), rm: by(p.rm, "ids"), back: by(p.back, "items") };
}

// ---------- 1. duplicate tasks ----------
const weight = (t, hours) => (S(t.notes).length > 0 ? 2 : 0) + (t.due ? 1 : 0) + (t.est ? 1 : 0) + (S(t.tags) ? 1 : 0) + (hours.get(t.id) || 0) * 3 + (t.status === "done" ? 1 : 0) + (t.mail ? 1 : 0);

/** tasks of one project (or all without one) with the same title AND the same due date – a weekly "Report" with other dates is not a duplicate */
export function dupTasks(data) {
  const hours = new Map();
  for (const h of A(data.time)) if (h.taskId) hours.set(h.taskId, (hours.get(h.taskId) || 0) + 1);
  const m = new Map();
  for (const t of A(data.tasks)) {
    const k = norm(t.title);
    if (!k) continue;
    const key = [S(t.projectId), k, S(t.due)].join("\u0000");
    m.set(key, [...(m.get(key) || []), t]);
  }
  const out = [];
  for (const rows of m.values()) {
    if (rows.length < 2) continue;
    const sorted = [...rows].sort((a, b) => weight(b, hours) - weight(a, hours) || (a.order ?? 0) - (b.order ?? 0) || S(a.id).localeCompare(S(b.id)));
    out.push({ key: "dt:" + sorted[0].id, kind: "dupTask", projectId: rows[0].projectId || "", keep: sorted[0], drop: sorted.slice(1), title: sorted[0].title });
  }
  return out;
}

/** merge the duplicates into the kept task: their notes are appended (never lost), hours and "after" links move to the kept task, the others are removed */
export function mergeTasksPlan(data, f) {
  const p = plan();
  const dropIds = new Set(f.drop.map(t => t.id));
  const keep = { ...f.keep };
  const extra = f.drop.map(t => S(t.notes).trim()).filter(n => n && !S(keep.notes).includes(n));
  if (extra.length) keep.notes = [S(keep.notes).trim(), ...extra].filter(Boolean).join("\n\n");
  if (!keep.mail) { const m = f.drop.find(t => t.mail); if (m) keep.mail = m.mail; }
  if (keep.notes !== f.keep.notes || keep.mail !== f.keep.mail) addUp(p, "tasks", keep, keep.mail !== f.keep.mail ? { ...f.keep, mail: null } : f.keep);   // null: a shallow-merging save cannot drop the added key
  for (const h of A(data.time)) if (dropIds.has(h.taskId)) addUp(p, "time", { ...h, taskId: keep.id }, h);
  for (const t of A(data.tasks)) if (!dropIds.has(t.id) && dropIds.has(t.after)) addUp(p, "tasks", { ...t, after: keep.id }, t);
  for (const t of f.drop) addRm(p, "tasks", t);
  return packPlan(p);
}

// ---------- 2. duplicate inputs / projects ----------
const emptyInput = i => !A(i.files).length && !i.file && !S(i.notes).trim() && !S(i.description).trim() && (!i.status || i.status === "missing" || i.status === "na") && !i.received && !i.requested;

/** inputs of one project with the same name: an empty copy can go, a filled one only the user can merge (reported, no automatic fix) */
export function dupInputs(data) {
  const m = new Map();
  for (const i of A(data.inputs)) {
    const k = norm(i.name);
    if (!k) continue;
    const key = S(i.projectId) + "\u0000" + k;
    m.set(key, [...(m.get(key) || []), i]);
  }
  const out = [];
  for (const rows of m.values()) {
    if (rows.length < 2) continue;
    const filled = rows.filter(r => !emptyInput(r));
    const keep = filled[0] || rows[0];
    const drop = rows.filter(r => r !== keep && emptyInput(r));
    const rest = rows.filter(r => r !== keep && !emptyInput(r));
    out.push({ key: "di:" + keep.id, kind: "dupInput", projectId: keep.projectId || "", keep, drop, manual: rest.length > 0, title: keep.name });
  }
  return out;
}
export function removeInputsPlan(f) {
  const p = plan();
  for (const i of f.drop) addRm(p, "inputs", i);
  return packPlan(p);
}

/** projects with the same name (only reported: merging projects is the user's decision) */
export function dupProjects(data) {
  const m = new Map();
  for (const p of A(data.projects)) { const k = norm(p.name); if (k) m.set(k, [...(m.get(k) || []), p]); }
  return [...m.values()].filter(r => r.length > 1).map(rows => ({ key: "dp:" + rows[0].id, kind: "dupProject", rows, title: rows[0].name }));
}

// ---------- 3. tasks without a project ----------
// the name (+ site) only: the ranking divides by the number of words of the candidate, a long description would drown a clear match
const projText = p => [p.name, p.site?.name].filter(Boolean).join(" ");

/** open tasks with no project + the best word match among active projects (suggestion only – the user picks) */
export function tasksNoProject(data, rank = () => []) {
  const projects = A(data.projects).filter(p => p.status !== "done");
  const cands = projects.map(p => ({ id: p.id, text: projText(p) }));
  return A(data.tasks).filter(t => !S(t.projectId) && t.status !== "done").map(t => {
    const r = rank([t.title, t.tags, t.notes, t.mail?.subject].filter(Boolean).join(" "), cands)[0];
    return { key: "np:" + t.id, kind: "noProject", task: t, title: t.title, suggest: r && r.score >= 1 ? r.id : "" };
  });
}

// ---------- 4. records of a project that no longer exists, broken links ----------
/** records whose projectId is not a project: one finding per (collection, missing id) */
export function orphans(data) {
  const ids = new Set(A(data.projects).map(p => p.id));
  const m = new Map();
  for (const [col, list] of Object.entries(data || {})) {
    if (SKIP_COLS.has(col) || col === "projects" || !Array.isArray(list)) continue;
    for (const r of list) {
      if (!r || typeof r !== "object") continue;
      if (S(r.projectId) && !ids.has(r.projectId)) { const k = col + "\u0000" + r.projectId; m.set(k, { col, pid: r.projectId, rows: [...(m.get(k)?.rows || []), r] }); }
    }
  }
  return [...m.values()].map(g => ({ key: "or:" + g.col + ":" + g.pid, kind: "orphan", col: g.col, missing: g.pid, rows: g.rows, title: g.col }));
}
/** move the orphans to a project (tasks may also become "without project") */
export function assignPlan(f, projectId) {
  const p = plan();
  for (const r of f.rows) addUp(p, f.col, { ...r, projectId: projectId || "" }, r);
  return packPlan(p);
}
export function removeRowsPlan(f) {
  const p = plan();
  for (const r of f.rows) addRm(p, f.col, r);
  return packPlan(p);
}

/** standards / others with `projectIds` that name a project which is gone */
export function deadProjectLinks(data) {
  const ids = new Set(A(data.projects).map(p => p.id));
  const out = [];
  for (const [col, list] of Object.entries(data || {})) {
    if (SKIP_COLS.has(col) || !Array.isArray(list)) continue;
    const rows = list.filter(r => r && Array.isArray(r.projectIds) && r.projectIds.some(id => !ids.has(id)));
    if (rows.length) out.push({ key: "dl:" + col, kind: "deadLink", col, rows, title: col });
  }
  return out;
}
export function cleanLinksPlan(data, f) {
  const ids = new Set(A(data.projects).map(p => p.id));
  const p = plan();
  for (const r of f.rows) addUp(p, f.col, { ...r, projectIds: r.projectIds.filter(id => ids.has(id)) }, r);
  return packPlan(p);
}

/** time entries that name a task that is gone; tasks that wait "after" a task that is gone */
export function brokenRefs(data) {
  const tasks = new Set(A(data.tasks).map(t => t.id));
  const out = [];
  const time = A(data.time).filter(h => h.taskId && !tasks.has(h.taskId));
  if (time.length) out.push({ key: "bt:time", kind: "badTask", col: "time", field: "taskId", rows: time, title: "time" });
  const after = A(data.tasks).filter(t => t.after && !tasks.has(t.after));
  if (after.length) out.push({ key: "bt:after", kind: "badTask", col: "tasks", field: "after", rows: after, title: "after" });
  return out;
}
export function clearFieldPlan(f) {
  const p = plan();
  for (const r of f.rows) addUp(p, f.col, { ...r, [f.field]: "" }, r);
  return packPlan(p);
}

// ---------- 5. links to files that are gone ----------
/** every link to a file or folder on disk that the data holds: [{ key, kind, col, id, path, label, projectId, … }] */
export function fileRefs(data) {
  const out = [];
  const name = new Map(A(data.projects).map(p => [p.id, p.name]));
  for (const p of A(data.projects)) if (S(p.folderPath).trim()) out.push({ key: `pf:${p.id}`, kind: "folder", col: "projects", id: p.id, path: p.folderPath, label: p.name, projectId: p.id });
  for (const i of A(data.inputs)) {
    const files = A(i.files).length ? A(i.files) : i.file ? [{ path: i.file }] : [];
    files.forEach((f, n) => f?.path && !/^https?:/i.test(f.path) && out.push({ key: `in:${i.id}:${n}`, kind: "input", col: "inputs", id: i.id, idx: n, path: f.path, label: `${name.get(i.projectId) || "—"} · ${i.name || ""}`, projectId: i.projectId }));
  }
  for (const s of A(data.standards)) A(s.files).forEach((f, n) => f?.path && !/^https?:/i.test(f.path) && out.push({ key: `st:${s.id}:${n}`, kind: "standard", col: "standards", id: s.id, idx: n, path: f.path, label: `${s.code || ""} ${s.title || ""}`.trim(), projectId: "" }));
  for (const d of A(data.docctl)) A(d.revs).forEach((r, ri) => A(r.files).forEach((f, n) => f?.path && !/^https?:/i.test(f.path) && out.push({ key: `dc:${d.id}:${ri}:${n}`, kind: "docctl", col: "docctl", id: d.id, rev: ri, idx: n, path: f.path, label: `${name.get(d.projectId) || "—"} · ${d.title || d.name || d.idInternal || ""}`, projectId: d.projectId })));
  return out;
}

/** paths that do not exist: `stats` = result of file_stats ({ path, exists }) */
export function missingFiles(refs, stats) {
  const st = new Map(A(stats).map(s => [pkey(s.path), s]));
  return refs.filter(r => st.has(pkey(r.path)) && st.get(pkey(r.path)).exists === false).map(r => ({ ...r, key: "mf:" + r.key, refKind: r.kind, kind: "missingFile", title: baseName(r.path) }));
}

/** best candidate for a moved file among `files` (paths): the same name; several → the one whose folder ends like the old one */
export function locate(oldPath, files) {
  const b = baseName(oldPath).toLowerCase();
  const hits = A(files).map(f => (typeof f === "string" ? f : f?.path)).filter(p => p && baseName(p).toLowerCase() === b);
  if (!hits.length) return "";
  const tail = S(oldPath).split(/[\\/]/).slice(0, -1).reverse();
  const score = p => { const parts = p.split(/[\\/]/).slice(0, -1).reverse(); let n = 0; while (n < tail.length && n < parts.length && tail[n].toLowerCase() === parts[n].toLowerCase()) n++; return n; };
  return [...hits].sort((a, c) => score(c) - score(a) || a.length - c.length)[0];
}

/** relink (newPath) or forget (newPath = null) one file link. Files on disk are never touched. */
export function relinkPlan(data, ref0, newPath) {
  const p = plan();
  const ref = { ...ref0, kind: ref0.refKind || ref0.kind };   // a missing-file finding keeps what it links to in refKind
  const list = col => A(data[col]).find(r => r.id === ref.id);
  const fix = arr => arr.flatMap((f, n) => (n === ref.idx ? (newPath ? [{ ...f, path: newPath }] : []) : [f]));
  if (ref.kind === "folder") { const r = list("projects"); if (r) addUp(p, "projects", { ...r, folderPath: newPath || "" }, r); }
  else if (ref.kind === "input") {
    const r = list("inputs"); if (!r) return packPlan(p);
    const legacy = !A(r.files).length && r.file;
    if (legacy) addUp(p, "inputs", { ...r, file: newPath || "" }, r);
    else { const files = fix(A(r.files)); addUp(p, "inputs", { ...r, files, ...(r.file && r.file === ref.path ? { file: newPath || "" } : {}) }, r); }
  } else if (ref.kind === "standard") {
    const r = list("standards"); if (!r) return packPlan(p);
    addUp(p, "standards", { ...r, files: fix(A(r.files)), ...(r.primary === ref.path ? { primary: newPath || "" } : {}) }, r);
  } else if (ref.kind === "docctl") {
    const r = list("docctl"); if (!r) return packPlan(p);
    const revs = A(r.revs).map((rv, i) => (i === ref.rev ? { ...rv, files: fix(A(rv.files)) } : rv));
    addUp(p, "docctl", { ...r, revs }, r);
  }
  return packPlan(p);
}

// ---------- everything that needs no disk ----------
export const PLAIN = ["dupTask", "dupInput", "dupProject", "noProject", "orphan", "deadLink", "badTask"];
/** all findings that can be computed from the data alone (the "missing files" ones are added after the disk check) */
export function analyze(data, rank) {
  return [
    ...dupTasks(data), ...dupInputs(data), ...dupProjects(data),
    ...orphans(data), ...deadProjectLinks(data), ...brokenRefs(data),
    ...tasksNoProject(data, rank),
  ];
}
/** how many findings the Today card counts: real damage (duplicates, dead links); tasks without a project are a normal state for many people */
export const damage = list => list.filter(f => f.kind !== "noProject" && f.kind !== "dupProject" && !(f.kind === "dupInput" && !f.drop.length)).length;
