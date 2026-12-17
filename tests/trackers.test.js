import { test } from "node:test";
import assert from "node:assert/strict";
import { inputRows, inputSummary, commentRows, commentSummary, groupByProject, inputPatch, requestGroups, emptyFilter } from "../plugins/trackers/logic.js";

const projects = [{ id: "p1", name: "Wind", status: "active" }, { id: "p2", name: "Alfa", status: "active" }, { id: "p3", name: "Old", status: "done" }];
const T = "2026-12-15";
const inputs = [
  { id: "i1", projectId: "p1", name: "SLD", status: "missing", due: "2026-12-10", provider: "DNO" },
  { id: "i2", projectId: "p1", name: "Fault levels", status: "requested", requested: "2026-12-01", provider: "DNO" },
  { id: "i3", projectId: "p1", name: "Converter data", status: "received" },
  { id: "i4", projectId: "p2", name: "Transformer", status: "partial", due: "2026-12-30", provider: "EPC" },
  { id: "i5", projectId: "p2", name: "Spare", status: "na" },
  { id: "i6", projectId: "p3", name: "Archived input", status: "missing" },
  { id: "i7", projectId: "gone", name: "Orphan", status: "missing" },
];
const data = { projects, inputs };
const names = f => inputRows(data, { ...emptyFilter(), ...f }, T).map(r => r.name).join("|");

test("inputs: open only by default, closed projects and orphans never show, sorted by project then late first", () => {
  assert.equal(names({}), "Transformer|SLD|Fault levels");
  assert.equal(names({ openOnly: false }), "Transformer|Spare|SLD|Fault levels|Converter data");
});
test("inputs: late, chase (requested >= 7 days), provider, status and text filters", () => {
  assert.equal(names({ late: true }), "SLD");
  assert.equal(names({ chase: true }), "Fault levels");
  assert.equal(names({ provider: "EPC" }), "Transformer");
  assert.equal(names({ status: "received" }), "Converter data");
  assert.equal(names({ q: "alfa" }), "Transformer");
  const r = inputRows(data, emptyFilter(), T).find(x => x.name === "Fault levels");
  assert.equal(r.waiting, 14);
});
test("inputs: summary counts, percent excludes N/A", () => {
  const s = inputSummary(inputRows(data, { ...emptyFilter(), openOnly: false }, T));
  assert.deepEqual([s.total, s.open, s.received, s.late, s.chase, s.oldest], [4, 3, 1, 1, 1, 14]);
  assert.equal(s.pct, 0.25);
});
test("inputs: status change sets the dates once", () => {
  assert.deepEqual(inputPatch({ id: "a" }, "requested", T), { id: "a", status: "requested", requested: T });
  assert.deepEqual(inputPatch({ id: "a", requested: "2026-01-01" }, "requested", T), { id: "a", status: "requested" });
  assert.deepEqual(inputPatch({ id: "a" }, "received", T), { id: "a", status: "received", received: T });
});
test("request mails: one per project + provider, only open inputs", () => {
  const rows = inputRows(data, { ...emptyFilter(), openOnly: false }, T);
  const g = requestGroups(rows);
  assert.deepEqual(g.map(x => [x.project.name, x.provider, x.rows.length]), [["Alfa", "EPC", 1], ["Wind", "DNO", 2]]);
});

const now = Date.parse("2026-12-15T12:00:00Z");
const comments = [
  { id: "c1", projectId: "p1", ref: "1", comment: "Provide Q(U)", status: "open", round: 1, created: now - 10 * 864e5 },
  { id: "c2", projectId: "p1", ref: "2", comment: "FRT plots", status: "answered", response: "see annex", round: 1, created: now - 3 * 864e5 },
  { id: "c3", projectId: "p1", ref: "3", comment: "Round two", round: 2, created: now - 864e5 },
  { id: "c4", projectId: "p2", comment: "Harmonics", status: "work", response: "", round: 1 },
  { id: "c5", projectId: "p3", comment: "closed project", status: "open" },
];
const cdata = { projects, comments };
test("comments: open only by default, round filter, ages and unanswered flag", () => {
  const rows = commentRows(cdata, emptyFilter(), now);
  assert.deepEqual(rows.map(r => r.id), ["c4", "c1", "c3"]);
  assert.equal(rows.find(r => r.id === "c1").age, 10);
  assert.ok(rows.find(r => r.id === "c1").noAnswer);
  assert.deepEqual(commentRows(cdata, { ...emptyFilter(), round: "2" }, now).map(r => r.id), ["c3"]);
  assert.deepEqual(commentRows(cdata, { ...emptyFilter(), openOnly: false, project: "p1" }, now).map(r => r.id), ["c1", "c2", "c3"]);
  assert.deepEqual(commentRows(cdata, { ...emptyFilter(), q: "frt", openOnly: false }, now).map(r => r.id), ["c2"]);
});
test("comments: summary and grouping", () => {
  const rows = commentRows(cdata, { ...emptyFilter(), openOnly: false }, now);
  const s = commentSummary(rows);
  assert.deepEqual([s.total, s.open, s.work, s.answered, s.closed, s.oldest], [4, 2, 1, 1, 0, 10]);
  assert.equal(s.pct, 0.25);
  assert.deepEqual(groupByProject(rows).map(g => [g.project.name, g.rows.length]), [["Alfa", 1], ["Wind", 3]]);
});
