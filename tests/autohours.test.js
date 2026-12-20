import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyLedger, credit, mergeLedger, trimLedger, projectOfPath, decide, proposals, noteFor, roundQ, IDLE_MS, EXT_MS } from "../plugins/autohours/logic.js";

const projects = [{ id: "p1", name: "Hill", status: "active", folderPath: "C:\\Work\\Hill" }, { id: "p2", name: "Hill sub", status: "active", folderPath: "C:/Work/Hill/Sub/" }, { id: "p3", name: "Done", status: "done", folderPath: "C:\\Work\\Done" }];
const NOW = Date.parse("2026-12-18T12:00:00");

test("projectOfPath: folder prefix, deepest wins, case and slashes ignored, no partial names", () => {
  assert.equal(projectOfPath("c:\\work\\hill\\model.pfd", projects).id, "p1");
  assert.equal(projectOfPath("C:\\Work\\Hill\\Sub\\x.xlsx", projects).id, "p2");
  assert.equal(projectOfPath("C:\\Work\\Hillside\\x.xlsx", projects), null);
  assert.equal(projectOfPath("D:\\x.pfd", projects), null);
  assert.equal(projectOfPath("C:\\Work\\Hill", projects).id, "p1");
});

test("decide: in the app only with the window in front, not idle, on a project; outside after an opened file", () => {
  const base = { focused: true, idleMs: 1000, route: { view: "project", projectId: "p1" }, ext: null, now: NOW, projects };
  assert.deepEqual(decide(base), { pid: "p1", kind: "app" });
  assert.equal(decide({ ...base, idleMs: IDLE_MS + 1 }), null);
  assert.equal(decide({ ...base, route: { view: "today" } }), null);
  assert.equal(decide({ ...base, route: { view: "project", projectId: "p3" } }), null);          // finished project
  assert.equal(decide({ ...base, timerOn: true }), null);                                         // the stopwatch logs it
  const out = { ...base, focused: false, ext: { pid: "p2", at: NOW - 60e3 } };
  assert.deepEqual(decide(out), { pid: "p2", kind: "ext" });
  assert.equal(decide({ ...out, ext: { pid: "p2", at: NOW - EXT_MS - 1 } }), null);
  assert.equal(decide({ ...out, ext: null }), null);
});

test("credit / merge / trim", () => {
  const a = emptyLedger(), b = emptyLedger();
  credit(a, "2026-12-18", "p1", "app", 600); credit(a, "2026-12-18", "p1", "", 0, "C:\\Work\\Hill\\a.pfd"); credit(a, "2026-12-18", "p1", "", 0, "a.pfd");
  credit(b, "2026-12-18", "p1", "app", 1200, "b.xlsx"); credit(b, "2026-10-01", "p1", "app", 60); b.dismissed["2026-10-01|p1"] = 1; credit(b, "2026-12-17", "", "app", 5);
  assert.deepEqual(a.days["2026-12-18"].p1.files, ["a.pfd"]);
  const m = mergeLedger(a, b);
  assert.equal(m.days["2026-12-18"].p1.app, 1200);                                                // the larger one, not the sum (two copies of one record)
  assert.deepEqual(m.days["2026-12-18"].p1.files, ["a.pfd", "b.xlsx"]);
  assert.ok(!m.days["2026-12-17"]);
  trimLedger(m, "2026-12-18");
  assert.ok(!m.days["2026-10-01"] && !m.dismissed["2026-10-01|p1"] && m.days["2026-12-18"]);
  assert.equal(mergeLedger(null, undefined).v, 1);
});

test("proposals: tracked − logged, quarters, ≥ 15 min, dismissed and unknown projects left out, notes from the day's tasks", () => {
  const L = emptyLedger();
  credit(L, "2026-12-18", "p1", "app", 2.2 * 3600); credit(L, "2026-12-18", "p1", "ext", 0.5 * 3600, "model.pfd");
  credit(L, "2026-12-17", "p1", "app", 10 * 60);                                                  // 10 min – too little
  credit(L, "2026-12-16", "p2", "app", 3600); L.dismissed["2026-12-16|p2"] = 1;
  credit(L, "2026-12-15", "gone", "app", 3600);
  credit(L, "2026-12-01", "p1", "app", 3600);                                                     // out of the 7 days
  const data = { projects, tasks: [{ id: "t", projectId: "p1", title: "PPC model", updated: Date.parse("2026-12-18T09:00:00") }], time: [{ projectId: "p1", date: "2026-12-18", hours: 1 }] };
  const list = proposals(data, L, { today: "2026-12-18" });
  assert.equal(list.length, 1);
  assert.equal(list[0].hours, 1.75);                                                              // 2.7 h − 1 h logged = 1.7 → 1.75
  assert.equal(list[0].logged, 1);
  assert.equal(list[0].note, "PPC model; model.pfd");
  data.time.push({ projectId: "p1", date: "2026-12-18", hours: 2 });
  assert.equal(proposals(data, L, { today: "2026-12-18" }).length, 0);                            // already logged
  assert.equal(roundQ(0.12), 0); assert.equal(roundQ(0.13), 0.25);
  assert.equal(noteFor(data, "p1", "2026-12-17", ["a", "b", "c", "d"]), "a; b; c");
});
