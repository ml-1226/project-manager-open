import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pfBatchCode, parsePfResult, rowsFromPfResult, sibling, joinPath, newToken, RESULT_FILE } from "../src/modules/scripts/batchpf.js";

const py = ["python3", "python"].find(c => { try { return spawnSync(c, ["-c", "pass"]).status === 0; } catch { return false; } });
const FAKE_PF = `
class _App:
    def __init__(self): self.out = []
    def PrintPlain(self, m): print("[pf window] " + str(m))
    def PrintInfo(self, m): print("[pf window] info " + str(m))
    def PrintWarn(self, m): print("[pf window] warn " + str(m))
    def PrintError(self, m): print("[pf window] err " + str(m))
    def GetActiveProject(self): return "proj"
_app = _App()
def GetApplication(*a, **k): return _app
`;

// a tiny "PowerFactory script" with an input; the third case divides by zero, the fourth leaves with a message
const script = p => `P = ${p}
import powerfactory
app = powerfactory.GetApplication()
app.PrintPlain("P_poc = " + str(P * 2))
print("Losses: " + str(P / 10))
if P == 0:
    x = 1 / P
if P == 99:
    raise SystemExit("no project active")
`;

test("pfBatchCode: all cases run in one process, output of print and app.Print* is collected per case, a failing case does not stop the others", { skip: !py }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pmpf-"));
  try {
    fs.writeFileSync(path.join(dir, "powerfactory.py"), FAKE_PF);
    const resultPath = path.join(dir, RESULT_FILE), token = newToken();
    const cases = [5, 10, 0, 99, 20].map((p, i) => ({ name: `Case ${i + 1} "q" é`, code: script(p), dir: i === 0 ? dir : "" }));
    const code = pfBatchCode({ cases, resultPath, token });
    fs.writeFileSync(path.join(dir, "run.py"), `import sys\nsys.path.insert(0, ${JSON.stringify(dir)})\n` + code);
    const r = spawnSync(py, ["-I", path.join(dir, "run.py")], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    const res = parsePfResult(fs.readFileSync(resultPath, "utf8"), token);
    assert.ok(res && res.finished && res.done === 5 && res.total === 5);
    assert.deepEqual(res.cases.map(c => c.ok), [true, true, false, false, true]);
    assert.match(res.cases[2].err, /ZeroDivisionError/);
    assert.equal(res.cases[3].err, "no project active");
    assert.ok(res.cases[0].lines.includes("P_poc = 10"), JSON.stringify(res.cases[0].lines));      // via app.PrintPlain (captured once, not twice)
    assert.equal(res.cases[0].lines.filter(l => l === "P_poc = 10").length, 1);
    assert.ok(res.cases[0].lines.includes("Losses: 0.5"));
    assert.equal(res.cases[0].name, 'Case 1 "q" é');
    assert.equal(parsePfResult(fs.readFileSync(resultPath, "utf8"), "other"), null);              // results of another batch are never taken
    // rows have the shape of the normal batch
    const defs = cases.map((c, i) => ({ id: "c" + i, name: c.name, vals: { P: String([5, 10, 0, 99, 20][i]) } }));
    const rows = rowsFromPfResult(res, defs, ["P"]);
    assert.deepEqual(rows.map(x => x.values.P_poc ?? null), [10, 20, 0, 198, 40]);
    assert.deepEqual(rows.map(x => x.values.Losses ?? null), [0.5, 1, 0, 9.9, 2]);
    assert.equal(rows[2].ok, false); assert.match(rows[2].tail.join("\n"), /ZeroDivisionError/);
    assert.equal(rows[0].inputs.P, "5");
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("pfBatchCode: stop at the first error and a script without PowerFactory still works", { skip: !py }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pmpf-"));
  try {
    const resultPath = path.join(dir, RESULT_FILE), token = "t1";
    const cases = [{ name: "a", code: "print('x = 1')" }, { name: "b", code: "raise ValueError('bad')" }, { name: "c", code: "print('x = 3')" }];
    fs.writeFileSync(path.join(dir, "run.py"), pfBatchCode({ cases, resultPath, token, stopOnError: true }));
    const r = spawnSync(py, ["-I", path.join(dir, "run.py")], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    const res = parsePfResult(fs.readFileSync(resultPath, "utf8"), token);
    assert.deepEqual(res.cases.map(c => c.ok), [true, false]);        // "c" is not run
    assert.equal(res.finished, true);
    assert.equal(res.total, 3);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("paths and unreadable results", () => {
  assert.equal(sibling("C:\\Data\\scripts\\pm_pf_run.py", "r.json"), "C:\\Data\\scripts\\r.json");
  assert.equal(sibling("/d/scripts/pm_pf_run.py", "r.json"), "/d/scripts/r.json");
  assert.equal(joinPath("C:\\Out\\Batch 1\\", "r.json"), "C:\\Out\\Batch 1\\r.json");
  assert.equal(joinPath("/out/b", "r.json"), "/out/b/r.json");
  assert.equal(parsePfResult("", "t"), null);
  assert.equal(parsePfResult("{not json", "t"), null);
  assert.equal(parsePfResult('{"v":1,"token":"t","cases":[]}', "t").cases.length, 0);
});
