// Side panel "Ask AI" – pure parts (tests/aiside.test.js): which project the panel is about, and how a short follow-up question is completed.
// The model sees one question and the picked facts only (context of 3072 tokens), so a follow-up is completed by words of the previous question.

export const MAX_TURNS = 30;
export const ALL = "all";

/** project the panel talks about: the pin (project id / ALL) > the open project page > the last project page seen > all projects.
 *  → { id: "" = all projects, follow: true when it comes from the page, not from the pin } */
export function sideProject(route, projects, { pin = "", last = "" } = {}) {
  const has = id => !!id && projects.some(p => p.id === id);
  if (pin === ALL) return { id: "", follow: false };
  if (has(pin)) return { id: pin, follow: false };
  if (route?.view === "project" && has(route.projectId)) return { id: route.projectId, follow: true };
  if (has(last)) return { id: last, follow: true };
  return { id: "", follow: true };
}

const WORDS = s => String(s || "").trim().split(/\s+/).filter(w => w.replace(/[^\p{L}\p{N}]/gu, "").length > 1);
const ANAPHORA = /^(a|aj|and|also|what about|a čo|ale|tak|potom|then)\b/i;

/** "a kto to poslal?" after "Aké vstupy chýbajú?" → the model gets both; a full question stays as it is */
export function followUp(question, prev) {
  const q = String(question || "").trim(), p = String(prev || "").trim();
  if (!p || !q) return q;
  const n = WORDS(q).length;
  if (n >= 5 && !ANAPHORA.test(q)) return q;
  if (n > 8) return q;
  return `${p.replace(/[?\s]+$/, "")}? ${q}`.slice(0, 300);
}

/** the turn list of one project is kept in memory for the session (not in the data: answers are not records) */
export function pushTurn(list, turn, max = MAX_TURNS) { return [...list, turn].slice(-max); }

/** the text of a turn for the clipboard */
export function turnText(turn, lang = "sk") {
  const src = (turn.sources || []).map(s => `- ${s}`).join("\n");
  return `${turn.q}\n\n${turn.answer || ""}${src ? `\n\n${lang === "en" ? "Based on" : "Z čoho vychádza"}:\n${src}` : ""}`.trim();
}
