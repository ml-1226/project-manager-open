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

// ---- runtime: the Windows Vulkan build (GPU + the CPU backends in one ZIP; no Vulkan device = it runs on the CPU) and the Linux CPU build
const NAMES = { win: tag => `llama-${tag}-bin-win-vulkan-x64.zip`, linux: tag => `llama-${tag}-bin-ubuntu-x64.tar.gz` };
const next = structuredClone(pins);
async function runtimeFromApi() {
  const rel = await j(`https://api.github.com/repos/ggml-org/llama.cpp/releases/${tagArg ? "tags/" + tagArg : check && pins.runtime.tag ? "tags/" + pins.runtime.tag : "latest"}`);
  const out = { tag: rel.tag_name };
  for (const os of Object.keys(NAMES)) {
    const a = rel.assets.find(x => x.name === NAMES[os](rel.tag_name));
    if (!a) throw new Error(`no ${os} asset ${NAMES[os](rel.tag_name)} in ${rel.tag_name}`);
    const sha = String(a.digest || "").replace(/^sha256:/, "");
    if (!/^[0-9a-f]{64}$/.test(sha)) throw new Error(`${a.name}: GitHub gives no sha256 digest`);
    out[os] = { url: a.browser_download_url, sha256: sha, size: a.size };
  }
  return out;
}
// no API (a restricted network): newest tag that already has both assets (git tags + HEAD), hash from the download itself
async function runtimeFromDownload() {
  const { execFileSync } = await import("node:child_process");
  const { createHash } = await import("node:crypto");
  const tags = execFileSync("git", ["ls-remote", "--tags", "--refs", "https://github.com/ggml-org/llama.cpp"], { encoding: "utf8" })
    .split("\n").map(l => l.split("refs/tags/")[1]).filter(t => /^b\d+$/.test(t || "")).sort((x, y) => Number(y.slice(1)) - Number(x.slice(1)));
  const want = tagArg ? [tagArg] : check && pins.runtime.tag ? [pins.runtime.tag] : tags.slice(0, 40);
  const url = (tag, os) => `https://github.com/ggml-org/llama.cpp/releases/download/${tag}/${NAMES[os](tag)}`;
  for (const tag of want) {
    const ok = await Promise.all(Object.keys(NAMES).map(async os => (await fetch(url(tag, os), { method: "HEAD", redirect: "manual", headers: H })).status === 302));
    if (!ok.every(Boolean)) continue;
    const out = { tag };
    for (const os of Object.keys(NAMES)) {
      const r = await fetch(url(tag, os), { headers: H });
      if (!r.ok) throw new Error(`${url(tag, os)} → ${r.status}`);
      const h = createHash("sha256"); let size = 0;
      for await (const c of r.body) { h.update(c); size += c.length; }
      out[os] = { url: url(tag, os), sha256: h.digest("hex"), size };
    }
    return out;
  }
  throw new Error("no llama.cpp release with both assets found");
}
let rt;
try { rt = await runtimeFromApi(); } catch (e) { console.error("GitHub API not usable (" + e.message.slice(0, 80) + ") – hashing the downloads instead"); rt = await runtimeFromDownload(); }
next.runtime.tag = rt.tag;
for (const os of Object.keys(NAMES)) next.runtime[os] = { ...pins.runtime[os], ...rt[os] };

// ---- models: the pinned revision, hash + size of the LFS file (default model + the optional "quality" one)
let rev0 = "";
for (const key of ["model", "model_quality"]) {
  const m = pins[key];
  if (!m) continue;
  const rev = check ? m.revision : (await j(`https://huggingface.co/api/models/${m.repo}`)).sha;
  const url = `https://huggingface.co/${m.repo}/resolve/${rev}/${m.file}`;
  const head = await fetch(url, { method: "HEAD", redirect: "manual", headers: { "User-Agent": H["User-Agent"] } });
  const sha = (head.headers.get("x-linked-etag") || "").replace(/"/g, "");
  const size = Number(head.headers.get("x-linked-size") || 0);
  if (!/^[0-9a-f]{64}$/.test(sha) || !size) throw new Error(`${url}: no X-Linked-ETag / size (status ${head.status})`);
  next[key] = { ...m, revision: rev, url, sha256: sha, size };
  rev0 ||= rev;
}
const rev = rev0;

if (check) {
  const a = JSON.stringify(pins), b = JSON.stringify(next);
  if (a !== b) { console.error("ai-pins.json differs from the servers:\n" + JSON.stringify(next, null, 2)); process.exit(1); }
  console.log("ai-pins.json OK", rt.tag, rev.slice(0, 8));
} else {
  writeFileSync(FILE, JSON.stringify(next, null, 2) + "\n");
  console.log("ai-pins.json written:", rt.tag, rev.slice(0, 8));
}
