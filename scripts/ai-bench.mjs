// Measures a GGUF model with the REAL prompts of the app (sentence -> blocks, script -> blocks, explain an error) on a llama-server.
//   node scripts/ai-bench.mjs --exe <llama-server> --model <file.gguf> [--gpu] [--threads 4] [--json out.json]
// --gpu: GPU flags of ai-pins.json (needs a GPU the runtime can see), default: the CPU flags. Prints a table; exit 0 always (it is a measurement, not a test).
// Needs: a llama-server (the pinned runtime from Settings -> AI, or any llama.cpp build), a model. Nothing is downloaded.
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, statSync } from "node:fs";
import { createServer } from "node:net";
import { dirname } from "node:path";
import { defsMap } from "../src/modules/scripts/blocks.js";
import { aiPrompt, programFromAnswer } from "../src/modules/scripts/ai-blocks.js";
import { explainErrorPrompt } from "../src/modules/ai/prompts.js";

const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; };
const exe = arg("--exe"), model = arg("--model");
if (!exe || !model) { console.error("usage: node scripts/ai-bench.mjs --exe <llama-server> --model <file.gguf> [--gpu] [--threads 4] [--json out.json]"); process.exit(2); }
const gpu = process.argv.includes("--gpu");
const threads = arg("--threads", "4");
const pins = JSON.parse(readFileSync(new URL("../src-tauri/resources/ai-pins.json", import.meta.url), "utf8")).settings;
const key = "bench";
const port = await new Promise(r => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => r(p)); }); });
const args = ["-m", model, "--host", "127.0.0.1", "--port", String(port), "--api-key", key, "-t", threads, ...pins.args, ...(gpu ? ["-ngl", "all", ...pins.args_gpu] : pins.args_cpu)];
const t0 = Date.now();
const srv = spawn(exe, args, { cwd: dirname(exe), stdio: ["ignore", "ignore", "ignore"], env: { ...process.env, LD_LIBRARY_PATH: dirname(exe) } });
process.on("exit", () => srv.kill());
const H = { Authorization: "Bearer " + key, "Content-Type": "application/json" };
for (let i = 0; ; i++) {
  try { if ((await fetch(`http://127.0.0.1:${port}/health`, { headers: H })).ok) break; } catch { /* not yet */ }
  if (i > 600) { console.error("server did not start"); process.exit(1); }
  await new Promise(r => setTimeout(r, 400));
}
const loadSec = (Date.now() - t0) / 1000;
const rss = () => { try { return Number((readFileSync(`/proc/${srv.pid}/status`, "utf8").match(/VmRSS:\s+(\d+)/) || [])[1]) / 1048576; } catch { return NaN; } };

async function ask({ system, user, schema }, maxTokens) {
  const body = {
    model: "local", stream: false, cache_prompt: true, messages: [{ role: "system", content: system }, { role: "user", content: user }],
    max_tokens: maxTokens, temperature: 0.2, top_p: 0.8, top_k: 20, chat_template_kwargs: { enable_thinking: false },
  };
  if (schema) body.response_format = { type: "json_schema", json_schema: { name: "answer", strict: true, schema } };
  const t = Date.now();
  const r = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, { method: "POST", headers: H, body: JSON.stringify(body) });
  const j = await r.json();
  return { text: (j.choices?.[0]?.message?.content || "").replace(/<think>[\s\S]*?<\/think>/g, "").trim(), sec: (Date.now() - t) / 1000, tokens: j.usage?.completion_tokens || 0, prompt: j.usage?.prompt_tokens || 0, tps: j.timings?.predicted_per_second || 0, ptps: j.timings?.prompt_per_second || 0 };
}

