import { test } from "node:test";
import assert from "node:assert/strict";
import { quick, unitOf, quantities, num, scaled } from "../plugins/qcalc/logic.js";
import { parse, evaluate } from "../src/core/expr.js";

const ev = s => evaluate(parse(s), {});
const Q = q => quick(q, { ev, loc: "en-US" });
const by = (r, k) => r.find(x => x.key === k);

test("unitOf: prefixes, M / m, bare lowercase words are not units", () => {
  assert.deepEqual(unitOf("MVA"), { base: "VA", mult: 1e6 });
  assert.deepEqual(unitOf("mva"), { base: "VA", mult: 1e6 });
  assert.deepEqual(unitOf("kV"), { base: "V", mult: 1e3 });
  assert.deepEqual(unitOf("kv"), { base: "V", mult: 1e3 });
  assert.deepEqual(unitOf("mV"), { base: "V", mult: 1e-3 });
  assert.deepEqual(unitOf("Mvar"), { base: "var", mult: 1e6 });
  assert.deepEqual(unitOf("mΩ"), { base: "ohm", mult: 1e-3 });
  assert.equal(unitOf("a"), null); assert.equal(unitOf("v"), null); assert.equal(unitOf("w"), null);
  assert.deepEqual(unitOf("A"), { base: "A", mult: 1 });
});

test("quantities: values in base units, pf by keyword or as a lone number, symbols are ignored", () => {
  const a = quantities("Sk = 250 MVA at 33 kV");
  assert.equal(a.rest, ""); assert.deepEqual(a.list.map(x => [x.kind, x.v]), [["S", 250e6], ["U", 33e3]]);
  assert.equal(quantities("5 MW cos 0.95").pf, 0.95);
  assert.equal(quantities("5 MW 0,95").pf, 0.95);
  assert.equal(quantities("5 MW 3").pf, null);
  assert.deepEqual(quantities("8 % 100 MVA").list.map(x => [x.kind, x.v]), [["rel", 0.08], ["S", 100e6]]);
  assert.equal(quantities("5 a 3").list.length, 0);
});

test("S and U → I and Zbase", () => {
  const r = Q("50 MVA 33 kV");
  assert.equal(by(r, "I").title, "I = 874.8 A");
  assert.equal(by(r, "Zb").title, "Zbase = 21.78 Ω");
  assert.equal(by(Q("250MVA 33kV"), "I").title, "I = 4.374 kA");
});

test("power triangle", () => {
  const r = Q("5 MW cos 0.95");
  assert.equal(by(r, "S").title, "S = 5.263 MVA"); assert.equal(by(r, "Q").title, "Q = 1.643 Mvar");
  const s = Q("10 MW 3 Mvar");
  assert.equal(by(s, "S").title, "S = 10.44 MVA"); assert.equal(by(s, "pf").title, "cos φ = 0.9578");
  assert.equal(by(Q("5 MVA 0.9"), "P").title, "P = 4.5 MW");
});

test("I and U → S, Z and U → S, percent on a base → ohm, ohm on a base → pu", () => {
  assert.equal(by(Q("132kV 1250A"), "S").title, "S = 285.8 MVA");
  assert.equal(by(Q("Z 21.78 ohm 33 kV"), "S").title, "S = 50 MVA");
  const z = Q("8 % 100 MVA 33 kV");
  assert.equal(z[0].key, "Zr"); assert.equal(z[0].title, "Z = 0.8712 Ω");
  assert.equal(by(Q("0.08 pu 100 MVA 33 kV"), "Zr").title, "Z = 0.8712 Ω");
  assert.match(by(Q("10.89 ohm 100 MVA 33 kV"), "zpu").title, /^Z = 1 pu \(100 %\)$/);
  assert.equal(by(Q("3 MVA 400 V 6 %"), "Zr").title, "Z = 3.2 mΩ");
});

test("unit conversion", () => {
  assert.equal(Q("2500 kVA in MVA")[0].copy, "2.5 MVA");
  assert.equal(Q("400 V to kV")[0].copy, "0.4 kV");
  assert.equal(Q("2500 kVA")[0].title, "2.5 MVA  =  2500 kVA  =  2,500,000 VA");
  assert.equal(Q("0.4 kV")[0].title, "0.4 kV  =  400 V");
  assert.deepEqual(Q("2500 kVA in V"), []);                  // a different quantity: no answer
});

test("arithmetic, also with one unit; decimal comma, sqrt, ², √", () => {
  assert.equal(Q("33 kV * 1.1")[0].copy, "36.3 kV");
  assert.equal(Q("33 kV * 1,1")[0].copy, "36.3 kV");
  assert.equal(Q("2^10")[0].copy, "1024");
  assert.equal(Q("33*1.1/sqrt(3)")[0].copy, "20.96");
  assert.equal(Q("√3 * 33")[0].copy, "57.16");
  assert.equal(Q("(3+4)*2")[0].copy, "14");
  assert.equal(Q("1,5 * 2")[0].copy, "3");
  assert.deepEqual(Q("50 MVA / 33 kV"), []);               // two kinds of units in one sum: no guess
});

test("no false alarms in ordinary searches", () => {
  for (const q of ["", "a", "FRT", "G99 2.1", "2026-12-01", "12.5.2026", "5 a 3", "FRT 150 ms", "p:hill 2", "Hill 33 kV", "tasks 2+3 ok", "7", "-5", "user@mail.com 1"])
    assert.deepEqual(Q(q), [], q);
});

test("number format: four significant digits, locale mark", () => {
  assert.equal(num(874.7659), "874.8"); assert.equal(num(874.7659, "sk-SK").replace(/\s/g, ""), "874,8");
  assert.equal(num(12345.6), "12,350"); assert.equal(num(0.00012345), "0.0001234");
  assert.deepEqual(scaled(0.8712, "ohm"), { n: 0.8712, u: "Ω" });
  assert.deepEqual(scaled(0.0032, "ohm"), { n: 3.2, u: "mΩ" });
});
