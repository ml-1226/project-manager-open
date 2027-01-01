import { test } from "node:test";
import assert from "node:assert/strict";
import { rangeValues, parsePaste, coerce, planCases, extractValues, caseFolders, buildTable, toTsv, toCsv, sanitize, fmtNum } from "../src/modules/scripts/batch.js";
import { parseScript } from "../src/modules/scripts/spec.js";

const SRC = `
OUT = r"."            # @in folder | Output
P_MW = 10.0           # @in float | Active power | unit=MW
MODE = "a"            # @in choice | Mode | options="a":Alpha,"b":Beta
ON = False            # @in bool | Switched on
NUMS = (1.0, 2.0)     # @in floats | Values
`;
const { params } = parseScript(SRC, "t.py");

test("rangeValues: both directions, no float noise, step 0 / junk → nothing, capped", () => {
  assert.deepEqual(rangeValues("0", "0.3", "0.1"), ["0", "0.1", "0.2", "0.3"]);
  assert.deepEqual(rangeValues("1", "0", "0.5"), ["1", "0.5", "0"]);
  assert.deepEqual(rangeValues("10", "30", "10"), ["10", "20", "30"]);
  assert.deepEqual(rangeValues("1,0", "1,2", "0,1"), ["1", "1.1", "1.2"]);
  assert.deepEqual(rangeValues("0", "5", "0"), []);
  assert.deepEqual(rangeValues("a", "5", "1"), []);
  assert.equal(rangeValues("0", "1000000", "1").length, 200);
});

test("parsePaste: header by key or label, name column, unknown headers are reported", () => {
  const r = parsePaste("Case\tActive power\tMode\tfoo\nA\t5\tBeta\tx\nB\t7,5\ta\ty", params);
  assert.deepEqual(r.cols, ["P_MW", "MODE"]);
  assert.deepEqual(r.rows.map(x => [x.name, x.vals.P_MW, x.vals.MODE]), [["A", "5", "Beta"], ["B", "7,5", "a"]]);
  assert.deepEqual(r.unknown, ["foo"]);
  const r2 = parsePaste("P_MW;ON\n1;1\n2;0", params);   // no name column
  assert.deepEqual(r2.rows.map(x => x.name), ["", ""]);
  assert.deepEqual(parsePaste("only one line", params).rows, []);
});

test("coerce: numbers with comma, bool words, choice by label, problems are reported", () => {
  const [p, mode, on, , nums] = [params[1], params[2], params[3], 0, params[4]];
  assert.deepEqual(coerce(p, "7,5"), { v: 7.5 });
  assert.deepEqual(coerce(p, "abc"), { problem: "number" });
  assert.deepEqual(coerce(p, ""), { problem: "empty" });
  assert.deepEqual(coerce(on, "áno"), { v: true });
  assert.deepEqual(coerce(on, "0"), { v: false });
  assert.deepEqual(coerce(mode, "Beta"), { v: "b" });
  assert.deepEqual(coerce(mode, "zzz"), { problem: "option" });
  assert.deepEqual(coerce(nums, "1; 2,5 3"), { v: "1, 2.5, 3" });
});

test("planCases: form values + the case, problems per case, the form is never changed", () => {
  const base = { OUT: "C:\\o", P_MW: 10, MODE: "a", ON: false, NUMS: "1, 2" };
  const plan = planCases({ params, base, cols: ["P_MW", "MODE"], cases: [{ vals: { P_MW: "5", MODE: "Beta" } }, { vals: { P_MW: "x", MODE: "a" } }] });
  assert.deepEqual(plan[0].vals, { ...base, P_MW: 5, MODE: "b" });
  assert.deepEqual(plan[0].problems, []);
  assert.deepEqual(plan[1].problems, [{ key: "P_MW", problem: "number" }]);
  assert.equal(base.P_MW, 10);
});

test("extractValues: label = number pairs, last wins, decimal comma, ignores status lines", () => {
  const v = extractValues([{ t: "info", line: "▶ x.py" }, { t: "out", line: "U_bus1 = 1,07 pu, I = 120" }, { t: "out", line: "Losses: 0.5 MW" }, { t: "out", line: "Losses: 0.7 MW" }, { t: "err", line: "X = 9" }, { t: "ok", line: "✓ Done" }]);
  assert.deepEqual(v, { U_bus1: 1.07, I: 120, Losses: 0.7 });
  assert.deepEqual(extractValues([{ t: "out", line: "nothing useful here" }]), {});
});

test("caseFolders: safe and unique", () => {
  assert.deepEqual(caseFolders(["A/B", "a/b", "", "Case: 1"]), ["A_B", "a_b (2)", "case 3", "Case_ 1"]);
  assert.equal(sanitize("  x. "), "x");
});

test("buildTable: columns = inputs + union of results, limits mark values, failed case marked, decimal comma", () => {
  const rows = [
    { name: "A", inputs: { P_MW: "5" }, values: { U: 1.02, I: 100 }, ok: true },
    { name: "B", inputs: { P_MW: "50" }, values: { U: 1.12, Losses: 2.5 }, ok: true },
    { name: "C", inputs: { P_MW: "x" }, values: {}, ok: false },
  ];
  const tb = buildTable({ params, cols: ["P_MW"], rows, limitsText: "U 0.9 .. 1.1", dec: ",", labels: "Case", status: "Status", okText: "OK", failText: "failed" });
  assert.deepEqual(tb.head, ["Case", "Active power", "U", "I", "Losses", "Status"]);
  assert.deepEqual(tb.body[1], ["B", "50", "1,12", "", "2,5", "OK (1⚠)"]);
  assert.equal(tb.bad[1][2], true);
  assert.equal(tb.bad[0][2], false);
  assert.equal(tb.bad[2][5], true);
  assert.equal(toTsv(tb).split("\n")[1], "A\t5\t1,02\t100\t\tOK");
  assert.equal(toCsv(tb).split("\r\n")[2], "B;50;1,12;;2,5;OK (1⚠)");
  assert.equal(fmtNum(0.1 + 0.2), "0.3");
});
