import { test } from "node:test";
import assert from "node:assert/strict";
import { checklistOf, milestonesOf, tasksOf, inputsOf, hoursOf, openAssumptions, buildSlides, keyAction, daysBetween } from "../plugins/present/logic.js";

const TODAY = "2026-12-23"; // Wednesday
const P = { id: "p1", name: "Hill", status: "active", hoursBudget: 20, milestones: [
  { id: "m3", title: "Report", date: "2027-01-20" }, { id: "m1", title: "Model", date: "2026-12-10", done: true }, { id: "m2", title: "Data", date: "2026-12-15" },
  { id: "m4", title: "Draft", date: "2026-12-30" }, { id: "m5", title: "Sent", date: "2026-12-01", submitted: "2026-12-02" }, { id: "m6", title: "  " }] };

test("daysBetween", () => { assert.equal(daysBetween("2026-12-23", "2026-12-30"), 7); assert.equal(daysBetween("2026-12-23", "2026-12-20"), -3); });

test("checklistOf counts ticked and open items", () => {
  assert.deepEqual(checklistOf("a\n- [x] one\n- [ ] two\n* [X] three"), { done: 2, total: 3 });
  assert.equal(checklistOf("no list"), null); assert.equal(checklistOf(undefined), null);
});

test("milestones: sorted, states, only the first open future one is 'next', empty titles dropped", () => {
  const m = milestonesOf(P, TODAY);
  assert.deepEqual(m.map(x => x.id), ["m5", "m1", "m2", "m4", "m3"]);
  assert.deepEqual(m.map(x => x.state), ["done", "done", "late", "next", "later"]);
  assert.equal(m[3].days, 7); assert.equal(m[2].days, -8);
  assert.equal(milestonesOf({}, TODAY).length, 0);
});

const tasks = [
  { id: "a", projectId: "p1", title: "A", status: "todo", due: "2026-12-20" },
  { id: "b", projectId: "p1", title: "B", status: "doing", due: "2026-12-24", notes: "- [x] x\n- [ ] y" },
  { id: "c", projectId: "p1", title: "C", status: "todo", due: "2026-12-28", priority: 1 },
  { id: "d", projectId: "p1", title: "D", status: "waiting" },
  { id: "e", projectId: "p1", title: "E", status: "done", due: "2026-12-01" },
  { id: "f", projectId: "p2", title: "other project", status: "todo" },
];
test("tasks: grouping, overdue first column, done excluded, percent", () => {
  const r = tasksOf({ tasks }, P, TODAY);
  assert.equal(r.total, 5); assert.equal(r.done, 1); assert.equal(r.open, 4); assert.equal(r.pct, 20);
  assert.deepEqual(r.late.rows.map(x => x.id), ["a"]); assert.equal(r.late.rows[0].late, true);
  assert.deepEqual(r.doing.rows.map(x => x.id), ["b"]); assert.deepEqual(r.doing.rows[0].check, { done: 1, total: 2 });
  assert.deepEqual(r.todo.rows.map(x => x.id), ["c"]); assert.deepEqual(r.waiting.rows.map(x => x.id), ["d"]);
});
test("tasks: limit and 'more'", () => {
  const many = Array.from({ length: 9 }, (_, i) => ({ id: "t" + i, projectId: "p1", title: "T" + i, status: "todo", due: "2027-01-0" + (i + 1) }));
  const r = tasksOf({ tasks: many }, P, TODAY, 4);
  assert.equal(r.todo.n, 9); assert.equal(r.todo.rows.length, 4); assert.equal(r.todo.more, 5); assert.equal(r.todo.rows[0].id, "t0");
});

test("inputs: received vs open, late first, n/a ignored", () => {
  const d = { inputs: [
    { id: "1", projectId: "p1", name: "SLD", status: "received" }, { id: "2", projectId: "p1", name: "Fault level", status: "requested", due: "2026-12-30" },
    { id: "3", projectId: "p1", name: "Harmonics", status: "requested", due: "2026-12-01" }, { id: "4", projectId: "p1", name: "x", status: "na" }, { id: "5", projectId: "p2", name: "other", status: "requested" }] };
  const r = inputsOf(d, P, TODAY);
  assert.equal(r.total, 3); assert.equal(r.received, 1); assert.equal(r.pct, 33);
  assert.deepEqual(r.open.map(x => x.id), ["3", "2"]); assert.equal(r.open[0].late, true);
});

test("hours: scope vs extra, budget percent, six Monday-based weeks", () => {
  const d = { time: [
    { projectId: "p1", date: "2026-12-23", hours: 4, kind: "scope" }, { projectId: "p1", date: "2026-12-21", hours: 2.55, kind: "scope" }, { projectId: "p1", date: "2026-12-15", hours: 3, kind: "extra" },
    { projectId: "p1", date: "2026-11-20", hours: 1, kind: "scope" }, { projectId: "p2", date: "2026-12-23", hours: 9, kind: "scope" }] };
  const r = hoursOf(d, P, TODAY);
  assert.equal(r.scope, 7.6); assert.equal(r.extra, 3); assert.equal(r.pct, 38);
  assert.equal(r.bars.length, 6); assert.equal(r.bars[5].from, "2026-12-21"); assert.equal(r.bars[5].h, 6.6); assert.equal(r.bars[4].h, 3);
  assert.equal(hoursOf({}, { id: "p1" }, TODAY).any, false);
});

test("assumptions: only open ones of this project", () => {
  const r = openAssumptions({ assumptions: [{ id: "1", projectId: "p1", text: "a" }, { id: "2", projectId: "p1", text: "b", status: "confirmed" }, { id: "3", projectId: "p2", text: "c" }] }, P);
  assert.equal(r.n, 1); assert.equal(r.rows[0].id, "1");
});

test("buildSlides: empty ones left out, client mode drops hours", () => {
  const data = { tasks, inputs: [], time: [{ projectId: "p1", date: TODAY, hours: 1 }], assumptions: [] };
  assert.deepEqual(buildSlides(data, P, TODAY).map(s => s.id), ["title", "milestones", "tasks", "hours"]);
  assert.deepEqual(buildSlides(data, P, TODAY, { client: true }).map(s => s.id), ["title", "milestones", "tasks"]);
  assert.deepEqual(buildSlides({}, { id: "x", name: "N" }, TODAY).map(s => s.id), ["title"]);
  assert.deepEqual(buildSlides({}, null, TODAY), []);
});

test("keyAction", () => {
  assert.equal(keyAction("ArrowRight"), "next"); assert.equal(keyAction(" "), "next"); assert.equal(keyAction("ArrowLeft"), "prev");
  assert.equal(keyAction("Escape"), "exit"); assert.equal(keyAction("f"), "full"); assert.equal(keyAction("C"), "client"); assert.equal(keyAction("d"), "theme");
  assert.equal(keyAction("3"), 2); assert.equal(keyAction("0"), null); assert.equal(keyAction("a"), null); assert.equal(keyAction("f", true), null);
  assert.equal(keyAction("Home"), "first"); assert.equal(keyAction("End"), "last");
});
