// Pre-submission completeness check – pure rules (no React, no AI): what is still missing before a project is closed
// or a milestone is submitted. A finding is { id, level: "warn" | "info", n, names: [..], tab } – the text comes from i18n.
//   project.expect = { tpl, outputs: ["Compliance report", …], inputs: ["SLD", …] }   (written when a project is created from a template)

const OPEN_IN = ["received", "na"];
const norm = s => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
const mine = (list, p) => (list || []).filter(x => x.projectId === p.id);
const files = v => (Array.isArray(v.files) && v.files.length ? v.files : v.file ? [{ path: v.file }] : []);
const sample = (list, k = 3) => list.slice(0, k);

/** expected outputs of the project: the template's deliverables the user may edit in the panel */
export const expectedOutputs = p => (p.expect?.outputs || []).map(x => String(x ?? "").trim()).filter(Boolean);

/** does a Document control entry cover the expected output? (name contained in the title / number or the other way round) */
export function docFor(name, docs) {
  const n = norm(name);
  if (!n) return null;
  return docs.find(d => { const a = norm(d.title), b = norm(d.docNo || d.idExternal || ""); return (a && (a.includes(n) || n.includes(a))) || (b && b.includes(n)); }) || null;
}

/**
 * kind "project-done": everything must be closed. kind "milestone": what should be ready by that milestone
 * (tasks due until its date, earlier milestones, inputs, comments, documents, expected outputs).
 */
export function runCheck(data, project, { kind = "project-done", milestone = null, today = "" } = {}) {
  const out = [];
  const add = (id, level, list, tab, extra = {}) => { if (list.length) out.push({ id, level, n: list.length, names: sample(list).map(x => (typeof x === "string" ? x : x.name || x.title || x.ref || "")).filter(Boolean), tab, ...extra }); };
  const ms = kind === "milestone" && milestone;

  // inputs
  const inputs = mine(data.inputs, project);
  add("inputs-open", "warn", inputs.filter(x => !OPEN_IN.includes(x.status)), "inputs");
  add("inputs-nofile", "info", inputs.filter(x => x.status === "received" && !files(x).length && !String(x.notes || "").trim()), "inputs");
  const have = new Set(inputs.map(x => norm(x.name)));
  add("inputs-gone", "info", (project.expect?.inputs || []).filter(n => n && !have.has(norm(n))), "inputs");

  // tasks and milestones
  const tasks = mine(data.tasks, project).filter(x => x.status !== "done");
  add("tasks-open", "warn", ms ? tasks.filter(x => x.due && milestone.date && x.due <= milestone.date) : tasks, "tasks", { late: tasks.filter(x => x.due && today && x.due < today).length });
  const msOpen = (project.milestones || []).filter(m => !m.done && !m.submitted && (!ms || (m.id !== milestone.id && m.date && milestone.date && m.date < milestone.date)));
  add("ms-open", "warn", msOpen, "overview");

  // comments of the DNO / TSO, questions to the client, compliance, simulation cases
  add("comments-open", "warn", mine(data.comments, project).filter(x => ["open", "work"].includes(x.status || "open")), "comments");
  add("rfi-open", "warn", mine(data.rfi, project).filter(x => x.status !== "answered"), "overview");
  add("compliance-open", "warn", mine(data.compliance, project).filter(x => !["ok", "na"].includes(x.status)), "compliance");
  add("sim-open", "warn", mine(data.simcases, project).filter(x => x.result !== "pass"), "simcases");

  // documents: every document has a revision, the last one is checked and approved and has files attached
  const docs = mine(data.docctl, project);
  add("doc-norev", "warn", docs.filter(d => !(d.revs || []).length).map(d => d.title || d.docNo || ""), "docctl");
  const last = d => (d.revs || [])[(d.revs || []).length - 1];
  add("doc-unsigned", "warn", docs.filter(d => last(d) && (!String(last(d).checked || "").trim() || !String(last(d).approved || "").trim())).map(d => d.title || d.docNo || ""), "docctl");
  add("doc-nofiles", "info", docs.filter(d => last(d) && !(last(d).files || []).length).map(d => d.title || d.docNo || ""), "docctl");

  // expected outputs from the study template
  const wanted = expectedOutputs(project);
  add("out-missing", "warn", wanted.filter(n => { const d = docFor(n, docs); return !d || !(d.revs || []).length; }), "docctl");
  if (!ms) add("out-unsent", "warn", wanted.filter(n => { const d = docFor(n, docs); return d && (d.revs || []).length && !(d.revs || []).some(r => r.submitted); }), "docctl");

  return out;
}

export const hasWarn = list => list.some(x => x.level === "warn");
export const summary = list => ({ warn: list.filter(x => x.level === "warn").length, info: list.filter(x => x.level === "info").length });
