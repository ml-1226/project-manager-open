// "Run for several cases" for PowerFactory scripts. A PF script cannot be started once per case from outside (PowerFactory runs it itself), so the app writes
// ONE script that runs all cases one after another INSIDE PowerFactory (or in the engine mode) and writes what every case printed into a results file;
// the app reads that file and fills the same table as for normal scripts. Pure logic (tested in tests/batchpf.test.js, the Python part is run there against a fake `powerfactory`).
//   case = { name, code (the script with the values of the case), dir (its output folder, may be "") }
//   results file = { v: 1, token, total, done, at, finished, cases: [{ i, name, ok, ms, err, lines: [text] }] }
import { extractValues } from "./batch.js";

export const RESULT_FILE = "pm_batch_results.json";
export const newToken = () => "b" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const lit = v => JSON.stringify(JSON.stringify(v));   // a JSON text as a Python string literal (JSON string escapes are valid in Python; \u2028 etc. are escaped below)
const pyLit = v => lit(v).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
const pyStr = s => JSON.stringify(String(s)).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");   // a plain Python string literal

/** the script that runs all cases. Every case runs in its own namespace (`__name__ == "__main__"`), its output (print and app.Print*) is collected,
 *  an error / SystemExit with a message marks only THAT case as failed (stopOnError: the rest is skipped). The results file is rewritten after every case. */
export function pfBatchCode({ cases, resultPath, token, stopOnError = false }) {
  return `# --- Project Manager: ${cases.length} cases in one run (results: ${RESULT_FILE}) ----------------------------------------
import json as _json, os as _os, sys as _sys, time as _time, traceback as _tb
_PM_CASES = _json.loads(${pyLit(cases.map(c => ({ name: c.name, code: c.code, dir: c.dir || "" })))})
_PM_RESULT = ${pyStr(resultPath)}
_PM_TOKEN = ${pyStr(token)}
_PM_STOP = ${stopOnError ? "True" : "False"}
_pm_rows = []
_pm_cur = None
_pm_in_app = [False]

def _pm_log(s):
    if _pm_cur is not None and not _pm_in_app[0]:
        _pm_cur.append(str(s))

def _pm_save(finished):
    tmp = _PM_RESULT + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        _json.dump({"v": 1, "token": _PM_TOKEN, "total": len(_PM_CASES), "done": len(_pm_rows), "at": int(_time.time() * 1000), "finished": finished, "cases": _pm_rows}, f, ensure_ascii=False)
    _os.replace(tmp, _PM_RESULT)

class _PmTee(object):
    def __init__(self, real):
        self._real = real
    def write(self, s):
        _pm_log(s)
        try:
            return self._real.write(s)
        except Exception:
            return len(s)
    def flush(self):
        try:
            self._real.flush()
        except Exception:
            pass
    def __getattr__(self, n):
        return getattr(self._real, n)

try:
    import powerfactory as _pf
    _pf_get = _pf.GetApplication
    class _PmApp(object):
        """the PowerFactory application; what it prints also goes into the results of the case"""
        def __init__(self, app):
            object.__setattr__(self, "_pm_app", app)
        def __getattr__(self, n):
            return getattr(object.__getattribute__(self, "_pm_app"), n)
        def _pm_print(self, kind, fn, m, *a, **k):
            _pm_log(("%s: " % kind if kind else "") + str(m) + "\\n")
            _pm_in_app[0] = True
            try:
                return fn(m, *a, **k)
            finally:
                _pm_in_app[0] = False
        def PrintPlain(self, m, *a, **k): return self._pm_print("", self._pm_app.PrintPlain, m, *a, **k)
        def PrintInfo(self, m, *a, **k): return self._pm_print("INFO", self._pm_app.PrintInfo, m, *a, **k)
        def PrintWarn(self, m, *a, **k): return self._pm_print("WARNING", self._pm_app.PrintWarn, m, *a, **k)
        def PrintError(self, m, *a, **k): return self._pm_print("ERROR", self._pm_app.PrintError, m, *a, **k)
    _pf.GetApplication = lambda *a, **k: _PmApp(_pf_get(*a, **k))
except ImportError:
    pass

_pm_cwd = _os.getcwd()
_pm_save(False)
for _i, _c in enumerate(_PM_CASES):
    _pm_cur = []
    _ok, _err, _stop = True, "", False
    _t0 = _time.time()
    _out, _errs = _sys.stdout, _sys.stderr
    _sys.stdout, _sys.stderr = _PmTee(_out), _PmTee(_errs)
    try:
        if _c.get("dir") and _os.path.isdir(_c["dir"]):
            _os.chdir(_c["dir"])
        exec(compile(_c["code"], "case_%d.py" % (_i + 1), "exec"), {"__name__": "__main__", "__file__": "case_%d.py" % (_i + 1)})
    except SystemExit as _e:
        if _e.code not in (None, 0):
            _ok, _err = False, str(_e.code)
    except KeyboardInterrupt:
        _ok, _err, _stop = False, "stopped", True
    except BaseException:
        _ok, _err = False, _tb.format_exc()
    finally:
        _sys.stdout, _sys.stderr = _out, _errs
        try:
            _os.chdir(_pm_cwd)
        except Exception:
            pass
    _lines = []
    for _s in "".join(_pm_cur).split("\\n"):
        if _s.strip():
            _lines.append(_s.rstrip("\\r")[:300])
    _pm_cur = None
    _pm_rows.append({"i": _i, "name": _c["name"], "ok": _ok, "ms": int((_time.time() - _t0) * 1000), "err": _err[-600:], "lines": _lines[-400:]})
    _pm_save(False)
    if _stop or (not _ok and _PM_STOP):
        break
_pm_save(True)
print("Project Manager: %d of %d cases run, results in %s" % (len(_pm_rows), len(_PM_CASES), _PM_RESULT))
`;
}

/** text of the results file → object, or null when it is not (yet) the results of THIS batch */
export function parsePfResult(text, token) {
  let j;
  try { j = JSON.parse(String(text || "").replace(/^\ufeff/, "")); } catch { return null; }
  if (!j || j.v !== 1 || j.token !== token || !Array.isArray(j.cases)) return null;
  return j;
}

/** results file + the defined cases → rows of the same shape as runBatch makes (id, name, inputs, values, ok, code, ms, dir, tail) */
export function rowsFromPfResult(result, cases, cols, dirs = []) {
  return (result?.cases || []).map(r => {
    const c = cases[r.i] || cases.find(x => x.name === r.name) || { id: "pf" + r.i, name: r.name, vals: {} };
    const lines = (r.lines || []).map(String);
    const tail = r.err ? String(r.err).split("\n").filter(Boolean).slice(-8).map(x => x.slice(0, 200)) : lines.slice(-8).map(x => x.slice(0, 200));
    return {
      id: c.id, name: c.name, inputs: Object.fromEntries(cols.map(k => [k, String(c.vals?.[k] ?? "")])), values: extractValues(lines),
      ok: !!r.ok, code: r.ok ? 0 : 1, ms: Number(r.ms) || 0, dir: dirs[r.i] || "", tail,
    };
  });
}

/** the folder of the results file: next to the runner file when the script has no output folder */
export const sibling = (file, name) => { const i = Math.max(String(file).lastIndexOf("\\"), String(file).lastIndexOf("/")); return i < 0 ? name : String(file).slice(0, i + 1) + name; };
export const joinPath = (dir, name) => String(dir).replace(/[\\/]+$/, "") + (String(dir).includes("\\") ? "\\" : "/") + name;
