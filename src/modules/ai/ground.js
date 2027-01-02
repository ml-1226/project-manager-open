// Keeping a small model honest: an explanation may only repeat numbers that stand in the text it was given.
// A sentence with a number (or a unit value like "0,15 pu") that is not in the source is dropped – the rest is kept. Pure (tested in tests/explain.test.js).

const NUM = /\d+(?:[.,]\d+)?/g;
const canon = s => String(s).replace(",", ".").replace(/^0+(?=\d)/, "");

/** numbers of a text as canonical strings ("0,15" → "0.15") */
export const numbersOf = text => new Set((String(text ?? "").match(NUM) || []).map(canon));

/** the model's own wrappers: <think>…</think>, code fences, leading "Answer:", **bold** marks */
export function cleanAnswer(text) {
  return String(text ?? "")
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/^```[a-z]*\n?|```$/gim, "")
    .replace(/\*\*/g, "")
    .replace(/^\s*(odpoveď|odpoved|answer)\s*:\s*/i, "")
    .trim();
}

const flat = s => String(s ?? "").toLowerCase().replace(/\s+/g, " ").trim();
/** a 1.7B model sometimes hands the facts back instead of explaining them (measured: 5 of 7 answers when the prompt ended with the closing </data> tag):
 *  the answer has <data> tags, or at least half of its lines (12+ characters) are lines of the source → true. A real explanation never contains them. */
export function isEcho(text, source) {
  const t = String(text ?? "");
  if (/<\/?data\b/i.test(t)) return true;
  const lines = t.split("\n").map(l => flat(l.replace(/^\s*(?:[-•*]|\d+[.)])\s+/, ""))).filter(l => l.length >= 12);
  if (lines.length < 2) return false;
  const src = flat(source);
  return lines.filter(l => src.includes(l)).length / lines.length >= 0.5;
}

/** drops the sentences that contain a number which is not in `source` (+ `also`) → { text, dropped } */
export function dropUnsupported(text, source, also = "") {
  if (isEcho(text, source)) return { text: "", dropped: [] };
  const ok = numbersOf(String(source ?? "") + " " + String(also ?? ""));
  const parts = cleanAnswer(text).split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(Boolean);
  const keep = [], dropped = [];
  for (const s of parts) {
    const body = s.replace(/^(?:\d{1,2}[.)]|[-•*])\s+/, "");   // list markers are not values
    const bad = [...numbersOf(body)].some(n => !ok.has(n));
    (bad ? dropped : keep).push(body);
  }
  return { text: keep.join(" "), dropped };
}
