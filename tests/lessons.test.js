import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defsMap, emptyProgram, generate } from "../src/modules/scripts/blocks.js";
import { LESSONS, progress, lessonCtx, sampleCsv } from "../src/modules/scripts/lessons.js";

const python = ["python3", "python"].find(p => spawnSync(p, ["-V"]).status === 0);
const defs = defsMap();
const ctxOf = (program, o = {}) => lessonCtx({ program, defs, runState: null, dirty: true, file: null, manual: [], ...o });

// "Show me" for every step in order → the lesson must finish; only run / save / manual steps stay for the user
function play(lesson) {
  let p = emptyProgram("");
  const marked = [];
  for (const [i, s] of lesson.steps.entries()) {
    const before = progress(lesson, ctxOf(p, { manual: marked }));
    if (s.do) {
      assert.equal(before.flags[i], false, `${lesson.id}/${s.id} is done before its step`);
      p = s.do(p, defs);
    } else if (s.free) continue;
    else if (s.act === "next" || s.act === "sample") marked.push(s.id);
    else if (s.act !== "run" && s.act !== "save") assert.ok(s.check(ctxOf(p, { runState: "ok", file: "x.py", dirty: false, manual: marked })), `${lesson.id}/${s.id} has no way to be done`);
  }
  return { p, marked };
}

test("every lesson has texts in both languages, unique step ids and a way to finish each step", () => {
  const ids = new Set();
  for (const l of LESSONS) {
    assert.ok(!ids.has(l.id)); ids.add(l.id);
    for (const x of [l.name, l.desc, l.intro]) assert.ok(x.sk && x.en, l.id);
    assert.equal(new Set(l.steps.map(s => s.id)).size, l.steps.length, l.id);
    for (const s of l.steps) {
      assert.ok(s.text.sk && s.text.en, `${l.id}/${s.id}`);
      if (s.hint) assert.ok(s.hint.sk && s.hint.en);
      assert.ok(s.do || s.act || s.check, `${l.id}/${s.id}`);
    }
  }
});

test("a fresh program starts at step 1; 'Show me' steps lead to the end (run / save pending)", () => {
  for (const l of LESSONS) {
    assert.equal(progress(l, ctxOf(emptyProgram(""))).at, 0, l.id);
    const { p, marked } = play(l);
    const pr = progress(l, ctxOf(p, { manual: marked }));
    const pending = l.steps.filter((s, i) => !pr.flags[i]).map(s => s.act || "build");
    assert.ok(pending.every(a => a === "run" || a === "save" || a === "build"), `${l.id}: ${pending}`);
    const fin = progress(l, ctxOf(p, { manual: marked, runState: "ok", dirty: false, file: "a.py" }));
    if (l.id !== "own") assert.ok(fin.done, `${l.id} not finished: ${fin.flags}`);
  }
});

test("the programs the lessons build generate valid Python without warnings (asked inputs aside)", () => {
  for (const l of LESSONS) {
    const { p } = play(l);
    const g = generate(p, defs, { lang: "sk" });
    assert.deepEqual(g.warnings.filter(w => !/^$/.test(w.msg)).map(w => w.msg), [], l.id);
    if (!python) continue;
    const d = mkdtempSync(join(tmpdir(), "pml-")), f = join(d, "s.py");
    writeFileSync(f, g.code);
    const r = spawnSync(python, ["-I", "-m", "py_compile", f], { encoding: "utf8" });
    assert.equal(r.status, 0, l.id + "\n" + r.stderr);
  }
});

test("lessons without inputs really run and print what the text promises", { skip: !python }, () => {
  const out = id => {
    const { p } = play(LESSONS.find(l => l.id === id));
    const d = mkdtempSync(join(tmpdir(), "pml-")), f = join(d, "s.py");
    writeFileSync(f, generate(p, defs, { lang: "sk" }).code);
    const r = spawnSync(python, ["-I", f], { encoding: "utf8", cwd: d });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  assert.match(out("first"), /Ahoj svet/);
  assert.match(out("calc"), /U max: 36\.3/);
  assert.match(out("code"), /3\.7/);
});

test("the CSV lesson works on its own sample file (decimal comma) and prints 1", { skip: !python }, () => {
  const { p } = play(LESSONS.find(l => l.id === "csv"));
  const d = mkdtempSync(join(tmpdir(), "pml-")), f = join(d, "s.py"), csv = join(d, "vzorka.csv");
  writeFileSync(csv, sampleCsv());
  const g = generate(p, defs, { lang: "sk" });
  writeFileSync(f, g.code);
  const name = (g.code.match(/^([A-Z_]+)\s*=.*@in file/m) || [])[1];
  assert.ok(name, "the file input exists");
  const r = spawnSync(python, ["-I", f, "--" + name.toLowerCase(), csv], { encoding: "utf8", cwd: d });
  // the CLI of a generated script is not fixed – fall back to replacing the constant
  const r2 = r.status === 0 ? r : spawnSync(python, ["-I", "-c", g.code.replace(new RegExp(`^${name}\\s*=.*$`, "m"), `${name} = ${JSON.stringify(csv)}`)], { encoding: "utf8", cwd: d });
  assert.equal(r2.status, 0, r2.stderr);
  assert.match(r2.stdout, /max U:\s+1(\.0)?\b/);
});

test("UI texts of the lessons exist in both languages with the same keys", async () => {
  const LS = (await import("../src/modules/scripts/lessons-i18n.js")).default;
  assert.deepEqual(Object.keys(LS.sk).sort(), Object.keys(LS.en).sort());
});
