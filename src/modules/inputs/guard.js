// Automatic check of files that have just been added to the inputs of a project (Inputs tab, Scan inputs, drop on a project):
// duplicate? values that jump against what the project already has? – rules from checks.js, no AI. It only READS the files and writes the
// warnings into the document "input-checks"; inputs, files and key values are never changed. Never throws, never blocks the UI (runs after the add).
import { t } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { filesOf, baseName, extOf } from "./stats.js";
import { findCandidates } from "./extract.js";
import { DOC, emptyDoc, valsKey, mergeDoc, findDuplicates, fingerprint, keepCands, factsToCands, compareValues, inconsistent } from "./checks.js";

const MAX_FILES = 60, MAX_PDF = 25, MAX_PDF_BYTES = 30e6, PDF_PAGES = 40;
let chain = Promise.resolve();

/** check the added files (paths); opt = { projectId, inputId? }. Returns a promise that always resolves (to the number of new warnings). */
export function guardFiles(ctx, paths, opt = {}) {
  chain = chain.then(() => run(ctx, paths, opt)).catch(e => { console.warn("input-guard", e); return 0; });
  return chain;
}

async function run(ctx, paths, { projectId, inputId = "" }) {
  if (ctx.settings?.().inputGuard === false || !projectId) return 0;
  const list = [...new Set(paths || [])].slice(0, MAX_FILES);
  if (!list.length) return 0;
  const data = ctx.data();
  const inputs = (data?.inputs || []).filter(i => i.projectId === projectId);
  const doc0 = (await api.readDoc(DOC).catch(() => null)) || emptyDoc();
  const doc = { vals: doc0.vals || {}, warns: doc0.warns || [] };

  // what the project already has: every attached file (name, size, fingerprint from the last check) and the saved key values
  const attached = inputs.flatMap(i => filesOf(i).map(f => ({ path: f.path, inputId: i.id, inputName: i.name || "" })));
  const newKeys = new Set(list.map(valsKey)), pending = new Set(newKeys);
  const stats = new Map();
  try { for (const s of await window.pm.call("file_stats", { paths: [...new Set([...list, ...attached.map(a => a.path)])] })) stats.set(valsKey(s.path), s); } catch { /* names only */ }
  // files that were already there (the batch itself is compared file by file, as it is processed)
  const others = attached.filter(a => !newKeys.has(valsKey(a.path))).map(a => {
    const s = stats.get(valsKey(a.path));
    return { ...a, name: baseName(a.path), size: s?.exists ? s.size : 0, fp: doc.vals[valsKey(a.path)]?.fp || "" };
  });
  const owner = p => attached.find(a => valsKey(a.path) === valsKey(p));
  const baseVals = self => {
    const keep = new Set(attached.map(a => valsKey(a.path)));
    const out = [];
    for (const [k, v] of Object.entries(doc.vals)) if (v.projectId === projectId && keep.has(k) && k !== self && !pending.has(k)) out.push(...(v.cands || []).map(c => ({ ...c, file: v.name, src: "file" })));
    for (const i of inputs) out.push(...factsToCands(i.facts, i.name).filter(c => !list.some(p => baseName(p) === c.file)));
    return out;
  };

  const warns = [], vals = {};
  let nPdf = 0;
  const at = Date.now();
  for (const path of list) {
    pending.delete(valsKey(path));
    const s = stats.get(valsKey(path));
    if (stats.size && !s?.exists) continue;
    const name = baseName(path), o = owner(path);
    const same = attached.filter(a => valsKey(a.path) === valsKey(path));                 // the same path in more than one input
    const rec = { path, name, size: s?.size || 0, inputId: inputId || same[same.length - 1]?.inputId || "", inputName: o?.inputName || "", fp: "" };
    let cands = [];
    if (extOf(path) === "pdf" && nPdf < MAX_PDF && (!s || s.size <= MAX_PDF_BYTES)) {
      nPdf++;
      try {
        const { pdfPages } = await import("../../core/PdfView.jsx");
        const pages = await pdfPages(path, null, PDF_PAGES);
        rec.fp = fingerprint(pages);
        cands = keepCands(findCandidates(pages));
      } catch { /* no text layer / unreadable: name and size are still checked */ }
    }
    const base = { at, projectId, inputId: rec.inputId, file: name, path };
    const twin = same.find(a => a.inputId !== rec.inputId);
    const dup = twin ? { level: "high", why: "path", other: { path, name, inputId: twin.inputId, inputName: twin.inputName }, rev: ["", ""] } : findDuplicates(rec, others)[0];
    if (dup) warns.push({ ...base, id: `dup|${valsKey(path)}|${valsKey(dup.other.path)}`, kind: "dup", level: dup.level, d: { why: dup.why, other: dup.other, rev: dup.rev } });
    const sameDoc = dup?.why === "content";                      // the same document again: its values cannot "jump"
    if (cands.length && !sameDoc) {
      for (const j of compareValues(cands, baseVals(valsKey(path)))) {
        const was = j.was;
        warns.push({ ...base, id: `jump|${valsKey(path)}|${j.key}`, kind: "jump", level: j.level, d: { key: j.key, now: { value: j.now.value, unit: j.now.unit, page: j.now.page }, was: { value: was.value, unit: was.unit, page: was.page, file: was.file || "", src: was.src || "file" }, ratio: j.ratio, slip: j.slip } });
      }
    }
    const inc = inconsistent(cands);
    if (inc) warns.push({ ...base, id: `inc|${valsKey(path)}`, kind: "inc", level: "high", d: { min: { value: inc.min.value, unit: inc.min.unit, page: inc.min.page }, max: { value: inc.max.value, unit: inc.max.unit, page: inc.max.page } } });
    vals[valsKey(path)] = { at, projectId, name, size: rec.size, fp: rec.fp, cands };
    doc.vals[valsKey(path)] = vals[valsKey(path)];          // the next file of this batch is compared with this one too
    others.push({ path, name, size: rec.size, fp: rec.fp, inputId: rec.inputId, inputName: rec.inputName });
  }

  const known = new Set((doc0.warns || []).map(w => w.id));
  const fresh = warns.filter((w, i) => !known.has(w.id) && warns.findIndex(x => x.id === w.id) === i);
  await api.writeDoc(DOC, mergeDoc({ vals: doc0.vals, warns: doc0.warns }, { vals, warns: fresh }));
  if (fresh.length) {
    const hi = fresh.some(w => w.level === "high");
    ctx.toast((hi ? "⚠ " : "ℹ ") + t("gdToast", { n: fresh.length }), { label: t("open"), fn: () => ctx.go({ view: "project", projectId, tab: "inputs" }) });
  }
  return fresh.length;
}

/** hide warnings (the user's "dismiss"); goes through the same queue as the checks, so a running check cannot overwrite it */
export function dismissWarns(ids) {
  chain = chain.then(async () => {
    const d = (await api.readDoc(DOC).catch(() => null)) || emptyDoc();
    const set = new Set(ids);
    await api.writeDoc(DOC, { ...d, warns: (d.warns || []).map(w => (set.has(w.id) ? { ...w, dismissed: true } : w)) });
  }).catch(e => { console.warn("input-guard", e); });
  return chain;
}
