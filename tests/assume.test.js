import { test } from "node:test";
import assert from "node:assert/strict";
import { forProject, counts, nextStatus, statusPatch, filterRows, toMarkdown, askMail, sheetOf, kindOf, statusOf } from "../plugins/assume/logic.js";

const list = [
  { id: "a", projectId: "p1", text: "Inverter 4.2 MVA | per catalogue", status: "confirmed", by: "DNO", on: "2026-12-01", source: "mail 1 Dec", created: 2 },
  { id: "b", projectId: "p1", kind: "decision", text: "Study at 33 kV PCC", status: "open", created: 1 },
  { id: "c", projectId: "p1", text: "Cable length 2 km\nassumed", status: "rejected", created: 3 },
  { id: "d", projectId: "p1", text: "Weak grid SCR 3", created: 4 },
  { id: "e", projectId: "p2", text: "other project", status: "open" },
];

test("forProject: only this project, open first, then confirmed, then rejected", () => {
  assert.deepEqual(forProject(list, "p1").map(r => r.id), ["b", "d", "a", "c"]);
  assert.deepEqual(forProject(null, "p1"), []);
});
test("defaults and counts", () => {
  assert.equal(kindOf({}), "assumption"); assert.equal(statusOf({ status: "weird" }), "open");
  assert.deepEqual(counts(list, "p1"), { open: 2, confirmed: 1, rejected: 1, total: 4 });
});
test("status cycle and patch", () => {
  assert.equal(nextStatus("open"), "confirmed"); assert.equal(nextStatus("confirmed"), "rejected"); assert.equal(nextStatus("rejected"), "open"); assert.equal(nextStatus("x"), "confirmed");
  assert.deepEqual(statusPatch({}, "confirmed", "2026-12-25"), { status: "confirmed", on: "2026-12-25", by: "" });
  assert.deepEqual(statusPatch({ on: "2026-12-01", by: "DNO" }, "rejected", "2026-12-25"), { status: "rejected", on: "2026-12-01", by: "DNO" });
  assert.deepEqual(statusPatch({ on: "2026-12-01", by: "DNO" }, "open", "2026-12-25"), { status: "open", on: "", by: "" });
});
test("filters", () => {
  const rows = forProject(list, "p1");
  assert.deepEqual(filterRows(rows, "open").map(r => r.id), ["b", "d"]);
  assert.deepEqual(filterRows(rows, "decision").map(r => r.id), ["b"]);
  assert.equal(filterRows(rows, "all").length, 4);
});
test("markdown table escapes pipes and line breaks", () => {
  const md = toMarkdown(forProject(list, "p1"), { lang: "en", project: "Hill" });
  assert.match(md, /^## Assumptions and decisions – Hill/);
  assert.match(md, /Inverter 4\.2 MVA \\\| per catalogue/);
  assert.match(md, /Cable length 2 km assumed/);
  assert.equal(md.split("\n").filter(l => l.startsWith("| ")).length, 6); // header + separator + 4 rows
  assert.match(toMarkdown([], { lang: "sk" }), /Žiadne záznamy/);
});
test("ask mail lists only the open ones, null when nothing waits", () => {
  const m = askMail(forProject(list, "p1"), { lang: "en", project: "Hill", name: "Martin" });
  assert.match(m.body, /1\. Study at 33 kV PCC/); assert.match(m.body, /2\. Weak grid SCR 3/); assert.doesNotMatch(m.body, /Inverter/); assert.match(m.body, /Martin$/);
  assert.equal(m.subject, "Hill: Assumptions and decisions");
  assert.equal(askMail([{ status: "confirmed", text: "x" }], {}), null);
});
test("sheet: header row + one row per record, sheet name ≤ 31", () => {
  const s = sheetOf(forProject(list, "p1"), { lang: "sk", project: "Hill" });
  assert.ok(s.name.length <= 31); assert.equal(Math.max(...s.cells.map(c => c.r)), 7);
  assert.equal(s.cells.filter(c => c.r === 3).length, 8);
});
