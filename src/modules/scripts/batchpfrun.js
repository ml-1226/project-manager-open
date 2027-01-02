// "Run for several cases" of a PowerFactory script: prepares the one script that runs all cases (batchpf.js), starts it (engine mode) or only writes it into the
// runner file that the ComPython in PowerFactory runs, and reads the results file. Never throws for a missing / half written results file (returns null).
import { parseScript, applyValues, pick } from "./spec.js";
import { valuesOf } from "./runner.js";
import { planCases, caseFolders } from "./batch.js";
import { pfBatchCode, parsePfResult, newToken, RESULT_FILE, sibling, joinPath } from "./batchpf.js";

const isAbs = x => /^([A-Za-z]:[\\/]|\\\\|\/)/.test(String(x || "").trim());
const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}`; };

/** → { code (the whole script), resultPath, token, dir (folder of this batch, "" without an output folder), dirs (folder of every case), total } */
export async function preparePfBatch({ script, base, cols, cases, sub = true, stopOnError = false }) {
  const { meta, params } = parseScript(script.content, script.file);
  const outKey = meta.output ? pick(meta.output, base) : "";
  const outDir = outKey && isAbs(base[outKey]) ? String(base[outKey]).trim() : "";
  const plan = planCases({ params, base, cols, cases });
  const dir = outDir ? await window.pm.call("fs_mkdir", { dir: outDir, name: "Batch " + stamp() }).catch(() => "") : "";
  const folders = caseFolders(cases.map(c => c.name));
  const dirs = [], list = [];
  for (let i = 0; i < cases.length; i++) {
    const vals = { ...plan[i].vals };
    let cdir = outDir;
    if (dir && sub) {
      cdir = await window.pm.call("fs_mkdir", { dir, name: folders[i] }).catch(() => "") || outDir;
      if (outKey && cdir) vals[outKey] = cdir;
    }
    dirs.push(dir && sub ? cdir : "");
    const { params: ps, v } = valuesOf(script.content, script.file, vals);
    list.push({ name: cases[i].name, code: applyValues(script.content, ps, v), dir: cdir });
  }
  const resultPath = dir ? joinPath(dir, RESULT_FILE) : sibling(await window.pm.call("script_runner_file", { content: null }), RESULT_FILE);
  const token = newToken();
  return { code: pfBatchCode({ cases: list, resultPath, token, stopOnError }), resultPath, token, dir, dirs, total: cases.length };
}

/** the results of THIS batch so far (null = no file yet / another batch / half written) */
export async function readPfResults(resultPath, token) {
  try { return parsePfResult((await window.pm.call("fs_read_text", { path: resultPath, max: 8 * 1024 * 1024 })).text, token); } catch { return null; }
}
