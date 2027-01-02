import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defsMap, generate, readProgram } from "../src/modules/scripts/blocks.js";
import { programFromAnswer } from "../src/modules/scripts/ai-blocks.js";
import { aiEditPrompt, applyEdit, scriptText, stepsOf, mentions, MAX_OPS } from "../src/modules/scripts/ai-edit.js";

const defs = defsMap();
const python = ["python3", "python"].find(p => spawnSync(p, ["-V"]).status === 0);
const SORT = { name: "Sorted excel", steps: [{ type: "file" }, { type: "readxlsx" }, { type: "sort", vals: { col: "U", desc: false } }, { type: "writecsv", vals: { name: "sorted.csv" } }] };
const MERGE = { name: "Merge", steps: [{ type: "folder" }, { type: "find", vals: { pattern: "*.csv" } }, { type: "newtable" }, { type: "each", vals: { list: 2 } }, { type: "readcsv", vals: { file: 4 }, inside: 4 }, { type: "extend", vals: { target: 3, rows: 5, src: 4 }, inside: 4 }, { type: "writecsv", vals: { table: 3, name: "merged.csv" } }] };
const base = a => programFromAnswer(a, defs, "x", "en").program;
const types = p => stepsOf(p).map(s => s.b.type);

test("edit prompt: numbered script as fenced data, small, schema knows the step count", () => {
  const p = base(SORT);
  const { system, user, schema } = aiEditPrompt(defs, "also save as excel", p, "en");
  assert.match(user, /<data kind="block script">\n1\. file\n2\. readxlsx \| file=step 1\n3\. sort \| table=step 2 col="U" desc=false\n4\. writecsv \| table=step 3 name="sorted.csv"/);
  assert.match(system, /^writexlsx/m);
  assert.ok(!/^pfconnect/m.test(system));
  assert.ok(system.length < 5600, String(system.length));
  assert.equal(schema.properties.ops.items.properties.step.maximum, 4);
  assert.equal(schema.properties.ops.maxItems, MAX_OPS);
  assert.ok(!/ignore/.test(scriptText(p, defs)));
});

test("add: new block goes to the end, wired to the latest table; code compiles and stays editable", () => {
  const p = base(SORT);
  const r = applyEdit({ ops: [{ op: "add", type: "writexlsx", vals: { name: "sorted.xlsx" } }] }, defs, "also save as excel", p);
  assert.deepEqual(types(r.program), ["file", "readxlsx", "sort", "writecsv", "writexlsx"]);
  assert.deepEqual(r.changes.map(c => c.k), ["add"]);
  assert.equal(r.program.blocks[4].vals.table, "sorted_table");
  assert.equal(p.blocks.length, 4, "the original program is untouched");
  const g = generate(r.program, defs, { lang: "en" }), code = g.code ?? g;
  assert.match(code, /_write_xlsx\(_out\("sorted\.xlsx"\), sorted_table\)/);
  assert.ok(readProgram(code));
  if (python) { const d = mkdtempSync(join(tmpdir(), "pmedit-")), f = join(d, "s.py"); writeFileSync(f, code); assert.equal(spawnSync(python, ["-I", "-m", "py_compile", f], { encoding: "utf8" }).status, 0); }
});

test("add after a step / inside a container", () => {
  const p = base(MERGE);
  const a = applyEdit({ ops: [{ op: "add", type: "filter", vals: { col: "U", op: ">", val: "1.1" }, after: 5, inside: 4 }] }, defs, "filter", p);
  const each = a.program.blocks.find(b => b.type === "each");
  assert.deepEqual(each.children.map(c => c.type), ["readcsv", "filter", "extend"]);
  assert.equal(each.children[1].vals.table, "table", "takes the table of the step before it");
  const b = applyEdit({ ops: [{ op: "add", type: "print", inside: 1 }] }, defs, "x", p);   // step 1 is not a container → the place is dropped, goes to the end
  assert.deepEqual(b.notes.map(n => n.k), ["place"]);
  assert.equal(b.program.blocks.at(-1).type, "print");
});

test("set: only real parameters with valid values change; the rest of the program stays", () => {
  const p = base(SORT);
  const r = applyEdit({ ops: [{ op: "set", step: 3, vals: { col: "P", desc: true, out: "evil; import os", table: "nope", bogus: 1 } }] }, defs, "sort by P desc", p);
  const s = r.program.blocks[2];
  assert.equal(s.vals.col, "P"); assert.equal(s.vals.desc, true);
  assert.equal(s.vals.out, "sorted_table", "output names never come from the model");
  assert.equal(s.vals.table, p.blocks[2].vals.table, "an unknown variable is ignored");
  assert.deepEqual(r.changes[0].keys.map(k => k.k), ["col", "desc"]);
  assert.equal(r.changes[0].keys[0].from, "U");
  assert.equal(p.blocks[2].vals.col, "U");
  const same = applyEdit({ ops: [{ op: "set", step: 3, vals: { col: "U" } }] }, defs, "x", p);
  assert.deepEqual(same.changes, []); assert.deepEqual(same.notes.map(n => n.k), ["same"]);
});

