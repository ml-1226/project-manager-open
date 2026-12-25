import { test } from "node:test";
import assert from "node:assert/strict";
import { linesOf, newRun, progress, forProject, openCount, toggle, setText, removeItem, addItem, toMarkdown, presets } from "../plugins/checklists/logic.js";

let n = 0; const id = () => "i" + ++n;

test("linesOf: one item per line, bullets / numbers / empty lines dropped", () => {
  assert.deepEqual(linesOf("a\n\n- b\r\n* c\n[ ] d\n[x] e\n1. f\n  2) g  "), ["a", "b", "c", "d", "e", "f", "g"]);
  assert.deepEqual(linesOf(null), []);
});
test("newRun copies the template, items start undone", () => {
  const r = newRun({ id: "t1", name: "Check", items: ["a", "b"] }, "p1", { now: 5, id });
  assert.deepEqual(r, { projectId: "p1", listId: "t1", name: "Check", created: 5, items: [{ id: "i1", text: "a", done: false, on: "" }, { id: "i2", text: "b", done: false, on: "" }] });
});
test("progress", () => {
  assert.deepEqual(progress({ items: [] }), { done: 0, total: 0, pct: 0, complete: false });
  assert.deepEqual(progress({ items: [{ done: true }, { done: false }, { done: true }] }), { done: 2, total: 3, pct: 67, complete: false });
  assert.equal(progress({ items: [{ done: true }] }).complete, true);
});
test("forProject: unfinished first, newest first; openCount", () => {
  const runs = [
    { id: "a", projectId: "p1", created: 1, items: [{ done: true }] },
    { id: "b", projectId: "p1", created: 2, items: [{ done: false }] },
    { id: "c", projectId: "p1", created: 3, items: [{ done: false }] },
    { id: "d", projectId: "p2", created: 4, items: [{ done: false }] },
  ];
  assert.deepEqual(forProject(runs, "p1").map(r => r.id), ["c", "b", "a"]);
  assert.equal(openCount(runs, "p1"), 2);
});
test("item edits do not mutate the run", () => {
  const run = { items: [{ id: "x", text: "a", done: false, on: "" }, { id: "y", text: "b", done: true, on: "2026-12-01" }] };
  const t1 = toggle(run, "x", "2026-12-25"); assert.deepEqual(t1[0], { id: "x", text: "a", done: true, on: "2026-12-25" }); assert.equal(run.items[0].done, false);
  assert.deepEqual(toggle(run, "y", "2026-12-25")[1], { id: "y", text: "b", done: false, on: "" });
  assert.equal(setText(run, "x", "z")[0].text, "z");
  assert.deepEqual(removeItem(run, "x").map(i => i.id), ["y"]);
  assert.equal(addItem(run, "  new ", id).at(-1).text, "new"); assert.equal(addItem(run, "   ", id).length, 2);
});
test("markdown", () => {
  const md = toMarkdown({ name: "L", items: [{ text: "a", done: true, on: "2026-12-25" }, { text: "b", done: false }] });
  assert.match(md, /^## L \(1\/2\)/); assert.match(md, /- \[x\] a _\(2026-12-25\)_/); assert.match(md, /- \[ \] b/);
});
test("presets: both languages, fresh copies", () => {
  assert.equal(presets("sk").length, presets("en").length);
  const p = presets("en"); p[0].items.push("x"); assert.notEqual(presets("en")[0].items.length, p[0].items.length);
});
