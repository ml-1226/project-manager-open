import { test } from "node:test";
import assert from "node:assert/strict";
import { getSel, setSel, clearSel, setOrder, toggleSel, rangeSel, toggleMany, addDays, nextMonday, dueFor, tagsIn, tagPatch, planBulk } from "../src/modules/tasks/bulk.js";

const T = "2027-01-06"; // Wednesday
const sel = () => [...getSel()].sort().join("");

test("dates: nextMonday is always strictly later than today", () => {
  assert.equal(nextMonday("2027-01-06"), "2027-01-11"); // Wed
  assert.equal(nextMonday("2027-01-04"), "2027-01-11"); // Mon -> next week
  assert.equal(nextMonday("2027-01-10"), "2027-01-11"); // Sun
  assert.equal(nextMonday("2027-01-09"), "2027-01-11"); // Sat
  assert.equal(addDays("2027-01-30", 3), "2027-02-02");
});

test("dueFor: fixed days, clear, postpone from the later of due and today", () => {
  assert.equal(dueFor("today", "2027-02-01", T), T);
  assert.equal(dueFor("tomorrow", "", T), "2027-01-07");
  assert.equal(dueFor("monday", "2027-03-01", T), "2027-01-11");
  assert.equal(dueFor("clear", "2027-03-01", T), "");
  assert.equal(dueFor("+1d", "2027-01-20", T), "2027-01-21"); // future task: from its own date
  assert.equal(dueFor("+1w", "2027-01-20", T), "2027-01-27");
  assert.equal(dueFor("+1w", "2026-12-01", T), "2027-01-13"); // overdue: from today
  assert.equal(dueFor("+1d", "", T), "2027-01-07"); // no date: from today
  assert.equal(dueFor("+1m", "2027-01-31", T), "2027-02-28"); // end of month clamps
  assert.equal(dueFor("+1m", "", "2027-12-15"), "2028-01-15");
  assert.equal(dueFor("?", "2027-01-20", T), "2027-01-20");
});

test("selection: toggle, Shift range in board order, column toggle", () => {
  clearSel();
  setOrder(["a", "b", "c", "d", "e"]);
  toggleSel("b");
  assert.equal(sel(), "b");
  rangeSel("d");
  assert.equal(sel(), "bcd");
  rangeSel("a"); // anchor is now d: a..d
  assert.equal(sel(), "abcd");
  toggleMany(["a", "b", "c", "d"]); // all selected -> deselect
  assert.equal(sel(), "");
  toggleMany(["d", "e"]);
  assert.equal(sel(), "de");
  toggleMany(["c", "d", "e"]); // partly selected -> select all of it
  assert.equal(sel(), "cde");
  clearSel();
  assert.equal(sel(), "");
});

test("selection: a task that leaves the board leaves the selection", () => {
  clearSel();
  setOrder(["a", "b", "c"]);
  setSel(new Set(["a", "c"]), "c");
  setOrder(["a", "b"]); // c filtered out / moved to another project
  assert.equal(sel(), "a");
  rangeSel("zzz"); // unknown id falls back to toggle
  assert.equal(sel(), "azzz");
  clearSel();
});

test("tags: tagsIn counts, tagPatch adds / removes without duplicates", () => {
  const list = [{ tags: "PPC, FRT" }, { tags: "ppc" }, { tags: "" }, {}];
  assert.deepEqual(tagsIn(list), ["PPC", "FRT"]);
  assert.equal(tagPatch("add", "frt")({ tags: "PPC, FRT" }).tags, "PPC, FRT");
  assert.equal(tagPatch("add", "G99")({ tags: "PPC" }).tags, "PPC, G99");
  assert.equal(tagPatch("add", "G99")({}).tags, "G99");
  assert.equal(tagPatch("del", "ppc")({ tags: "PPC, FRT" }).tags, "FRT");
});

test("planBulk: skips no-ops, sends repeating-done and followed tasks through saveTask", () => {
  const all = [
    { id: "a", status: "todo", due: "2027-01-10" },
    { id: "b", status: "todo", due: "2027-01-10", repeat: "week" },
    { id: "c", status: "done", due: "", repeat: "week" },
    { id: "d", status: "todo", due: "2027-01-12", after: "a" },
  ];
  // done: a normal, b repeating (special), c already done (skipped)
  let r = planBulk([all[0], all[1], all[2]], all, () => ({ status: "done" }));
  assert.deepEqual(r.rest, [{ id: "a", status: "done" }]);
  assert.equal(r.special.length, 1);
  assert.equal(r.special[0].id, "b");
  assert.equal(r.special[0].status, "done");
  assert.equal(r.skipped, 1);
  // due shift: a is followed by d -> special; d itself is plain
  r = planBulk([all[0], all[3]], all, x => ({ due: dueFor("+1d", x.due, T) }));
  assert.deepEqual(r.special.map(x => x.id), ["a"]);
  assert.deepEqual(r.rest, [{ id: "d", due: "2027-01-13" }]);
  // same due again -> nothing to do
  r = planBulk([all[0]], all, x => ({ due: x.due }));
  assert.equal(r.skipped, 1);
  assert.equal(r.special.length + r.rest.length, 0);
  // clearing an already empty due is a no-op (undefined vs "")
  r = planBulk([all[2]], all, () => ({ due: "" }));
  assert.equal(r.skipped, 1);
});
