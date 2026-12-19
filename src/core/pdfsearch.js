// "Where in my PDFs is …?" – search INSIDE the PDF documents by meaning and return the page.
// The text of every standard is indexed once, page by page (modules/library/FullText.jsx writes `=== file ===` + pages separated by a form feed);
// this file ranks the PAGES for a question, no AI needed:
//  - the question is split into words like Ctrl+K does (core/smartsearch.js): stem + synonyms SK ↔ EN ("napätie" finds "voltage"),
//    question words and stop words are dropped, words that name a document ("G99") count for all pages of that document;
//  - every word (with its synonyms) is one CONCEPT; a page scores BM25 over the concepts it contains, more when it has all of them,
//    and more when they stand close together (the best 300-character window);
//  - the optional local model (modules/ai/pdfask.js) only re-orders the best few pages: a bonus ≤ BONUS, so it can not bury a clear hit.
// Pure; the page texts are passed in (tests/pdfsearch.test.js).
import { norm, stem, queryWords } from "./smartsearch.js";

export const FF = "\f";
export const BONUS = 0.3;
const QSTOP = new Set("kde kedy ako aky aka ake akeho aku kto co preco kolko ktory ktora ktore nachadza najst najdi hladam potrebujem treba where what which when how why find show tell about does should must is are".split(" "));

/** text of one standard (`=== file ===\n` page FF page …) → [{ file, page, text }]; a legacy index without form feeds has page 0 (unknown) */
export function splitPages(txt) {
  const parts = String(txt ?? "").split(/^=== (.+?) ===\n/m); // [before, name, body, name, body …]
  const out = [];
  for (let i = 1; i < parts.length; i += 2) {
    const body = parts[i + 1] || "";
    if (body.includes(FF)) body.split(FF).forEach((text, k) => out.push({ file: parts[i], page: k + 1, text }));
    else out.push({ file: parts[i], page: 0, text: body });
  }
  return out;
}
/** true when the index of the standard knows its page numbers */
export const hasPages = txt => String(txt ?? "").includes(FF);

/** page texts of every file of a document, joined for the indexer: pages separated by a form feed (a form feed inside a page is a space) */
export const joinPages = pages => pages.map(p => String(p).replace(/\f/g, " ")).join(FF);

/** query → concepts [{ word, alts: [{ stem, w }] }]; extra = terms proposed by the local model (one weak concept of their own) */
export function makeQuery(q, extra = []) {
  const concepts = [];
  for (const w of queryWords(q)) {
    if (QSTOP.has(norm(w.word))) continue;
    const alts = new Map();
    // the text is searched word by word: "short-circu" is the two words "short" + "circu" that must both be on the page
    const put = (s, wt) => {
      const stems = [...new Set(norm(s).split(/[^a-z0-9]+/).filter(x => x.length >= 2))];
      if (!stems.length) return;
      const key = stems.join(" ");
      if (!alts.has(key) || alts.get(key).w < wt) alts.set(key, { stem: stems[0], stems, w: wt });
    };
    put(w.stem, 1);
    put(w.word, 1);
    for (const y of w.syn) put(y.stem, 0.6);
    concepts.push({ word: w.word, name: /\d/.test(w.word), alts: [...alts.values()] });
  }
  if (concepts.length && extra.length) {
    const alts = new Map();
    for (const e of extra) {
      const stems = [...new Set(norm(stem(String(e).toLowerCase())).split(/[^a-z0-9]+/).filter(x => x.length >= 3))];
      if (stems.length) alts.set(stems.join(" "), { stem: stems[0], stems, w: 0.5 });
    }
    if (alts.size) concepts.push({ word: "", extra: true, alts: [...alts.values()] });
  }
  return concepts;
}

const startsWord = (tok, st) => tok.length >= st.length && tok.startsWith(st) && (st.length >= 4 || tok.length <= st.length + 2);

/** how many times each alternative occurs in `low` (lower-case, no diacritics): a stem counts as the BEGINNING of a word, an alternative of
 *  several stems ("short" + "circu") as often as its rarest stem */
