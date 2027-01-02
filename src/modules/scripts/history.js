// Run history of scripts (for the comparison of two runs). After a run the result files (plots, tables, small text files) are copied by
// Rust (run_snapshot) into <data>/script-runs/…; what the run was is the doc "script-runs":
//   { [scriptId]: [ { id, at, ms, ok, code, src: "manual" | "job" | "project", vals, outDir, snap: { dir, files:[{rel,size,ext,path}] }, log:[{t,line}], name?, pin? } ] }  (newest first)
import { api } from "../../core/api.js";
import { getLang } from "../../core/i18n.js";
import { summariseRun } from "./summary.js";
import { loadResultTables } from "./filecheck.js";

export const RUNS = "script-runs";
export const MAX_RUNS = 10;     // unpinned runs per script; older ones are dropped together with their snapshot
export const EVT = "pm-script-runs";

/** newest-first list → { keep, drop } (pinned runs are never dropped) */
export function trimRuns(runs, max = MAX_RUNS) {
  let n = 0;
  const keep = [], drop = [];
  for (const r of runs) (r.pin || n++ < max ? keep : drop).push(r);
  return { keep, drop };
}

let chain = Promise.resolve();
const queued = f => (chain = chain.then(f, f));

export const readRuns = async scriptId => ((await api.readDoc(RUNS).catch(() => null)) || {})[scriptId] || [];
const patchDoc = fn => queued(async () => {
  const all = (await api.readDoc(RUNS).catch(() => null)) || {};
  const next = fn(all);
  if (next) await api.writeDoc(RUNS, next);
});
const notify = scriptId => { try { window.dispatchEvent(new CustomEvent(EVT, { detail: { scriptId } })); } catch { /* no window */ } };
const dropSnap = r => (r?.snap?.dir ? window.pm.call("run_snapshot_delete", { dir: r.snap.dir }).catch(() => {}) : null);

/** stores one finished run (and the copy of its results). Never throws – a history problem must not break a script run. */
export async function recordRun({ scriptId, scriptName = "", vals = {}, outDir = "", startedAt = Date.now(), ok, code, lines = [], src = "manual" }) {
  if (!scriptId) return null;
  try {
    let snap = { dir: "", files: [] };
    if (outDir && window.pm?.call) {
      const r = await window.pm.call("run_snapshot", { key: scriptId, outDir, since: Math.max(0, startedAt - 2000) }).catch(() => null);
      if (r?.dir) snap = { dir: r.dir, files: r.files || [] };
    }
    const run = {
      id: "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: startedAt, ms: Math.max(0, Date.now() - startedAt), ok: !!ok, code, src,
      vals: JSON.parse(JSON.stringify(vals)), outDir, snap,
      log: lines.slice(-80).map(l => ({ t: l.t, line: String(l.line ?? "").slice(0, 300) })),
    };
    let dropped = [];
    await patchDoc(all => {
      const { keep, drop } = trimRuns([run, ...(all[scriptId] || [])].sort((a, b) => b.at - a.at));
      dropped = drop;
      return { ...all, [scriptId]: keep };
    });
    for (const d of dropped) await dropSnap(d);
    notify(scriptId);
    if (run.ok) autoSummary(run, scriptId, scriptName || scriptId, lines);
    return run;
  } catch (e) { console.warn("script run history", e); return null; }
}

// ---- automatic summary of a successful run: the limit check (plain code, always when limits are written) + a short text from the local AI ----
const pref = (k, d) => { try { const v = localStorage.getItem("pm-pref-" + k); return v == null ? d : JSON.parse(v); } catch { return d; } };
export const SUM_AUTO = "script-sum-auto";
export const sumAutoOn = () => pref(SUM_AUTO, true) !== false;
export const limitsOf = scriptId => String(pref("script-limits-" + scriptId, "") || "");
let sumChain = Promise.resolve();
const inFlight = new Set();
/** Never throws, never blocks the run. One AI question at a time (one model slot); a run whose summary fails simply has none (the button on the log still works). */
export function autoSummary(run, scriptId, name, lines) {
  if (!sumAutoOn() || inFlight.has(run.id) || !lines.some(l => (l.t ?? "out") === "out")) return null;
  inFlight.add(run.id);
  const job = (async () => {
    const { registry } = await import("../../core/registry.js");   // lazy: the pure helpers above stay testable without the module list
    const ready = await registry.services.aiReady?.().catch(() => false);
    if (ready) await patchRun(scriptId, run.id, { sumBusy: Date.now() }).catch(() => {});
    await (sumChain = sumChain.then(async () => {
      let sum = null;
      try {
        const limitsText = limitsOf(scriptId);
        const tables = limitsText.trim() && run.snap?.files?.length ? await loadResultTables({ files: run.snap.files }).catch(() => []) : [];   // CSV / Excel results of the run
        const r = await summariseRun({ ask: ready ? registry.services.aiAsk : null, log: lines, name, lang: getLang(), limitsText, tables });
        if (r.text || r.check) sum = { text: r.text, check: r.check, unknown: r.unknown, at: Date.now() };
      } catch (e) { console.warn("auto summary", e); }
      if (sum || ready) await patchRun(scriptId, run.id, { sum, sumBusy: 0 }).catch(() => {});
    }));
    inFlight.delete(run.id);
  })();
  return job;
}

export const patchRun = (scriptId, id, patch) => patchDoc(all => ({ ...all, [scriptId]: (all[scriptId] || []).map(r => (r.id === id ? { ...r, ...patch } : r)) })).then(() => notify(scriptId));
export async function removeRun(scriptId, id) {
  let gone = null;
  await patchDoc(all => { gone = (all[scriptId] || []).find(r => r.id === id); return { ...all, [scriptId]: (all[scriptId] || []).filter(r => r.id !== id) }; });
  await dropSnap(gone);
  notify(scriptId);
}

// ---- runs started on the Scripts page: the exit event comes later (and the page may be closed by then) ----
const tracked = new Map(), bufs = new Map(), exits = new Map();
let listening = false;
function listen() {
  if (listening || typeof window === "undefined" || !window.pm?.on) return;
  listening = true;
  window.pm.on("script-event", ev => {
    if (ev.t !== "exit") {
      const b = bufs.get(ev.run) || [];
      b.push({ t: ev.t, line: ev.line });
      if (b.length > 400) b.splice(0, b.length - 400);
      bufs.set(ev.run, b);
      return;
    }
    const info = tracked.get(ev.run), lines = bufs.get(ev.run) || [];
    bufs.delete(ev.run);
    if (info) { tracked.delete(ev.run); recordRun({ ...info, ok: ev.code === 0, code: ev.code, lines }); }
    else { exits.set(ev.run, { code: ev.code, lines }); if (exits.size > 30) exits.delete(exits.keys().next().value); }
  });
}
/** a run of the Scripts page that should be recorded when it ends: info = { scriptId, vals, outDir, startedAt, src } */
export function trackRun(id, info) {
  listen();
  const e = exits.get(id);
  if (e) { exits.delete(id); recordRun({ ...info, ok: e.code === 0, code: e.code, lines: e.lines }); }
  else tracked.set(id, info);
}
