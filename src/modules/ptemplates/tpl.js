// Study templates – pure helpers (no React): dates relative to the project start, capture a project as a template,
// turn a template into a project + tasks + required inputs, clean up what the editor produced.
// Template: { id, name, icon, framework, phase, grid, description, milestones: [{title, d}], tasks: [{title, d, priority, notes}],
//             inputs: [{category, name, description, provider, d}], folders: ["01 Inputs/Grid", …], outputs: [{name}] }   (d = days from the project start)
//   outputs = deliverable documents the project must produce (the completeness check looks for them in Document control)

export const plus = (iso, d) => { const x = new Date(iso + "T12:00"); x.setDate(x.getDate() + (Number(d) || 0)); return x.toISOString().slice(0, 10); };
export const days = (a, b) => Math.round((new Date(b + "T12:00") - new Date(a + "T12:00")) / 864e5);

const s = v => String(v ?? "").trim();
const n = v => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : 0);

/** whatever the editor / an import produced → a clean template (empty rows dropped, numbers as numbers) */
export function cleanTemplate(x) {
  return {
    ...x,
    name: s(x.name) || "Template",
    icon: s(x.icon) || "📋",
    framework: s(x.framework), phase: s(x.phase), grid: s(x.grid), description: String(x.description ?? ""),
    milestones: (x.milestones || []).filter(m => s(m.title)).map(m => ({ title: s(m.title), d: n(m.d) })),
    tasks: (x.tasks || []).filter(m => s(m.title)).map(m => ({ title: s(m.title), d: n(m.d), priority: Math.min(3, Math.max(0, n(m.priority ?? 1))), notes: String(m.notes ?? "") })),
    inputs: (x.inputs || []).filter(m => s(m.name)).map(m => ({ category: s(m.category), name: s(m.name), description: String(m.description ?? "").trim(), provider: s(m.provider), d: m.d === "" || m.d == null ? null : n(m.d) })),
    folders: cleanFolders(x.folders),
    outputs: (x.outputs || []).map(m => (typeof m === "string" ? { name: s(m) } : { name: s(m?.name) })).filter(m => m.name),
  };
}

