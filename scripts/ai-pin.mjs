// Fills / checks src-tauri/resources/ai-pins.json (the pinned downloads of the optional local AI).
//   node scripts/ai-pin.mjs            latest llama.cpp release + the model revision in the file → writes the pins
//   node scripts/ai-pin.mjs --check    only compares the file with the servers (exit 1 on a difference)
//   node scripts/ai-pin.mjs --tag b1234  a specific llama.cpp release
// Needs internet (api.github.com, huggingface.co). Hashes come from the servers' own metadata (GitHub asset digest, Hugging Face
// X-Linked-ETag = SHA-256 of the LFS file); nothing is downloaded. The app re-verifies the SHA-256 of every download itself.
import { readFileSync, writeFileSync } from "node:fs";

const FILE = new URL("../src-tauri/resources/ai-pins.json", import.meta.url);
const args = process.argv.slice(2);
const check = args.includes("--check");
const tagArg = args.includes("--tag") ? args[args.indexOf("--tag") + 1] : "";
const pins = JSON.parse(readFileSync(FILE, "utf8"));
const H = { "User-Agent": "project-manager-ai-pin", Accept: "application/vnd.github+json" };
const j = async url => { const r = await fetch(url, { headers: H }); if (!r.ok) throw new Error(`${url} → ${r.status}`); return r.json(); };

// ---- runtime: the CPU build of llama.cpp (no GPU libraries) for Windows and Linux
const rel = await j(`https://api.github.com/repos/ggml-org/llama.cpp/releases/${tagArg ? "tags/" + tagArg : "latest"}`);
const tag = check ? pins.runtime.tag || rel.tag_name : rel.tag_name;
const rel2 = tag === rel.tag_name ? rel : await j(`https://api.github.com/repos/ggml-org/llama.cpp/releases/tags/${tag}`);
const WANT = { win: /^llama-b\d+-bin-win-cpu-x64\.zip$/, linux: /^llama-b\d+-bin-ubuntu-x64\.(tar\.gz|zip)$/ };
const next = structuredClone(pins);
next.runtime.tag = tag;
for (const [os, re] of Object.entries(WANT)) {
  const a = rel2.assets.find(x => re.test(x.name));
  if (!a) throw new Error(`no ${os} asset in ${tag}: ${rel2.assets.map(x => x.name).join(", ")}`);
  const sha = String(a.digest || "").replace(/^sha256:/, "");
  if (!/^[0-9a-f]{64}$/.test(sha)) throw new Error(`${a.name}: GitHub gives no sha256 digest`);
  next.runtime[os] = { ...pins.runtime[os], url: a.browser_download_url, sha256: sha, size: a.size };
}

// ---- model: the pinned revision, hash + size of the LFS file
const m = pins.model;
const rev = check ? m.revision : (await j(`https://huggingface.co/api/models/${m.repo}`)).sha;
const url = `https://huggingface.co/${m.repo}/resolve/${rev}/${m.file}`;
const head = await fetch(url, { method: "HEAD", redirect: "manual", headers: { "User-Agent": H["User-Agent"] } });
const sha = (head.headers.get("x-linked-etag") || "").replace(/"/g, "");
const size = Number(head.headers.get("x-linked-size") || 0);
if (!/^[0-9a-f]{64}$/.test(sha) || !size) throw new Error(`${url}: no X-Linked-ETag / size (status ${head.status})`);
next.model = { ...m, revision: rev, url, sha256: sha, size };

if (check) {
  const a = JSON.stringify(pins), b = JSON.stringify(next);
  if (a !== b) { console.error("ai-pins.json differs from the servers:\n" + JSON.stringify(next, null, 2)); process.exit(1); }
  console.log("ai-pins.json OK", tag, rev.slice(0, 8));
} else {
  writeFileSync(FILE, JSON.stringify(next, null, 2) + "\n");
  console.log("ai-pins.json written:", tag, rev.slice(0, 8));
}
