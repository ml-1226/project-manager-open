// Study templates – pure helpers (no React): dates relative to the project start, capture a project as a template,
// turn a template into a project + tasks + required inputs, clean up what the editor produced.
// Template: { id, name, icon, framework, phase, grid, description, milestones: [{title, d}], tasks: [{title, d, priority, notes}],
//             inputs: [{category, name, description, provider, d}], outputs: [{name}] }   (d = days from the project start)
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
    outputs: (x.outputs || []).map(m => (typeof m === "string" ? { name: s(m) } : { name: s(m?.name) })).filter(m => m.name),
  };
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
  };
}

/** rows of an input template ([category, name, description, provider]) → template inputs */
export const inputsFromRows = rows => rows.map(r => ({ category: r[0] || "", name: r[1] || "", description: r[2] || "", provider: r[3] || "", d: null }));

/** unique name among others: "Name", "Name (2)" … */
export function uniqueName(name, taken) {
  let out = name, k = 2;
  while (taken.includes(out)) out = `${name} (${k++})`;
  return out;
}
