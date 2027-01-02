import { test } from "node:test";
import assert from "node:assert/strict";
import { parseLimits, tableFindings, mergeChecks, scanLog, checkText, compactCheck } from "../src/modules/scripts/summary.js";
import { pickResultFiles } from "../src/modules/scripts/filecheck.js";
import { parseDelimited } from "../src/modules/scripts/compare.js";
import { buildTable } from "../src/modules/scripts/batch.js";

const csv = parseDelimited("bus;U [pu];P [MW];status\nWind 1;0,98;10,0;ok\nGrid;1,01;5,0;ok\nWind 2;1,13;7,0;ok\nWind 3;;3,0;n/a");
const tb = [{ file: "res.csv", sheet: "", cols: csv.cols, rows: csv.rows }];

test("tableFindings: a column named like the limit is checked cell by cell, rows are named by the first text column, empty cells are skipped", () => {
  const { limits } = parseLimits("U 0.9 .. 1.1\nP <= 8\nTHD < 5");
  const r = tableFindings(tb, limits);
  assert.equal(r.checked, 7);                                   // U: 3 numbers (the empty cell is skipped), P: 4 numbers
  assert.deepEqual(r.findings.filter(f => !f.ok).map(f => [f.label, f.value, f.file]), [["Wind 2 · U [pu]", 1.13, "res.csv"], ["Wind 1 · P [MW]", 10, "res.csv"]]);
  assert.deepEqual(r.missing.map(l => l.name), ["THD"]);       // no column → reported, never "OK"
  assert.match(checkText(r), /OUTSIDE: Wind 2 · U \[pu\] = 1.13 \(limit: U 0.9 .. 1.1\) \[file res.csv\]/);
  assert.equal(compactCheck(r).bad[0].file, "res.csv");
});

test("tableFindings: whole-word match only, sheet name in the file, rows without a name get #n, columns like m:u match", () => {
  const { limits } = parseLimits("U 0.9 .. 1.1");
  const t2 = [{ file: "a.xlsx", sheet: "Buses", cols: ["Output", "m:u", "Umax"], rows: [["5", "1.2", "7"], ["6", "1.0", "7"]] }];
  const r = tableFindings(t2, limits);
  assert.equal(r.checked, 2);                                   // "m:u" yes; "Output" and "Umax" are other words
  assert.deepEqual(r.findings.map(f => [f.label, f.ok, f.file]), [["#1 · m:u", false, "a.xlsx / Buses"], ["#2 · m:u", true, "a.xlsx / Buses"]]);
});

test("mergeChecks: a limit found in either place is not missing; files of a run are picked by type, age and size", () => {
  const { limits } = parseLimits("U 0.9 .. 1.1\nTHD < 5\nQ >= 0");
  const log = [{ t: "out", line: "THD = 6" }];
  const m = mergeChecks(scanLog(log, limits), tableFindings(tb, limits));
  assert.deepEqual(m.missing.map(l => l.name), ["Q"]);
  assert.equal(m.checked, 1 + 3);
  assert.equal(mergeChecks(null, null), null);
  assert.equal(mergeChecks(scanLog(log, limits), null).checked, 1);
  const files = pickResultFiles([
    { name: "a.csv", ext: "csv", size: 10, modified: 5000 }, { name: "old.csv", ext: "csv", size: 10, modified: 1000 }, { name: "p.png", ext: "png", size: 10, modified: 6000 },
    { name: "~$b.xlsx", ext: "xlsx", size: 10, modified: 6000 }, { name: "big.csv", ext: "csv", size: 99e6, modified: 6000 }, { name: "b.XLSX", ext: "xlsx", size: 10, modified: 7000 }, { name: "d", dir: true, ext: "", modified: 9000 },
  ], 4000);
  assert.deepEqual(files.map(f => f.name), ["b.XLSX", "a.csv"]);
});

test("batch table: values outside the limits in the result FILES of a case show in its status", () => {
  const params = [{ key: "P", label: "P" }];
  const rows = [{ name: "A", inputs: { P: "1" }, values: { U: 1.0 }, ok: true, fileBad: 2 }, { name: "B", inputs: { P: "2" }, values: { U: 1.0 }, ok: true }];
  const t = buildTable({ params, cols: ["P"], rows, limitsText: "U 0.9 .. 1.1" });
  assert.deepEqual(t.body.map(r => r[r.length - 1]), ["OK (2⚠)", "OK"]);
  assert.equal(t.bad[0][t.head.length - 1], true);
  assert.equal(t.bad[1][t.head.length - 1], false);
});
