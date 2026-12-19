import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { num, parseDelimited, tableOf, flattenJson, diffTables, cellDiff, diffVals, diffLines, pairFiles, fmtDelta, fmtNum, autoKey, kindOf } from "../src/modules/scripts/compare.js";
import { readXlsx } from "../src/modules/scripts/xlsxread.js";
import { trimRuns, MAX_RUNS } from "../src/modules/scripts/history.js";

const here = dirname(fileURLToPath(import.meta.url));

test("num: decimal comma and point, text is NaN", () => {
  assert.equal(num("1,25"), 1.25);
  assert.equal(num(" 1.25 "), 1.25);
  assert.equal(num("1e-3"), 0.001);
  assert.equal(num("-.5"), -0.5);
  assert.ok(Number.isNaN(num("abc")));
  assert.ok(Number.isNaN(num("")));
  assert.ok(Number.isNaN(num("1,2,3")));
});

test("parseDelimited: ; with decimal commas, quotes, BOM, duplicate / empty headers", () => {
  const t = parseDelimited('\ufeffbus;U;note\r\nWind 1;0,98;"a;b"\r\nGrid;1,01;\r\n');
  assert.deepEqual(t.cols, ["bus", "U", "note"]);
  assert.deepEqual(t.rows, [["Wind 1", "0,98", "a;b"], ["Grid", "1,01", ""]]);
  assert.deepEqual(parseDelimited("a,b,a,\n1,2,3,4").cols, ["a", "b", "a (2)", "#4"]);
  assert.deepEqual(parseDelimited("a\tb\n1\t2").rows, [["1", "2"]]);
  assert.deepEqual(parseDelimited('x,y\n"he said ""hi""",2').rows, [['he said "hi"', "2"]]);
  assert.deepEqual(parseDelimited(""), { cols: [], rows: [] });
});

test("diffTables: rows matched by the first unique column", () => {
  const a = parseDelimited("bus;U;P\nW1;0,98;10\nGrid;1,01;5\nW2;1,05;7");
  const b = parseDelimited("bus;U;P;Q\nW1;0,98;10;1\nGrid;1,03;5;2\nW3;1,0;3;3");
  const d = diffTables(a, b);
  assert.equal(d.key, "bus");
  assert.deepEqual(d.cols, ["U", "P"]);
  assert.deepEqual(d.added, ["Q"]);
  assert.deepEqual(d.rows.map(r => [r.k, r.status]), [["W1", "same"], ["Grid", "changed"], ["W2", "removed"], ["W3", "added"]]);
  const g = d.rows[1].cells[0];
  assert.ok(g.changed && Math.abs(g.delta - 0.02) < 1e-9 && Math.abs(g.rel - 0.02 / 1.01) < 1e-9);
  assert.deepEqual(d.counts, { same: 1, changed: 1, added: 1, removed: 1, cells: 1 });
  assert.equal(d.same, false);
});

test("diffTables: identical tables are the same, tolerance hides small changes", () => {
  const a = parseDelimited("k,v\na,1.000\nb,2");
  assert.equal(diffTables(a, a).same, true);
  const b = parseDelimited("k,v\na,1.0004\nb,2");
  assert.equal(diffTables(a, b).counts.changed, 1);
  assert.equal(diffTables(a, b, { rel: 1e-3 }).same, true);
  assert.equal(diffTables(a, b, { abs: 0.01 }).same, true);
});

test("diffTables: no unique first column → rows by position; own key", () => {
  const a = parseDelimited("t,v\n1,5\n1,6");
  const b = parseDelimited("t,v\n1,5\n1,7\n1,8");
  assert.equal(autoKey(a, b), "");
  const d = diffTables(a, b);
  assert.deepEqual(d.rows.map(r => r.status), ["same", "changed", "added"]);
  assert.equal(diffTables(a, b, { key: "v" }).key, "v");
  assert.equal(diffTables(a, b, { key: "nope" }).key, "");
});

