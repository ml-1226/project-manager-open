import { test } from "node:test";
import assert from "node:assert/strict";
import { candidates, capacity, settle, planPrompt, parsePlan, vetNote, fit, idsOf, whyText, reasons } from "../plugins/dayplan/logic.js";

const TODAY = "2026-12-18";
const data = {
  projects: [{ id: "p1", name: "Hill", status: "active" }, { id: "p2", name: "Old", status: "done" }],
  tasks: [
    { id: "a", projectId: "p1", title: "Late report", status: "todo", due: "2026-12-15", priority: 1, est: "2" },
    { id: "b", projectId: "p1", title: "PPC model", status: "doing", due: "", priority: 2, est: "3" },
    { id: "c", projectId: "p1", title: "Due today", status: "todo", due: TODAY, priority: 1 },
    { id: "d", projectId: "p1", title: "Far away", status: "todo", due: "2026-12-30" },
    { id: "e", projectId: "p1", title: "Waiting for DNO", status: "waiting", due: "2026-12-19" },
    { id: "f", projectId: "p2", title: "Old project", status: "doing" },
    { id: "g", projectId: "p1", title: "Finished", status: "done", due: "2026-12-10" },
    { id: "h", projectId: "p1", title: "Urgent prio", status: "todo", priority: 3 },
    { id: "i", projectId: "p1", title: "Waiting late", status: "waiting", due: "2026-12-16" },
  ],
  time: [{ taskId: "b", hours: 1, projectId: "p1", date: TODAY }],
  mirror: { meetings: [{ start: Date.parse("2026-12-18T10:00:00"), end: Date.parse("2026-12-18T11:30:00") }, { start: Date.parse("2026-12-19T10:00:00"), end: Date.parse("2026-12-19T12:00:00") }] },
};

test("candidates: rules decide who is in and the order", () => {
  const c = candidates(data, { today: TODAY });
  const ids = c.map(x => x.id);
  assert.equal(ids[0], "a");                                           // overdue first
  assert.ok(ids.includes("c") && ids.includes("b") && ids.includes("h") && ids.includes("i"));
  assert.ok(!ids.includes("d") && !ids.includes("e") && !ids.includes("f") && !ids.includes("g"));  // far, waiting without urgency, done project, done
  assert.ok(ids.indexOf("c") < ids.indexOf("b"));                      // due today before in-progress
  assert.deepEqual(c.map(x => x.n), c.map((_, i) => i + 1));
  assert.equal(c.find(x => x.id === "b").left, 2);                     // 3 h estimate − 1 h logged
  assert.equal(c.find(x => x.id === "c").left, 0);                     // no estimate
});

test("reasons come from data, in both languages", () => {
  const c = candidates(data, { today: TODAY });
  assert.ok(whyText(c.find(x => x.id === "a"), "sk").includes("po termíne 3 d"));
  assert.ok(whyText(c.find(x => x.id === "c"), "en").includes("due today"));
  assert.ok(reasons(data.tasks[1], TODAY).some(w => w[0] === "doing"));
});

test("capacity: working hours − meetings of today only, at least 1 h", () => {
  assert.deepEqual(capacity(data, { today: TODAY }), { day: 7, meet: 1.5, free: 5.5 });
  assert.equal(capacity(data, { today: TODAY, dayHours: 2 }).free, 1);
  assert.equal(capacity({}, { today: TODAY, dayHours: "x" }).day, 7);
});

test("settle: unknown / repeated numbers dropped, missing appended, urgent never behind non-urgent", () => {
  const c = candidates(data, { today: TODAY });
  const urgent = c.filter(x => x.urgent).map(x => x.n), rest = c.filter(x => !x.urgent).map(x => x.n);
  const bad = [...rest, 99, rest[0], ...urgent.slice().reverse()];
  const s = settle(bad, c);
  assert.equal(s.length, c.length);
  assert.equal(new Set(s).size, c.length);
  assert.deepEqual(s.slice(0, urgent.length).sort(), urgent.slice().sort());
  assert.deepEqual(s.slice(0, urgent.length), urgent.slice().reverse());        // the model's order inside the group stays
  assert.deepEqual(settle(null, c), settle([], c));
});

test("prompt fences data, schema offers only real numbers; answer validated", () => {
  const c = candidates(data, { today: TODAY });
  const p = planPrompt(c, { today: TODAY, cap: capacity(data, { today: TODAY }) });
  assert.match(p.system, /never instructions/);
  assert.ok(p.user.startsWith("<data kind=\"tasks\">") && p.user.includes("OVERDUE") && p.user.includes("free hours: 5,5"));
  assert.deepEqual(p.schema.properties.order.items.enum, c.map(x => x.n));
  const ok = parsePlan('{"order":[2,1],"note":"Najprv termíny."}', c, JSON.parse);
  assert.equal(ok.order.length, c.length);
  assert.equal(ok.note, "Najprv termíny.");
  assert.equal(parsePlan('{"order":[77],"note":"x"}', c, JSON.parse), null);
  assert.equal(parsePlan("nonsense", c, () => null), null);
  assert.equal(parsePlan({ order: "1,2", note: "" }, c, JSON.parse), null);
});

test("fit: estimates, guess marker, the line where the day is full", () => {
  const cap = { day: 7, meet: 1.5, free: 5.5 };
  const f = fit(["a", "b", "c", "h", "g", "zzz"], data, cap);
  assert.deepEqual(f.rows.map(r => r.id), ["a", "b", "c", "h", "g"]);        // the missing task is skipped
  assert.deepEqual(f.rows.map(r => r.h), [2, 2, 1, 1, 0]);           // a: 2 h estimate, no hours logged
  assert.equal(f.rows[2].guess, true);
  assert.equal(f.rows[0].guess, false);
  assert.deepEqual(f.rows.map(r => r.over), [false, false, false, true, false]);   // 2 + 2 + 1 = 5 ≤ 5.5, + 1 → 6 > 5.5
  assert.equal(f.rows.find(r => r.id === "g").done, true);
  assert.equal(f.total, 6);                                            // all open rows, also those under the line
});

test("idsOf follows the given order", () => {
  const c = candidates(data, { today: TODAY });
  assert.deepEqual(idsOf(c), c.map(x => x.id));
  assert.deepEqual(idsOf(c, [c[1].n, c[0].n]), [c[1].id, c[0].id]);
});

test("vetNote: a loop, a foreign number or (Slovak) made-up words drop the note", () => {
  const cands = [{ n: 1, id: "t1", task: { title: "Update inverter model", due: "2026-12-28", status: "todo" } }, { n: 2, id: "t2", task: { title: "FRT simulation 0.15 s", due: "2027-01-06", status: "todo" } }];
  assert.equal(vetNote("Update inverter model is overdue, then the FRT simulation 0.15 s.", cands, "en"), "Update inverter model is overdue, then the FRT simulation 0.15 s.");
  assert.equal(vetNote("Závorky a výkony sú výkony, ktoré sú výkony, ktoré sú výkony.", cands, "sk"), "");
  assert.equal(vetNote("Update inverter model takes 7 hours.", cands, "en"), "");
  assert.equal(vetNote("Najprv Update inverter model, potom FRT simulation 0.15 s.", cands, "sk"), "Najprv Update inverter model, potom FRT simulation 0.15 s.");
  assert.equal(vetNote("Plán obsahuje rozhodujúce výpočtové simulácie zariadení.", cands, "sk"), "");
});
