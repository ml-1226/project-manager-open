import { test } from "node:test";
import assert from "node:assert/strict";
import { runCheck, docFor, expectedOutputs, summary } from "../plugins/precheck/logic.js";
import { cleanTemplate, captureTemplate, instantiate } from "../src/modules/ptemplates/tpl.js";

const p = { id: "p1", name: "Wind", milestones: [{ id: "m1", title: "Draft", date: "2026-02-01" }, { id: "m2", title: "Final", date: "2026-03-01" }], expect: { tpl: "G99", outputs: ["Compliance report"], inputs: ["SLD", "Fault level"] } };
const T = "2026-02-10";
const ids = l => l.map(x => x.id).sort();

test("empty project with nothing expected has no findings", () => {
  assert.deepEqual(runCheck({}, { id: "x", name: "X" }, { today: T }), []);
});

test("project-done lists open inputs, tasks, milestones, comments, outputs", () => {
  const data = {
    inputs: [{ projectId: "p1", name: "SLD", status: "missing" }, { projectId: "p1", name: "Cable", status: "received", files: [{ path: "a.pdf" }] }, { projectId: "p2", name: "Other", status: "missing" }],
    tasks: [{ projectId: "p1", title: "Model", status: "todo", due: "2026-02-01" }, { projectId: "p1", title: "Done", status: "done" }],
    comments: [{ projectId: "p1", ref: "1", status: "open" }, { projectId: "p1", ref: "2", status: "answered" }],
    compliance: [{ projectId: "p1", name: "FRT", status: "ok" }, { projectId: "p1", name: "LFSM", status: "open" }],
  };
  const r = runCheck(data, p, { today: T });
  assert.deepEqual(ids(r), ["comments-open", "compliance-open", "inputs-gone", "inputs-open", "ms-open", "out-missing", "tasks-open"]);
  const f = id => r.find(x => x.id === id);
  assert.equal(f("inputs-open").n, 1); assert.deepEqual(f("inputs-open").names, ["SLD"]);
  assert.equal(f("tasks-open").late, 1);
  assert.deepEqual(f("inputs-gone").names, ["Fault level"]); // template input that was deleted from the project
  assert.equal(f("inputs-gone").level, "info");
  assert.equal(f("ms-open").n, 2);
  assert.deepEqual(summary(r), { warn: 6, info: 1 });
});

test("received input without file or note is an info; a note is enough", () => {
  const r = runCheck({ inputs: [{ projectId: "p1", name: "A", status: "received" }, { projectId: "p1", name: "B", status: "received", notes: "by mail" }, { projectId: "p1", name: "SLD", status: "na" }, { projectId: "p1", name: "Fault level", status: "na" }] }, p, { today: T });
  const f = r.find(x => x.id === "inputs-nofile");
  assert.deepEqual(f.names, ["A"]);
  assert.equal(f.level, "info");
});

test("milestone kind: only tasks until its date and earlier milestones", () => {
  const data = { tasks: [{ projectId: "p1", title: "Early", status: "todo", due: "2026-02-20" }, { projectId: "p1", title: "Late", status: "todo", due: "2026-04-01" }, { projectId: "p1", title: "Nodate", status: "todo" }] };
  const m2 = p.milestones[1];
  const r = runCheck(data, p, { kind: "milestone", milestone: m2, today: T });
  assert.deepEqual(r.find(x => x.id === "tasks-open").names, ["Early"]);
  assert.deepEqual(r.find(x => x.id === "ms-open").names, ["Draft"]); // Final itself is not counted
  const r1 = runCheck(data, p, { kind: "milestone", milestone: p.milestones[0], today: T });
  assert.equal(r1.find(x => x.id === "tasks-open"), undefined);
  assert.equal(r1.find(x => x.id === "ms-open"), undefined);
});

test("documents: expected output found by title or number; revisions must be checked, approved, have files and be sent", () => {
  const q = { ...p, milestones: [], expect: { outputs: ["compliance REPORT"] } };
  const mk = revs => ({ docctl: [{ projectId: "p1", title: "G99 Compliance Report", revs }] });
  assert.equal(docFor("Compliance report", mk([]).docctl).title, "G99 Compliance Report");
  assert.equal(docFor("Final", mk([]).docctl), null);
  assert.deepEqual(ids(runCheck(mk([]), q, { today: T })), ["doc-norev", "out-missing"]);
  const unsent = runCheck(mk([{ rev: "1", checked: "AB", approved: "", files: [] }]), q, { today: T });
  assert.deepEqual(ids(unsent), ["doc-nofiles", "doc-unsigned", "out-unsent"]);
  // submitting the milestone itself: the document is not "unsent" yet
  assert.equal(runCheck(mk([{ rev: "1", checked: "AB", approved: "CD", files: [{ path: "x" }] }]), q, { kind: "milestone", milestone: p.milestones[1], today: T }).some(x => x.id === "out-unsent"), false);
  assert.deepEqual(runCheck(mk([{ rev: "1", checked: "AB", approved: "CD", files: [{ path: "x" }], submitted: "2026-02-05" }]), q, { today: T }), []);
});

test("simulation cases and RFI", () => {
  const r = runCheck({ simcases: [{ projectId: "p1", name: "FRT", result: "pass" }, { projectId: "p1", name: "LFSM", result: "pending" }], rfi: [{ projectId: "p1", status: "open" }, { projectId: "p1", status: "answered" }] }, { id: "p1", name: "W" }, { today: T });
  assert.deepEqual(ids(r), ["rfi-open", "sim-open"]);
});

test("template outputs: clean, capture, instantiate", () => {
  const c = cleanTemplate({ name: "T", outputs: [{ name: " Report " }, { name: "" }, "Model"] });
  assert.deepEqual(c.outputs, [{ name: "Report" }, { name: "Model" }]);
  const r = instantiate(cleanTemplate({ name: "G99", outputs: [{ name: "Report" }], inputs: [{ name: "SLD" }] }), "2026-01-01", "p", 1);
  assert.deepEqual(r.expect, { tpl: "G99", outputs: ["Report"], inputs: ["SLD"] });
  assert.equal(instantiate(cleanTemplate({ name: "Empty" }), "2026-01-01", "p", 1).expect, null);
  const tpl = captureTemplate({ expect: { outputs: ["Report"] }, milestones: [] }, [], [], "N", "2026-01-01", [{ title: "Report" }, { title: "Memo" }]);
  assert.deepEqual(tpl.outputs, [{ name: "Report" }, { name: "Memo" }]);
  assert.deepEqual(expectedOutputs({ expect: { outputs: [" A ", "", null] } }), ["A"]);
});
