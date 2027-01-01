import { test } from "node:test";
import assert from "node:assert/strict";
import { newSession, remaining, worked, pause, resume, extend, progress, isOver, clock, hoursFor, counts, minutesOf, dayStats, fmtMinutes, taskChoices, MIN } from "../plugins/focus/logic.js";

const T0 = Date.UTC(2026, 11, 30, 9, 0, 0);

test("a session counts down and knows when it is over", () => {
  const s = newSession({ minutes: 25, title: "FRT" }, T0);
  assert.equal(remaining(s, T0), 25 * MIN); assert.equal(worked(s, T0), 0); assert.equal(isOver(s, T0), false);
  assert.equal(worked(s, T0 + 10 * MIN), 10 * MIN); assert.equal(progress(s, T0 + 10 * MIN), 0.4);
  assert.equal(isOver(s, T0 + 25 * MIN), true); assert.equal(progress(s, T0 + 40 * MIN), 1);
  assert.equal(worked(s, T0 + 30 * MIN), 30 * MIN);           // overtime counts as worked
  assert.equal(newSession({ minutes: 0 }, T0).minutes, 25); assert.equal(newSession({ minutes: 9999 }, T0).minutes, 480);
});

test("pause stops the clock, resume continues with the same time left", () => {
  const s = newSession({ minutes: 25 }, T0);
  const p = pause(s, T0 + 5 * MIN);
  assert.equal(remaining(p, T0 + 60 * MIN), 20 * MIN); assert.equal(worked(p, T0 + 60 * MIN), 5 * MIN); assert.equal(pause(p, T0 + 9 * MIN), p);
  const r = resume(p, T0 + 30 * MIN);
  assert.equal(remaining(r, T0 + 30 * MIN), 20 * MIN); assert.equal(remaining(r, T0 + 40 * MIN), 10 * MIN); assert.equal(resume(r, T0), r);
});

test("extend: +10 min also after the time is up, and while paused", () => {
  const s = newSession({ minutes: 25 }, T0);
  const e = extend(s, 10, T0 + 5 * MIN);
  assert.equal(e.minutes, 35); assert.equal(remaining(e, T0 + 5 * MIN), 30 * MIN);
  const late = { ...s, over: true }, e2 = extend(late, 10, T0 + 27 * MIN);
  assert.equal(e2.over, false); assert.equal(remaining(e2, T0 + 27 * MIN), 10 * MIN); assert.equal(worked(e2, T0 + 27 * MIN), 25 * MIN);
  const p = extend(pause(s, T0 + 10 * MIN), 10, T0 + 99 * MIN);
  assert.equal(remaining(p, T0 + 99 * MIN), 25 * MIN);
});

test("clock: m:ss, h:mm:ss, overtime with +", () => {
  assert.equal(clock(25 * MIN), "25:00"); assert.equal(clock(59 * 1000 + 100), "1:00"); assert.equal(clock(65 * MIN), "1:05:00");
  assert.equal(clock(0), "0:00"); assert.equal(clock(-130 * 1000), "+2:10");
});

test("hours for the time sheet: quarter hours, at least 15 min; blocks under a minute do not count", () => {
  assert.equal(hoursFor(25 * MIN), 0.5); assert.equal(hoursFor(50 * MIN), 0.75); assert.equal(hoursFor(90 * MIN), 1.5); assert.equal(hoursFor(3 * MIN), 0.25);
  assert.equal(counts(59 * 1000), false); assert.equal(counts(MIN), true); assert.equal(minutesOf(25.4 * MIN), 25);
});

test("dayStats: blocks of the day, breaks excluded", () => {
  const b = [{ date: "2026-12-30", minutes: 25 }, { date: "2026-12-30", minutes: 50, kind: "work" }, { date: "2026-12-30", minutes: 5, kind: "break" }, { date: "2026-12-29", minutes: 90 }];
  assert.deepEqual(dayStats(b, "2026-12-30"), { n: 2, minutes: 75 }); assert.deepEqual(dayStats(null, "2026-12-30"), { n: 0, minutes: 0 });
  assert.equal(fmtMinutes(75), "1 h 15 min"); assert.equal(fmtMinutes(60), "1 h"); assert.equal(fmtMinutes(25), "25 min");
});

test("taskChoices: My day, in progress, overdue, due soon, then the open project; no done tasks, no done projects", () => {
  const today = "2026-12-30";
  const data = {
    projects: [{ id: "p1", status: "active" }, { id: "p2", status: "active" }, { id: "p3", status: "done" }],
    tasks: [
      { id: "a", title: "far", projectId: "p2", status: "todo", due: "2027-03-01" },
      { id: "b", title: "my day", projectId: "p2", status: "todo", myDay: today },
      { id: "c", title: "doing", projectId: "p2", status: "doing" },
      { id: "d", title: "overdue", projectId: "p2", status: "todo", due: "2026-12-20" },
      { id: "e", title: "soon", projectId: "p2", status: "todo", due: "2027-01-02" },
      { id: "f", title: "open project", projectId: "p1", status: "todo" },
      { id: "g", title: "done", projectId: "p2", status: "done", myDay: today },
      { id: "h", title: "done project", projectId: "p3", status: "todo", myDay: today },
    ],
  };
  assert.deepEqual(taskChoices(data, today, "p1").map(x => x.id), ["b", "c", "d", "e", "f"]);
  assert.deepEqual(taskChoices(data, today, "").map(x => x.id), ["b", "c", "d", "e"]);
});