test("remove: refused when a later step uses its result, or when nothing would be left; a container takes its children", () => {
  const p = base(SORT);
  const used = applyEdit({ ops: [{ op: "remove", step: 3 }] }, defs, "remove step 3", p);   // writecsv reads the sorted table
  assert.deepEqual(used.notes.map(n => n.k), ["used"]);
  assert.equal(used.program.blocks.length, 4);
  const ok = applyEdit({ ops: [{ op: "remove", step: 4 }] }, defs, "no csv", p);
  assert.deepEqual(types(ok.program), ["file", "readxlsx", "sort"]);
  const one = base({ steps: [{ type: "print" }, { type: "print" }] });
  const last = applyEdit({ ops: [{ op: "remove", step: 1 }, { op: "remove", step: 2 }] }, defs, "remove steps 1 and 2", one);
  assert.equal(last.program.blocks.length, 1);
  assert.deepEqual(last.notes.map(n => n.k), ["last"]);
  const m = base(MERGE);
  const e = applyEdit({ ops: [{ op: "remove", step: 5 }, { op: "remove", step: 7 }] }, defs, "remove steps 5 and 7", m);
  assert.deepEqual(e.notes.map(n => n.k), ["used"], "the extend step reads what readcsv made");
  assert.deepEqual(types(e.program), ["folder", "find", "newtable", "each", "readcsv", "extend"]);
  const w = applyEdit({ ops: [{ op: "remove", step: 4 }] }, defs, "remove step 4", m);   // the whole loop: its children go with it, but nothing after it uses their results
  assert.deepEqual(types(w.program), ["folder", "find", "newtable", "writecsv"]);
  assert.equal(w.changes[0].inner, 2);
});

test("numbers refer to the ORIGINAL list even after earlier operations; bad input never throws", () => {
  const p = base(SORT);
  const r = applyEdit({ ops: [{ op: "remove", step: 4 }, { op: "set", step: 3, vals: { col: "Z" } }, { op: "set", step: 4, vals: { col: "Q" } }] }, defs, "remove step 4, sort by Z", p);
  assert.equal(r.program.blocks[2].vals.col, "Z");
  assert.deepEqual(r.notes.map(n => n.k), ["badStep"], "step 4 is gone");
  for (const x of [null, "", "no json", "{}", '{"ops":"x"}', [], { ops: [] }, { ops: [null, 5, { op: "format" }] }]) {
    const out = applyEdit(x, defs, "", p);
    assert.ok(out === null || out.changes.length === 0, JSON.stringify(x));
  }
  const evil = applyEdit({ ops: [{ op: "add", type: "code", vals: { code: "import os" } }, { op: "add", type: "os.system" }, { op: "add", type: "pfconnect" }] }, defs, "save it", p);
  assert.deepEqual(evil.changes, []);
  assert.deepEqual(evil.notes.map(n => n.k), ["unknown", "unknown", "unknown"]);
});

test("PowerFactory blocks stay editable and addable when the script already uses them", () => {
  const pf = programFromAnswer({ steps: [{ type: "pfconnect" }, { type: "pfobjs" }, { type: "print" }] }, defs, "powerfactory", "en").program;
  assert.ok(pf.blocks.length >= 2);
  const { system } = aiEditPrompt(defs, "add a print", pf, "en");
  assert.match(system, /^pfldf/m);
  assert.ok(!/^rsave/m.test(system));
});

test("add limit: a script never grows past 40 blocks", () => {
  let p = base(SORT);
  for (let i = 0; i < 9; i++) p = applyEdit({ ops: Array.from({ length: 6 }, () => ({ op: "add", type: "print" })) }, defs, "x", p).program;
  assert.ok(stepsOf(p).length <= 40);
});

test("set with parameters the block does not have → its own note, not 'already set'", () => {
  const p = base(SORT);
  const r = applyEdit({ ops: [{ op: "set", step: 1, vals: { col: "P" } }] }, defs, "x", p);
  assert.deepEqual(r.notes.map(n => n.k), ["novals"]);
});

test("a text value the request never mentions is not applied (an unrelated request must not change the script)", () => {
  const p = base(SORT);
  const none = applyEdit({ ops: [{ op: "set", step: 3, vals: { col: "P", desc: true } }] }, defs, "make the weather sunny", p);
  assert.deepEqual(none.changes, []); assert.deepEqual(none.notes.map(n => n.k), ["unrelated"]);
  const ok = applyEdit({ ops: [{ op: "set", step: 3, vals: { col: "P", desc: true } }] }, defs, "sort by P, biggest first", p);
  assert.equal(ok.changes.length, 1); assert.equal(ok.program.blocks[2].vals.col, "P");
  const sk = applyEdit({ ops: [{ op: "set", step: 3, vals: { col: "Výkon" } }] }, defs, "zoraď podľa stĺpca výkon", p);
  assert.equal(sk.changes.length, 1);
  assert.ok(mentions("Sort by P.", "p") && !mentions("sunny weather", "P") && mentions("stĺpec Výkon", "vykon"));
  const rm = { ops: [{ op: "remove", step: 4 }] };
  assert.deepEqual(applyEdit(rm, defs, "make the weather sunny", p).notes.map(n => n.k), ["unrelated"]);
  for (const req of ["do not save a csv", "nech to neukladá csv", "remove step 4", "vymaž posledný krok", "zmaž uloženie"]) assert.equal(applyEdit(rm, defs, req, p).changes.length, 1, req);
  const sys = aiEditPrompt(defs, "x", p, "en").system;
  assert.match(sys, /\{"ops":\[\]\}/); assert.ok(sys.length < 6400, String(sys.length));
});
