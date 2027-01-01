import { test } from "node:test";
import assert from "node:assert/strict";
import { splitHeader, fmtNumber, autoDecimals, planColumns, buildTable, toHtml, toText, isNumericCol } from "../src/modules/scripts/wordtable.js";

test("splitHeader: brackets, suffix, slash, ordinary words stay", () => {
  assert.deepEqual(splitHeader("U [kV]"), { name: "U", unit: "kV" });
  assert.deepEqual(splitHeader("P (mw)"), { name: "P", unit: "MW" });
  assert.deepEqual(splitHeader("Q_Mvar"), { name: "Q", unit: "Mvar" });
  assert.deepEqual(splitHeader("f / hz"), { name: "f", unit: "Hz" });
  assert.deepEqual(splitHeader("Loading [% of Ir]"), { name: "Loading", unit: "% of Ir" });
  assert.deepEqual(splitHeader("Bus_name"), { name: "Bus name", unit: "" });
  assert.deepEqual(splitHeader("Case A"), { name: "Case A", unit: "" });
  assert.deepEqual(splitHeader("I_A"), { name: "I", unit: "A" });
  assert.deepEqual(splitHeader("[kV]"), { name: "[kV]", unit: "" });
  assert.deepEqual(splitHeader("Loading_%"), { name: "Loading", unit: "%" });
});

test("fmtNumber: rounding half up, comma / point, no negative zero, grouping", () => {
  assert.equal(fmtNumber(1.005, 2), "1,01");
  assert.equal(fmtNumber(2.675, 2, { comma: false }), "2.68");
  assert.equal(fmtNumber(-0.001, 2), "0,00");
  assert.equal(fmtNumber(-1.234, 1), "−1,2");
  assert.equal(fmtNumber(12, 0), "12");
  assert.equal(fmtNumber(1234567.891, 1, { group: true }), "1\u202f234\u202f567,9");
  assert.equal(fmtNumber(1e-7, 3), "0,000");
  assert.equal(fmtNumber(NaN), "");
});

test("autoDecimals: by unit, else from values", () => {
  assert.equal(autoDecimals("kV", []), 2);
  assert.equal(autoDecimals("A", []), 0);
  assert.equal(autoDecimals("", ["1", "2", "3"]), 0);
  assert.equal(autoDecimals("", ["0,123", "0.5"]), 3);
  assert.equal(autoDecimals("", ["12,5", "3"]), 2);
  assert.equal(autoDecimals("", ["123,5"]), 1);
});

const T = { cols: ["Bus_name", "U [kV]", "I_A", "Loading [%]", "note"], rows: [
  ["B1", "110,2345", "501.7", "62.449", "ok"],
  ["B2", "109.9", "1203.2", "101.25", ""],
  ["B3", "n/a", "88", "5", "check"],
] };

test("planColumns: text vs numeric", () => {
  const p = planColumns(T);
  assert.deepEqual(p.map(x => x.numeric), [false, true, true, true, false]);
  assert.equal(isNumericCol({ cols: ["a"], rows: [["x"], ["1"], ["y"]] }, 0), false);
  assert.deepEqual(p.map(x => x.unit), ["", "kV", "A", "%", ""]);
});

test("buildTable: units in header, decimals by unit, comma, text passes through", () => {
  const b = buildTable(T);
  assert.deepEqual(b.head.map(h => h.text), ["Bus name", "U [kV]", "I [A]", "Loading [%]", "note"]);
  assert.deepEqual(b.rows[0].map(c => c.text), ["B1", "110,23", "502", "62,4", "ok"]);
  assert.deepEqual(b.rows[1].map(c => c.text), ["B2", "109,90", "1203", "101,3", ""]);
  assert.equal(b.rows[2][1].text, "n/a");           // "n/a" in a numeric column stays as it is
});

test("buildTable: options – point, unit row, own decimals, hidden column, renamed header, max rows", () => {
  const T2 = { cols: ["U [kV]", "P"], rows: [["1,5", "10,25"], ["2,5", "20"], ["3", "30"]] };
  const b = buildTable(T2, { "U [kV]": { dec: 0, title: "Napätie" }, P: { unit: "MW", dec: 1 } }, { comma: false, unitRow: true, maxRows: 2 });
  assert.deepEqual(b.head.map(h => h.text), ["Napätie", "P"]);
  assert.deepEqual(b.units, ["kV", "MW"]);
  assert.deepEqual(b.rows.map(r => r.map(c => c.text)), [["2", "10.3"], ["3", "20.0"]]);
  assert.equal(b.cut, 1);
  const h = buildTable(T2, { P: { on: false } });
  assert.deepEqual(h.head.map(x => x.text), ["U [kV]"]);
});

test("toHtml / toText: table, escaping, caption, unit row", () => {
  const b = buildTable({ cols: ["Name <x>", "U [kV]"], rows: [["a&b", "1"]] }, {}, { unitRow: true });
  const html = toHtml(b, { caption: "Tab. 1" });
  assert.match(html, /^<p [^>]*>Tab\. 1<\/p><table /);
  assert.match(html, /Name &lt;x&gt;/);
  assert.match(html, /a&amp;b/);
  assert.equal((html.match(/<tr>/g) || []).length, 3);
  assert.equal(toText(b, { caption: "Tab. 1" }), "Tab. 1\nName <x>\tU\n\tkV\na&b\t1,00");
  assert.match(toHtml(b, { lines: "horizontal" }), /border:none;border-bottom/);
});
