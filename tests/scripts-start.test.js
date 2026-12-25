import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { parseScript, defaultOf, missingInputs, templateFor, TEMPLATE } from "../src/modules/scripts/spec.js";

const python = ["python3", "python"].find(p => spawnSync(p, ["-V"]).status === 0);
const valsOf = params => Object.fromEntries(params.map(p => [p.key, defaultOf(p)]));

test("template: both languages parse, are valid Python and ask for the output folder first", () => {
  for (const lang of ["sk", "en"]) {
    const src = templateFor(lang);
    const { params, meta } = parseScript(src, "t.py");
    assert.deepEqual(params.map(p => p.key), ["OUT_DIR", "SBASE", "LABEL", "PLOTS"]);
    assert.equal(meta.output.a, "OUT_DIR");
    assert.deepEqual(missingInputs(params, valsOf(params), "OUT_DIR"), []);        // the output folder has its own hint
    assert.deepEqual(missingInputs(params, valsOf(params)).map(p => p.key), ["OUT_DIR"]);
    if (python) assert.equal(spawnSync(python, ["-c", "import sys; compile(sys.stdin.read(), 't.py', 'exec')"], { input: src }).status, 0);
  }
  assert.equal(TEMPLATE, templateFor("en"));
  assert.match(templateFor("sk"), /Kam uložiť výsledky/);
  assert.match(templateFor("en"), /makedirs/);
});

test("missingInputs: only required, visible, empty folders / files", () => {
  const { params } = parseScript([
    'A = ""            # @in folder | A',
    'B = "."           # @in file | B',
    'C = "C:\\\\x"     # @in folder | C',
    'D = ""            # @in folder | D | optional',
    'M = "x"           # @in choice | M | options="x":X,"y":Y',
    'E = ""            # @in folder | E | when=M=y',
    'N = ""            # @in str | N',
  ].join("\n"), "s.py");
  const v = valsOf(params);
  assert.deepEqual(missingInputs(params, v).map(p => p.key), ["A", "B"]);
  assert.deepEqual(missingInputs(params, { ...v, M: "y" }).map(p => p.key), ["A", "B", "E"]);
  assert.deepEqual(missingInputs(params, { ...v, A: "C:\\d", B: "C:\\f.csv" }), []);
});
