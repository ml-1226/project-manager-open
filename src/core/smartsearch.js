// Ctrl+K "search by meaning" (✨): finds what the plain search misses and puts the best hits first.
// The module searches only look for the WHOLE typed text inside a title ("napätie merania" does not find "meranie napätia"), so:
//  1. rules (always, no AI): the query is split into words, every word also searched by its stem ("merania" → "meran") and by its
//     synonyms (SK ↔ EN, abbreviations from the table below); the hits of all those searches are merged and ranked by how many of the
//     query words they contain (title counts more, a synonym counts less);
//  2. optional local model (module "ai", `ai` argument): proposes a few more search terms and picks which of the best hits answer the
//     question, in order. It never removes a hit – what it does not pick stays below in the rule order – and a failing model changes nothing.
// Pure, the search function is passed in (tests/smartsearch.test.js).

/** how much the model's re-ranking can add to the rule score (a full match scores ≥ 1, a partial one less) */
export const BONUS = 0.3;

export const norm = s => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const STOP = new Set(("a aj ako ale by co ci do ho ja je jej ju k ktore ktory ma mi na nad nie o od po pod pre pri s se si so su sa ta to tu uz v vo z za ze " +
  "and are as at be by for from how in is it of on or the to what when where which with").split(" "));

/** groups of words with the same meaning for a power-system engineer (Slovak / English, with and without diacritics is handled by norm) */
export const SYNONYMS = [
  ["úloha", "task", "todo", "ukol"], ["termín", "deadline", "due"], ["záloha", "backup"], ["kôš", "trash", "bin"],
  ["norma", "štandard", "standard", "kód", "code", "gridcode", "grid code"], ["uzemnenie", "earthing", "grounding"], ["kábel", "cable", "vedenie"],
  ["napätie", "voltage"], ["skrat", "short-circuit", "fault", "scl", "scr"], ["ochrana", "protection", "relé", "relay"], ["poznámka", "note", "zápis"],
  ["hodiny", "hours", "timesheet", "výkaz"], ["faktúra", "invoice"], ["klient", "client", "zákazník", "customer"], ["otázka", "question", "rfi"],
  ["vstup", "input", "podklad"], ["zmluva", "contract", "agreement"], ["stretnutie", "meeting", "schôdza", "porada", "call"], ["menič", "inverter", "converter", "pcs"],
  ["kompenzácia", "compensation", "kompenzátor", "statcom"], ["harmonické", "harmonic", "harmonics", "thd"], ["transformátor", "transformer", "trafo"],
  ["regulátor", "controller", "ppc", "riadenie"], ["generátor", "generator"], ["solárny", "solar", "pv", "fotovoltika", "fotovoltický"], ["veterný", "wind", "turbína", "turbine"],
  ["sieť", "grid", "network"], ["pripojenie", "connection", "connect"], ["simulácia", "simulation", "štúdia", "study"], ["správa", "report", "report", "výstup"],
  ["chyba", "error", "bug", "problém", "issue"], ["skript", "script"], ["výkon", "power"], ["frekvencia", "frequency"], ["porucha", "outage", "výpadok", "fault ride through", "frt"],
];
const GROUP_OF = new Map();
SYNONYMS.forEach((g, i) => g.forEach(w => GROUP_OF.set(norm(w), i)));
/** the synonym group of a word: the word itself, a word with the same stem (napätia ~ napätie) or a word that starts with a table word (skratové ~ skrat) */
function groupOf(word) {
  const n = norm(word);
  if (GROUP_OF.has(n)) return GROUP_OF.get(n);
  for (const [w, i] of GROUP_OF) if (norm(stem(w)) === norm(stem(n)) || (w.length >= 4 && n.startsWith(w))) return i;
  return undefined;
}

/** crude stem that works for Slovak endings (merania / meranie → meran) and English plurals (cables / cable → cabl) */
export function stem(w) {
  return w.length <= 4 ? w : w.slice(0, Math.max(4, w.length - 2));
}

