// Suggestions that a person confirms: word-overlap ranking (the rule-based fallback, works with the AI off) and the
// combination of "rules" and "local model" into ONE confidence level. Pure functions (tested in tests/sorting.test.js).
// A suggestion is never applied by itself – every UI that uses this shows it and waits for a click.

export const tok = s => String(s || "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").split(/[^a-z0-9]+/).filter(w => w.length >= 3 || /^\d+$/.test(w));
export const STOP = new Set(["the", "and", "for", "rev", "pdf", "docx", "xlsx", "final", "draft", "issue", "ver", "version", "copy", "new"]);

/** rank candidates [{ id, text }] by shared words with `text` (file name, sub-folders …) → [{ id, score }] best first, score 0 dropped.
 *  Same formula the folder scan always used: shared words / max(3, words of the candidate) × 3; a bare number counts half. */
export function rankByWords(text, cands, stop = STOP) {
  const ft = new Set(tok(text).filter(w => !stop.has(w)));
  return cands.map(c => {
    const it = tok(c.text).filter(w => !stop.has(w));
    const score = it.reduce((a, w) => a + (ft.has(w) ? (/^\d+$/.test(w) ? 0.5 : 1) : 0), 0) / Math.max(3, it.length) * 3;
    return { id: c.id, score };
  }).filter(r => r.score > 0).sort((a, b) => b.score - a.score);
}

export const LEVELS = ["low", "medium", "high"];
const lvl = c => Math.max(0, LEVELS.indexOf(c));

/** rule score → level (1 = a clear word match as the scan always required; 2+ = several words) */
export const ruleLevel = score => (score >= 2 ? "high" : score >= 1 ? "medium" : "low");

/** ONE confidence from the two sources.
 *   rule  = { id, score } | null   (best word match)         ai = { id, certainty } | null  (id "" = the model said "none")
 *  The model's own "certainty" is only an upper cap (a 1–2B model says "high" far too often); what raises the level is AGREEMENT
 *  with the rules, what lowers it is disagreement. Returns { id, conf, src } or null (= no suggestion).  */
export function combine(rule, ai) {
  const r = rule && rule.score >= 1 ? rule : null;
  if (!ai || !ai.id) {
    if (ai && !ai.id && !r) return null;                                   // the model sees no match and neither do the rules
    return r ? { id: r.id, conf: ruleLevel(r.score), src: "rules" } : null;
  }
  if (!r) return { id: ai.id, conf: LEVELS[Math.min(1, lvl(ai.certainty))], src: "ai" };            // model alone: at most "medium"
  if (r.id === ai.id) return { id: ai.id, conf: ai.certainty === "low" ? "medium" : "high", src: "both" };   // agreement: high (medium if the model itself was unsure)
  return { id: ai.id, conf: "low", src: "ai", rule: r.id };                 // disagreement: shown, never "ready to accept all"
}

/** keep a prompt inside the small context: the best `max` candidates by rule score first, the rest in their order */
export function fitOptions(options, rankIds = [], max = 30) {
  if (options.length <= max) return { options, dropped: 0 };
  const first = rankIds.map(id => options.find(o => o.id === id)).filter(Boolean);
  const rest = options.filter(o => !first.includes(o));
  const out = [...first, ...rest].slice(0, max);
  return { options: out, dropped: options.length - out.length };
}
