import { test } from "node:test";
import assert from "node:assert/strict";
import { buildWeek, mondayOf, addDays, leaveSet, meetingHours, estOf, fmtH, dropTask } from "../plugins/weekplan/logic.js";

const MON = "2026-12-14"; // Monday
const data = {
  projects: [{ id: "p1", status: "active" }, { id: "p2", status: "done" }],
  tasks: [
    { id: "a", projectId: "p1", title: "A", status: "todo", due: "2026-12-14", est: "3", priority: 1, order: 1 },
    { id: "b", projectId: "p1", title: "B", status: "doing", due: "2026-12-14", est: "6", priority: 3, order: 2 },
    { id: "c", projectId: "p1", title: "C", status: "done", due: "2026-12-14", est: "5" },
    { id: "d", projectId: "p1", title: "Late", status: "todo", due: "2026-12-10" },
    { id: "e", projectId: "p1", title: "No date", status: "todo", due: "", priority: 2 },
    { id: "f", projectId: "p2", title: "Done project", status: "todo", due: "" },
    { id: "g", projectId: "p1", title: "Sat", status: "todo", due: "2026-12-19", est: "2" },
    { id: "h", projectId: "", title: "Loose", status: "todo", due: "" },
  ],
  time: [{ id: "t1", projectId: "p1", taskId: "b", hours: 2, date: "2026-12-14" }, { id: "t2", projectId: "p1", hours: "1,5", date: "2026-12-15" }],
  mirror: { meetings: [{ start: Date.parse("2026-12-14T10:00:00"), end: Date.parse("2026-12-14T12:00:00") }] },
};

test("dates: Monday of the week, adding days over month end", () => {
  assert.equal(mondayOf("2026-12-20"), "2026-12-14");
  assert.equal(mondayOf("2026-12-14"), "2026-12-14");
  assert.equal(mondayOf("2027-01-01"), "2026-12-28");
  assert.equal(addDays("2026-12-30", 3), "2027-01-02");
});

test("estimate and number format", () => {
  assert.equal(estOf("1,5"), 1.5);
  assert.equal(estOf(""), 0);
  assert.equal(estOf("abc"), 0);
  assert.equal(fmtH(3.54), "3,5");
  assert.equal(fmtH(3.54, "en"), "3.5");
});

test("week: days, free capacity, planned = estimate − hours already logged on the task", () => {
  const w = buildWeek(data, { monday: MON, today: MON, dayHours: 7 });
  assert.equal(w.days.length, 6);                       // Mon–Fri + Saturday (has a task), no Sunday
  const mon = w.days[0];
  assert.equal(mon.meet, 2);
  assert.equal(mon.free, 5);
  assert.equal(mon.est, 7);                              // a 3 + b (6 − 2 logged); done task not counted
  assert.equal(mon.logged, 2);
  assert.equal(mon.over, true);                          // 2 h logged + 7 h planned > 5 h free
  assert.deepEqual(mon.tasks.map(x => x.id), ["b", "a", "c"]);  // priority first, done last
  assert.equal(w.days[1].logged, 1.5);                   // "1,5" as text is read
  assert.equal(w.days[1].over, false);
  assert.equal(w.totals.logged, 3.5);
  assert.deepEqual(w.totals.over, ["2026-12-14", "2026-12-19"]);  // task planned on a Saturday (no capacity)
});

test("past days are never flagged as overbooked", () => {
  const w = buildWeek(data, { monday: MON, today: "2026-12-16", dayHours: 7 });
  assert.equal(w.days[0].over, false);
});

test("holidays and leave remove capacity", () => {
  const w = buildWeek(data, { monday: MON, today: MON, dayHours: 7, holidays: { "2026-12-15": { name: "H", off: true } }, leave: new Set(["2026-12-16"]) });
  assert.equal(w.days[1].free, 0); assert.equal(w.days[1].holiday, "H");
  assert.equal(w.days[2].free, 0); assert.equal(w.days[2].leave, true);
  assert.equal(w.days[3].free, 7);
});

test("weekend is shown on demand; empty weekend is hidden", () => {
  const d2 = { ...data, tasks: data.tasks.filter(x => x.id !== "g") };
  assert.equal(buildWeek(d2, { monday: MON, today: MON }).days.length, 5);
  assert.equal(buildWeek(d2, { monday: MON, today: MON, weekend: true }).days.length, 7);
});

test("tray: overdue before this week, and open tasks without a date (not of finished projects)", () => {
  const w = buildWeek(data, { monday: MON, today: MON });
  assert.deepEqual(w.late.map(x => x.id), ["d"]);
  assert.deepEqual(w.nodate.map(x => x.id).sort(), ["e", "h"]);
});

test("project filter", () => {
  const w = buildWeek(data, { monday: MON, today: MON, projectId: "p2" });
  assert.equal(w.days[0].tasks.length, 0);
  assert.deepEqual(w.nodate.map(x => x.id), []);        // the project is done
});

test("helpers: leave set skips clicked-off days, meeting hours per day, drop", () => {
  const rd = (a, b) => [a, addDays(a, 1), addDays(a, 2)].filter(x => x <= b).map(iso => ({ iso }));
  assert.deepEqual([...leaveSet([{ from: "2026-12-14", to: "2026-12-16", skip: ["2026-12-15"] }], rd)], ["2026-12-14", "2026-12-16"]);
  assert.equal(meetingHours(data.mirror.meetings)["2026-12-14"], 2);
  assert.deepEqual(dropTask({ id: "a", due: "x" }, "2026-12-20"), { id: "a", due: "2026-12-20" });
  assert.equal(dropTask({ id: "a", due: "x" }, "").due, "");
});