/** [{ word, stem, syn: [stems of the synonyms] }] – the words of the query that carry meaning */
export function queryWords(q) {
  const out = [], seen = new Set();
  for (const raw of String(q ?? "").toLowerCase().split(/[^\p{L}\p{N}\-]+/u)) {
    const word = raw.replace(/^-+|-+$/g, "");
    if (word.length < 2 || STOP.has(norm(word)) || seen.has(word)) continue;
    seen.add(word);
    const gi = groupOf(word);
    const syn = gi === undefined ? [] : SYNONYMS[gi].filter(s => norm(s) !== norm(word) && !s.includes(" ")).map(s => ({ word: s, stem: stem(s) }));
    out.push({ word, stem: stem(word), syn });
  }
  return out;
}

/** the strings to search for: every word, its stem, its synonyms (the module searches are substring searches on the typed text) */
export function searchTerms(words, extra = [], max = 14) {
  const set = new Set();
  for (const w of words) { set.add(w.word); set.add(w.stem); w.syn.forEach(s => set.add(s.stem)); }
  extra.forEach(e => { const w = String(e).toLowerCase(); set.add(w); set.add(stem(w)); });
  return [...set].filter(s => s.length >= 2).slice(0, max);
}

/** relevance of one result to the query words: 0 … 1+ (all words found = 1; title hit +, synonym hit counts less) */
export function score(r, words, extra = []) {
  if (!words.length) return 0;
  const title = norm(r.title), all = title + " " + norm(r.snippet);
  let s = 0;
  for (const w of words) {
    const st = norm(w.stem);
    if (all.includes(st)) s += 1 + (title.includes(st) ? 0.35 : 0);
    else if (w.syn.some(y => all.includes(norm(y.stem)))) s += 0.6 + (w.syn.some(y => title.includes(norm(y.stem))) ? 0.2 : 0);
  }
  s /= words.length;
  // a term proposed by the model (e.g. "harmonic" for "distortion") counts like a synonym of the whole query
  if (extra.length && extra.some(e => all.includes(norm(stem(String(e).toLowerCase()))))) s = Math.max(s, 0.25 + (extra.some(e => title.includes(norm(stem(String(e).toLowerCase())))) ? 0.05 : 0));
  return s;
}

/**
 * q: typed text; search(term) → Promise<result[]> (registry.search with the filters of the palette);
 * ai (optional): { terms(q) → Promise<string[]>, rerank(q, items) → Promise<number[]> (0-based, most relevant first) }.
 * Resolves { results, extra: [keys found only by the extended search], usedAi, aiError }.
 */
export async function smartSearch({ q, search, ai = null, base = [], limit = 80, top = 15 }) {
  const words = queryWords(q);
  let extraTerms = [], aiError = "", usedAi = false;
  if (ai?.terms) {
    try { extraTerms = (await ai.terms(q)) || []; usedAi = true; } catch (e) { aiError = String(e?.message || e); }
  }
  const terms = searchTerms(words, extraTerms);
  const lists = await Promise.all(terms.map(x => search(x).catch(() => [])));
  const have = new Set(base.map(r => r.key));
  const byKey = new Map();
  for (const r of [...base, ...lists.flat()]) if (!byKey.has(r.key)) byKey.set(r.key, r);
  const scored = [...byKey.values()].map((r, i) => ({ r, i, s: score(r, words, extraTerms) })).sort((a, b) => b.s - a.s || a.i - b.i);
  let results = scored.map(x => x.r);
  if (ai?.rerank && !aiError && scored.length > 1) {
    try {
      const head = scored.slice(0, top).map(x => x.r);
      const order = (await ai.rerank(q, head)) || [];
      const picked = order.filter((n, k) => Number.isInteger(n) && n >= 0 && n < head.length && order.indexOf(n) === k);
      // the model's picks get a bonus (≤ BONUS, the first pick most): it settles close calls, but a small model can not bury a clear match
      const bonus = new Map(picked.map((n, k) => [head[n], BONUS - 0.02 * k]));
      results = scored.map(x => ({ ...x, s: x.s + (bonus.get(x.r) || 0) })).sort((a, b) => b.s - a.s || a.i - b.i).map(x => x.r);
      usedAi = true;
    } catch (e) { aiError = String(e?.message || e); }
  }
  results = results.slice(0, limit);
  return { results, extra: results.filter(r => !have.has(r.key)).map(r => r.key), usedAi, aiError };
}
