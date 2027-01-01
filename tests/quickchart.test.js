import { test } from "node:test";
import assert from "node:assert/strict";
import { parseDelimited } from "../src/modules/scripts/compare.js";
import { analyse, autoPick, buildDiagram, thin, timeSec, dateDays, unitOf, baseName, chartable, MAX_POINTS } from "../src/modules/quickchart/lib.js";
import { points } from "../src/modules/diagrams/model.js";

test("timeSec / dateDays / unitOf / baseName", () => {
  assert.equal(timeSec("00:01:30"), 90);
  assert.equal(timeSec("1:30"), 5400);
  assert.equal(timeSec("00:00:01,5"), 1.5);
  assert.ok(Number.isNaN(timeSec("abc")));
  assert.equal(dateDays("1970-01-02"), 1);
  assert.equal(dateDays("1970-01-01 12:00"), 0.5);
  assert.ok(Number.isNaN(dateDays("12.5")));
  assert.equal(unitOf("U [pu]"), "pu");
  assert.equal(unitOf("P (MW)"), "MW");
  assert.equal(unitOf("plain"), "");
  assert.equal(baseName("C:\\out\\summary\\results.csv"), "results");
  assert.deepEqual(chartable([{ ext: "PNG" }, { ext: "csv" }, { ext: "json" }, { ext: "xlsx" }]).length, 2);
});

test("autoPick: time series – monotonic first column is X, the rest are Y", () => {
  const t = parseDelimited("t [s];U [pu];I [pu]\n0;1,00;0,5\n0,1;0,95;0,6\n0,2;0,90;0,7\n0,3;0,92;0,65");
  const p = autoPick(t);
  assert.equal(p.x, 0);
  assert.deepEqual(p.ys, [1, 2]);
  const d = buildDiagram(t, { x: p.x, ys: p.ys, title: "Fault" });
  assert.equal(d.series.length, 2);
  assert.equal(d.x.label, "t [s]");
  assert.equal(d.y.label, "[pu]");
  assert.equal(d.legend, "bottom");
  assert.deepEqual(points(d, d.series[0]), [[0, 1], [0.1, 0.95], [0.2, 0.9], [0.3, 0.92]]);
});

test("autoPick: text first column → row number on X; very different sizes stay off", () => {
  const t = parseDelimited("bus;U [pu];P [MW];status\nWind 1;0,98;1000;ok\nGrid;1,01;500;ok\nWind 2;1,05;700;ok");
  const p = autoPick(t);
  assert.equal(p.x, -1);
  assert.deepEqual(p.ys, [1]);
  assert.deepEqual(p.off, [2]);
  const d = buildDiagram(t, { x: -1, ys: [1, 2], title: "x" });
  assert.deepEqual(points(d, d.series[0]).map(q => q[0]), [1, 2, 3]);
  assert.equal(d.y.label, "");
  assert.equal(d.legend, "bottom");
  assert.equal(buildDiagram(t, { x: -1, ys: [1] }).legend, "none");
});

test("autoPick: clock time and dates become numbers", () => {
  const c = analyse(parseDelimited("time,P\n00:00:00,1\n00:00:30,2\n00:01:00,3"));
  assert.equal(c[0].kind, "time");
  assert.deepEqual(c[0].vals, [0, 30, 60]);
  const t = parseDelimited("date;E\n2026-01-01;5\n2026-01-03;6\n2026-01-04;9");
  const p = autoPick(t);
  assert.equal(p.x, 0);
  const d = buildDiagram(t, { x: 0, ys: [1] });
  assert.deepEqual(points(d, d.series[0]), [[0, 5], [2, 6], [3, 9]]);
  assert.equal(d.x.label, "date [d]");
});

test("autoPick: constant and empty columns, gaps are skipped, nothing numeric", () => {
  const t = parseDelimited("f;k;v\n49;1;5\n50;1;\n51;1;7");
  const p = autoPick(t);
  assert.equal(p.x, 0);
  assert.deepEqual(p.ys, [2]);
  const d = buildDiagram(t, { x: 0, ys: [2] });
  assert.deepEqual(points(d, d.series[0]), [[49, 5], [51, 7]]);
  const none = autoPick(parseDelimited("a;b\nx;y\nz;w"));
  assert.deepEqual(none.ys, []);
  assert.deepEqual(autoPick({ cols: [], rows: [] }).ys, []);
});

test("thin keeps first and last point; long series in buildDiagram are limited", () => {
  const a = Array.from({ length: 10000 }, (_, i) => [i, i * 2]);
  const th = thin(a);
  assert.equal(th.length, MAX_POINTS);
  assert.deepEqual(th[0], [0, 0]);
  assert.deepEqual(th[th.length - 1], [9999, 19998]);
  assert.equal(thin(a.slice(0, 5)).length, 5);
  const big = { cols: ["x", "y"], rows: a.map(r => r.map(String)) };
  const d = buildDiagram(big, { x: 0, ys: [1] });
  assert.equal(d.series[0].rows.length, MAX_POINTS);
  assert.equal(d.series[0].marker, false);
});
