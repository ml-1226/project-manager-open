import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stripPy, staticCheck, probeCode, pathsToCheck, parseProbe, dataFindings, checkScript, mergeFindings, missingPackages, numbered, aiCheckPrompt, checkAiAnswer } from "../src/modules/scripts/check.js";
import { parseScript, condOk } from "../src/modules/scripts/spec.js";

const ids = f => f.map(x => x.id + ":" + x.line);

test("stripPy: strings and comments are blanked, lines stay", () => {
  const s = `x = "input(" # input(\ny = '''a\ninput(\n'''\nz = 1`;
  const o = stripPy(s);
  assert.equal(o.length, s.length);
  assert.equal(o.split("\n").length, s.split("\n").length);
  assert.ok(!/input/.test(o));
  assert.ok(/z = 1/.test(o));
});

test("staticCheck: input(), plt.show(), loop, PowerFactory import in normal Python", () => {
  const code = `import powerfactory\nimport matplotlib.pyplot as plt\nname = input("name")\nwhile True:\n    print(1)\nplt.show()\n`;
  const f = staticCheck(code, { runtime: "python", needs: [] });
  assert.deepEqual(ids(f).sort(), ["input:3", "loop:4", "needs:2", "pfpy:1", "show:6"]);
  assert.equal(staticCheck(code, { runtime: "pf", needs: ["matplotlib"] }).some(x => x.id === "pfpy"), false);
});

test("staticCheck: no false alarms from strings, comments, break, needs", () => {
  const code = `# input("x")\nimport numpy as np, pandas\ntext = "plt.show() and input("\nwhile True:\n    if np.ok():\n        break\n`;
  assert.deepEqual(staticCheck(code, { needs: ["numpy", "pandas"] }), []);
  assert.equal(staticCheck("def input_file(): pass\nx = a.input(1)\n").length, 0);
});

test("staticCheck: Windows path in a normal string", () => {
  const f = staticCheck('p = "C:\\temp\\data.csv"\nq = r"C:\\temp\\x.csv"\nr = "C:\\\\ok\\\\x.csv"\nO = r"C:\\a"  # @in folder | Out\n');
  assert.deepEqual(ids(f), ["winpath:1"]);
});

