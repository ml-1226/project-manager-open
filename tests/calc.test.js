// Calculations that results depend on – run: npm test (node's built-in runner, no extra packages).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cableCalc, DB } from "../src/modules/cable/calc.js";
import { calc as xgrid, DEF as XDEF } from "../src/modules/xgrid/calc.js";
import { step, DEF as DDEF } from "../src/modules/droop/calc.js";

const near = (a, b, tol = 1e-9, msg) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${msg || ""} ${a} ≠ ${b}`);

test("cable: table values for a cross-section", () => {
  const r = cableCalc({ material: "Cu", s: 240, k: 3 });
  const row = DB.Cu.find(x => x[3] === 240);
  near(r.R, row[0]); near(r.X, row[1]); near(r.C, row[2]);
  assert.equal(r.interpolated, true);
});

test("cable: zero sequence = k · Z1, coupling and neutral per the DIgSILENT FAQ", () => {
  const r = cableCalc({ R: 0.1, X: 0.08, s: "", k: 3, n: 1 });
  near(r.R0, 0.3); near(r.X0, 0.24);
  near(r.Rpn, (r.R0 - r.R) / 3); near(r.Xpn, (r.X0 - r.X) / 3);    // Z_earth = (Z0 − Z1)/3
  near(r.Rn, r.RnN + r.Rpn); near(r.Xn, r.XnN + r.Xpn);            // Z_NE = Z_neutral + Z_earth
  assert.equal(r.match, true);
});

test("cable: Z0N/Z1 = 4 → Z_neutral = Z1", () => {
  const r = cableCalc({ R: 0.2, X: 0.1, k: 3, nmode: "z0n", kN: 4 });
  near(r.RnN, 0.2); near(r.XnN, 0.1);
});

test("cable: unknown cross-section is an error", () => {
  assert.throws(() => cableCalc({ material: "Cu", s: 777 }));
});

test("external grid: Ik3 ↔ Sk'' and Zk = c·U²/Sk''", () => {
  const cs = XDEF.cases[1];
  const r = xgrid(XDEF, cs);
  near(r.Sk, Math.sqrt(3) * XDEF.U * cs.Ik3);
  near(r.Zk, (cs.c * XDEF.U ** 2) / r.Sk);
  near(Math.hypot(r.R1, r.X1), r.Zk, 1e-9, "|Z1| = Zk");
  near(r.X1 / r.R1, cs.XR3, 1e-9, "X/R");
});

test("external grid: sheet method X0/X1 = 3·Ik3/Ik1 − 2", () => {
  const cs = XDEF.cases[0];
  const r = xgrid({ ...XDEF, method: "sheet" }, cs);
  near(r.X0X1, (3 * cs.Ik3) / cs.Ik1 - 2);
});

test("external grid: exact method reproduces Ik1 (|2Z1+Z0| = √3·c·U/Ik1)", () => {
  const cs = XDEF.cases[1];
  const r = xgrid({ ...XDEF, method: "exact" }, cs);
  const Zl = Math.hypot(2 * r.R1 + r.R0, 2 * r.X1 + r.X0);
  near((Math.sqrt(3) * cs.c * XDEF.U) / Zl, cs.Ik1, 1e-9, "Ik1");
});

test("droop: no response inside the deadband", () => {
  const r = step(DDEF, { f: 50.1 });
  near(r.df, 0); near(r.P, DDEF.Pset);
});

test("droop: ΔP = −(Δf/fn)/(s/100)·Pmax above the deadband", () => {
  const c = { ...DDEF, limit: false };
  const r = step(c, { f: 50.5 });
  near(r.df, 0.3, 1e-9, "Δf");
  near(r.dP, -(0.3 / 50) / 0.05 * c.Pmax);
});

test("droop: real droop from a measured point on the expected line is the set droop", () => {
  const c = { ...DDEF, limit: false };
  const P = step(c, { f: 51 }).P;
  near(step(c, { f: 51, Pm: P }).sReal, c.s, 1e-9, "s real");
});

test("droop: P limited to Pmax below the deadband", () => {
  const r = step({ ...DDEF, limit: true }, { f: 49 });
  assert.ok(r.P <= DDEF.Pmax + 1e-9 && r.limited);
});

test("calculator: expressions", async () => {
  const { evaluate } = await import("../plugins/calc/engine.js");
  assert.equal(evaluate("2+3*4"), 14);
  assert.equal(evaluate("-2^2"), -4);
  assert.equal(evaluate("2^-1"), 0.5);
  assert.equal(evaluate("1,5×4"), 6);
  near(evaluate("sin(30)"), 0.5, 1e-12);
  assert.equal(evaluate("sin(180)"), 0);
  assert.equal(evaluate("sin(pi/2", { unit: "rad" }), 1);
  near(evaluate("sin(100)", { unit: "grad" }), 1, 1e-12);
  near(evaluate("2π"), 2 * Math.PI, 1e-12);
  assert.equal(evaluate("3(4+1)"), 15);
  assert.equal(evaluate("5!"), 120);
  assert.equal(evaluate("200×5%"), 10);
  assert.equal(evaluate("√(16)+log(1000)+ln(e)"), 8);
  assert.equal(evaluate("root(-27;3)"), -3);
  assert.equal(evaluate("logn(8;2)"), 3);
  assert.equal(evaluate("ncr(5;2)+npr(5;2)"), 30);
  assert.equal(evaluate("2e+3+ans", { ans: 1 }), 2001);
  assert.equal(evaluate("A×x", { vars: { A: 3, x: 4 } }), 12);
  for (const bad of ["1/0", "2+", "()/()", "alert(1)", "ln(0)", "root(8)"]) assert.throws(() => evaluate(bad), bad);
});

test("calculator: complex numbers, polar form, fractions", async () => {
  const { evaluate, text, fraction } = await import("../plugins/calc/engine.js");
  const z = (s, o) => text(evaluate(s, o), o);
  assert.equal(z("(1+2j)(3-4j)"), "11 + 2j");
  assert.equal(z("1/(1+j)"), "0.5 − 0.5j");
  assert.equal(z("√(-4)"), "2j");
  assert.equal(z("j^2"), "-1");
  assert.equal(z("e^(jπ)"), "-1");
  assert.equal(z("10∠90"), "10j");
  assert.equal(z("3+4j", { form: "polar", digits: 6 }), "5∠53.1301°");
  assert.equal(z("10∠30+10∠-30", { digits: 8 }), "17.320508");
  assert.equal(z("abs(3+4j)+arg(j)"), "95");
  assert.equal(z("conj(2+3j)"), "2 − 3j");
  assert.equal(z("sin(asin(2))", { unit: "rad", digits: 8 }), "2");
  assert.equal(z("1/3+1/6", { frac: true }), "1/2");
  assert.equal(z("5/4-1", { frac: true }), "1/4");
  assert.equal(z("π/6", { frac: true }), "π/6");
  assert.equal(z("(1+j)/3", { frac: true }), "1/3 + 1/3j");
  assert.equal(z("47000", { eng: true }), "47e3");
  assert.deepEqual(fraction(0.375), [3, 8]);
  assert.equal(fraction(Math.SQRT2), null);
});

test("calculator: droop, k-factor, grid formulas", async () => {
  const { runFormula, defaults } = await import("../plugins/calc/formulas.js");
  const get = (rows, name) => rows.find(r => r[0] === name)?.[1];
  // 50.5 Hz, threshold 50.2, s 5 %, Pref 100 MW: ΔP = −(0.3/50)/0.05·100 = −12 MW
  const f = runFormula("droopf", defaults("droopf"));
  near(get(f, "ΔP"), -12, 1e-9);
  near(get(f, "P = P₀ + ΔP"), 68, 1e-9);
  near(get(runFormula("droopf", { ...defaults("droopf"), dpm: "-12" }, "s"), "clcDroop"), 5, 1e-9);
  // under-frequency adds power
  near(get(runFormula("droopf", { ...defaults("droopf"), f: "49,5" }), "ΔP"), 12, 1e-9);
  // +3 % voltage, s 4 %, Qref 33: ΔQ = −(0.03/0.04)·33
  near(get(runFormula("droopu", defaults("droopu")), "ΔQ"), -24.75, 1e-9);
  near(get(runFormula("droopu", { ...defaults("droopu"), dqm: "-24.75" }, "s"), "clcDroop"), 4, 1e-9);
  // k-factor: U 0.5, k 2 → ΔIq 1.0 (full) or 0.8 (behind the 0.1 deadband); inside the deadband nothing
  near(get(runFormula("kfactor", defaults("kfactor")), "ΔIq"), 1);
  near(get(runFormula("kfactor", defaults("kfactor"), "find", "minus"), "ΔIq"), 0.8);
  near(get(runFormula("kfactor", { ...defaults("kfactor"), u: "0.95" }), "ΔIq"), 0);
  near(get(runFormula("kfactor", { ...defaults("kfactor"), diqm: "1" }, "k"), "k"), 2);
  assert.equal(get(runFormula("kfactor", { ...defaults("kfactor"), k: "4" }), "clcIqLimited"), 1);
  // grid: SCR 15, Ik = 1500/(√3·110)
  const g = runFormula("grid", defaults("grid"));
  near(get(g, "SCR"), 15);
  near(get(g, "Ik″"), 1500 / (Math.sqrt(3) * 110));
  near(get(g, "ΔU / U"), (Math.cos(Math.atan(10)) * 100 / 1500) * 100);
  near(get(runFormula("power", { p: "3", q: "4", u: "1" }, "q"), "S"), 5);
  assert.equal(get(runFormula("quad", defaults("quad")), "x₁"), "-1 + 2j");
  assert.equal(get(runFormula("quad", { a: "1", b: "-3", c: "2" }), "x₂"), 1);
});

test("calculator: exact roots as on a natural-display calculator", async () => {
  const { parse, exact, exactText, stops } = await import("../plugins/calc/engine.js");
  const x = s => { const r = exact(parse(s)); return r && exactText(r); };
  assert.equal(x("(3√(3))/(2)+(√(2))/(3)"), "(9√3 + 2√2)/6");
  assert.equal(x("√(8)"), "2√2");
  assert.equal(x("√(12)-√(3)"), "√3");
  assert.equal(x("1/√(2)"), "√2/2");
  assert.equal(x("1/(1+√(2))"), "−1 + √2");
  assert.equal(x("√(2)×√(2)"), "2");
  assert.equal(x("(1)/(3)+(1)/(6)"), "1/2");
  assert.equal(x("sin(45)"), "√2/2");
  assert.equal(x("cos(30)×2"), "√3");
  assert.equal(x("0.375"), "3/8");
  assert.equal(x("π+1"), null);
  assert.equal(x("√(-4)"), null);
  // cursor stops: "sin(" is one step
  assert.deepEqual(stops("sin(2)+1"), [0, 4, 5, 6, 7, 8]);
});

test("comment sheet: find the table, read it, write responses back without touching the rest", async () => {
  const { zipSync, unzipSync, strToU8, strFromU8 } = await import("fflate");
  const { findTable, writeCells } = await import("../plugins/comments/sheet.js");
  const sst = ["DNO review", "No.", "Clause", "Comment", "Response", "1", "4.2", "FRT plot is <missing> & unclear"];
  const files = {
    "xl/workbook.xml": strToU8('<workbook><sheets><sheet name="Review" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    "xl/_rels/workbook.xml.rels": strToU8('<Relationships><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>'),
    "xl/sharedStrings.xml": strToU8(`<sst>${sst.map(s => `<si><t>${s.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</t></si>`).join("")}</sst>`),
    "xl/worksheets/sheet1.xml": strToU8('<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c></row>' +
      '<row r="3" spans="1:4"><c r="A3" t="s"><v>1</v></c><c r="B3" t="s"><v>2</v></c><c r="C3" t="s"><v>3</v></c><c r="D3" t="s"><v>4</v></c></row>' +
      '<row r="4"><c r="A4" t="s"><v>5</v></c><c r="B4" t="s"><v>6</v></c><c r="C4" s="7" t="s"><v>7</v></c><c r="D4" s="9"/></row>' +
      '<row r="5"><c r="A5"><v>2</v></c><c r="C5" t="inlineStr"><is><t>Second</t></is></c></row></sheetData></worksheet>'),
  };
  const again = unzipSync(zipSync(files));
  const t = findTable(again, strFromU8);
  assert.equal(t.header, 3);
  assert.deepEqual(t.cols, { ref: 1, clause: 2, comment: 3, response: 4 });
  assert.equal(t.items.length, 2);
  assert.equal(t.items[0].comment, "FRT plot is <missing> & unclear");
  assert.equal(t.items[1].ref, "2");
  const out = writeCells(again, t.path, [{ row: 4, col: 4, text: "Added in rev B <fig. 3> & more" }, { row: 5, col: 4, text: "Done" }], strFromU8, strToU8);
  const xml = strFromU8(out[t.path]);
  assert.match(xml, /<c r="D4" s="9" t="inlineStr">/); // style of the empty cell kept
  assert.match(xml, /<c r="C4" s="7" t="s"><v>7<\/v><\/c>/); // others untouched
  const back = findTable(out, strFromU8);
  assert.equal(back.items[0].response, "Added in rev B <fig. 3> & more");
  assert.equal(back.items[1].response, "Done");
});

test("transmittal sheet: no overlapping cells, links and logo", async () => {
  const { buildSheet, fileName } = await import("../plugins/transmittal/sheet.js");
  const d = { number: "32", code: "PLY", short: "GM", date: "2026-07-03", logo: "data:image/png;base64,AAAA", logoW: 316, logoH: 159, company: "Firm", project: "P", to: "a@b.c", cc: "", from: "d@e.f",
    rows: [{ title: "Model", rev: "-", name: "m.pfd", url: "https://example.com/m.pfd" }, { title: "Report", rev: 3, name: "r.pdf", url: "javascript:alert(1)" }] };
  assert.equal(fileName(d), "T32_PLY_GM_03.07.26");
  const s = buildSheet(d, new Proxy({}, { get: (_, k) => String(k) }));
  const seen = new Set();
  const mark = (r1, c1, r2, c2) => { for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) { assert.ok(!seen.has(r + ":" + c), "overlap at " + r + ":" + c); seen.add(r + ":" + c); } };
  s.merges.forEach(m => mark(m.r1, m.c1, m.r2, m.c2));
  s.cells.forEach(c => mark(c.r, c.c, c.r, c.c));
  assert.equal(seen.size, s.rows.length * 7);
  assert.deepEqual(s.cells.filter(c => c.url).map(c => c.url), ["https://example.com/m.pfd"]);
  assert.equal(s.images.length, 1);
});

test("sheet → PDF: text with diacritics, link and pages", async t => {
  const { existsSync, readFileSync } = await import("node:fs");
  const font = "C:/Windows/Fonts/arial.ttf";
  if (!existsSync(font)) return t.skip("no Windows fonts");
  const { sheetPdf } = await import("../src/core/sheetpdf.js");
  const sheet = { cols: [30, 30], rows: [[0, 30], [1, 900]], cells: [{ r: 0, c: 0, v: "Odovzdávací list čšťžľ", fmt: { border: true, bg: "1F3B73", color: "FFFFFF" } }, { r: 0, c: 1, v: "model.pfd", url: "https://example.com/m (1).pfd", fmt: {} }, { r: 1, c: 0, v: "second page", fmt: {} }] };
  const bytes = sheetPdf(sheet, { regular: new Uint8Array(readFileSync(font)) });
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({ data: bytes });
  const doc = await task.promise;
  assert.equal(doc.numPages, 2);
  const page = await doc.getPage(1);
  assert.match((await page.getTextContent()).items.map(i => i.str).join(" "), /Odovzdávací list čšťžľ/);
  assert.equal((await page.getAnnotations())[0].url, "https://example.com/m%20(1).pfd");
  await task.destroy();
});

import { nextDue } from "../src/core/dates.js";
test("repeating tasks: monthly step keeps the last day of a short month", () => {
  assert.equal(nextDue("2026-01-31", "month"), "2026-02-28");
  assert.equal(nextDue("2028-01-31", "month"), "2028-02-29");
  assert.equal(nextDue("2026-12-15", "month"), "2027-01-15");
  assert.equal(nextDue("2026-11-30", "quarter"), "2027-02-28");
  assert.equal(nextDue("2028-02-29", "year"), "2029-02-28");
  assert.equal(nextDue("2026-12-11", "week"), "2026-12-18");
  assert.equal(nextDue("2026-12-11", "workday"), "2026-12-14");
  assert.equal(nextDue("", "day", "2026-12-31"), "2027-01-01");
});

import { parse as _parse, evaluate as _evaluate } from "../src/core/expr.js";
test("expr: names of Object.prototype and text are empty values, overflow is empty, never NaN / Infinity", () => {
  const ev = (s, v = {}) => _evaluate(_parse(s), v);
  assert.equal(ev("constructor"), null);
  assert.equal(ev("__proto__ + 1"), null);
  assert.equal(ev("a + 1", { a: "abc" }), null);
  assert.equal(ev("a * 10", { a: 1e308 }), null);
  assert.equal(ev("a + 1", { a: "2" }), 3);
});
