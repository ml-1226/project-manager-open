import { test } from "node:test";
import assert from "node:assert/strict";
import { applyFilter, isActive, activeCount, loggedHours, estHours, EMPTY } from "../src/modules/tasks/filter.js";

const T = "2026-12-15";
const tasks = [
  { id: "a", title: "Štúdia G99 pre BESS", priority: 3, due: "2026-12-10", status: "todo", projectId: "p1" },
  { id: "b", title: "Review modelu", priority: 1, due: T, status: "doing", notes: "- [ ] skontrolovať Q(U)", projectId: "p2" },
  { id: "c", title: "Fakturácia", priority: 0, due: "", status: "done" },
  { id: "d", title: "Mail od TSO", priority: 2, due: "2026-12-20", status: "waiting", mail: { subject: "Pripomienky k PPS" }, myDay: T },
  { id: "e", title: "Staré hotové", priority: 3, due: "2026-12-01", status: "done" },
];
const ids = f => applyFilter(tasks, { ...EMPTY, ...f }, { today: T, projects: [{ id: "p1", name: "Solárna elektráreň" }, { id: "p2", name: "Wind" }] }).map(x => x.id).join("");

test("filter: empty filter returns everything and is inactive", () => {
  assert.equal(isActive(EMPTY), false);
  assert.equal(applyFilter(tasks, EMPTY), tasks);
  assert.equal(activeCount(EMPTY), 0);
});
test("filter: text ignores case and diacritics, all words must match, searches notes, mail subject and project name", () => {
  assert.equal(ids({ q: "studia bess" }), "a");
  assert.equal(ids({ q: "q(u)" }), "b");
  assert.equal(ids({ q: "pripomienky" }), "d");
  assert.equal(ids({ q: "solarna" }), "a");
  assert.equal(ids({ q: "g99 wind" }), "");
});
test("filter: overdue means open and before today; done tasks never count", () => {
  assert.equal(ids({ due: "late" }), "a");
  assert.equal(ids({ due: "today" }), "b");
  assert.equal(ids({ due: "week" }), "bd");
  assert.equal(ids({ due: "none" }), "c");
});
test("filter: priority set, mail, My day, hide done combine with AND", () => {
  assert.equal(ids({ prios: [3] }), "ae");
  assert.equal(ids({ prios: [3, 2] }), "ade");
  assert.equal(ids({ mail: true }), "d");
  assert.equal(ids({ myDay: true }), "d");
  assert.equal(ids({ hideDone: true }), "abd");
  assert.equal(ids({ hideDone: true, prios: [3] }), "a");
  assert.equal(activeCount({ ...EMPTY, q: " x ", prios: [1], due: "late", hideDone: true }), 4);
});
test("hours: logged per task and estimate parsing", () => {
  const time = [{ taskId: "a", hours: 1.5 }, { taskId: "a", hours: "2" }, { taskId: "b", hours: 9 }, { hours: 4 }];
  assert.equal(loggedHours(time, "a"), 3.5);
  assert.equal(loggedHours(undefined, "a"), 0);
  assert.equal(estHours("2,5"), 2.5);
  assert.equal(estHours(""), 0);
  assert.equal(estHours("abc"), 0);
});