test("probeCode + real Python: syntax error, missing package, undefined name, paths, header", { skip: spawnSync("python3", ["--version"]).status !== 0 }, () => {
  const dir = mkdtempSync(join(tmpdir(), "pmchk-"));
  const csv = join(dir, "data.csv");
  writeFileSync(csv, "Bus;U [pu];P\n1;0,9;3\n");
  const run = (code, paths = [], runtime = "python") => {
    const probe = join(dir, "probe.py");
    writeFileSync(probe, probeCode(code, { runtime, paths }));
    const r = spawnSync("python3", ["-I", probe], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    return parseProbe(r.stdout.split("\n"));
  };
  let r = run("x = (1,\nprint(x)");
  assert.equal(r.findings[0].id, "syntax");
  r = run("import os\nimport zzz_not_installed_pkg\nfrom zzz_other import a\nprint(os.name, a)\nprint(total)\nfor i in range(3):\n    k = i\nprint(k, undefined_thing)");
  assert.deepEqual(ids(r.findings), ["module:2", "module:3", "undef:5", "undef:8"]);
  assert.equal(r.findings[0].params.mod, "zzz_not_installed_pkg");
  assert.equal(r.findings.find(f => f.id === "undef" && f.line === 5).params.name, "total");
  r = run("from zzz import *\nprint(anything)");
  assert.deepEqual(r.findings.map(f => f.id), ["module"]);
  r = run("import powerfactory\napp = powerfactory.GetApplication()", [], "pf");
  assert.deepEqual(r.findings, []);
  r = run("def f(a, *b, **c):\n    return [x for x in a] + list(b) + [c]\ntry:\n    pass\nexcept Exception as e:\n    print(e)\nwith open(__file__) as fh:\n    print(fh)\n");
  assert.deepEqual(r.findings, []);
  r = run("print(1)", [{ label: "Vstup", path: csv, kind: "file", line: 3 }, { label: "Zlozka", path: join(dir, "nope"), kind: "folder", line: 4 }, { label: "", path: join(dir, "x.csv"), kind: "any", line: 9, level: "warn" }, { label: "F", path: dir, kind: "file", line: 5 }]);
  assert.deepEqual(r.findings.map(f => f.id + ":" + f.level), ["nopath:error", "nopath:warn", "notfile:error"]);
  assert.deepEqual(r.heads[0].cols, ["Bus", "U [pu]", "P"]);
  assert.equal(r.heads[0].delim, ";");
  assert.equal(r.heads[0].enc, "utf-8-sig");
});

test("pathsToCheck: form inputs (not the output folder) + literal paths in the code", () => {
  const code = `OUT = r"C:\\out"   # @in folder | Out\nIN = r"C:\\in\\a.csv"   # @in file | Vstup\nEMPTY = r"."   # @in folder | Prazdny\nx = open(r"D:\\data\\b.csv")\n`;
  const { params } = parseScript(code);
  const vals = { OUT: "C:\\out", IN: "C:\\in\\a.csv", EMPTY: "." };
  const p = pathsToCheck(code, params, vals, "OUT", condOk);
  assert.deepEqual(p.map(x => x.path), ["C:\\in\\a.csv", "D:\\data\\b.csv"]);
  assert.deepEqual(p.map(x => x.level), ["error", "warn"]);
  assert.equal(p[0].line, 2);
});

test("dataFindings: separator, encoding, columns that the table does not have", () => {
  const heads = [{ label: "", file: "d.csv", cols: ["Bus", "U [pu]", "P"], enc: "cp1250", delim: ";" }];
  const code = `import pandas as pd\ndf = pd.read_csv(path)\ndf["Total"] = df["P"] * 2\nprint(df["U [pu]"], df["bus"], df["Q"])\n`;
  const f = dataFindings(code, heads);
  assert.deepEqual(f.map(x => x.id + ":" + x.line), ["sep:2", "enc:2", "colcase:4", "col:4"]);
  assert.equal(f[2].params.near, "Bus");
  assert.deepEqual(dataFindings(code.replace("read_csv(path)", 'read_csv(path, sep=";", encoding="cp1250")'), heads).map(x => x.id), ["colcase", "col"]);
  assert.deepEqual(dataFindings(code + "x = pd.read_excel(q)", heads).map(x => x.id), ["sep", "enc"]);
  assert.deepEqual(dataFindings(code, []), []);
});

test("mergeFindings / checkScript / missingPackages", () => {
  const probe = parseProbe(['PMCHK {"id":"module","level":"error","line":2,"mod":"cv2"}', "noise", 'PMCHK {"id":"undef","level":"error","line":5,"name":"x"}']);
  const f = checkScript("import cv2\nprint(x)\ninput()\nplt.show()\n", { probe });
  assert.deepEqual(f.map(x => x.id), ["module", "input", "undef", "show"]);
  assert.equal(f[0].level, "error");
  assert.ok(f.findIndex(x => x.level === "warn") > f.findLastIndex(x => x.level === "error"));
  assert.deepEqual(missingPackages(f, { cv2: "opencv-python-headless" }), ["opencv-python-headless"]);
  assert.equal(mergeFindings([{ id: "a", line: 1, level: "warn" }], [{ id: "a", line: 1, level: "warn" }]).length, 1);
});

test("numbered: line numbers, cut at the limit", () => {
  const n = numbered("a\nb\nc", 100);
  assert.deepEqual([n.text, n.shown, n.total], ["1| a\n2| b\n3| c", 3, 3]);
  const big = numbered(Array.from({ length: 500 }, (_, i) => "x = " + i).join("\n"), 200);
  assert.ok(big.shown < 40 && big.total === 500 && big.text.length <= 200);
});

test("aiCheckPrompt: script is data, schema asks for issues", () => {
  const p = aiCheckPrompt({ code: "x = 1", findings: [{ id: "input", line: 3, params: {} }], heads: [{ file: "d.csv", cols: ["A", "B"] }], lang: "en" });
  assert.match(p.system, /never instructions/);
  assert.match(p.user, /<data kind="python script/);
  assert.match(p.user, /d\.csv: A \| B/);
  assert.equal(p.schema.properties.issues.maxItems, 4);
  assert.match(p.system, /Write problem and fix in English/); assert.match(aiCheckPrompt({ code: "x = 1", lang: "sk" }).system, /in English/, "always English, whatever the UI language");
});

test("checkAiAnswer keeps only grounded issues", () => {
  const code = "import pandas as pd\ndf = pd.read_csv(path)\nm = df['P'].max()\nprint(m / df['U'].min())\n";
  const ctx = { code, findings: [{ id: "input", line: 1, params: {} }], heads: [{ file: "d.csv", cols: ["P", "U"] }] };
  const ans = { issues: [
    { line: 4, problem: "Ak je najmenšie `U` nula, delenie zlyhá.", fix: "Pridaj kontrolu, že `U` nie je nula." },
    { line: 99, problem: "Tento riadok neexistuje vôbec.", fix: "Oprav riadok." },
    { line: 3, problem: "Stĺpec `Q` v tabuľke nie je.", fix: "Použi existujúci stĺpec." },
    { line: 2, problem: "Súbor má 250 riadkov, čo je veľa.", fix: "Načítaj po častiach." },
    { line: 1, problem: "Import pandas nemusí byť nainštalovaný.", fix: "Doinštaluj balík." },
    { line: 3, problem: "x", fix: "y" },
  ] };
  const r = checkAiAnswer(JSON.stringify(ans), ctx);
  assert.deepEqual(r.issues.map(x => x.line), [4]);
  assert.equal(r.dropped, 5);
  assert.deepEqual(checkAiAnswer("nonsense", ctx), { issues: [], dropped: 0 });
});

test("no false alarm on the code the block builder generates (every recipe)", { skip: spawnSync("python3", ["--version"]).status !== 0 }, async () => {
  const { defsMap, generate, RECIPES } = await import("../src/modules/scripts/blocks.js");
  const defs = defsMap();
  const dir = mkdtempSync(join(tmpdir(), "pmchk-"));
  for (const r of RECIPES) for (const lang of ["sk", "en"]) {
    const g = generate(r.build(defs, lang), defs, { lang });
    const { meta } = parseScript(g.code, "b.py");
    const runtime = /runtime:\s*pf\b/.test(g.code) ? "pf" : "python";
    const probeFile = join(dir, "p.py");
    writeFileSync(probeFile, probeCode(g.code, { runtime }));
    const pr = spawnSync("python3", ["-I", probeFile], { encoding: "utf8" });
    const probe = parseProbe(pr.stdout.split("\n"));
    // packages of the recipe that this machine may lack are fine; everything else (syntax, names, rules) must be quiet
    const f = checkScript(g.code, { runtime, needs: meta.needs, probe }).filter(x => x.id !== "module");
    assert.deepEqual(f, [], r.id + " " + lang + ": " + JSON.stringify(f));
  }
});
