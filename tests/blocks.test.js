import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defsMap, generate, readProgram, isBlockScript, exampleProgram, emptyProgram, newBlock, insertBlock, moveBlock, removeBlock, findBlock, scopeAt, scopeEnd,
  ident, fillTemplate, BUILTIN, cloneBlock, updateBlock, renameVar, previewCode, parsePreview, cmpJs, blockColumns,
  RECIPES, EXAMPLES, summaryOf, outsOf, pushHistory, undoHistory, redoHistory, emptyHistory } from "../src/modules/scripts/blocks.js";
import { parseScript, applyValues, defaultOf } from "../src/modules/scripts/spec.js";
import { explainLog } from "../src/modules/scripts/hints.js";
import { flowSvg } from "../src/modules/scripts/flow.js";
import { suggest } from "../src/modules/scripts/blocks.js";
import { dailyDue, watchDue } from "../src/modules/scripts/scheduler.js";
import { projectDefaults, bindOf } from "../src/modules/scripts/bind.js";
import { listShared, publishBlock, isBlockDef } from "../src/modules/scripts/shared.js";

const python = ["python3", "python"].find(p => spawnSync(p, ["-V"]).status === 0);
const pyOk = (code, args = []) => { const d = mkdtempSync(join(tmpdir(), "pmb-")); const f = join(d, "s.py"); writeFileSync(f, code); return spawnSync(python, ["-I", f, ...args], { encoding: "utf8", cwd: d }); };
const defs = defsMap();
const add = (p, type, vals = {}, parent = null) => { const b = newBlock(defs.get(type), scopeEnd(p, defs, parent)); b.vals = { ...b.vals, ...vals }; return [insertBlock(p, parent, null, b), b]; };

test("ident: valid Python names from anything", () => {
  assert.equal(ident("Napätie U1"), "Napatie_U1");
  assert.equal(ident("1abc"), "v_1abc");
  assert.equal(ident("for"), "for_");
  assert.equal(ident("  "), "x");
});

test("every built-in block generates valid Python (all parameters at their defaults)", { skip: !python }, () => {
  let p = emptyProgram("all");
  // a chain that satisfies every variable parameter
  const order = ["folder", "file", "find", "readcsv", "readxlsx", "filter", "column", "sort", "addcol", "stat", "calc", "plot", "writecsv", "writexlsx", "pfconnect", "pfobjs", "pfldf", "pfattr", "print", "code", "note"];
  for (const id of order) [p] = add(p, id);
  const [q, each] = add(p, "each"); p = q;
  [p] = add(p, "print", {}, each.uid);
  [p] = add(p, "if", { cond: "True" });
  const r = generate(p, defs);
  const d = mkdtempSync(join(tmpdir(), "pmb-")); const f = join(d, "s.py"); writeFileSync(f, r.code);
  const c = spawnSync(python, ["-I", "-c", `import ast,sys; ast.parse(open(sys.argv[1], encoding="utf-8").read())`, f], { encoding: "utf8" });
  assert.equal(c.status, 0, c.stderr);
  assert.equal(BUILTIN.length, new Set(BUILTIN.map(b => b.id)).size, "unique block ids");
  assert.equal(r.runtime, "pf");
});

test("example program: runs on real CSV files (decimal comma, ; delimiter) and prints the maximum", { skip: !python }, () => {
  const p = exampleProgram(defs);
  const r = generate(p, defs);
  assert.deepEqual(r.warnings, []);
  const d = mkdtempSync(join(tmpdir(), "pmb-"));
  writeFileSync(join(d, "a.csv"), "t;U\n0;0,95\n1;1,02\n2;0,99\n");
  writeFileSync(join(d, "b.csv"), "t,U\n0,1.10\n1,1.07\n");
  // the folder is an input of the form: write the value like the app does
  const sp = parseScript(r.code, "x.py");
  const code = applyValues(r.code, sp.params, { FOLDER_PATH: d });
  const res = pyOk(code);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /max U: 1\.02/);
  assert.match(res.stdout, /max U: 1\.1\b/);
});

