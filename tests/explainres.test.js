import test from "node:test";
import assert from "node:assert/strict";
import { isIsolated, numbersIn, analyseLog, valueFacts, factsText, valuePrompt, checkAnswer, groupStats, isOutlier, seriesFacts, seriesText, tablesFor, stemOf, quantityOf, rowLabel } from "../src/modules/scripts/explainres.js";

const log = lines => lines.map(line => ({ t: "out", line }));
const at = (an, oi, k = 0) => ({ oi, k });

test("numbersIn: labelled values with units, printed tables, no indexes or dates", () => {
  const a = numbersIn("U_bus3 = 1.08 pu at 2027-01-01");
  assert.equal(a.length, 1);
  assert.deepEqual([a[0].label, a[0].value, a[0].unit, a[0].text], ["U_bus3", 1.08, "pu", "1.08 pu"]);
  const b = numbersIn("Wind 3   1.12   0.40   12");
  assert.deepEqual(b.map(x => x.value), [1.12, 0.4]);     // 12 is a whole number without a unit
  assert.equal(b[0].labelled, false);
  const c = numbersIn("loading: 87,5 %");
  assert.deepEqual([c[0].value, c[0].unit], [87.5, "%"]);
  assert.equal(numbersIn("buses: 14")[0].value, 14);       // labelled whole numbers are clickable
  assert.equal(numbersIn("no numbers here").length, 0);
  assert.equal(numbersIn("done in 3 stations").length, 0);
});

test("stemOf groups U_bus1 and U_bus12", () => {
  assert.equal(stemOf("U_bus1"), stemOf("U_bus12"));
  assert.notEqual(stemOf("U_bus1"), stemOf("I_bus1"));
});

test("groupStats and outliers", () => {
  const g = groupStats(1.12, [0.98, 1.0, 1.01, 1.12]);
  assert.equal(g.isMax, true); assert.equal(g.rank, 1); assert.equal(g.n, 4);
  assert.equal(isOutlier(5, [1, 1.1, 0.9, 1.05, 0.95, 1.0]), true);
  assert.equal(isOutlier(1.05, [1, 1.1, 0.9, 1.05, 0.95, 1.0]), false);
  assert.equal(isOutlier(5, [1, 2, 3]), false);            // too few values
});

test("valueFacts: group, limit and verdict are computed by code", () => {
  const an = analyseLog(log(["▶ run", "U_bus1 = 0.98 pu", "U_bus2 = 1.01 pu", "U_bus3 = 1.12 pu", "I_l1 = 312 A", "✓ done"]));
  const f = valueFacts({ an, at: at(an, 3), limitsText: "U 0.9 .. 1.1" });
  assert.equal(f.label, "U_bus3"); assert.equal(f.value, 1.12);
  assert.equal(f.verdict, "outside");
  assert.equal(f.limits[0].ok, false);
  assert.equal(f.group.n, 3); assert.equal(f.group.isMax, true);
  const g = valueFacts({ an, at: at(an, 1), limitsText: "U 0.9 .. 1.1" });
  assert.equal(g.verdict, "plain");
  const h = valueFacts({ an, at: at(an, 4), limitsText: "" });
  assert.equal(h.group, null); assert.equal(h.limits.length, 0);
  assert.match(factsText(h), /wrote no limits/);
  assert.equal(valueFacts({ an, at: { oi: 0, k: 0 } }), null);
});

test("valueFacts: value of a printed table is compared with its column", () => {
  const an = analyseLog(log(["bus   U    P", "Wind 1  0.98  1.5", "Wind 2  1.01  1.6", "Wind 3  1.02  9.9", "Wind 4  0.99  1.4"]));
  const f = valueFacts({ an, at: at(an, 3, 1) });
  assert.equal(f.label, "Wind 3"); assert.equal(f.group.kind, "column"); assert.equal(f.group.column, 2); assert.equal(f.group.columnName, "P");
  assert.equal(f.group.isMax, true);
  assert.equal(f.verdict, "stands");
});

test("valueFacts: previous run", () => {
  const an = analyseLog(log(["total losses: 1.80 MW"]));
  const prev = analyseLog(log(["total losses: 1.50 MW"])).lines;
  const f = valueFacts({ an, at: at(an, 0), prevLines: prev });
  assert.equal(f.prev.value, 1.5); assert.ok(Math.abs(f.prev.pct - 20) < 1e-9);
  assert.equal(f.verdict, "stands");
  assert.match(factsText(f), /Previous run: 1\.5, change \+0\.3 \(\+20\.0 %\)/);
  const same = valueFacts({ an, at: at(an, 0), prevLines: analyseLog(log(["total losses: 1.79 MW"])).lines });
  assert.equal(same.verdict, "plain");
});

