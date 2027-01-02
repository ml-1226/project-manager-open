import { test } from "node:test";
import assert from "node:assert/strict";
import { parseQuickHours, parseQuickNote, hoursWord, pastDayWord } from "../src/modules/tasks/quickmulti.js";

const P = [{ id: "p1", name: "BESS Elmya" }, { id: "p2", name: "Wind Plymouth" }];
const NOW = new Date(2027, 0, 5, 10, 0);

test("hoursWord: formats", () => {
  assert.equal(hoursWord("1,5"), 1.5);
  assert.equal(hoursWord("1.5h"), 1.5);
  assert.equal(hoursWord("2:30"), 2.5);
  assert.equal(hoursWord("90m"), 1.5);
  assert.equal(hoursWord("45min"), 0.75);
  assert.equal(hoursWord("2hod"), 2);
  assert.equal(hoursWord("G99"), 0);
  assert.equal(hoursWord("2:75"), 0);
});
test("pastDayWord: past days only, year rolls back", () => {
  assert.equal(pastDayWord("dnes", NOW), "2027-01-05");
  assert.equal(pastDayWord("včera", NOW), "2027-01-04");
  assert.equal(pastDayWord("predvčerom", NOW), "2027-01-03");
  assert.equal(pastDayWord("-3d", NOW), "2027-01-02");
  assert.equal(pastDayWord("3.1.", NOW), "2027-01-03");
  assert.equal(pastDayWord("20.12.", NOW), "2026-12-20");
  assert.equal(pastDayWord("31.2.", NOW), "");
  assert.equal(pastDayWord("piatok", NOW), "");
});
test("parseQuickHours: hours, project, date and note in any order", () => {
  const r = parseQuickHours("#bess 1,5h včera review modelu", P, NOW);
  assert.deepEqual([r.hours, r.projectId, r.date, r.note], [1.5, "p1", "2027-01-04", "review modelu"]);
  const r2 = parseQuickHours("review 2:30 #wind", P, NOW);
  assert.deepEqual([r2.hours, r2.projectId, r2.date, r2.note], [2.5, "p2", "2027-01-05", "review"]);
});
test("parseQuickHours: only the first number is hours, unknown #tag stays in the note", () => {
  const r = parseQuickHours("2 h #zzz strana 5", P, NOW);
  assert.equal(r.hours, 2);
  assert.equal(r.note, "h #zzz strana 5");
  const r3 = parseQuickHours("3 strana 5", P, NOW);
  assert.equal(r3.hours, 3);
  assert.equal(r3.note, "strana 5");
  assert.equal(parseQuickHours("bez hodin", P, NOW).hours, 0);
});
test("parseQuickNote: 'title: text', project tag removed, long text gets a short title", () => {
  let r = parseQuickNote("Stretnutie DNO: chcú Q(U) krivky do piatka #bess", P);
  assert.deepEqual([r.title, r.body, r.projectId], ["Stretnutie DNO", "chcú Q(U) krivky do piatka", "p1"]);
  r = parseQuickNote("kúpiť kábel", P);
  assert.deepEqual([r.title, r.body, r.projectId], ["kúpiť kábel", "", ""]);
  r = parseQuickNote("Prvý riadok\ndruhý riadok #wind", P);
  assert.deepEqual([r.title, r.body, r.projectId], ["Prvý riadok", "druhý riadok", "p2"]);
  r = parseQuickNote("Stretnutie DNO: chcú krivky\ndruhý riadok", P);
  assert.deepEqual([r.title, r.body], ["Stretnutie DNO", "chcú krivky\ndruhý riadok"]);
  r = parseQuickNote("x".repeat(30) + " " + "y".repeat(60), P);
  assert.ok(r.title.endsWith("…") && r.title.length <= 61);
  assert.equal(r.body.length, 91);
  assert.equal(parseQuickNote("   ", P).title, "");
});