test("generated script: header, inputs for the form, program stored in the last line", () => {
  let p = emptyProgram("Môj skript");
  [p] = add(p, "folder"); [p] = add(p, "find", { pattern: "*.csv" }); [p] = add(p, "readcsv");
  [p] = add(p, "writecsv", { name: "out.csv" });
  const r = generate(p, defs);
  const sp = parseScript(r.code, "x.py");
  assert.equal(sp.meta.name, "Môj skript");
  assert.equal(sp.meta.output.a, "OUT_DIR");
  assert.deepEqual(sp.params.map(x => x.key), ["OUT_DIR", "FOLDER_PATH"]);
  assert.deepEqual(sp.params.map(x => x.type), ["folder", "folder"]);
  assert.equal(sp.params[0].label, "Výstupný priečinok");
  assert.deepEqual(sp.meta.needs, []);
  const back = readProgram(r.code);
  assert.equal(back.edited, false);
  assert.deepEqual(back.program.blocks, p.blocks);
  assert.equal(isBlockScript(r.code), true);
  // edited by hand → detected; CRLF and a trailing newline alone are not an edit
  assert.equal(readProgram(r.code.replace("out.csv", "out2.csv")).edited, true);
  assert.equal(readProgram(r.code.replace(/\n/g, "\r\n") + "\r\n").edited, false);
  assert.equal(readProgram("print(1)"), null);
});

test("asking a parameter at run time: constant with @in, choice options and numbers survive the form", () => {
  let p = emptyProgram("x");
  [p] = add(p, "folder"); [p] = add(p, "find");
  const [q, fb] = add(p, "readcsv"); p = q;
  p = updateBlock(p, fb.uid, b => ({ vals: { ...b.vals, delim: ";" }, ask: { delim: true } }));
  const r = generate(p, defs);
  const sp = parseScript(r.code);
  const d = sp.params.find(x => x.type === "choice");
  assert.ok(d, "choice input present");
  assert.equal(d.options.length, 5);
  assert.equal(defaultOf(d), ";");
  assert.match(applyValues(r.code, sp.params, { [d.key]: "tab" }), new RegExp(`${d.key} = "tab"`));
});

test("scope: a variable is offered only after the block that creates it; loop variable only inside", () => {
  let p = emptyProgram("x");
  [p] = add(p, "folder");
  let find; [p, find] = add(p, "find");
  let each; [p, each] = add(p, "each");
  assert.equal(findBlock(p.blocks, each.uid).vals.item, "file");
  let rc; [p, rc] = add(p, "readcsv", {}, each.uid);
  assert.deepEqual(scopeAt(p, defs, find.uid).map(s => s.name), ["folder"]);
  assert.deepEqual(scopeAt(p, defs, rc.uid).map(s => s.name), ["folder", "files", "file"]);
  assert.deepEqual(scopeAt(p, defs, null).map(s => s.name), ["folder", "files"]);
  // the new block picks the latest matching variable: read CSV wants a path → the loop's file
  assert.equal(findBlock(p.blocks, rc.uid).vals.file, "file");
  // a variable used before it exists is reported
  p = emptyProgram("x");
  [p] = add(p, "print", { value: "nope" });
  assert.match(generate(p, defs).warnings[0].msg, /nope/);
});

test("new blocks: unique names, tree edits (insert / move / remove / clone)", () => {
  let p = emptyProgram("x");
  let a, b, c;
  [p, a] = add(p, "folder"); [p, b] = add(p, "folder");
  assert.equal(a.vals.out, "folder"); assert.equal(b.vals.out, "folder_2");
  [p, c] = add(p, "if", { cond: "True" });
  const [q, inner] = add(p, "print", {}, c.uid); p = q;
  assert.deepEqual(findBlock(p.blocks, c.uid).children.map(x => x.uid), [inner.uid]);
  p = moveBlock(p, inner.uid, null, 0);
  assert.equal(p.blocks[0].uid, inner.uid);
  assert.equal(findBlock(p.blocks, c.uid).children.length, 0);
  assert.equal(moveBlock(p, c.uid, c.uid, 0), p, "cannot move into itself");
  // moving later inside the same list: the index refers to the list before the move
  const ids = () => p.blocks.map(x => x.uid);
  const before = ids();
  p = moveBlock(p, before[0], null, 3);
  assert.deepEqual(ids(), [before[1], before[2], before[0], before[3]]);
  assert.equal(removeBlock(p, a.uid).blocks.length, p.blocks.length - 1);
  assert.notEqual(cloneBlock(a).uid, a.uid);
});

