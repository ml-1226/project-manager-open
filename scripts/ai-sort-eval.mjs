// Measures how good the AI-assisted sorting really is on a labelled set (tests/fixtures/ai-sort-cases.json):
//   node scripts/ai-sort-eval.mjs                       rules only (no model needed) – the baseline
//   node scripts/ai-sort-eval.mjs --url http://127.0.0.1:8080 [--key KEY]   + a running llama-server (same model + settings as the app:
//        llama-server -m Qwen3-1.7B-Q4_K_M.gguf -c 3072 -np 1 --jinja --cache-ram 0 --port 8080)
// Uses the SAME prompts / schema / validation / confidence rules as the app (src/modules/ai/sort.js, src/core/suggest.js).
// Prints accuracy of rules, model and combined, and – the number that matters – the precision per confidence level.
import { readFileSync } from "node:fs";
import { rankByWords, combine, fitOptions } from "../src/core/suggest.js";
import { standardOf } from "../src/modules/library/stdnames.js";
import { sortPrompt, parseSort } from "../src/modules/ai/sort.js";

const arg = k => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : null; };
const url = arg("url"), key = arg("key") || "", lang = arg("lang") || "en";
const D = JSON.parse(readFileSync(new URL("../tests/fixtures/ai-sort-cases.json", import.meta.url), "utf8"));

async function ask({ system, user, schema, maxTokens }) {
  const body = { model: "local", stream: false, cache_prompt: true, messages: [{ role: "system", content: system }, { role: "user", content: user }], max_tokens: maxTokens, temperature: 0.2, top_p: 0.8, top_k: 20,
    chat_template_kwargs: { enable_thinking: false }, response_format: { type: "json_schema", json_schema: { name: "answer", strict: true, schema } } };
  const r = await fetch(url + "/v1/chat/completions", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + key }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(r.status + " " + (await r.text()).slice(0, 200));
  return (await r.json()).choices[0].message.content;
}

const rows = [];
const t0 = Date.now();
// ---- input files ----
const inputs = D.inputs;
for (const f of D.files) {
  const cands = inputs.map(i => ({ id: i.id, text: `${i.name} ${i.category}` }));
  const top = rankByWords(f.name.replace(/\.[^.]+$/, ""), cands)[0];
  const rule = top && top.score >= 1 ? { id: top.id, score: top.score } : null;
  let ai = null;
  if (url) {
    const ranked = rankByWords(f.name, cands).map(r => r.id);
    const { options } = fitOptions(inputs.map(i => ({ id: i.id, label: i.name, hint: i.category })), ranked, 30);
    const fields = [{ key: "input", title: "expected inputs", options }];
    const spec = { task: "Decide which expected project input (a document the project is waiting for) the file is. Use the file name, its folder and the start of its text.", fields, lang, item: { kind: "file", fields: { name: f.name, text: f.text || "" } } };
    const p = sortPrompt(spec);
    const r = parseSort(await ask({ ...p, maxTokens: 60 }), fields);
    ai = r && r.values.input !== null ? { id: r.values.input, certainty: r.certainty } : null;
  }
  const c = combine(rule, ai);
  rows.push({ kind: "file", name: f.name, expected: f.expected, rule: rule?.id || "", ai: ai ? ai.id : url ? "?" : "-", got: c?.id || "", conf: c?.conf || "none", src: c?.src || "" });
}
// ---- requirements → library standard (designation rules first, the model for the rest) ----
const lib = D.standards.map(s => ({ id: s.id, code: s.code }));
for (const q of D.requirements) {
  const rr = standardOf(q.text, lib);
  const rule = rr ? { id: rr.id, score: 2 } : null;
  let ai = null;
  if (url && !rule) {
    const fields = [{ key: "standard", title: "standards of the project library", options: D.standards.map(s => ({ id: s.id, label: s.code, hint: s.title })) }];
    const p = sortPrompt({ task: "Decide which standard / grid code from the list a compliance requirement of a grid-connection study comes from. Judge only by the designation or topic written in the requirement; if the requirement does not point to one of the listed standards, answer 0.", fields, lang, item: { kind: "requirement", fields: { requirement: q.text } } });
    const r = parseSort(await ask({ ...p, maxTokens: 60 }), fields);
    ai = r && r.values.standard !== null ? { id: r.values.standard, certainty: r.certainty } : null;
  }
  const c = combine(rule, ai);
  rows.push({ kind: "std", name: q.text, expected: q.expected, rule: rule?.id || "", ai: ai ? ai.id : url && !rule ? "?" : "-", got: c?.id || "", conf: c?.conf || "none", src: c?.src || "" });
}

// ---- report ----
const pct = (a, b) => (b ? (100 * a / b).toFixed(0) + " %" : "–") + ` (${a}/${b})`;
for (const kind of ["file", "std"]) {
  const R = rows.filter(r => r.kind === kind);
  console.log(`\n=== ${kind === "file" ? "input files → input" : "requirements → library standard"}  (${R.length} cases, ${url ? "rules + model" : "rules only"}) ===`);
  const right = r => r.got === r.expected;
  const sug = R.filter(r => r.got);
  console.log("suggestions made:        ", pct(sug.length, R.length));
  console.log("correct among suggested: ", pct(sug.filter(right).length, sug.length));
  console.log("overall correct (silence = right when nothing fits):", pct(R.filter(right).length, R.length));
  console.log("precision by confidence:");
  for (const c of ["high", "medium", "low"]) { const s = R.filter(r => r.conf === c); console.log(`   ${c.padEnd(6)}`, pct(s.filter(right).length, s.length)); }
  const wrongHigh = R.filter(r => r.conf === "high" && !right(r));
  if (wrongHigh.length) console.log("WRONG with high confidence:", wrongHigh.map(r => `${r.name} → ${r.got} (expected ${r.expected || "none"})`).join("; "));
  if (process.argv.includes("--verbose")) for (const r of R) console.log(`${right(r) ? "ok " : "BAD"} ${r.conf.padEnd(6)} ${r.src.padEnd(5)} rule=${r.rule || "-"} ai=${r.ai} got=${r.got || "-"} exp=${r.expected || "-"}  ${r.name}`);
}
if (url) console.log(`\n${((Date.now() - t0) / 1000).toFixed(0)} s for ${rows.length} requests`);
