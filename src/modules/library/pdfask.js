// "Where in my PDFs is …?": loads the page-indexed text of the standards (FullText.jsx), asks core/pdfsearch.js for the pages and, when the
// optional local AI is ready, lets it add search words and re-order the best pages. Text of the PDFs stays in this window's memory only
// (a small cache, dropped when the index of a standard changes) – nothing is written anywhere.
import { api } from "../../core/api.js";
import { norm } from "../../core/smartsearch.js";
import { splitPages, hasPages, findPages, applyPicks } from "../../core/pdfsearch.js";

const MAX_CHARS = 60e6; // ≈ 600 PDFs of 100 pages; above that the search says it looked only at the first ones
const cache = new Map(); // standard id → { at, pages: [{ file, page, text, low }] | null (legacy index) , chars }
const baseName = p => String(p || "").split(/[\\/]/).pop();

/** standards whose PDF text is indexed (page by page) */
export const indexed = data => (data.standards || []).filter(s => s.ft?.sig?.startsWith("v2|") && (s.ft.chars ?? 1) > 0);
/** standards with PDFs whose index is missing or from before page numbers existed */
export const notReady = data => (data.standards || []).filter(s => (s.files || []).some(f => /\.pdf$/i.test(f.path)) && !(s.ft?.sig?.startsWith("v2|")));

async function pagesOf(s) {
  const hit = cache.get(s.id);
  if (hit && hit.at === s.ft.at) return hit;
  const txt = await api.readFile("standards", s.id, "txt").catch(() => "");
  const pages = hasPages(txt) ? splitPages(txt).map(p => ({ ...p, low: norm(p.text) })) : null;
  const e = { at: s.ft.at, pages, chars: pages ? pages.reduce((n, p) => n + p.text.length, 0) : 0 };
  cache.set(s.id, e);
  return e;
}

/** the pages are what the question is answered from: [{ doc, label, file, page, text, low }] + how many documents were skipped */
export async function loadPages(data) {
  const pages = [];
  let total = 0, skipped = 0, docs = 0;
  for (const s of indexed(data)) {
    const e = await pagesOf(s);
    if (!e.pages) { skipped++; continue; }
    if (total + e.chars > MAX_CHARS) { skipped++; continue; }
    total += e.chars;
    docs++;
    const label = `${s.code || ""} ${s.title || ""}`.trim();
    for (const p of e.pages) if (p.low.trim()) pages.push({ ...p, doc: s.id, label });
  }
  for (const id of [...cache.keys()]) if (!(data.standards || []).some(s => s.id === id)) cache.delete(id);
  return { pages, docs, skipped };
}

/**
 * q: the question; ai (optional): { terms(q) → string[], pick(q, hits) → number[] (0-based) }
 * → { hits: [{ stdId, code, title, path, page, snippet, marks, score }], docs, pagesN, usedAi, aiError }
 */
export async function askPdfs({ q, data, ai = null }) {
  const { pages, docs, skipped } = await loadPages(data);
  let extra = [], aiError = "", usedAi = false;
  if (ai?.terms) { try { extra = (await ai.terms(q)) || []; usedAi = true; } catch (e) { aiError = String(e?.message || e); } }
  let { hits } = findPages({ pages, q, extra, limit: 10 });
  if (ai?.pick && !aiError && hits.length > 1) {
    try { hits = applyPicks(hits, await ai.pick(q, hits.slice(0, 8))); usedAi = true; } catch (e) { aiError = String(e?.message || e); }
  }
  const by = Object.fromEntries((data.standards || []).map(s => [s.id, s]));
  return {
    hits: hits.map(h => {
      const s = by[h.doc] || {};
      const f = (s.files || []).find(x => baseName(x.path) === h.file) || (s.files || [])[0];
      return { stdId: h.doc, code: s.code || "", title: s.title || "", file: h.file, path: f?.path || "", page: h.page, snippet: h.snippet, marks: h.marks, score: h.score };
    }),
    docs, skipped, pagesN: pages.length, usedAi, aiError,
  };
}

/** the first ≈ 1200 characters of the indexed text of a standard (for the tag suggestions); "" when not indexed */
export async function headText(s) {
  if (!s?.ft?.sig) return "";
  const txt = await api.readFile("standards", s.id, "txt").catch(() => "");
  return String(txt).replace(/^=== .+? ===\n/gm, "").replace(/\f/g, " ").replace(/\s+/g, " ").trim().slice(0, 1200);
}
