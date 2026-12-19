// Scheduler of scripts – local only, runs while the app is open (a missed daily run is made up for when the app starts).
// Jobs are the doc "script-jobs" { jobs: [...] }; what happened (last run, files already seen, the day) is the doc "script-jobs-state".
//   job = { id, name, script (script id), kind: "daily" | "watch", time "07:30", weekdays (skip Sat/Sun), folder, pattern "*.csv",
//           project (use the values saved for this project), vals (own values), on }
import { api } from "../../core/api.js";
import { globRe } from "./spec.js";
import { listScripts, runScript, missingInputs, lastLine } from "./runner.js";
import { bindOf } from "./bind.js";

export const JOBS = "script-jobs";
export const STATE = "script-jobs-state";
const pad = n => String(n).padStart(2, "0");
export const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** daily job: due once a day, from `time` on (Sat/Sun skipped when `weekdays`) */
export function dailyDue(job, st, now = new Date()) {
  if (job.weekdays && (now.getDay() === 0 || now.getDay() === 6)) return false;
  const [h, m] = String(job.time || "07:00").split(":").map(Number);
  if (now.getHours() * 60 + now.getMinutes() < (h || 0) * 60 + (m || 0)) return false;
  return st?.day !== dayKey(now);
}

/** watch job: files = [{ path, modified(ms) }] that match the pattern. The first look only remembers; a new / changed file is
 *  taken after it has been quiet for `settle` ms (a half-copied file must not start the script). */
export function watchDue(st, files, now = Date.now(), settle = 8000) {
  const seen = Object.fromEntries(files.map(f => [f.path, f.modified]));
  if (!st?.seen) return { due: false, seen, init: true };
  const changed = files.filter(f => st.seen[f.path] !== f.modified);
  if (!changed.length) return { due: false, seen: st.seen };
  if (changed.some(f => now - f.modified < settle)) return { due: false, seen: st.seen, wait: true };
  return { due: true, seen };
}

const patchState = async (id, patch) => {
  const all = (await api.readDoc(STATE).catch(() => null)) || {};
  await api.writeDoc(STATE, { ...all, [id]: { ...(all[id] || {}), ...patch } });
};

async function scan(job) {
  const ext = (String(job.pattern || "*").match(/\.([A-Za-z0-9]+)$/) || [])[1];
  const re = globRe(job.pattern || "*");
  const r = await window.pm.call("scan_folder", { path: job.folder, exts: ext ? [ext] : [] });
  return (r?.files || []).filter(f => f?.path && re.test(f.name || String(f.path).split(/[\\/]/).pop())).map(f => ({ path: f.path, modified: f.modified || 0 }));
}

/** runs one job now (also the ▶ in the list): { ok, msg } – never throws */
export async function runJob(job, ctx, data) {
  const at = Date.now();
  let label = job.name || "";
  const done = async (ok, msg, extra = {}) => {
    await patchState(job.id, { last: { at, ok, msg: String(msg).slice(0, 300) }, ...extra }).catch(() => {});
    ctx?.toast?.((ok ? "✓ " : "⚠ ") + label + ": " + String(msg).slice(0, 120));
    return { ok, msg };
  };
  const day = job.kind === "daily" ? { day: dayKey(new Date()) } : {};
  try {
    const s = (await listScripts()).find(x => x.id === job.script);
    if (!s) return done(false, "script not found", day);
    label = label || s.parsed.meta.name;
    const d = data || ctx?.data?.();
    const bound = job.project && d ? bindOf(d, job.project, s.id)?.vals : null;
    const vals = { ...(bound || {}), ...(job.vals || {}) };
    const miss = missingInputs(s.content, s.file, vals);
    if (miss.length) return done(false, "missing input: " + miss.join(", "), day);
    const r = await runScript({ content: s.content, file: s.file, vals, id: s.id, src: "job" });
    const extra = { ...day };
    if (job.kind === "watch" && job.folder) extra.seen = Object.fromEntries((await scan(job).catch(() => [])).map(f => [f.path, f.modified])); // the run's own output is not a new input
    return done(r.ok, r.ok ? lastLine(r.lines) || "OK" : lastLine(r.lines) || "exit " + r.code, extra);
  } catch (e) {
    return done(false, e?.message === "pf" ? "PowerFactory scripts cannot run here" : String(e), day);
  }
}

/** background loop (main window only): every 20 s looks at the jobs */
export function startScheduler(ctx) {
  if (window.pm.label && window.pm.label !== "main") return null;
  let busy = false, stopped = false;
  const tick = async () => {
    if (busy || stopped) return;
    busy = true;
    try {
      const jobs = ((await api.readDoc(JOBS).catch(() => null))?.jobs || []).filter(j => j.on !== false && j.script);
      if (!jobs.length) return;
      const state = (await api.readDoc(STATE).catch(() => null)) || {};
      for (const job of jobs) {
        if (stopped) break;
        const st = state[job.id] || {};
        let due = false;
        if (job.kind === "watch") {
          if (!job.folder) continue;
          const files = await scan(job).catch(() => null);
          if (!files) continue;
          const w = watchDue(st, files);
          if (w.init) await patchState(job.id, { seen: w.seen });
          due = w.due;
        } else due = dailyDue(job, st);
        if (due) await runJob(job, ctx);
      }
    } catch { /* next tick */ } finally { busy = false; }
  };
  const h = setInterval(tick, 20000), h0 = setTimeout(tick, 6000);
  return () => { stopped = true; clearInterval(h); clearTimeout(h0); };
}
