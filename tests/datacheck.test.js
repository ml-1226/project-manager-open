import { test } from "node:test";
import assert from "node:assert/strict";
import { rankByWords } from "../src/core/suggest.js";
import { dupTasks, mergeTasksPlan, dupInputs, removeInputsPlan, dupProjects, tasksNoProject, orphans, assignPlan, removeRowsPlan, deadProjectLinks, cleanLinksPlan, brokenRefs, clearFieldPlan, fileRefs, missingFiles, locate, relinkPlan, analyze, damage, packPlan } from "../plugins/datacheck/logic.js";

const projects = [{ id: "p1", name: "Hill Wind Farm", client: "Acme", folderPath: "D:\\P\\Hill" }, { id: "p2", name: "Solar Park Nord", status: "active" }, { id: "p3", name: "Old", status: "done" }];
const tasks = [
  { id: "a", projectId: "p1", title: "Voltage response", due: "2027-01-05", notes: "Q(U) droop", order: 1 },
  { id: "b", projectId: "p1", title: "  voltage  RESPONSE ", due: "2027-01-05", notes: "other note", order: 2 },
  { id: "c", projectId: "p1", title: "Voltage response", due: "2027-01-12", order: 3 },          // other date → not a duplicate
  { id: "d", projectId: "p2", title: "Voltage response", due: "2027-01-05", order: 4 },          // other project
  { id: "e", projectId: "", title: "Hill Wind Farm harmonics review", status: "todo" },
  { id: "f", projectId: "", title: "Call dentist", status: "todo" },
  { id: "g", projectId: "", title: "Hill done", status: "done" },
  { id: "h", projectId: "p1", title: "", order: 9 }, { id: "i", projectId: "p1", title: "", order: 10 },
  { id: "j", projectId: "gone", title: "Lost task", after: "zzz" },
];
const time = [{ id: "t1", projectId: "p1", taskId: "b", hours: 2 }, { id: "t2", projectId: "p1", taskId: "nope", hours: 1 }];

test("dupTasks: same project + title (ignoring case/spacing) + due; empty titles are ignored", () => {
  const r = dupTasks({ tasks, time });
  assert.equal(r.length, 1);
  assert.equal(r[0].keep.id, "b");                 // has logged hours → the richer one is kept
  assert.deepEqual(r[0].drop.map(t => t.id), ["a"]);
});

test("mergeTasksPlan: notes are kept, hours move, removed copy is in back", () => {
  const data = { tasks: [...tasks, { id: "k", projectId: "p1", title: "Next", after: "a" }], time };
  const f = dupTasks(data)[0];
  const p = mergeTasksPlan(data, f);
  const up = Object.fromEntries(p.up.map(u => [u.col, u.items]));
  assert.match(up.tasks.find(t => t.id === "b").notes, /other note[\s\S]*Q\(U\) droop/);
  assert.equal(up.tasks.find(t => t.id === "k").after, "b");
  assert.deepEqual(p.rm, [{ col: "tasks", ids: ["a"] }]);
  assert.ok(p.back.find(x => x.col === "tasks").items.some(t => t.id === "a"));
});

test("dupInputs: an empty copy can be removed, a filled one is only reported", () => {
  const inputs = [
    { id: "i1", projectId: "p1", name: "SLD", status: "received", files: [{ path: "x.pdf" }] },
    { id: "i2", projectId: "p1", name: "sld", status: "missing" },
    { id: "i3", projectId: "p2", name: "SLD", status: "missing" },
    { id: "i4", projectId: "p1", name: "Cable", status: "partial", notes: "a" }, { id: "i5", projectId: "p1", name: "Cable", status: "received", files: [{ path: "c.xlsx" }] },
  ];
  const r = dupInputs({ inputs });
  assert.equal(r.length, 2);
  const sld = r.find(x => x.title === "SLD");
  assert.equal(sld.keep.id, "i1"); assert.deepEqual(sld.drop.map(x => x.id), ["i2"]); assert.equal(sld.manual, false);
  assert.deepEqual(removeInputsPlan(sld).rm, [{ col: "inputs", ids: ["i2"] }]);
  const cab = r.find(x => x.title.startsWith("Cable"));
  assert.equal(cab.manual, true); assert.equal(cab.drop.length, 0);
});

test("dupProjects: by normalised name", () => {
  assert.equal(dupProjects({ projects: [...projects, { id: "p9", name: "hill  wind farm" }] }).length, 1);
  assert.equal(dupProjects({ projects }).length, 0);
});

test("tasksNoProject: open tasks only, suggestion from a word match among active projects", () => {
  const r = tasksNoProject({ tasks, projects }, rankByWords);
  assert.deepEqual(r.map(x => x.task.id).sort(), ["e", "f"]);
  assert.equal(r.find(x => x.task.id === "e").suggest, "p1");
  assert.equal(r.find(x => x.task.id === "f").suggest, "");
});

test("orphans + assign/remove plans", () => {
  const data = { projects, tasks, time: [...time, { id: "t3", projectId: "gone", hours: 1 }] };
  const o = orphans(data);
  assert.deepEqual(o.map(x => x.col).sort(), ["tasks", "time"]);
  const f = o.find(x => x.col === "tasks");
  assert.equal(assignPlan(f, "p2").up[0].items[0].projectId, "p2");
  assert.equal(assignPlan(f, "").up[0].items[0].projectId, "");
  assert.deepEqual(removeRowsPlan(f).rm, [{ col: "tasks", ids: ["j"] }]);
  assert.equal(orphans({ ...data, trash: [{ id: "x", projectId: "gone" }] }).find(x => x.col === "trash"), undefined);
});

