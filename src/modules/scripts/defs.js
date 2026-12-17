// PowerFactory engine mode shim (scripts are described by annotations in the .py, see spec.js)
const pyStr = s => {
  s = String(s ?? "");
  return /["\n]|\\$/.test(s) ? JSON.stringify(s) : `r"${s}"`;
};

/** prefix for running a PowerFactory script outside the GUI (engine mode) */
export function engineShim(pfPath, project) {
  return `# --- Project Manager: PowerFactory engine mode -----------------------------------------
import sys as _sys
_sys.path.insert(0, ${pyStr(pfPath)})
import powerfactory as _pf
_eng = _pf.GetApplicationExt()
if _eng is None:
    raise SystemExit("PowerFactory engine could not be started (licence? version of Python?)")
if _eng.ActivateProject(${pyStr(project)}):
    raise SystemExit("Project not found: " + ${pyStr(project)})

class _App:
    """PowerFactory application whose output also goes to the console (shown in Project Manager)."""
    def __getattr__(self, n):
        return getattr(_eng, n)
    def _p(self, kind, m):
        print(("%s: " % kind if kind else "") + str(m), flush=True)
    def PrintPlain(self, m): self._p("", m)
    def PrintInfo(self, m): self._p("INFO", m)
    def PrintWarn(self, m): self._p("WARNING", m)
    def PrintError(self, m): self._p("ERROR", m)
    def Show(self): return 0

_pf.GetApplication = lambda: _App()
# ------------------------------------------------------------------------------------------
`;
}