test("cellDiff: text and numbers", () => {
  assert.equal(cellDiff("ok", "ok ").changed, false);
  assert.equal(cellDiff("ok", "bad").changed, true);
  assert.equal(cellDiff("0", "0.5").rel, null);
  assert.equal(cellDiff("2", "3").rel, 0.5);
  assert.equal(fmtDelta(cellDiff("2", "3")), "+1 (+50.0 %)");
  assert.equal(fmtDelta(cellDiff("1", "1.01")), "+0.01 (+1.00 %)");
  assert.equal(fmtNum(0.1 + 0.2), "0.3");
});

test("flattenJson: nested paths", () => {
  const t = flattenJson('{"a":{"b":1,"c":[2,3]},"d":"x"}');
  assert.deepEqual(t.rows, [["a.b", "1"], ["a.c.0", "2"], ["a.c.1", "3"], ["d", "x"]]);
  assert.equal(flattenJson("{broken"), null);
});

test("diffVals: in the order of the script inputs, arrays compared as text", () => {
  const params = [{ key: "N", label: "Počet", type: "int" }, { key: "MODE", label: "Režim", type: "choice" }, { key: "PLOTS", label: "Grafy", type: "plots" }];
  const r = diffVals(params, { N: 5, MODE: "a", PLOTS: ["x", "y"] }, { N: 6, MODE: "a", PLOTS: ["x", "y"] });
  assert.deepEqual(r.map(x => [x.key, x.changed]), [["N", true], ["MODE", false], ["PLOTS", false]]);
  assert.equal(r[0].label, "Počet");
  assert.equal(diffVals([], { a: 1 }, { a: 1, b: 2 }).length, 2);
});

test("diffLines: LCS keeps the common lines", () => {
  const d = diffLines(["a", "b", "c", "d"], ["a", "c", "x", "d"]);
  assert.deepEqual(d.map(l => l.t + l.line), [" a", "-b", " c", "+x", " d"]);
  assert.deepEqual(diffLines([], ["z"]), [{ t: "+", line: "z" }]);
  assert.ok(diffLines(Array(2000).fill("x"), Array(2000).fill("x")).length <= 1500);
});

test("pairFiles: by relative name, kinds from the extension", () => {
  const fa = [{ rel: "p/plot_2.png", ext: "png" }, { rel: "res.csv", ext: "csv" }, { rel: "old.txt", ext: "txt" }];
  const fb = [{ rel: "p/plot_10.png", ext: "png" }, { rel: "p/plot_2.png", ext: "png" }, { rel: "res.csv", ext: "csv" }];
  const p = pairFiles(fa, fb);
  assert.deepEqual(p.map(x => [x.rel, x.status, x.kind]), [["old.txt", "removed", "text"], ["p/plot_2.png", "both", "image"], ["p/plot_10.png", "added", "image"], ["res.csv", "both", "table"]]);
  assert.equal(kindOf("xlsx"), "table");
  assert.equal(kindOf("json"), "json");
});

test("readXlsx: shared strings, numbers, empty cells, entities, several sheets", async () => {
  const sheets = await readXlsx(new Uint8Array(readFileSync(join(here, "fixtures", "results.xlsx"))));
  assert.deepEqual(sheets.map(s => s.name), ["Výsledky", "Druhý"]);
  assert.deepEqual(sheets[0].cols, ["bus", "U [pu]", "note"]);
  assert.deepEqual(sheets[0].rows, [["Wind 1", "0.98", "ok & <fine>"], ["Grid", "1.01", ""], ["Wind 3", "1.12", "hi"]]);
  assert.deepEqual(sheets[1].cols, ["#1", "x", "5"]);
  assert.deepEqual(sheets[1].rows, [["", "y", "6.5"]]);
});

test("trimRuns: keeps the newest, pinned runs stay, returns the dropped ones", () => {
  const runs = Array.from({ length: MAX_RUNS + 3 }, (_, i) => ({ id: "r" + i, at: 1000 - i, pin: i === MAX_RUNS + 1 }));
  const { keep, drop } = trimRuns(runs);
  assert.equal(keep.length, MAX_RUNS + 1);
  assert.deepEqual(drop.map(r => r.id), ["r" + MAX_RUNS, "r" + (MAX_RUNS + 2)]);
  assert.ok(keep.some(r => r.pin));
});
