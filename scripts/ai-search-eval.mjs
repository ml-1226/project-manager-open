// Measures Ctrl+K "search by meaning" on a labelled set (tests/fixtures/ai-search-cases.json, synthetic items):
//   node scripts/ai-search-eval.mjs                       plain search vs rules (no model needed)
//   node scripts/ai-search-eval.mjs --url http://127.0.0.1:8080 [--key KEY]   + a running llama-server (same model + settings as the app)
// The plain search is what the modules do today (the whole typed text must be inside the title / snippet).
// Uses the SAME code as the app (src/core/smartsearch.js, src/modules/ai/smartsearch.js). Metrics per query: found@5 = share of the good
// items among the first 5 results; hit@3 = at least one good item among the first 3.
import { readFileSync } from "node:fs";
import { smartSearch } from "../src/core/smartsearch.js";
import { termsPrompt, parseTerms, rerankPrompt, parseRerank } from "../src/modules/ai/smartsearch.js";

const arg = k => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : null; };
const url = arg("url"), key = arg("key") || "";
const D = JSON.parse(readFileSync(new URL("../tests/fixtures/ai-search-cases.json", import.meta.url), "utf8"));
const queries = D.queries.filter(q => q.good.length);
const plain = async term => D.items.filter(r => `${r.title} ${r.snippet}`.toLowerCase().includes(term.toLowerCase()));

async function ask({ system, user, schema, maxTokens }) {
  const body = { model: "local", stream: false, cache_prompt: true, messages: [{ role: "system", content: system }, { role: "user", content: user }], max_tokens: maxTokens, temperature: 0.2, top_p: 0.8, top_k: 20,
    chat_template_kwargs: { enable_thinking: false }, response_format: process.argv.includes("--py") ? { type: "json_object", schema } : { type: "json_schema", json_schema: { name: "answer", strict: true, schema } } }; // --py = llama-cpp-python server
  const r = await fetch(url + "/v1/chat/completions", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + key }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(r.status + " " + (await r.text()).slice(0, 200));
  return (await r.json()).choices[0].message.content;
}
const ai = url ? {
  terms: async q => { const p = termsPrompt(q); return parseTerms(await ask({ ...p, maxTokens: 80 }), q); },
  rerank: async (q, items) => { const p = rerankPrompt(q, items); return parseRerank(await ask({ ...p, maxTokens: 40 }), items.length); },
} : null;

const modes = { "plain (today)": async q => plain(q), "rules ✨": async q => (await smartSearch({ q, search: plain, base: await plain(q) })).results };
if (ai) {
  modes["rules + AI ✨"] = async q => (await smartSearch({ q, search: plain, ai, base: await plain(q) })).results;
  modes["  only terms"] = async q => (await smartSearch({ q, search: plain, ai: { terms: ai.terms }, base: await plain(q) })).results;
  modes["  only rerank"] = async q => (await smartSearch({ q, search: plain, ai: { rerank: ai.rerank }, base: await plain(q) })).results;
}

console.log(`\n${queries.length} queries over ${D.items.length} synthetic items\n`);
for (const [name, run] of Object.entries(modes)) {
  let found = 0, hit = 0, noRes = 0, t0 = Date.now();
  const miss = [];
  for (const { q, good } of queries) {
    const res = (await run(q)).map(r => r.key);
    found += good.filter(g => res.slice(0, 5).includes(g)).length / good.length;
    const h = res.slice(0, 3).some(k => good.includes(k));
    hit += h ? 1 : 0;
    noRes += res.length ? 0 : 1;
    if (!h) miss.push(q);
  }
  console.log(`${name.padEnd(16)} found@5: ${(100 * found / queries.length).toFixed(0)} %   hit@3: ${hit}/${queries.length}   no result: ${noRes}   ${((Date.now() - t0) / queries.length / 1000).toFixed(2)} s/query${miss.length ? "\n                 no good item in top 3: " + miss.join(" | ") : ""}`);
}