test("custom block: ${param} template, multi-line values keep the indent, program carries a copy of it", { skip: !python }, () => {
  assert.equal(fillTemplate("if x:\n    ${body}", { body: "a\nb" }), "if x:\n    a\n    b");
  const custom = [{ id: "c_u", name: "Napätie v p.u.", icon: "⚡", desc: "", cat: "custom", imports: ["import math"], needs: [],
    params: [{ k: "u", type: "num", def: 33, label: "U [kV]" }, { k: "un", type: "num", def: 33, label: "Un [kV]", ask: true }, { k: "out", type: "out", kind: "number", def: "u_pu", label: "Výsledok" }],
    code: "${out} = ${u} / ${un}\nprint(${out}, math.sqrt(4))" }];
  const dm = defsMap(custom);
  let p = emptyProgram("c");
  const b = newBlock(dm.get("c_u"), []); p = insertBlock(p, null, null, b);
  const r = generate(p, dm);
  assert.deepEqual(r.warnings, []);
  assert.match(r.code, /u_pu = 33 \/ U_PU_UN/);
  assert.match(r.code, /U_PU_UN = 33 .*# @in float \| Un \[kV\]/);
  assert.equal(pyOk(r.code).stdout.trim(), "1.0 2.0");
  // opened on another machine without the custom block: the stored copy is used
  const back = readProgram(r.code);
  assert.ok(back.program.custom.c_u);
  assert.equal(generate(back.program, defsMap([], back.program)).preview, r.preview);
});

test("plot + write blocks: output folder input, plots pattern, file is written there", { skip: !python || spawnSync(python, ["-c", "import matplotlib"]).status !== 0 }, () => {
  let p = emptyProgram("p");
  const code = (p2) => generate(p2, defs);
  [p] = add(p, "code", { code: "xs = [1, 2, 3]\nys = [2, 4, 8]", decl: "xs, ys" });
  [p] = add(p, "plot", { x: "xs", y: "ys", name: "g.png", title: "T" });
  const r = code(p);
  assert.deepEqual(r.warnings, []);
  const sp = parseScript(r.code);
  assert.equal(sp.meta.plots, "*.png");
  const d = mkdtempSync(join(tmpdir(), "pmb-"));
  const res = pyOk(applyValues(r.code, sp.params, { OUT_DIR: d }));
  assert.equal(res.status, 0, res.stderr);
  assert.ok(readFileSync(join(d, "g.png")).length > 1000);
});

test("explainLog: plain-language hints for the common failures", () => {
  const log = s => s.split("\n").map(line => ({ t: "err", line }));
  assert.equal(explainLog(log(`Traceback (most recent call last):\n  File "x.py", line 3, in <module>\nModuleNotFoundError: No module named 'openpyxl'`))[0].fix.pip, "openpyxl");
  assert.equal(explainLog(log(`ModuleNotFoundError: No module named 'matplotlib.pyplot'`))[0].fix.pip, "matplotlib");
  assert.equal(explainLog(log(`ModuleNotFoundError: No module named 'cv2'`))[0].fix.pip, "opencv-python-headless");
  assert.equal(explainLog(log(`FileNotFoundError: [Errno 2] No such file or directory: 'C:\\\\data\\\\a.csv'`))[0].id, "nofile");
  assert.equal(explainLog(log(`PermissionError: [Errno 13] Permission denied: 'x.xlsx'`))[0].id, "perm");
  assert.equal(explainLog(log(`  File "x.py", line 7\n    x = (1\n        ^\nSyntaxError: '(' was never closed`))[0].line, 7);
  assert.equal(explainLog(log(`KeyError: 'U'`))[0].id, "key");
  assert.equal(explainLog(log(`NameError: name 'abc' is not defined`))[0].id, "name");
  assert.deepEqual(explainLog([{ t: "out", line: "all fine" }]), []);
});

test("data pipeline runs: read CSV → filter → sort → calculated column → CSV + Excel, results are right", { skip: !python || spawnSync(python, ["-c", "import openpyxl"]).status !== 0 }, () => {
  let p = emptyProgram("pipe");
  [p] = add(p, "file");
  [p] = add(p, "readcsv");
  [p] = add(p, "filter", { col: "bus", op: "contains", val: "wind" });
  [p] = add(p, "sort", { col: "U", desc: true });
  [p] = add(p, "addcol", { name: "U_kV", expr: 'round(row["U"] * 33, 2)' });
  [p] = add(p, "writecsv", { name: "o.csv", delim: ";" });
  [p] = add(p, "writexlsx", { name: "o.xlsx" });
  const r = generate(p, defs);
  assert.deepEqual(r.warnings, []);
  const d = mkdtempSync(join(tmpdir(), "pmb-"));
  writeFileSync(join(d, "in.csv"), "bus;U\nWind 1;0,98\nGrid;1,01\nwind 2;1,05\n");
  const sp = parseScript(r.code);
  const res = pyOk(applyValues(r.code, sp.params, { OUT_DIR: d, FILE_PATH: join(d, "in.csv") }));
  assert.equal(res.status, 0, res.stderr);
  const out = readFileSync(join(d, "o.csv"), "utf8").replace(/^﻿/, "").trim().split(/\r?\n/);
  assert.deepEqual(out, ["bus;U;U_kV", "wind 2;1.05;34.65", "Wind 1;0.98;32.34"]);
  assert.ok(readFileSync(join(d, "o.xlsx")).length > 3000);
});

test("rename a variable: later blocks that use it follow (variable parameters and formulas), earlier ones are untouched", () => {
  let p = emptyProgram("r");
  let a, b, c;
  [p, a] = add(p, "folder");
  [p, b] = add(p, "code", { code: "t = [1, 2]", decl: "t" });
  [p, c] = add(p, "calc", { expr: "len(t) + total", out: "total" });
  [p] = add(p, "print", { value: "total" });
  p = renameVar(p, defs, c.uid, "out", "n_items");
  const g = generate(p, defs);
  assert.deepEqual(g.warnings, []);
  assert.match(g.code, /n_items = len\(t\) \+ total/, "own formula is not touched (it may mean an older variable)");
  assert.match(g.code, /print\(n_items\)/);
  // a block's own short view hides the helpers
  assert.ok(g.short.length <= g.preview.length);
  p = renameVar(p, defs, b.uid, "decl", "tt");
  assert.match(generate(p, defs).code, /len\(tt\)/);
});

test("data preview: Python reads the sample like the script does (decimal comma, ; delimiter, Excel) and the JS comparison agrees", { skip: !python }, () => {
  const d = mkdtempSync(join(tmpdir(), "pmb-"));
  writeFileSync(join(d, "a.csv"), "bus;U;note\nWind 1;0,98;ok\nGrid;1,01;\nwind 2;1,05;x\n");
  const run = opts => { const r = pyOk(previewCode(opts)); assert.equal(r.status, 0, r.stderr); return parsePreview(r.stdout.split("\n")); };
  const pv = run({ path: join(d, "a.csv") });
  assert.deepEqual(pv.cols, ["bus", "U", "note"]);
  assert.equal(pv.total, 3);
  assert.deepEqual(pv.rows[0], ["Wind 1", 0.98, "ok"]);
  // filter U > 1 and "bus contains wind": the same rows the generated script keeps
  assert.deepEqual(pv.rows.map(r => cmpJs(r[1], ">", "1")), [false, true, true]);
  assert.deepEqual(pv.rows.map(r => cmpJs(r[0], "contains", "WIND")), [true, false, true]);
  if (spawnSync(python, ["-c", "import openpyxl"]).status === 0) {
    spawnSync(python, ["-I", "-c", `import openpyxl,sys; wb=openpyxl.Workbook(); ws=wb.active; ws.append(["x","y"]); ws.append([1,"a"]); ws.append([2.5,None]); wb.save(sys.argv[1])`, join(d, "b.xlsx")]);
    const xv = run({ path: join(d, "b.xlsx") });
    assert.deepEqual(xv.cols, ["x", "y"]);
    assert.deepEqual(xv.rows, [[1, "a"], [2.5, null]]);
  }
  const f = newBlock(defs.get("filter"), []); f.vals.col = "U";
  const a = newBlock(defs.get("addcol"), []);
  assert.deepEqual(blockColumns(defs.get("filter"), f), ["U"]);
  assert.deepEqual(blockColumns(defs.get("addcol"), a), ["U"]);
});

// ------------------------------------------------------------------------------------------------ round 2
test("recipes: every one builds, has no warnings and generates valid Python", { skip: !python }, () => {
  assert.ok(RECIPES.length >= 5);
  for (const r of RECIPES) for (const lang of ["sk", "en"]) {
    const p = r.build(defs, lang);
    assert.ok(p.blocks.length > 1, r.id);
    const g = generate(p, defs, { lang });
    assert.deepEqual(g.warnings, [], r.id + ": " + JSON.stringify(g.warnings));
    const d = mkdtempSync(join(tmpdir(), "pmb-")); const f = join(d, "s.py"); writeFileSync(f, g.code);
    const c = spawnSync(python, ["-I", "-c", "import ast,sys; ast.parse(open(sys.argv[1], encoding='utf-8').read())", f], { encoding: "utf8" });
    assert.equal(c.status, 0, r.id + ": " + c.stderr);
    assert.ok(readProgram(g.code)?.program, r.id + " round-trips");
  }
});

test("recipe 'merge CSVs' really merges the files and adds the source-file column", { skip: !python }, () => {
  const d = mkdtempSync(join(tmpdir(), "pmb-"));
  writeFileSync(join(d, "a.csv"), "x;y\n1;2\n3;4\n");
  writeFileSync(join(d, "b.csv"), "x;y\n5;6\n");
  const p = RECIPES.find(r => r.id === "mergecsv").build(defs, "en");
  let code = applyValues(generate(p, defs).code, parseScript(generate(p, defs).code).params, {});
  const params = parseScript(code).params;
  const vals = Object.fromEntries(params.map(q => [q.key, q.type === "folder" && /OUT/.test(q.key) ? d + "/out" : q.type === "folder" ? d : defaultOf(q)]));
  code = applyValues(code, params, vals);
  const r = pyOk(code);
  assert.equal(r.status, 0, r.stderr);
  const out = readFileSync(join(d, "out", "spojene.csv"), "utf8").replace(/^\ufeff/, "").trim().split(/\r?\n/);
  assert.equal(out.length, 4, out.join("|"));
  assert.match(out[0], /zdroj/);
  assert.ok(out.some(l => /a\.csv/.test(l)) && out.some(l => /b\.csv/.test(l)));
});

test("summaryOf: one-line caption of a block; outsOf lists new variables", () => {
  const f = newBlock(defs.get("filter"), []); f.vals = { ...f.vals, col: "U", op: ">", val: "1" };
  assert.equal(summaryOf(defs.get("filter"), f, "sk"), "U > 1");
  const w = newBlock(defs.get("writecsv"), []); w.vals.name = "x.csv";
  assert.equal(summaryOf(defs.get("writecsv"), w, "sk"), "x.csv");
  const fo = newBlock(defs.get("folder"), []); fo.ask = { path: true };
  assert.match(summaryOf(defs.get("folder"), fo, "en"), /🎛/);
  assert.ok(outsOf(defs.get("folder"), fo).includes("folder"));
  assert.ok(summaryOf(defs.get("code"), { vals: { code: "x = 1\ny = 2" } }, "sk").length <= 60);
});

test("flowSvg: valid XML, one node per block, loops are framed, long names are cut", { skip: !python }, () => {
  const p = RECIPES.find(r => r.id === "mergecsv").build(defs, "sk");
  p.name = "A & B <script>"; p.desc = "x".repeat(300);
  const f = flowSvg(p, defs, { lang: "sk" });
  assert.ok(f.width > 100 && f.height > 300);
  assert.ok(!/<script>/.test(f.svg), "escaped");
  assert.match(f.svg, /OPAKUJ/);
  assert.ok((f.svg.match(/rx="14"/g) || []).length >= p.blocks.length + 1);
  const d = mkdtempSync(join(tmpdir(), "pmb-")); const file = join(d, "f.svg"); writeFileSync(file, f.svg);
  const c = spawnSync(python, ["-I", "-c", "import sys, xml.etree.ElementTree as E; E.parse(sys.argv[1])", file], { encoding: "utf8" });
  assert.equal(c.status, 0, c.stderr);
  // empty script + english
  const e = flowSvg(emptyProgram(""), defs, { lang: "en" });
  assert.match(e.svg, /Empty script/);
  assert.match(e.svg, /Start/);
});

test("history: undo / redo, typing in one field is one step", () => {
  let h = emptyHistory();
  const a = { n: 1 }, b = { n: 2 }, c = { n: 3 };
  h = pushHistory(h, a, "name", 1000);
  h = pushHistory(h, b, "name", 1200);      // same field within 800 ms → no new snapshot
  assert.equal(h.past.length, 1);
  h = pushHistory(h, b, "other", 1300);
  assert.equal(h.past.length, 2);
  const u = undoHistory(h, c);
  assert.deepEqual(u.program, b);
  const r = redoHistory(u.h, u.program);
  assert.deepEqual(r.program, c);
  assert.equal(undoHistory(emptyHistory(), a), null);
  assert.equal(redoHistory(emptyHistory(), a), null);
  // a new edit clears redo
  assert.equal(pushHistory(u.h, b, "x", 5000).future.length, 0);
});

// ------------------------------------------------------------------------------------------------ round 3
const runWith = (p, setup = {}) => {
  const g = generate(p, defs, setup.gen || {});
  const d = mkdtempSync(join(tmpdir(), "pmb-"));
  setup.files?.(d);
  const sp = parseScript(g.code);
  const vals = Object.fromEntries(sp.params.map(q => [q.key, /OUT/.test(q.key) ? join(d, "out") : q.type === "folder" ? join(d, "in") : q.type === "file" ? join(d, "a.csv") : defaultOf(q)]));
  writeFileSync(join(d, "s.py"), applyValues(g.code, sp.params, vals));
  return { d, g, r: spawnSync(python, ["-I", join(d, "s.py")], { encoding: "utf8", cwd: d }) };
};
const twoCsv = d => { spawnSync("mkdir", ["-p", join(d, "in")]); writeFileSync(join(d, "in", "a.csv"), "t;U\n0;0,95\n1;1,02\n"); writeFileSync(join(d, "in", "b.csv"), "t;U\n0;1,10\n"); };

test("step by step: debug code reports the variables of every block; normal code is untouched", { skip: !python }, () => {
  const p = RECIPES.find(r => r.id === "mergecsv").build(defs, "en");
  assert.ok(!/_pm_step/.test(generate(p, defs).code));
  const { g, r } = runWith(p, { gen: { debug: true }, files: twoCsv });
  assert.equal(r.status, 0, r.stderr);
  const steps = r.stdout.split("\n").filter(l => l.startsWith("PMSTEP")).map(l => JSON.parse(l.slice(6)));
  assert.ok(steps.length >= 5);
  const merged = steps.find(x => x.v.all_rows?.k === "table" && x.v.all_rows.n === 3);
  assert.ok(merged, "the merged table is reported after the loop block");
  assert.deepEqual(merged.v.all_rows.cols, ["t", "U", "zdroj"]);
  const files = steps.find(x => x.v.files);
  assert.equal(files.v.files.n, 2);
  assert.ok(g.code.includes("_pm_step("));
  assert.deepEqual(generate(p, defs, { debug: true }).warnings, []);
});

test("step by step run: stops after every top-level block, reports it first and goes on when the app says so", { skip: !python }, () => {
  const p = RECIPES.find(r => r.id === "mergecsv").build(defs, "en");
  const g = generate(p, defs, { debug: true, step: true });
  assert.ok(g.stepUids.length >= 3 && g.stepUids.every(u => p.blocks.some(b => b.uid === u)), "only top-level blocks pause");
  assert.ok(g.code.includes("_PM_PAUSE = True") && !generate(p, defs, { debug: true }).code.includes("_PM_PAUSE = True"));
  assert.deepEqual(g.warnings, []);
  const run = input => {
    const d = mkdtempSync(join(tmpdir(), "pmb-")); twoCsv(d);
    const sp = parseScript(g.code);
    const vals = Object.fromEntries(sp.params.map(q => [q.key, /OUT/.test(q.key) ? join(d, "out") : q.type === "folder" ? join(d, "in") : q.type === "file" ? join(d, "a.csv") : defaultOf(q)]));
    writeFileSync(join(d, "s.py"), applyValues(g.code, sp.params, vals));
    const r = spawnSync(python, ["-I", join(d, "s.py")], { encoding: "utf8", cwd: d, input });
    return { r, lines: r.stdout.split("\n") };
  };
  // 2 × next, then the input ends → the run goes to the end after the 3rd pause
  const a = run("next\nnext\n");
  assert.equal(a.r.status, 0, a.r.stderr);
  const pauses = a.lines.filter(l => l.startsWith("PMPAUSE")).map(l => l.slice(7));
  assert.deepEqual(pauses, g.stepUids.slice(0, 3));
  const firstPause = a.lines.findIndex(l => l.startsWith("PMPAUSE"));
  assert.ok(a.lines.slice(0, firstPause).some(l => l.startsWith("PMSTEP")), "the block is reported before the pause");
  // "all" = no more pauses
  const b = run("all\n");
  assert.equal(b.lines.filter(l => l.startsWith("PMPAUSE")).length, 1);
  assert.ok(b.lines.some(l => l.startsWith("PMSTEP") && JSON.parse(l.slice(6)).v.all_rows?.n === 3));
  // a step sent twice is not repeated at the end
  const all = a.lines.filter(l => l.startsWith("PMSTEP")).map(l => JSON.parse(l.slice(6)));
  assert.equal(new Set(all.map(x => x.u + ":" + x.n)).size, all.length);
});

const hasMpl = !!python && spawnSync(python, ["-c", "import matplotlib"]).status === 0;
test("report: Word file opens (valid XML parts), HTML is self-contained (with a chart)", { skip: !hasMpl }, () => {
  const p = RECIPES.find(r => r.id === "csvreport").build(defs, "en");
  for (const b of p.blocks) if (b.type === "column") b.vals.col = b.vals.out === "x_values" ? "t" : "U";
  const run = fmt => {
    p.blocks.find(b => b.type === "rsave").vals.fmt = fmt;
    return runWith(p, { files: d => { writeFileSync(join(d, "a.csv"), "t;U\n0;0,95\n1;1,02\n2;0,99\n"); } });
  };
  const w = run("docx");
  assert.equal(w.r.status, 0, w.r.stderr);
  const f = join(w.d, "out", "report.docx");
  const c = spawnSync(python, ["-I", "-c", `import zipfile, sys, xml.etree.ElementTree as E
z = zipfile.ZipFile(sys.argv[1])
names = z.namelist()
for n in names:
    if n.endswith(".xml") or n.endswith(".rels"): E.fromstring(z.read(n))
doc = z.read("word/document.xml").decode()
assert "<w:tbl>" in doc and "Heading1" in doc and "a:blip" in doc, "table, heading and picture"
assert any(n.startswith("word/media/") for n in names)
print("ok")`, f], { encoding: "utf8" });
  assert.equal(c.stdout.trim(), "ok", c.stderr);
  if (spawnSync(python, ["-c", "import docx"]).status === 0) {
    const d = spawnSync(python, ["-I", "-c", `import docx, sys; d = docx.Document(sys.argv[1]); print(len(d.tables), len(d.inline_shapes), d.tables[0].rows[0].cells[0].text)`, f], { encoding: "utf8" });
    assert.equal(d.stdout.trim(), "1 1 t", d.stderr);
  }
  const h = run("html");
  assert.equal(h.r.status, 0, h.r.stderr);
  const html = readFileSync(join(h.d, "out", "report.html"), "utf8");
  assert.match(html, /<h1>Evaluation<\/h1>/);
  assert.match(html, /data:image\/png;base64,/);
  assert.match(html, /<table>/);
});

test("suggest: keywords → a chain of blocks, no match → null", () => {
  const types = q => suggest(q, defs, "sk")?.program.blocks.map(b => b.type + (b.children?.length ? "(" + b.children.map(c => c.type).join(",") + ")" : "")).join(">");
  assert.equal(types("spoj všetky csv z priečinka a spravi graf"), "folder>find>newtable>each(readcsv,extend)>column>column>plot");
  assert.equal(types("vyfiltruj riadky a zoraď ich, ulož do csv"), "file>readcsv>filter>sort>writecsv");
  assert.equal(types("najvyššia hodnota zo všetkých csv v priečinku"), "folder>find>each(readcsv,column,stat,print)");
  assert.match(types("report s grafom z csv do wordu"), /plot>rtext>rimg>rtable>rsave$/);
  assert.match(types("maximum z excelu"), /^file>readxlsx>column>stat>print$/);
  assert.equal(types("toky výkonov v PowerFactory"), "pfconnect>pfobjs>pfldf>pfattr>writecsv");
  assert.equal(suggest("ahoj", defs, "sk"), null);
  assert.equal(suggest("", defs, "sk"), null);
  const g = generate(suggest("merge all csv files in folder", defs, "en").program, defs);
  assert.deepEqual(g.warnings, []);
});

test("scheduler: daily is due once a day after the time; watch waits until the file is quiet", () => {
  const at = (h, m, day = 14) => new Date(2026, 11, day, h, m); // Mon 14 Dec 2026
  const job = { kind: "daily", time: "07:30", weekdays: true };
  assert.equal(dailyDue(job, {}, at(7, 29)), false);
  assert.equal(dailyDue(job, {}, at(7, 30)), true);
  assert.equal(dailyDue(job, { day: "2026-12-14" }, at(9, 0)), false, "already ran today");
  assert.equal(dailyDue(job, { day: "2026-12-14" }, at(9, 0, 15)), true, "next day");
  assert.equal(dailyDue(job, {}, at(9, 0, 13)), false, "Sunday");
  assert.equal(dailyDue({ ...job, weekdays: false }, {}, at(9, 0, 13)), true);
  const f = (path, modified) => ({ path, modified });
  assert.deepEqual(watchDue(undefined, [f("a", 1)], 1e6), { due: false, seen: { a: 1 }, init: true });
  assert.equal(watchDue({ seen: { a: 1 } }, [f("a", 1)], 1e6).due, false);
  assert.equal(watchDue({ seen: { a: 1 } }, [f("a", 1), f("b", 1e6 - 1000)], 1e6).due, false, "b is still being written");
  assert.equal(watchDue({ seen: { a: 1 } }, [f("a", 1), f("b", 5)], 1e6).due, true, "new file");
  assert.equal(watchDue({ seen: { a: 1 } }, [f("a", 7)], 1e6).due, true, "changed file");
});

test("project binding: the project folder fills folder inputs (not the output folder)", () => {
  const params = [{ key: "ROOT", type: "folder" }, { key: "OUT_DIR", type: "folder" }, { key: "X", type: "float" }, { key: "DATA", type: "folder" }];
  assert.deepEqual(projectDefaults(params, { folderPath: "D:\\P\\A" }, "OUT_DIR"), { ROOT: "D:\\P\\A", DATA: "D:\\P\\A" });
  assert.deepEqual(projectDefaults(params, {}, ""), {});
  assert.equal(bindOf({ docs: { "script-bind": { p1: { s1: { vals: { a: 1 } } } } } }, "p1", "s1").vals.a, 1);
  assert.equal(bindOf({ docs: {} }, "p1", "s1"), null);
});

test("shared block library: folder of *.pmblock.json files (list, publish, skip broken)", async () => {
  const files = { "Z:/t/a.pmblock.json": JSON.stringify({ pmBlock: 1, block: { name: "A", params: [], code: "print(1)" } }), "Z:/t/bad.pmblock.json": "{nope", "Z:/t/readme.json": "{}", "Z:/t/b.pmblock.json": JSON.stringify({ name: "B", params: [{ k: "p", type: "text" }], code: "x" }) };
  const saved = [];
  globalThis.window = { pm: { call: async (cmd, a) => {
    if (cmd === "scan_folder") return { files: Object.keys(files).map(path => ({ path, name: path.split("/").pop(), modified: 1 })) };
    if (cmd === "fs_read_text") return { text: files[a.path] };
    if (cmd === "save_text") { saved.push(a); return a.path; }
    throw new Error(cmd);
  } } };
  try {
    const l = await listShared("Z:/t");
    assert.deepEqual(l.map(b => b.name), ["A", "B"]);
    assert.ok(l.every(b => b.shared && b.id && b._path));
    const path = await publishBlock("Z:/t/", { name: "Môj blok", params: [], code: "pass", shared: true });
    assert.equal(path, "Z:/t/moj_blok.pmblock.json");
    assert.ok(!JSON.parse(saved[0].content).block.shared, "the runtime flags are not stored");
    assert.equal(await publishBlock("Z:/t", { name: "A", params: [], code: "x", _path: "Z:/t/a.pmblock.json" }), "Z:/t/a.pmblock.json", "an edited block overwrites its own file");
    assert.ok(isBlockDef(l[0]) && !isBlockDef({ name: "x" }));
  } finally { delete globalThis.window; }
});

test("report without a chart: Word and HTML are written with plain Python (no packages)", { skip: !python }, () => {
  let p = emptyProgram("R");
  [p] = add(p, "file"); [p] = add(p, "readcsv");
  [p] = add(p, "rtext", { style: "h1", text: "Title <&>" });
  [p] = add(p, "rtable", { table: "table", title: "Rows", max: 5 });
  [p] = add(p, "rsave", { name: "rep", fmt: "docx", title: "T" });
  const w = runWith(p, { files: d => writeFileSync(join(d, "a.csv"), "t;U\n0;0,95\n1;1,02\n") });
  assert.equal(w.r.status, 0, w.r.stderr);
  const f = join(w.d, "out", "rep.docx");
  const c = spawnSync(python, ["-I", "-c", `import zipfile, sys, xml.etree.ElementTree as E
z = zipfile.ZipFile(sys.argv[1])
for n in z.namelist():
    if n.endswith(".xml") or n.endswith(".rels"): E.fromstring(z.read(n))
doc = z.read("word/document.xml").decode()
assert "<w:tbl>" in doc and "Title &lt;&amp;&gt;" in doc
print("ok")`, f], { encoding: "utf8" });
  assert.equal(c.stdout.trim(), "ok", c.stderr);
});

// ------------------------------------------------------------------------------------------------ examples with data
test("examples with data: build without warnings, need no inputs and really run (made-up data)", { skip: !python || spawnSync(python, ["-c", "import matplotlib"]).status !== 0 }, () => {
  assert.ok(EXAMPLES.length >= 4);
  for (const ex of EXAMPLES) for (const lang of ["sk", "en"]) {
    const g = generate(ex.build(defs, lang), defs, { lang });
    assert.deepEqual(g.warnings, [], ex.id + ": " + JSON.stringify(g.warnings));
    const sp = parseScript(g.code);
    assert.ok(!sp.params.some(p => (p.type === "file" || p.type === "folder") && p.key !== "OUT_DIR"), ex.id + ": no file input");
    const d = mkdtempSync(join(tmpdir(), "pmb-"));
    const res = pyOk(applyValues(g.code, sp.params, { OUT_DIR: d }));
    assert.equal(res.status, 0, ex.id + ": " + res.stderr);
    assert.ok(res.stdout.trim().length > 0, ex.id);
    if (ex.id === "ex_dip") assert.match(res.stdout, /0\.2/);
    if (ex.id === "ex_buses") assert.match(res.stdout, /[1-9]/);
  }
});