/** sub-folder list (array, or text with one path per line) → unique relative paths with "/" ; "..", absolute paths and characters Windows refuses are dropped */
export function cleanFolders(v) {
  const rows = Array.isArray(v) ? v : String(v ?? "").split(/\r?\n/);
  const out = [];
  for (const r of rows) {
    const parts = s(r).split(/[\\/]+/).map(x => x.trim()).filter(Boolean);
    if (!parts.length || parts.some(x => x === "." || x === ".." || /[:*?"<>|\x00-\x1f]/.test(x) || /[. ]$/.test(x))) continue;
    const p = parts.join("/");
    if (!out.some(o => o.toLowerCase() === p.toLowerCase())) out.push(p);
  }
  return out;
}

/** a name usable as a folder name (Windows rules) */
export const folderName = name => s(name).replace(/[\\/:*?"<>|\x00-\x1f]+/g, " ").replace(/\s+/g, " ").replace(/[. ]+$/, "").trim() || "Project";

/** where the folder structure goes: project folder = root/name, sub-folders below it. `rels` are relative to `root` (what fs_ensure_dirs creates). */
export function planFolders(root, name, folders) {
  const r = s(root).replace(/[\\/]+$/, "");
  const sep = r.includes("\\") || /^[A-Za-z]:/.test(r) ? "\\" : "/";
  const base = folderName(name);
  return { root: r, dir: r + sep + base, rels: [base, ...cleanFolders(folders).map(f => base + "/" + f)] };
}

/** a project (+ its tasks and inputs) → template; dates become days from the earliest date */
export function captureTemplate(project, tasks, inputs, name, today, docs = []) {
  const dates = [...(project.milestones || []).map(m => m.date), ...tasks.map(x => x.due), ...inputs.map(x => x.due)].filter(Boolean).sort();
  const base = dates[0] || today;
  return cleanTemplate({
    id: "o" + Date.now().toString(36), name, phase: project.phase, framework: project.framework, grid: project.grid, description: project.description,
    milestones: (project.milestones || []).filter(m => m.date).map(m => ({ title: m.title, d: days(base, m.date) })),
    tasks: tasks.map(x => ({ title: x.title, notes: String(x.notes || "").replace(/\[x\]/gi, "[ ]"), priority: x.priority ?? 1, d: x.due ? days(base, x.due) : 7 })),
    inputs: inputs.map(x => ({ category: x.category, name: x.name, description: x.description, provider: x.provider, d: x.due ? days(base, x.due) : null })),
    outputs: [...new Set([...(project.expect?.outputs || []), ...docs.map(d => d.title)].map(s).filter(Boolean))].map(name => ({ name })),
  });
}

/** template + start date → what to create. Inputs always start as "missing"; a day offset becomes the due date.
 *  `expect` = what the project is later checked against (template name, expected output documents, input names). */
export function instantiate(tpl, start, projectId = "", t0 = Date.now()) {
  const outputs = (tpl.outputs || []).map(x => s(x.name ?? x)).filter(Boolean), inputNames = (tpl.inputs || []).map(x => s(x.name)).filter(Boolean);
  return {
    expect: outputs.length || inputNames.length ? { tpl: tpl.name || "", outputs, inputs: inputNames } : null,
    milestones: (tpl.milestones || []).map((m, i) => ({ id: "m" + t0.toString(36) + i, title: m.title, date: plus(start, m.d), done: false })),
    tasks: (tpl.tasks || []).map((x, i) => ({ title: x.title, notes: x.notes || "", priority: x.priority ?? 1, status: "todo", due: plus(start, x.d), projectId, order: t0 + i })),
    inputs: (tpl.inputs || []).map((x, i) => ({ projectId, category: x.category || "", name: x.name, description: x.description || "", provider: x.provider || "", status: "missing", due: x.d == null ? "" : plus(start, x.d), order: i + 1 })),
    folders: cleanFolders(tpl.folders),
  };
}

const key = v => s(v).toLowerCase();

/** template → only what a project does not have yet (same title / input name = already there). Used by "fill from a template" on an existing project. */
export function missingParts(tpl, start, have, projectId = "", t0 = Date.now()) {
  const all = instantiate(tpl, start, projectId, t0);
  const ms = new Set((have.milestones || []).map(m => key(m.title)));
  const ts = new Set((have.tasks || []).map(x => key(x.title)));
  const is = new Set((have.inputs || []).map(x => key(x.name)));
  const maxOrder = Math.max(0, ...(have.inputs || []).map(x => Number(x.order) || 0));
  return {
    milestones: all.milestones.filter(m => !ms.has(key(m.title))),
    tasks: all.tasks.filter(x => !ts.has(key(x.title))),
    inputs: all.inputs.filter(x => !is.has(key(x.name))).map((x, i) => ({ ...x, order: maxOrder + i + 1 })),
    folders: all.folders,
  };
}

const STOP = new Set(["type", "grid", "code", "national", "the", "and", "study"]);
const tokens = v => new Set(key(v).split(/[^a-z0-9]+/).filter(x => x.length >= 3 && !STOP.has(x)));

/** the template that fits a project's grid code best (G99 → G99 template, "NC RfG Type C" → RfG template); "" = none */
export function suggestTemplate(project, templates) {
  const f = tokens(project?.framework);
  if (!f.size) return "";
  let best = "", score = 0;
  for (const x of templates || []) {
    if (!x.id) continue;
    const k = [...tokens(x.framework)].filter(w => f.has(w)).length;
    if (k > score) { best = x.id; score = k; }
  }
  return best;
}
/** rows of an input template ([category, name, description, provider]) → template inputs */
export const inputsFromRows = rows => rows.map(r => ({ category: r[0] || "", name: r[1] || "", description: r[2] || "", provider: r[3] || "", d: null }));

/** unique name among others: "Name", "Name (2)" … */
export function uniqueName(name, taken) {
  let out = name, k = 2;
  while (taken.includes(out)) out = `${name} (${k++})`;
  return out;
}