test("deadProjectLinks + brokenRefs", () => {
  const data = { projects, tasks, time, standards: [{ id: "s1", projectIds: ["p1", "gone"] }, { id: "s2", projectIds: ["p1"] }] };
  const d = deadProjectLinks(data);
  assert.equal(d.length, 1);
  assert.deepEqual(cleanLinksPlan(data, d[0]).up[0].items[0].projectIds, ["p1"]);
  const b = brokenRefs(data);
  assert.deepEqual(b.map(x => x.field).sort(), ["after", "taskId"]);
  assert.equal(clearFieldPlan(b.find(x => x.field === "taskId")).up[0].items[0].taskId, "");
});

const data5 = {
  projects,
  inputs: [{ id: "i1", projectId: "p1", name: "SLD", files: [{ path: "D:\\P\\Hill\\In\\sld.pdf" }, { path: "D:\\P\\Hill\\ok.pdf" }] }, { id: "i2", projectId: "p1", name: "Old", file: "D:\\P\\old.pdf" }],
  standards: [{ id: "s1", code: "G99", files: [{ path: "C:\\N\\g99.pdf" }], primary: "C:\\N\\g99.pdf" }],
  docctl: [{ id: "d1", projectId: "p1", title: "Report", revs: [{ files: [{ path: "D:\\R\\rep.docx" }, { url: "https://x" }] }] }],
};
test("fileRefs / missingFiles / locate", () => {
  const refs = fileRefs(data5);
  assert.equal(refs.filter(r => r.kind === "input").length, 3);
  assert.equal(refs.filter(r => r.kind === "folder").length, 1);
  const miss = missingFiles(refs, [{ path: "D:\\P\\Hill\\In\\sld.pdf", exists: false }, { path: "d:/p/hill/ok.pdf", exists: true }, { path: "D:\\P\\old.pdf", exists: false }]);
  assert.deepEqual(miss.map(m => m.title).sort(), ["old.pdf", "sld.pdf"]);
  assert.equal(locate("D:\\P\\Hill\\In\\sld.pdf", ["D:\\X\\sld.pdf", "D:\\Z\\In\\SLD.pdf", "D:\\Z\\other.pdf"]), "D:\\Z\\In\\SLD.pdf");
  assert.equal(locate("a\\b.pdf", ["c\\d.pdf"]), "");
});

test("relinkPlan: input files, legacy file, standard primary, docctl revision, project folder", () => {
  const refs = fileRefs(data5);
  const up = (r, np) => relinkPlan(data5, r, np).up[0].items[0];
  const r1 = refs.find(r => r.path.endsWith("sld.pdf"));
  assert.deepEqual(up(r1, "E:\\sld.pdf").files.map(f => f.path), ["E:\\sld.pdf", "D:\\P\\Hill\\ok.pdf"]);
  assert.deepEqual(up(r1, null).files.map(f => f.path), ["D:\\P\\Hill\\ok.pdf"]);
  assert.equal(up(refs.find(r => r.path.endsWith("old.pdf")), null).file, "");
  const st = up(refs.find(r => r.kind === "standard"), "E:\\g99.pdf");
  assert.equal(st.primary, "E:\\g99.pdf"); assert.equal(st.files[0].path, "E:\\g99.pdf");
  const dc = up(refs.find(r => r.kind === "docctl"), null);
  assert.deepEqual(dc.revs[0].files, [{ url: "https://x" }]);
  assert.equal(up(refs.find(r => r.kind === "folder"), "").folderPath, "");
  const p = relinkPlan(data5, r1, null);
  assert.equal(p.back[0].items[0].files.length, 2);   // original kept for Undo
});

test("relinkPlan works on a finding made by missingFiles (refKind)", () => {
  const miss = missingFiles(fileRefs(data5), [{ path: "D:\\P\\Hill\\In\\sld.pdf", exists: false }, { path: "D:\\P\\Hill", exists: false }]);
  assert.equal(miss.length, 2);
  const f = miss.find(m => m.refKind === "input");
  assert.equal(f.kind, "missingFile");
  assert.deepEqual(relinkPlan(data5, f, "E:\\new.pdf").up[0].items[0].files.map(x => x.path), ["E:\\new.pdf", "D:\\P\\Hill\\ok.pdf"]);
  assert.equal(relinkPlan(data5, miss.find(m => m.refKind === "folder"), null).up[0].items[0].folderPath, "");
});

test("analyze + damage; packPlan merges by collection", () => {
  const all = analyze({ tasks, time, projects, inputs: [], standards: [] }, rankByWords);
  assert.ok(all.some(f => f.kind === "dupTask") && all.some(f => f.kind === "noProject") && all.some(f => f.kind === "orphan"));
  assert.equal(damage(all), all.filter(f => f.kind !== "noProject").length);
  const p = packPlan({ up: [{ col: "a", items: [1] }, { col: "a", items: [2] }], rm: [], back: [] });
  assert.deepEqual(p.up, [{ col: "a", items: [1, 2] }]);
  assert.deepEqual(analyze({}), []);
});