function countAlts(low, alts) {
  const all = [...new Set(alts.flatMap(a => a.stems))], n = new Map(all.map(x => [x, 0]));
  const re = /[a-z0-9]+/g;
  let m;
  while ((m = re.exec(low))) for (const st of all) if (startsWord(m[0], st)) n.set(st, n.get(st) + 1);
  return alts.map(a => Math.min(...a.stems.map(x => n.get(x))));
}

/**
 * pages: [{ doc, label, file, page, text, low }] (low = norm(text)); concepts from makeQuery.
 * → [{ page (the object), score, matched, tf: [per concept] }] best first (only pages with at least one concept).
 */
export function scorePages(pages, concepts, { k1 = 1.4, b = 0.7 } = {}) {
  if (!concepts.length || !pages.length) return [];
  const N = pages.length, avg = pages.reduce((s, p) => s + p.low.length, 0) / N || 1;
  // a word that names the document (G99, IEC 60909) counts for every page of that document
  const docTokens = new Map();
  const nameHits = p => {
    if (!docTokens.has(p.doc)) docTokens.set(p.doc, norm(p.label).split(/[^a-z0-9]+/).filter(Boolean));
    const toks = docTokens.get(p.doc);
    return concepts.map(c => !c.extra && c.alts.some(a => a.w === 1 && a.stems.length === 1 && toks.some(w => w === a.stem || (a.stem.length >= 4 && w.startsWith(a.stem)))));
  };
  const cand = [];
  const df = concepts.map(() => 0);
  for (const p of pages) {
    if (!concepts.some(c => c.alts.some(a => a.stems.every(x => p.low.includes(x))))) { cand.push(null); continue; }
    const tf = concepts.map(c => {
      const counts = countAlts(p.low, c.alts);
      return counts.reduce((mx, n, i) => Math.max(mx, n * c.alts[i].w), 0);
    });
    cand.push({ p, tf });
    tf.forEach((x, i) => { if (x > 0) df[i]++; });
  }
  const idf = df.map(d => Math.log(1 + (N - d + 0.5) / (d + 0.5)));
  const out = [];
  const real = concepts.filter(c => !c.extra).length || 1;
  pages.forEach((p, i) => {
    const hit = nameHits(p);
    const c = cand[i];
    if (!c && !hit.some(Boolean)) return;
    let s = 0, matched = 0;
    const len = p.low.length;
    concepts.forEach((cn, j) => {
      const tf = c ? c.tf[j] : 0;
      if (tf > 0) {
        s += (cn.extra ? 0.2 : 1) * idf[j] * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * len) / avg)));
        if (!cn.extra) matched++;
      } else if (hit[j]) { s += idf[j] * 0.8; matched++; }
    });
    if (!matched && !(c && c.tf.some((x, j) => x > 0 && concepts[j].extra))) return;
    const cover = matched / real;
    out.push({ page: p, score: s * (0.35 + 0.65 * cover), matched, tf: c ? c.tf : [] });
  });
  return out.sort((a, z) => z.score - a.score);
}

/** best window (≈ 300 characters) of a page for the concepts: { snippet, distinct, marks: [stems] } */
export function snippetOf(text, concepts, width = 300) {
  const flat = String(text ?? "").replace(/\s+/g, " ").trim();
  const low = norm(flat);
  const alts = concepts.flatMap((c, ci) => c.alts.flatMap(a => a.stems.map(st => ({ stem: st, w: a.w, ci }))));
  const pos = [];
  if (low.length === flat.length) {
    const re = /[a-z0-9]+/g;
    let m;
    while ((m = re.exec(low))) {
      const a = alts.find(x => !concepts[x.ci].extra && m[0].length >= x.stem.length && m[0].startsWith(x.stem) && (x.stem.length >= 4 || m[0].length <= x.stem.length + 2));
      if (a) pos.push({ i: m.index, e: m.index + m[0].length, ci: a.ci });
    }
  }
  let best = { from: 0, distinct: 0, n: 0 };
  for (let k = 0; k < pos.length; k++) {
    const win = pos.filter(p => p.i >= pos[k].i && p.e <= pos[k].i + width);
    const distinct = new Set(win.map(p => p.ci)).size;
    if (distinct > best.distinct || (distinct === best.distinct && win.length > best.n)) best = { from: pos[k].i, distinct, n: win.length };
  }
  let a = Math.max(0, best.from - 40), z = Math.min(flat.length, a + width + 40);
  if (a > 0) { const sp = flat.indexOf(" ", a); if (sp > 0 && sp < best.from) a = sp + 1; }
  if (z < flat.length) { const sp = flat.lastIndexOf(" ", z); if (sp > best.from) z = sp; }
  const snippet = (a > 0 ? "…" : "") + flat.slice(a, z) + (z < flat.length ? "…" : "");
  return { snippet, distinct: best.distinct, marks: [...new Set(alts.map(x => x.stem))] };
}

