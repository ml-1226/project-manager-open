// Runs one script for several cases one after another (see batch.js). The cases are NOT written to the run history (20 cases would push every older run out of it);
// the table of the last batch is kept in the doc "script-batches": { [scriptId]: { at, cols, cases:n, dir, rows:[{ id, name, inputs, values, ok, code, ms, dir, tail }] } }
import { api } from "../../core/api.js";
import { parseScript, pick } from "./spec.js";
import { runScript } from "./runner.js";
import { planCases, extractValues, sanitize, caseFolders } from "./batch.js";
import { parseLimits, tableFindings } from "./summary.js";
import { loadResultTables } from "./filecheck.js";

export const BATCHES = "script-batches";
const isAbs = x => /^([A-Za-z]:[\\/]|\\\\|\/)/.test(String(x || "").trim());
const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}`; };

export const readBatch = async scriptId => ((await api.readDoc(BATCHES).catch(() => null)) || {})[scriptId] || null;
export async function writeBatch(scriptId, batch) {
  const all = (await api.readDoc(BATCHES).catch(() => null)) || {};
  const next = { ...all };
  if (batch) next[scriptId] = batch; else delete next[scriptId];
  await api.writeDoc(BATCHES, next);
}

/** runs every case; `ctl` = { stop: false, runId } lets the caller stop it (ctl.stop = true + script_cancel of ctl.runId).
 *  onRow(row, i, total) is called after every case (rows so far). Resolves { rows, dir, stopped }. Never throws for a failed case – the case is marked failed. */
export async function runBatch({ script, base, cols, cases, sub = true, stopOnError = false, python, ctl = {}, onRow, onStart, limitsText = "" }) {
  const limits = parseLimits(limitsText).limits;
  const { meta, params } = parseScript(script.content, script.file);
  const outKey = meta.output ? pick(meta.output, base) : "";
  const outDir = outKey && isAbs(base[outKey]) ? String(base[outKey]).trim() : "";
  const plan = planCases({ params, base, cols, cases });
  let dir = "";
  if (sub && outDir) dir = await window.pm.call("fs_mkdir", { dir: outDir, name: "Batch " + stamp() }).catch(() => "");
  const folders = caseFolders(cases.map(c => c.name));
  const rows = [];
  for (let i = 0; i < cases.length; i++) {
    if (ctl.stop) break;
    const c = cases[i], vals = { ...plan[i].vals };
    let cdir = outDir;
    if (dir) {
      cdir = await window.pm.call("fs_mkdir", { dir, name: folders[i] }).catch(() => "");
      if (cdir) vals[outKey] = cdir; else cdir = outDir;
    }
    onStart?.(i, cases.length, c);
    const t0 = Date.now();
    const row = { id: c.id, name: c.name, inputs: Object.fromEntries(cols.map(k => [k, String(c.vals?.[k] ?? "")])), values: {}, ok: false, code: null, ms: 0, dir: dir ? cdir : "", tail: [] };
    try {
      const res = await runScript({ content: script.content, file: script.file, vals, python, onStart: id => { ctl.runId = id; } });
      row.ok = res.ok; row.code = res.code; row.values = extractValues(res.lines);
      row.tail = res.lines.slice(-8).map(l => String(l.line ?? "").slice(0, 200));
    } catch (e) { row.tail = [String(e?.message || e).slice(0, 200)]; }
    ctl.runId = null;
    if (row.ok && limits.length && cdir) {   // CSV / Excel results of this case (the case folder, or the output folder when the cases share it) against the limits
      const tb = await loadResultTables({ dir: cdir, since: t0 - 2000 }).catch(() => []);
      const bad = tb.length ? tableFindings(tb, limits).findings.filter(f => !f.ok) : [];
      if (bad.length) { row.fileBad = bad.length; row.fileBadList = bad.slice(0, 5).map(f => `${f.label} = ${f.value} (${f.limit.text}; ${f.file})`); }
    }
    if (ctl.stop && !row.ok) break;   // stopped in the middle of this case: its result would be half a result
    row.ms = Date.now() - t0;
    rows.push(row);
    onRow?.(row, rows, cases.length);
    if (!row.ok && stopOnError) break;
  }
  return { rows, dir, stopped: !!ctl.stop };
}
