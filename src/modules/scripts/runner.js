// Headless run of a script from the library (scheduler, project card): values → code → script_run → { ok, lines }.
import { parseScript, defaultOf, applyValues, pick } from "./spec.js";
import { mergeLib } from "./lib.js";
import { recordRun } from "./history.js";

const isAbs = x => /^([A-Za-z]:[\\/]|\\\\|\/)/.test(String(x || "").trim());
const pref = (k, d) => { try { const v = localStorage.getItem("pm-pref-" + k); return v == null ? d : JSON.parse(v); } catch { return d; } };

/** all scripts of the library (+ built-in and scanned folders) */
export async function listScripts() {
  const r = await window.pm.call("script_lib_list", { folders: pref("scripts-folders", []) });
  return mergeLib(r?.scripts || []);
}
export const findScript = async id => (await listScripts()).find(s => s.id === id || s.file === id) || null;

/** form values of a script: defaults + what is saved */
export function valuesOf(content, file, vals = {}) {
  const { meta, params } = parseScript(content, file);
  const v = { ...Object.fromEntries(params.map(p => [p.key, defaultOf(p)])), ...vals };
  return { meta, params, v };
}

/** names of required folder / file inputs that are empty (a run would fail at once) */
export function missingInputs(content, file, vals) {
  const { params, v } = valuesOf(content, file, vals);
  return params.filter(p => (p.type === "folder" || p.type === "file") && !p.optional && !String(v[p.key] ?? "").trim()).map(p => p.label || p.key);
}

/** runs the script; resolves { ok, code, lines:[{t,line}] }, rejects when it cannot start (PowerFactory scripts, no Python …).
 *  `onStart(runId)` = the run has started (for Stop). With `id` (script id) the run is written to the run history (results copied for the comparison), `src` = "job" | "project". */
export async function runScript({ content, file, vals = {}, python = pref("scripts-env", { python: "" }).python || "", onDone, onStart, id: scriptId, src = "manual" }) {
  const { meta, params, v } = valuesOf(content, file, vals);
  if (pick(meta.runtime, v) === "pf") throw new Error("pf");
  const outKey = meta.output ? pick(meta.output, v) : "";
  const cwd = isAbs(v[outKey]) ? String(v[outKey]).trim() : null;
  const code = applyValues(content, params, v);
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const evs = [];
    let id = null, done = false, off = () => {};
    const check = () => {
      if (done || !id) return;
      const mine = evs.filter(e => e.run === id);
      const ex = mine.find(e => e.t === "exit");
      if (!ex) return;
      done = true; off();
      const res = { ok: ex.code === 0, code: ex.code, lines: mine.filter(e => e.t !== "exit").map(e => ({ t: e.t, line: e.line })).slice(-400) };
      if (scriptId) recordRun({ scriptId, scriptName: file, vals: v, outDir: cwd || "", startedAt, ok: res.ok, code: res.code, lines: res.lines, src });
      onDone?.(res);
      resolve(res);
    };
    off = window.pm.on("script-event", ev => { evs.push(ev); check(); });
    window.pm.call("script_run", { python, code, name: file.replace(/\.py$/i, ""), args: [], cwd }).then(r => { id = r; onStart?.(r); check(); }).catch(e => { off(); reject(e); });
  });
}

/** one-line result for lists: ✓ / ✗ + last meaningful line */
export const lastLine = lines => {
  const l = [...(lines || [])].reverse().find(x => x.line && (x.t === "err" || x.t === "out"));
  return l ? String(l.line).slice(0, 160) : "";
};
