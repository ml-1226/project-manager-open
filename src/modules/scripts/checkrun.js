// The part of "check before running" that needs the app: the probe in the real Python (script_run → lines PMCHK …). The script itself
// is never executed – the probe only parses it (ast) and looks whether its packages / input files exist. Any failure → rules only.
import { probeCode, pathsToCheck, parseProbe, checkScript } from "./check.js";
import { condOk } from "./spec.js";

/** → { findings, heads } | null (no Python, no desktop app, too slow) */
export function runProbe({ python = "", code, runtime, paths, timeout = 12000 }) {
  if (!window.pm?.call) return Promise.resolve(null);
  return new Promise(resolve => {
    const evs = [];
    let id = null, done = false, timer = null, off = () => {};
    const finish = v => { if (done) return; done = true; clearTimeout(timer); off(); resolve(v); };
    const check = () => {
      if (done || !id) return;
      const mine = evs.filter(e => e.run === id);
      if (!mine.some(e => e.t === "exit")) return;
      const lines = mine.filter(e => e.t === "out").map(e => e.line);
      finish(lines.some(l => String(l).startsWith("PMCHK ")) || mine.find(e => e.t === "exit")?.code === 0 ? parseProbe(lines) : null);
    };
    off = window.pm.on("script-event", ev => { evs.push(ev); check(); });
    timer = setTimeout(() => { if (id) window.pm.call("script_cancel", { id }).catch(() => {}); finish(null); }, timeout);
    window.pm.call("script_run", { python, code: probeCode(code, { runtime, paths }), name: "pm_check", args: [], cwd: null }).then(r => { id = r; check(); }).catch(() => finish(null));
  });
}

/** everything that needs no AI: rules + probe → { findings, heads, probed } */
export async function runCheck({ code, runtime, needs, params = [], v = {}, outKey = "", python = "", timeout }) {
  const probe = await runProbe({ python, code, runtime, paths: pathsToCheck(code, params, v, outKey, condOk), timeout });
  return { findings: checkScript(code, { runtime, needs, probe }), heads: probe?.heads || [], probed: !!probe };
}
