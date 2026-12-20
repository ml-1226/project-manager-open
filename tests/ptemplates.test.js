import { test } from "node:test";
import assert from "node:assert/strict";
import { plus, days, cleanTemplate, captureTemplate, instantiate, inputsFromRows, uniqueName, cleanFolders, folderName, planFolders, missingParts, suggestTemplate } from "../src/modules/ptemplates/tpl.js";
import { builtinTemplates } from "../src/modules/ptemplates/builtin.js";

test("dates: plus / days are inverse and cross month ends", () => {
  assert.equal(plus("2026-01-30", 3), "2026-02-02");
  assert.equal(plus("2026-03-01", -1), "2026-02-28");
  assert.equal(days("2026-01-30", "2026-02-02"), 3);
});

test("cleanTemplate drops empty rows, coerces numbers, clamps priority", () => {
  const c = cleanTemplate({ name: "  ", milestones: [{ title: " M ", d: "14" }, { title: "" }], tasks: [{ title: "T", d: "x", priority: 9 }, { title: " " }], inputs: [{ name: "SLD", category: " Grid ", d: "" }, { name: "" }, { name: "Z", d: "5" }] });
  assert.equal(c.name, "Template");
  assert.deepEqual(c.milestones, [{ title: "M", d: 14 }]);
  assert.deepEqual(c.tasks, [{ title: "T", d: 0, priority: 3, notes: "" }]);
  assert.deepEqual(c.inputs.map(i => [i.category, i.name, i.d]), [["Grid", "SLD", null], ["", "Z", 5]]);
});

test("instantiate: relative days become dates, inputs start as missing with due only when given", () => {
  const tpl = cleanTemplate({ milestones: [{ title: "Draft", d: 10 }], tasks: [{ title: "Model", d: 3, priority: 2 }], inputs: [{ category: "Grid", name: "SLD", provider: "DNO", d: 7 }, { category: "Grid", name: "Fault level" }] });
  const r = instantiate(tpl, "2026-02-25", "p1", 1000);
  assert.equal(r.milestones[0].date, "2026-03-07");
  assert.equal(r.tasks[0].due, "2026-02-28");
  assert.equal(r.tasks[0].projectId, "p1");
  assert.deepEqual(r.inputs.map(i => [i.name, i.status, i.due, i.provider]), [["SLD", "missing", "2026-03-04", "DNO"], ["Fault level", "missing", "", ""]]);
});

test("captureTemplate + instantiate with the same start reproduces the dates; done checklist items reset", () => {
  const project = { milestones: [{ title: "M", date: "2026-03-10" }], phase: "P", framework: "G99" };
  const tasks = [{ title: "T", due: "2026-03-01", notes: "- [x] a\n- [ ] b", priority: 2 }, { title: "no date" }];
  const inputs = [{ category: "Grid", name: "SLD", due: "2026-03-05", status: "received", provider: "DNO" }];
  const tpl = captureTemplate(project, tasks, inputs, "My", "2026-01-01");
  assert.equal(tpl.milestones[0].d, 9);
  assert.equal(tpl.tasks[0].notes, "- [ ] a\n- [ ] b");
  assert.equal(tpl.tasks[1].d, 7);
  assert.equal(tpl.inputs[0].d, 4);
  const r = instantiate(tpl, "2026-03-01", "x", 1);
  assert.equal(r.milestones[0].date, "2026-03-10");
  assert.equal(r.inputs[0].due, "2026-03-05");
  assert.equal(r.inputs[0].status, "missing");
});

test("input template rows and unique names", () => {
  assert.deepEqual(inputsFromRows([["A", "B", "C", "D"], ["x", "y"]]), [{ category: "A", name: "B", description: "C", provider: "D", d: null }, { category: "x", name: "y", description: "", provider: "", d: null }]);
  assert.equal(uniqueName("G99", ["G99", "G99 (2)"]), "G99 (3)");
  assert.equal(uniqueName("New", ["G99"]), "New");
});

test("cleanFolders: normalises separators, drops unsafe and duplicate paths", () => {
  assert.deepEqual(cleanFolders("a\\b\n..\nx/../y\nC:\n ok / sub \nA/B\n\n"), ["a/b", "ok/sub"]);
  assert.deepEqual(cleanFolders(["01 In", "01 in", "bad?name", "end."]), ["01 In"]);
  assert.deepEqual(cleanFolders(null), []);
  assert.deepEqual(cleanTemplate({ name: "x", folders: "a\nb/c" }).folders, ["a", "b/c"]);
});

test("planFolders: project folder + sub-folders below root, Windows and POSIX roots", () => {
  assert.equal(folderName('Hill: Wind/Farm.'), "Hill Wind Farm");
  assert.equal(folderName("  "), "Project");
  const w = planFolders("D:\\Projects\\", "Hill", ["01 In/Grid", "02 Model"]);
  assert.equal(w.dir, "D:\\Projects\\Hill");
  assert.deepEqual(w.rels, ["Hill", "Hill/01 In/Grid", "Hill/02 Model"]);
  assert.equal(planFolders("/home/m/p", "A", []).dir, "/home/m/p/A");
});

test("built-in templates: every study type brings tasks, inputs and folders; instantiate passes folders on", () => {
  for (const sk of [true, false]) {
    const list = builtinTemplates(sk);
    assert.deepEqual(list.map(x => x.id), ["b-g99", "b-rfg", "b-small"]);
    for (const x of list) { assert.ok(x.builtin && x.tasks.length && x.inputs.length && x.folders.length, x.id); assert.equal(new Set(x.inputs.map(i => i.name)).size, x.inputs.length, "unique input names " + x.id); }
  }
  const g99 = builtinTemplates(false)[0];
  assert.equal(g99.framework, "G99");
  const r = instantiate(g99, "2026-03-01", "p", 1);
  assert.equal(r.folders.length, g99.folders.length);
  assert.ok(r.inputs.every(i => i.status === "missing" && i.projectId === "p"));
});

test("missingParts: adds only what the project lacks (case-insensitive), inputs continue the order", () => {
  const tpl = cleanTemplate({ milestones: [{ title: "Draft", d: 10 }, { title: "Final", d: 20 }], tasks: [{ title: "Model", d: 3 }, { title: "Report", d: 9 }], inputs: [{ name: "SLD" }, { name: "Fault level" }], folders: ["a"] });
  const have = { milestones: [{ title: "draft" }], tasks: [{ title: "MODEL" }], inputs: [{ name: "sld", order: 7 }] };
  const r = missingParts(tpl, "2026-03-01", have, "p", 1);
  assert.deepEqual(r.milestones.map(m => m.title), ["Final"]);
  assert.deepEqual(r.tasks.map(x => x.title), ["Report"]);
  assert.deepEqual(r.inputs.map(i => [i.name, i.order]), [["Fault level", 8]]);
  assert.deepEqual(r.folders, ["a"]);
  const again = missingParts(tpl, "2026-03-01", { milestones: tpl.milestones.map(m => ({ title: m.title })), tasks: tpl.tasks, inputs: tpl.inputs }, "p");
  assert.equal(again.milestones.length + again.tasks.length + again.inputs.length, 0);
});

test("suggestTemplate: matches the grid code of the project to a template", () => {
  const b = builtinTemplates(false);
  assert.equal(suggestTemplate({ framework: "G99" }, b), "b-g99");
  assert.equal(suggestTemplate({ framework: "NC RfG Type C / national grid code" }, b), "b-rfg");
  assert.equal(suggestTemplate({ framework: "" }, b), "");
  assert.equal(suggestTemplate({ framework: "P28" }, b), "");
});