test("prompt + answer guard: numbers that are not in the facts are cut", () => {
  const an = analyseLog(log(["U_bus1 = 0.98 pu", "U_bus2 = 1.12 pu", "U_bus3 = 1.01 pu"]));
  const f = valueFacts({ an, at: at(an, 1), limitsText: "U <= 1.1" });
  const p = valuePrompt(f, "sk");
  assert.match(p.system, /po slovensky/); assert.match(p.user, /MIMO limitu/); assert.doesNotMatch(p.user, /<\/data>\s*$/, "the prompt must not end with a closing tag (the model copies the facts back)");
  assert.match(valuePrompt(f, "en").user, /OUTSIDE/);
  const r = checkAnswer("Je to napätie 1.12 pu, nad limitom 1.1. Podľa normy má byť do 1.05. Pozri sa na to.", factsText(f));
  assert.equal(r.dropped.length, 1);
  assert.match(r.text, /1\.12/); assert.doesNotMatch(r.text, /1\.05/);
});

test("quantityOf guesses from name and unit", () => {
  assert.equal(quantityOf("U_bus3", "pu", "en").key, "voltage");
  assert.equal(quantityOf("total losses", "MW", "en").key, "losses");
  assert.equal(quantityOf("Ik'' max", "kA", "en").key, "shortcircuit");
  assert.equal(quantityOf("foo", "", "en"), null);
  assert.match(quantityOf("x", "pu", "sk").unit, /menovitej/);
});

test("rowLabel", () => assert.equal(rowLabel("Wind 3   1.12", 9), "Wind 3"));

test("seriesFacts: columns, max, steps, limits, trend", () => {
  const rows = [["0", "1.00", "10"], ["1", "1.02", "11"], ["2", "1.05", "12"], ["3", "1.13", "13"], ["4", "1.01", "14"], ["5", "1.00", "15"]];
  const sf = seriesFacts({ cols: ["t", "U_bus", "P"], rows }, { limitsText: "U 0.9 .. 1.1" });
  assert.equal(sf.x, "t"); assert.equal(sf.ycols.length, 2);
  const u = sf.ycols[0];
  assert.equal(u.max, 1.13); assert.equal(u.maxAt, "3");
  assert.equal(u.limits[0].bad, 1); assert.equal(u.limits[0].worst, 1.13);
  assert.equal(sf.ycols[1].trend, "up");
  assert.ok(u.jump);                                          // 1.13 → 1.01 is a big part of the range
  const txt = seriesText(sf, "plot.png");
  assert.match(txt, /OUTSIDE/); assert.match(txt, /max 1\.13 at 3/);
});

test("seriesFacts: text first column is the axis, row numbers otherwise, decimal commas", () => {
  const a = seriesFacts({ cols: ["bus", "U"], rows: [["A", "0,98"], ["B", "1,02"], ["C", "1,01"]] });
  assert.equal(a.x, "bus"); assert.equal(a.ycols[0].max, 1.02); assert.equal(a.ycols[0].maxAt, "B");
  const b = seriesFacts({ cols: ["U", "I"], rows: [["1.0", "5"], ["0.9", "6"], ["1.1", "4"]] });
  assert.equal(b.x, ""); assert.equal(b.ycols.length, 2); assert.equal(b.ycols[0].maxAt, "#3");
  assert.deepEqual(seriesFacts({ cols: ["a"], rows: [["x"]] }).ycols, []);
});

test("tablesFor: same name first, then the newest", () => {
  const f = [{ name: "a.csv", path: "C:\\o\\a.csv", modified: 5 }, { name: "plot_1.csv", path: "C:\\o\\plot_1.csv", modified: 1 }, { name: "b.xlsx", path: "C:\\o\\b.xlsx", modified: 9 }];
  assert.deepEqual(tablesFor("C:\\o\\plot_1.png", f).map(x => x.name), ["plot_1.csv", "b.xlsx", "a.csv"]);
});

test("valueFacts: a single printed column takes its header (limits and meaning too)", () => {
  const an = analyseLog(log(["Line loading:", "L1   61.2 %", "L2   58.9 %", "L3   97.4 %", "L4   63.0 %"]));
  const f = valueFacts({ an, at: at(an, 3), limitsText: "loading <= 90" });
  assert.equal(f.label, "L3"); assert.equal(f.column, "Line loading");
  assert.equal(f.limits.length, 1); assert.equal(f.limits[0].ok, false);
  assert.equal(f.verdict, "outside"); assert.equal(f.quantity.key, "loading");
  assert.equal(f.group.n, 4);
});

test("isIsolated: needs 4 values and a clear gap", () => {
  assert.equal(isIsolated(1.12, [0.98, 1.0, 1.01, 1.12]), true);
  assert.equal(isIsolated(1.02, [0.98, 1.0, 1.01, 1.02]), false);
  assert.equal(isIsolated(9, [1, 2, 9]), false);
});
