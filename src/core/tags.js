// Tags: one comma-separated string on tasks / standards / knowledge items ("PPC, FRT, G99") and the SUGGESTIONS for it.
// Suggestions are rules only (this file, always available, instant); the optional local AI (modules/ai/tags.js) adds a second opinion.
// Nothing here changes data: a suggestion becomes a tag only when the user clicks it. Pure (tests/tags.test.js).
import { norm, stem, queryWords, SYNONYMS } from "./smartsearch.js";

const SPLIT = /[,;#]/;
export const tagsOf = s => [...new Set(String(s ?? "").split(SPLIT).map(x => x.trim().replace(/\s+/g, " ")).filter(Boolean))];
export const joinTags = list => [...new Set(list.map(x => String(x).trim()).filter(Boolean))].join(", ");
/** add tags to a string without duplicates (case-insensitive) */
export function addTags(value, add) {
  const have = tagsOf(value), low = new Set(have.map(x => x.toLowerCase()));
  for (const a of tagsOf(Array.isArray(add) ? add.join(",") : add)) if (!low.has(a.toLowerCase())) { have.push(a); low.add(a.toLowerCase()); }
  return joinTags(have);
}
export const removeTag = (value, tag) => joinTags(tagsOf(value).filter(x => x.toLowerCase() !== String(tag).toLowerCase()));

/** every tag already used in tasks, standards and knowledge items: [{ tag, n }], most used first (the first spelling wins) */
export function vocabulary(data) {
  const m = new Map();
  for (const rec of [...(data.tasks || []), ...(data.standards || []), ...(data.kb || [])])
    for (const tag of tagsOf(rec.tags)) { const k = tag.toLowerCase(); const e = m.get(k); if (e) e.n++; else m.set(k, { tag, n: 1 }); }
  return [...m.values()].sort((a, b) => b.n - a.n || a.tag.localeCompare(b.tag));
}

// uppercase abbreviations in the text that look like a technical term (PPC, FRT, SCR, G99, EN50549), minus common office words
const NOT_TAGS = new Set("OK TODO RE FW FWD PDF CSV XLSX DOCX PNG JPG ZIP TXT AND THE FOR NOT ASAP FYI ETA PM AM URL ID NO ANO NIE VS EOD".split(" "));
const ABBR = /(?<![\p{L}\p{N}])([A-Z]{2,6}|[A-Z]{1,3}\d{1,5}[A-Z]?)(?![\p{L}\p{N}])/gu;

const wordsOf = s => norm(s).split(/[^a-z0-9]+/).filter(Boolean);
/** tag → does this text contain it (every word of the tag as a word of the text, or a word with the same stem; short tags exactly) */
function hasTag(tag, tokens) {
  const tw = wordsOf(tag);
  return tw.length > 0 && tw.every(w => tokens.some(x => x === w || (w.length > 3 && stem(w).length >= 4 && x.startsWith(stem(w)))));
}
/** is there evidence for this tag in the text? a word of the tag (same stem) or a synonym of it is in the text. Used to check the AI's picks. */
export function tagInText(tag, text) {
  const tokens = wordsOf(text);
  return hasTag(tag, tokens) || groupsOfTag(tag).some(g => groupsOfText(text).has(g));
}
/** designation-like tag (G99, EN 50549, PPC, FRT): it is only right when it is written in the text – a model likes to repeat what it saw in the list */
export const isDesignation = tag => /\d/.test(tag) || /^[A-Z]{2,6}$/.test(tag);
const groupsOfText = text => {
  const out = new Set();
  for (const w of queryWords(text)) {
    const n = norm(w.word);
    SYNONYMS.forEach((g, i) => { if (g.some(s => norm(s) === n || (n.length >= 5 && norm(s).length >= 5 && norm(stem(s)) === norm(stem(n))))) out.add(i); });
  }
  return out;
};
const groupsOfTag = tag => {
  const n = norm(tag), out = [];
  SYNONYMS.forEach((g, i) => { if (g.some(s => norm(s) === n)) out.push(i); });
  return out;
};

/**
 * rule-based proposals: [{ tag, src: "rule", why: "word" | "synonym" | "abbr", score }], best first, never a tag the item already has.
 *  1. a tag that is already used elsewhere and its word is in the text           (score 2 + log of how often it is used)
 *  2. a used tag that means the same as a word of the text (napätie ↔ voltage)    (score 1 + …)
 *  3. an abbreviation written in capitals in the text (PPC, FRT, G99)            (score 0.8, a NEW tag)
 */
export function suggestByRules({ text, vocab = [], have = [], max = 5 }) {
  const raw = String(text ?? "");
  if (raw.trim().length < 3) return [];
  const haveSet = new Set(have.map(x => x.toLowerCase()));
  const tokens = wordsOf(raw), tgroups = groupsOfText(raw);
  const out = new Map();
  const put = (tag, why, score) => { const k = tag.toLowerCase(); if (!haveSet.has(k) && (!out.has(k) || out.get(k).score < score)) out.set(k, { tag, src: "rule", why, score }); };
  for (const v of vocab) {
    const bonus = Math.log2(1 + v.n) * 0.2;
    if (hasTag(v.tag, tokens)) put(v.tag, "word", 2 + bonus);
    else if (groupsOfTag(v.tag).some(g => tgroups.has(g))) put(v.tag, "synonym", 1 + bonus);
  }
  for (const m of raw.matchAll(ABBR)) {
    const a = m[1];
    if (NOT_TAGS.has(a) || a.length < 2) continue;
    const known = vocab.find(v => v.tag.toLowerCase() === a.toLowerCase());
    put(known ? known.tag : a, "abbr", known ? 2.2 : 0.8);
  }
  return [...out.values()].sort((a, b) => b.score - a.score || a.tag.localeCompare(b.tag)).slice(0, max);
}

/** merge lists of proposals (the first list wins on a duplicate), drop what the item has or the user dismissed */
export function mergeProposals(lists, have = [], dismissed = [], max = 6) {
  const skip = new Set([...have, ...dismissed].map(x => x.toLowerCase())), seen = new Set(), out = [];
  for (const p of lists.flat()) {
    const k = p.tag.toLowerCase();
    if (skip.has(k) || seen.has(k)) continue;
    seen.add(k);
    out.push(p);
    if (out.length >= max) break;
  }
  return out;
}
