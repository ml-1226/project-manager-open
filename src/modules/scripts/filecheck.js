// Result tables (CSV / TSV / Excel) of a script run for the limit check: which files, and their cells as tables.
// pickResultFiles is pure (tested in tests/filecheck.test.js); loadResultTables talks to the Rust file commands.
import { parseDelimited } from "./compare.js";
import { readXlsx } from "./xlsxread.js";

const EXT = new Set(["csv", "tsv", "xlsx"]);
export const MAX_FILES = 12;
const MAX_BYTES = 8 * 1024 * 1024;
const b64bytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));

/** fs_list entries → the table files worth checking: csv / tsv / xlsx, not a temp file, not too big, written since `since` (ms, 0 = any); newest first, at most MAX_FILES */
export function pickResultFiles(entries, since = 0) {
  return (entries || [])
    .filter(e => !e.dir && EXT.has(String(e.ext || "").toLowerCase()) && !String(e.name || "").startsWith("~$") && (e.size || 0) <= MAX_BYTES && (!since || (e.modified || 0) >= since))
    .sort((a, b) => (b.modified || 0) - (a.modified || 0))
    .slice(0, MAX_FILES);
}

/** one file → [{ file, sheet, cols, rows }] ; a file that cannot be read gives [] (a check must never break a run) */
export async function tablesOfFile(f) {
  try {
    const name = f.rel || f.name || String(f.path).split(/[\\/]/).pop();
    const ext = String(f.ext || name.split(".").pop() || "").toLowerCase();
    if (ext === "xlsx") {
      const sheets = await readXlsx(b64bytes((await window.pm.call("fs_read_b64", { path: f.path })).b64));
      return sheets.filter(s => s.cols.length && s.rows.length).map(s => ({ file: name, sheet: sheets.length > 1 ? s.name : "", cols: s.cols, rows: s.rows }));
    }
    if (ext === "csv" || ext === "tsv") {
      const tb = parseDelimited((await window.pm.call("fs_read_text", { path: f.path, max: MAX_BYTES })).text);
      return tb.cols.length && tb.rows.length ? [{ file: name, sheet: "", cols: tb.cols, rows: tb.rows }] : [];
    }
  } catch { /* unreadable / locked by Excel → skipped */ }
  return [];
}

/** the result tables written into `dir` since `since` (top folder + its direct sub-folders, e.g. the "Batch …" folders), or of the given snapshot files */
export async function loadResultTables({ dir = "", since = 0, files = null } = {}) {
  let list = files;
  if (!list) {
    if (!dir || !window.pm?.call) return [];
    try {
      const top = await window.pm.call("fs_list", { path: dir });
      list = pickResultFiles(top.entries, since).map(e => ({ ...e, rel: e.name }));
      const subs = (top.entries || []).filter(e => e.dir && !/^(python|__pycache__|_backups)$/i.test(e.name) && (!since || (e.modified || 0) >= since)).slice(0, 6);
      for (const d of subs) {
        const r = await window.pm.call("fs_list", { path: d.path }).catch(() => null);
        list.push(...pickResultFiles(r?.entries, since).map(e => ({ ...e, rel: d.name + "/" + e.name })));
      }
      list = list.sort((a, b) => (b.modified || 0) - (a.modified || 0)).slice(0, MAX_FILES);
    } catch { return []; }
  } else list = list.filter(f => EXT.has(String(f.ext || "").toLowerCase())).slice(0, MAX_FILES);
  const out = [];
  for (const f of list) out.push(...(await tablesOfFile(f)));
  return out;
}