const defs = defsMap();
const SENT = [
  ["sk merge", "spoj všetky csv z priečinka do jedného súboru", "sk", ["find", "each", "readcsv", "writecsv"]],
  ["sk sort", "načítaj excel, zoraď podľa stĺpca U zostupne a ulož ako csv", "sk", ["readxlsx", "sort", "writecsv"]],
  ["sk filter", "načítaj csv, nechaj len riadky kde U je väčšie ako 1.1 a ulož výsledok", "sk", ["readcsv", "filter", "writecsv"]],
  ["en max", "read a csv, take column P and print the maximum", "en", ["readcsv", "column", "stat"]],
  ["sk chart", "načítaj csv a nakresli graf stĺpca P", "sk", ["readcsv", "chart"]],
];
const SCRIPTS = [
  ["py merge", `import csv, glob, os\nfolder = input("Folder: ")\nrows = []\nfor path in glob.glob(os.path.join(folder, "*.csv")):\n    with open(path, newline="") as f:\n        rows.extend(csv.reader(f))\nwith open("merged.csv", "w", newline="") as out:\n    csv.writer(out).writerows(rows)\nprint("rows:", len(rows))\n`, ["find", "each", "readcsv", "writecsv"]],
  ["py excel", `import openpyxl, csv\nwb = openpyxl.load_workbook("grid.xlsx")\nws = wb.active\nrows = [r for r in ws.iter_rows(values_only=True) if r[2] and r[2] > 1.1]\nrows.sort(key=lambda r: r[2], reverse=True)\nwith open("out.csv", "w", newline="") as f:\n    csv.writer(f).writerows(rows)\n`, ["readxlsx", "filter", "sort", "writecsv"]],
];
const ERRS = [
  ["KeyError", "KeyError: 'U'", `import csv\nwith open("a.csv") as f:\n    r = list(csv.DictReader(f))\nprint(max(float(x["U"]) for x in r))\n`, 4],
  ["FileNotFound", "FileNotFoundError: [Errno 2] No such file or directory: 'C:\\\\data\\\\in.csv'", `import pandas as pd\ndf = pd.read_csv("C:\\\\data\\\\in.csv")\nprint(df.head())\n`, 2],
];
const rows = [];
const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
for (const [id, text, lang, want] of SENT) {
  const r = await ask(aiPrompt(defs, text, lang), 700);
  const res = programFromAnswer(r.text, defs, text, lang);
  const types = res ? JSON.stringify(res.program).match(/"type":"(\w+)"/g)?.map(x => x.slice(8, -1)) || [] : [];
  rows.push({ id, kind: "sentence", valid: !!res, hit: pct(want.filter(w => types.includes(w)).length, want.length), steps: types.length, ...r });
}
for (const [id, code, want] of SCRIPTS) {
  const r = await ask(aiPrompt(defs, code, "sk", { script: true }), 700);
  const res = programFromAnswer(r.text, defs, code, "sk");
  const types = res ? JSON.stringify(res.program).match(/"type":"(\w+)"/g)?.map(x => x.slice(8, -1)) || [] : [];
  rows.push({ id, kind: "script", valid: !!res, hit: pct(want.filter(w => types.includes(w)).length, want.length), steps: types.length, ...r });
}
for (const [id, err, code, line] of ERRS) {
  const r = await ask(explainErrorPrompt({ code, log: [{ line: `Traceback (most recent call last):` }, { line: `  File "x.py", line ${line}, in <module>` }, { line: err }], lang: "sk" }), 300);
  const sk = /[áäčďéíĺľňóôŕšťúýž]/i.test(r.text) || /\b(súbor|chyba|stĺpec|skript|cesta)\b/i.test(r.text);
  rows.push({ id, kind: "explain", valid: sk && r.text.length > 20, hit: null, steps: null, ...r, preview: r.text.slice(0, 260) });
}
const mem = rss();
srv.kill();
const ok = rows.filter(r => r.kind !== "explain");
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
const out = {
  model: model.split(/[\\/]/).pop(), sizeMB: Math.round(statSync(model).size / 1048576), device: gpu ? "gpu" : "cpu", threads: Number(threads), loadSec, rssMB: Math.round(mem * 1024),
  validJson: `${ok.filter(r => r.valid).length}/${ok.length}`, blockHit: pct(sum(ok, r => r.hit), ok.length * 100) + " %", explainOk: `${rows.filter(r => r.kind === "explain" && r.valid).length}/${ERRS.length}`,
  avgTps: +(sum(rows, r => r.tps) / rows.length).toFixed(1), avgPromptTps: +(sum(rows, r => r.ptps) / rows.length).toFixed(0), avgSec: +(sum(rows, r => r.sec) / rows.length).toFixed(1), rows,
};
console.log(`\n${out.model} (${out.sizeMB} MB) on ${out.device}, ${out.threads} threads: load ${loadSec.toFixed(1)} s, RSS ${out.rssMB} MB`);
console.log("| case | valid | blocks hit | steps | s | tok/s | gen tok | prompt tok |\n|---|---|---|---|---|---|---|---|");
for (const r of rows) console.log(`| ${r.id} | ${r.valid ? "✓" : "✗"} | ${r.hit ?? "–"}${r.hit == null ? "" : " %"} | ${r.steps ?? "–"} | ${r.sec.toFixed(1)} | ${r.tps.toFixed(1)} | ${r.tokens} | ${r.prompt} |`);
console.log(`valid JSON ${out.validJson}, block hit ${out.blockHit}, explain in Slovak ${out.explainOk}, avg ${out.avgTps} tok/s, prompt ${out.avgPromptTps} tok/s, ${out.avgSec} s per answer`);
for (const r of rows.filter(x => x.kind === "explain")) console.log(`\n[${r.id}] ${r.preview}`);
if (arg("--json")) writeFileSync(arg("--json"), JSON.stringify(out, null, 2));
process.exit(0);
