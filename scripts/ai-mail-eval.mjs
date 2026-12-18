// Measures how good "task from e-mail" really is on a labelled set (tests/fixtures/ai-mail-cases.json, synthetic mails):
//   node scripts/ai-mail-eval.mjs                       rules only (no model needed) – the baseline
//   node scripts/ai-mail-eval.mjs --url http://127.0.0.1:8080 [--key KEY]   + a running llama-server (same model + settings as the app:
//        llama-server -m Qwen3-1.7B-Q4_K_M.gguf -c 3072 -np 1 --jinja --cache-ram 0 --port 8080)
// Uses the SAME prompt / schema / validation / combination as the app (src/modules/mail/mailtask.js).
// Prints per field: right / wrong / "nothing proposed", for the rules, the model alone and what the dialog would start with.
import { readFileSync } from "node:fs";
import { normalizeMail, ruleMailTask, mailTaskPrompt, parseMailTask, combineMailTask } from "../src/modules/mail/mailtask.js";

const arg = k => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : null; };
const url = arg("url"), key = arg("key") || "";
const D = JSON.parse(readFileSync(new URL("../tests/fixtures/ai-mail-cases.json", import.meta.url), "utf8"));
const projects = D.projects.map((name, i) => ({ id: "p" + (i + 1), name, status: "active" }));
const nameOf = id => projects.find(p => p.id === id)?.name || "";

async function ask({ system, user, schema, maxTokens }) {
  const body = { model: "local", stream: false, cache_prompt: true, messages: [{ role: "system", content: system }, { role: "user", content: user }], max_tokens: maxTokens, temperature: 0.2, top_p: 0.8, top_k: 20,
    chat_template_kwargs: { enable_thinking: false }, response_format: process.argv.includes("--py") ? { type: "json_object", schema } : { type: "json_schema", json_schema: { name: "answer", strict: true, schema } } }; // --py = llama-cpp-python server
  const r = await fetch(url + "/v1/chat/completions", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + key }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(r.status + " " + (await r.text()).slice(0, 200));
  return (await r.json()).choices[0].message.content;
}

const rows = [];
let ms = 0;
for (const c of D.mails) {
  const mail = normalizeMail({ req: "x", hmid: "h", ...c });
  const rule = ruleMailTask(mail, projects);
  let ai = null, err = "";
  if (url) {
    const p = mailTaskPrompt(mail, projects);
    const t0 = Date.now();
    try { ai = parseMailTask(await ask({ system: p.system, user: p.user, schema: p.schema, maxTokens: 220 }), p.fields); } catch (e) { err = String(e.message || e); }
    ms += Date.now() - t0;
  }
  const comb = combineMailTask(rule, ai);
  rows.push({ subject: c.subject, exp: c.expected, rule: { p: nameOf(rule.projectId), d: rule.due }, ai: ai ? { p: ai.projectId === null ? "?" : nameOf(ai.projectId), d: ai.due === null ? "?" : ai.due } : null, comb: { p: nameOf(comb.projectId), d: comb.due }, title: comb.title, err });
}

const pct = (a, b) => `${b ? Math.round(100 * a / b) : 0} % (${a}/${b})`;
function report(label, get) {
  for (const f of ["p", "d"]) {
    const R = rows.map(r => ({ got: get(r)?.[f], exp: r.exp[f === "p" ? "project" : "due"] })).filter(x => x.got !== undefined);
    const sug = R.filter(x => x.got && x.got !== "?");
    const ok = R.filter(x => (x.got === "?" ? "" : x.got) === x.exp);
    console.log(`${label.padEnd(26)} ${f === "p" ? "project" : "due   "}  right: ${pct(ok.length, R.length).padEnd(14)} proposed: ${pct(sug.length, R.length).padEnd(14)} correct when proposed: ${pct(sug.filter(x => x.got === x.exp).length, sug.length)}`);
  }
}
console.log(`\n${rows.length} synthetic e-mails, ${url ? "rules + model" : "rules only"} ("right" counts an empty proposal as right when nothing fits)\n`);
report("rules", r => r.rule);
if (url) { report("model alone", r => r.ai); report("dialog (rules + model)", r => r.comb); console.log(`\nmodel time: ${(ms / rows.length / 1000).toFixed(1)} s per e-mail`); }
const bad = rows.filter(r => r.comb.p !== r.exp.project || r.comb.d !== r.exp.due);
if (bad.length) { console.log("\nwrong in the dialog:"); for (const r of bad) console.log(` - ${r.subject}: project ${r.comb.p || "–"} (want ${r.exp.project || "–"}), due ${r.comb.d || "–"} (want ${r.exp.due || "–"})${r.err ? "  ERR " + r.err : ""}`); }