/** snippet → [{ text, mark }] for <mark> highlighting of the words that start with one of the stems */
export function highlight(snippet, marks) {
  const out = [];
  const re = /[\p{L}\p{N}]+/gu;
  let last = 0, m;
  while ((m = re.exec(snippet))) {
    const n = norm(m[0]);
    const hit = marks.some(s => n.startsWith(s) && (s.length >= 4 || n.length <= s.length + 2));
    if (hit) {
      if (m.index > last) out.push({ text: snippet.slice(last, m.index), mark: false });
      out.push({ text: m[0], mark: true });
      last = m.index + m[0].length;
    }
  }
  if (last < snippet.length) out.push({ text: snippet.slice(last), mark: false });
  return out;
}

/**
 * the whole thing: pages (prepared: low), query text, extra terms, options → ranked hits [{ ...page fields, score, snippet, marks }]
 * perDoc: at most this many pages of one document in the list (a standard repeats its topic on many pages)
 */
export function findPages({ pages, q, extra = [], limit = 10, perDoc = 3 }) {
  const concepts = makeQuery(q, extra);
  // a word with a digit that is part of a document's name ("G99", "60909") limits the search to that document (when some document has it)
  const names = concepts.filter(c => c.name).map(c => c.word.toLowerCase());
  if (names.length) {
    const own = pages.filter(p => { const toks = norm(p.label).split(/[^a-z0-9]+/); return names.some(n => toks.includes(norm(n))); });
    if (own.length) pages = own;
  }
  const ranked = scorePages(pages, concepts);
  if (!ranked.length) return { hits: [], concepts };
  // proximity: look at the best 60 pages for how close the concepts stand together
  const head = ranked.slice(0, 60).map(r => {
    const sn = snippetOf(r.page.text, concepts);
    const real = concepts.filter(c => !c.extra).length || 1;
    return { ...r, ...sn, score: r.score * (1 + 0.25 * (sn.distinct > 1 ? (sn.distinct - 1) / Math.max(1, real - 1) : 0)) };
  }).sort((a, z) => z.score - a.score);
  const per = new Map(), hits = [];
  for (const r of head) {
    const n = per.get(r.page.doc) || 0;
    if (n >= perDoc) continue;
    per.set(r.page.doc, n + 1);
    hits.push({ doc: r.page.doc, label: r.page.label, file: r.page.file, page: r.page.page, score: r.score, snippet: r.snippet, marks: r.marks });
    if (hits.length >= limit) break;
  }
  return { hits, concepts };
}

/** re-order with the picks of the local model (0-based, best first): a bonus ≤ BONUS of the best score for the first pick, falling for the next */
export function applyPicks(hits, picks) {
  if (!picks?.length || hits.length < 2) return hits;
  const top = hits[0].score || 1;
  const bonus = new Map(picks.filter((n, k) => Number.isInteger(n) && n >= 0 && n < hits.length && picks.indexOf(n) === k).map((n, k) => [n, BONUS - 0.07 * k]));
  return hits.map((h, i) => ({ h, s: h.score / top + (bonus.get(i) || 0), i })).sort((a, z) => z.s - a.s || a.i - z.i).map(x => x.h);
}
