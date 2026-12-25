import { test } from "node:test";
import assert from "node:assert/strict";
import { nextWorkday, daysBetween, stopFor, latestByProject, touchedToday, carryOver, hoursOn, ageLabel, morningLines } from "../plugins/resume/logic.js";

const TODAY = "2026-12-25"; // Friday
const projects = [{ id: "p1", name: "Hill", status: "active" }, { id: "p2", name: "Alpha", status: "active" }, { id: "p3", name: "Old", status: "done" }, { id: "p4", name: "Moor", status: "active" }];

test("nextWorkday skips the weekend", () => {
  assert.equal(nextWorkday("2026-12-25"), "2026-12-28"); assert.equal(nextWorkday("2026-12-24"), "2026-12-25"); assert.equal(nextWorkday("2026-12-26"), "2026-12-28");
  assert.equal(daysBetween("2026-12-20", "2026-12-25"), 5);
});
test("stopFor: one per project and day", () => {
  const stops = [{ projectId: "p1", date: "2026-12-24", text: "a" }];
  assert.equal(stopFor(stops, "p1", "2026-12-24").text, "a"); assert.equal(stopFor(stops, "p1", "2026-12-25"), null); assert.equal(stopFor(null, "p1", TODAY), null);
});
test("latestByProject: newest per project, no done projects, no empty or too old or future stops", () => {
  const stops = [
    { id: "1", projectId: "p1", date: "2026-12-23", text: "old p1" }, { id: "2", projectId: "p1", date: "2026-12-24", text: "new p1" },
    { id: "3", projectId: "p2", date: "2026-12-25", text: "today p2" }, { id: "4", projectId: "p3", date: "2026-12-24", text: "done project" },
    { id: "5", projectId: "p4", date: "2026-11-01", text: "too old" }, { id: "6", projectId: "p2", date: "2026-12-30", text: "future" }, { id: "7", projectId: "p1", date: "2026-12-25", text: "  " },
  ];
  const r = latestByProject(stops, projects, TODAY);
  assert.deepEqual(r.map(x => [x.project.id, x.stop.text, x.days]), [["p2", "today p2", 0], ["p1", "new p1", 1]]);
});
test("touchedToday: hours first (most hours first), then changed tasks, then the open project", () => {
  const data = { projects, time: [{ projectId: "p2", date: TODAY, hours: 1 }, { projectId: "p1", date: TODAY, hours: 3 }, { projectId: "p4", date: "2026-12-24", hours: 8 }],
    tasks: [{ projectId: "p4", updated: new Date("2026-12-25T10:00:00").getTime() }, { projectId: "p3", updated: new Date("2026-12-25T11:00:00").getTime() }, { projectId: "p1", updated: new Date("2026-12-24T11:00:00").getTime() }] };
  assert.deepEqual(touchedToday(data, TODAY), ["p1", "p2", "p4"]);
  assert.deepEqual(touchedToday({ projects, time: [], tasks: [] }, TODAY, { openProjectId: "p2" }), ["p2"]);
  assert.deepEqual(touchedToday({ projects, time: [], tasks: [] }, TODAY, { openProjectId: "p3" }), []);
});
test("carryOver, hoursOn, ageLabel, morning lines", () => {
  const tasks = [{ id: "a", myDay: TODAY, status: "todo" }, { id: "b", myDay: TODAY, status: "done" }, { id: "c", myDay: "2026-12-24", status: "todo" }];
  assert.deepEqual(carryOver(tasks, TODAY).map(x => x.id), ["a"]);
  assert.equal(hoursOn([{ date: TODAY, hours: 1.5 }, { date: TODAY, hours: "2" }, { date: "x", hours: 9 }], TODAY), 3.5);
  assert.equal(ageLabel(0, "en"), "today"); assert.equal(ageLabel(1), "včera"); assert.equal(ageLabel(3, "en"), "3 d ago");
  assert.deepEqual(morningLines([{ projectId: "p1", date: "2026-12-24", text: "check\n  the PPC" }, { projectId: "p2", date: "2026-12-10", text: "old" }], projects, TODAY), ["↩ Hill: check the PPC"]);
});
