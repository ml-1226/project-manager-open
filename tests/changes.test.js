import { test } from "node:test";
import assert from "node:assert/strict";
import { diffRecord, mergeChanges } from "../src/modules/history/changes.js";

test("changes: only real changes are listed, bookkeeping fields and empty-vs-missing are ignored", () => {
  const old = { id: "t1", title: "A", status: "todo", due: "", notes: undefined, updated: 1, order: 5 };
  const ch = diffRecord(old, { id: "t1", title: "A", status: "done", due: null, notes: "", updated: 2, order: 9 });
  assert.deepEqual(ch, [{ k: "status", from: "todo", to: "done" }]);
});
test("changes: only keys of the saved record are compared (store merges partial saves)", () => {
  assert.deepEqual(diffRecord({ title: "A", status: "todo" }, { status: "doing" }), [{ k: "status", from: "todo", to: "doing" }]);
});
test("changes: lists show what was added and removed, by name", () => {
  const ch = diffRecord({ milestones: [{ name: "M1", date: "2026-12-01" }] }, { milestones: [{ name: "M1", date: "2026-12-05" }, { name: "M2", date: "2026-12-20" }] });
  assert.deepEqual(ch, [{ k: "milestones", add: ["M1 2026-12-05", "M2 2026-12-20"], del: ["M1 2026-12-01"] }]);
});
test("changes: long text is cut", () => {
  const [c] = diffRecord({ title: "x" }, { title: "y".repeat(500) });
  assert.ok(c.to.length < 200);
});
test("changes: quick edits merge – first old value, last new value; going back leaves nothing", () => {
  const a = [{ k: "title", from: "A", to: "AB" }, { k: "due", from: "", to: "2026-12-20" }];
  const m = mergeChanges(a, [{ k: "title", from: "AB", to: "ABC" }]);
  assert.deepEqual(m, [{ k: "title", from: "A", to: "ABC" }, { k: "due", from: "", to: "2026-12-20" }]);
  assert.deepEqual(mergeChanges([{ k: "status", from: "todo", to: "done" }], [{ k: "status", from: "done", to: "todo" }]), []);
});
test("changes: merging lists cancels add + remove of the same entry", () => {
  const m = mergeChanges([{ k: "milestones", add: ["M2"], del: [] }], [{ k: "milestones", add: [], del: ["M2"] }]);
  assert.deepEqual(m, []);
});
