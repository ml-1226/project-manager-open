// Speed helpers: cached formatters give exactly what toLocale*String gives, id maps, logged hours, collator
import test from "node:test";
import assert from "node:assert/strict";
import { dtf, nf, coll, fmtDate, fmtTime, fmtDayTime, fmtDay, byId } from "../src/core/util.js";
import { loggedHours } from "../src/modules/tasks/filter.js";
import { setLang } from "../src/core/i18n.js";

for (const lang of ["sk", "en"]) {
  test("formatters equal toLocale*String (" + lang + ")", () => {
    setLang(lang);
    const l = lang === "sk" ? "sk-SK" : "en-GB";
    const ms = Date.UTC(2026, 11, 25, 9, 5);
    const d = new Date(ms);
    assert.equal(fmtDate("2026-12-25"), new Date("2026-12-25T12:00:00").toLocaleDateString(l, { day: "numeric", month: "short" }));
    assert.equal(fmtTime(ms), d.toLocaleTimeString(l, { hour: "2-digit", minute: "2-digit" }));
    assert.equal(fmtDayTime(ms), d.toLocaleString(l, { weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }));
    assert.equal(fmtDay(ms), d.toLocaleDateString(l));
    assert.equal(dtf({ weekday: "short", day: "numeric", month: "numeric", year: undefined }).format(d), d.toLocaleDateString(l, { weekday: "short", day: "numeric", month: "numeric" }));
    assert.equal(nf({ maximumFractionDigits: 2 }).format(1234.567), (1234.567).toLocaleString(l, { maximumFractionDigits: 2 }));
  });
}

test("one formatter per locale and options", () => {
  setLang("sk");
  assert.equal(dtf({ day: "numeric" }), dtf({ day: "numeric" }));
  setLang("en");
  const en = dtf({ day: "numeric" });
  setLang("sk");
  assert.notEqual(en, dtf({ day: "numeric" }));
});

test("collator sorts like localeCompare with the same options", () => {
  const words = ["b", "A", "a10", "a2", "Č", "c", "", "B"];
  const o = { numeric: true, sensitivity: "base" };
  assert.deepEqual(words.slice().sort((a, b) => coll(o).compare(a, b)), words.slice().sort((a, b) => a.localeCompare(b, undefined, o)));
});

test("byId is built once per array and follows a new array", () => {
  const a = [{ id: "x", n: 1 }, { id: "y", n: 2 }];
  assert.equal(byId(a), byId(a));
  assert.equal(byId(a).get("y").n, 2);
  assert.equal(byId([{ id: "y", n: 3 }]).get("y").n, 3);
  assert.equal(byId(undefined).size, 0);
});

test("loggedHours sums per task, tolerates bad rows and rounds", () => {
  const time = [{ taskId: "a", hours: 1.5 }, { taskId: "a", hours: "0.25" }, { taskId: "b", hours: 2 }, { hours: 9 }, { taskId: "a", hours: "x" }];
  assert.equal(loggedHours(time, "a"), 1.75);
  assert.equal(loggedHours(time, "b"), 2);
  assert.equal(loggedHours(time, "zz"), 0);
  assert.equal(loggedHours(undefined, "a"), 0);
  assert.equal(loggedHours([{ taskId: "a", hours: 0.1 }, { taskId: "a", hours: 0.2 }], "a"), 0.3);
});

test("a constant options object keeps one formatter per locale and follows the language", () => {
  const O = { day: "numeric", month: "long" };
  setLang("sk");
  const sk = dtf(O);
  assert.equal(dtf(O), sk);
  setLang("en");
  const en = dtf(O);
  assert.notEqual(en, sk);
  assert.equal(dtf(O), en);
  setLang("sk");
  assert.equal(dtf(O), sk);
  assert.equal(dtf({ day: "numeric", month: "long" }), sk, "an equal literal finds the same formatter");
});
