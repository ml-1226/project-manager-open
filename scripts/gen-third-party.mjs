// Generates THIRD-PARTY-NOTICES.md (licenses of everything shipped with the app).
// Usage (repo root, after `npm ci`): node scripts/gen-third-party.mjs
// Needs: node_modules (npm ci), `cargo metadata` (src-tauri, crates downloaded). No dependencies.
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const read = p => readFileSync(join(ROOT, p), "utf8");
const LICENSE_FILE = /^(licen[cs]e|copying|unlicense|notice)([-_.].*)?$/i;

// ---- collect packages: {kind, name, version, license, home, texts:[{file,text}]} ----
function texts(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter(e => e.isFile() && LICENSE_FILE.test(e.name) && !/\.(js|ts|json|rs|py)$/i.test(e.name))
    .map(e => ({ file: e.name, text: readFileSync(join(dir, e.name), "utf8").replace(/\r\n/g, "\n").trim() }))
    .filter(t => t.text.length > 20);
}
const pkgs = [];

// npm (production closure from the lockfile: everything not marked dev)
const lock = JSON.parse(read("package-lock.json")).packages;
for (const [key, v] of Object.entries(lock)) {
  if (!key || v.dev || v.devOptional) continue;
  if (v.os && !v.os.includes("win32") && !v.os.includes("linux")) continue; // macOS / Android-only optional packages
  const dir = join(ROOT, key);
  let pj = {};
  try { pj = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")); } catch {}
  const name = key.replace(/^.*node_modules\//, "");
  const lic = v.license || pj.license || (name === "khroma" ? "MIT" : "") || (pj.licenses && pj.licenses.map(l => l.type).join(" OR ")) || "UNKNOWN";
  const home = (typeof pj.repository === "string" ? pj.repository : pj.repository?.url || pj.homepage || "").replace(/^git\+/, "").replace(/\.git$/, "");
  const AUTH = { "@excalidraw/": "Excalidraw", "@radix-ui/": "WorkOS", "@napi-rs/": "LongYinan" };
  const au = (typeof pj.author === "string" ? pj.author : pj.author?.name) || Object.entries(AUTH).find(([k]) => name.startsWith(k))?.[1] || "";
  pkgs.push({ kind: "npm", name, version: v.version, license: lic, home, authors: au, texts: texts(dir) });
}

// cargo (all targets: Windows + Linux)
const TARGETS = ["x86_64-pc-windows-msvc", "x86_64-unknown-linux-gnu"];
const crates = new Map();
for (const target of TARGETS) {
  const meta = JSON.parse(execFileSync("cargo", ["metadata", "--format-version", "1", "--locked", "--filter-platform", target], { cwd: join(ROOT, "src-tauri"), maxBuffer: 1 << 28 }).toString());
  const byId = new Map(meta.packages.map(p => [p.id, p]));
  const nodes = new Map(meta.resolve.nodes.map(n => [n.id, n]));
  const seen = new Set(), stack = [meta.resolve.root];
  while (stack.length) {
    const id = stack.pop();
    if (seen.has(id)) continue;
    seen.add(id);
    for (const d of nodes.get(id).deps) if (d.dep_kinds.some(k => k.kind === null || k.kind === "build")) stack.push(d.pkg);
  }
  for (const id of seen) {
    const p = byId.get(id);
    if (p.name === "project-manager" || crates.has(id)) continue;
    crates.set(id, { kind: "cargo", name: p.name, version: p.version, license: p.license || "UNKNOWN", home: p.repository || p.homepage || "", authors: (p.authors || []).map(a => a.replace(/\s*<[^>]*>/, "")).join(", "), texts: texts(dirname(p.manifest_path)) });
  }
}
pkgs.push(...crates.values());

// ---- dedupe license texts ----
const norm = s => s.replace(/\s+/g, " ").trim();
const blocks = new Map(); // hash -> {text, users:Set}
const noText = [];
for (const p of pkgs) {
  if (!p.texts.length) { noText.push(p); continue; }
  for (const t of p.texts) {
    const h = createHash("sha256").update(norm(t.text)).digest("hex").slice(0, 16);
    if (!blocks.has(h)) blocks.set(h, { text: t.text, users: new Set() });
    blocks.get(h).users.add(`${p.name} ${p.version}`);
  }
}

const bySpdx = {};
for (const p of pkgs) (bySpdx[p.license] ??= []).push(p);
const unknown = pkgs.filter(p => p.license === "UNKNOWN");
const flagged = pkgs.filter(p => /\b(A?GPL|LGPL|SSPL|BUSL|CC-BY-NC)/i.test(p.license));

// ---- static parts ----
const ofl = read("thunderbird-addon/fonts/OFL-Inter.txt").replace(/\r\n/g, "\n").trim();
const fonts = [
  ["Inter", "SIL OFL 1.1", "© 2016 The Inter Project Authors – github.com/rsms/inter (UI font, also in the Thunderbird add-on)"],
  ["Assistant", "SIL OFL 1.1", "© 2020 The Assistant Project Authors – github.com/hafontia/Assistant (used by Excalidraw)"],
  ["Cascadia Code", "SIL OFL 1.1", "© 2020 Microsoft Corporation – github.com/microsoft/cascadia-code (used by Excalidraw)"],
  ["Comic Shanns", "MIT", "© 2018 Shannon Miwa and contributors – github.com/shannpersand/comic-shanns (used by Excalidraw)"],
  ["Excalifont", "SIL OFL 1.1 (as published by Excalidraw)", "© 2024 Excalidraw – github.com/excalidraw/excalidraw (used by Excalidraw)"],
  ["Lucide icons (font pm-icons.woff2)", "ISC (+ MIT for the Feather parts)", "© Lucide Contributors, © 2013-2023 Cole Bemis – lucide.dev. Line icons drawn in place of emoji in the Workbench layout; license text: LICENSES/ISC-Lucide.txt"],
  ["Liberation Sans 1.x", "GPL-2.0 with the Liberation font exception", "© 2007 Ascender Corporation (Red Hat) – github.com/liberationfonts. Only the font files are shipped; the exception lets documents that embed the fonts stay under any license."],
  ["Lilita One", "SIL OFL 1.1", "© 2011 Juan Montoreano – fonts.google.com/specimen/Lilita+One (used by Excalidraw)"],
  ["Nunito", "SIL OFL 1.1", "© 2014 The Nunito Project Authors – github.com/googlefonts/nunito (used by Excalidraw)"],
  ["Virgil", "SIL OFL 1.1", "© 2011 Excalidraw (Virgil) – github.com/excalidraw/virgil (used by Excalidraw)"],
  ["Xiaolai SC", "SIL OFL 1.1", "© 2020 LXGW – github.com/lxgw/LxgwWenKai (used by Excalidraw)"],
];
const python = [
  ["Python (CPython 3.12)", "PSF-2.0", "python.org – bundled interpreter in the full release zip"],
  ["PyMuPDF", "AGPL-3.0 (or Artifex commercial license)", "pymupdf.readthedocs.io – used by converter-engine/ (PDF reading, OCR layer). See the PyMuPDF section below."],
  ["pdf2docx", "MIT", "github.com/ArtifexSoftware/pdf2docx (depends on PyMuPDF)"],
  ["python-docx", "MIT", "github.com/python-openxml/python-docx"],
  ["openpyxl", "MIT", "foss.heptapod.net/openpyxl/openpyxl"],
  ["Pillow", "MIT-CMU (HPND)", "python-pillow.org"],
  ["NumPy", "BSD-3-Clause (+ 0BSD, MIT, Zlib, CC0-1.0 for bundled parts)", "numpy.org"],
  ["matplotlib", "PSF-based matplotlib license", "matplotlib.org"],
  ["opencv-python-headless", "Apache-2.0 (the wheel also bundles FFmpeg under LGPL-2.1+)", "github.com/opencv/opencv-python"],
  ["lxml", "BSD-3-Clause", "lxml.de"],
  ["fontTools, contourpy, kiwisolver, pyparsing, python-dateutil, packaging, cycler", "MIT / BSD / Apache-2.0 / PSF", "see each package on pypi.org"],
  ["pywin32 (Windows)", "PSF-2.0", "github.com/mhammond/pywin32"],
  ["winrt-* (Windows OCR bindings)", "MIT", "github.com/pywinrt/pywinrt"],
  ["PyInstaller (build only)", "GPL-2.0-or-later with the bootloader exception", "pyinstaller.org – not shipped, its output is not covered by the GPL"],
];

const out = [];
const P = s => out.push(s);
P(`# Third-party notices

Project Manager itself is licensed under the Apache License 2.0 (see \`LICENSE\`, \`NOTICE\`).
It ships with, or uses, the third-party components below. Each keeps its own license; the texts follow.
Generated by \`scripts/gen-third-party.mjs\` from \`package-lock.json\` and \`src-tauri/Cargo.lock\` – do not edit by hand.
The lists are the production dependency closure (a superset of what ends up in a given build).

## 1. Summary by license

| License | Packages |
|---|---|`);
for (const [l, a] of Object.entries(bySpdx).sort((x, y) => y[1].length - x[1].length)) P(`| ${l.replace(/\|/g, "/")} | ${a.length} |`);
P(`\nPackages with a dual license ("A OR B") are used under the permissive alternative (e.g. dompurify under Apache-2.0).
Copyleft found in the production closure: ${flagged.length ? flagged.map(p => `${p.name} ${p.version} (${p.license})`).join(", ") : "none"}.
MPL-2.0 crates (cssparser, selectors, …) are used unmodified; their source is available at the crates.io / repository addresses in section 3.
`);

P(`## 2. Bundled assets

### Fonts

| Font | License | Copyright / source |
|---|---|---|`);
for (const f of fonts) P(`| ${f[0]} | ${f[1]} | ${f[2]} |`);
P(`
The SIL Open Font License 1.1 text:

\`\`\`text
${ofl}
\`\`\`

### Stickers

- **OpenMoji** (\`public/stickers/openmoji/\`) – © OpenMoji contributors, https://openmoji.org, **CC BY-SA 4.0**
  (full text in \`public/stickers/openmoji/LICENSE-OpenMoji.txt\`). These graphics are *not* covered by Apache-2.0; if you
  redistribute them, keep the attribution and the same license. The Apache-2.0 code does not become CC BY-SA.
- **Cats and dogs** (\`public/stickers/cat\`, \`public/stickers/dog\`), the app icons and the Thunderbird add-on icons –
  created for Project Manager, licensed together with the project under Apache-2.0.

### Thunderbird add-on (\`thunderbird-addon/\`, packaged as \`project-manager.xpi\`)

- html2canvas 1.4.1 – MIT, © 2012 Niklas von Hertzen (bundles tslib, 0BSD, © Microsoft Corporation)
- jsPDF 2.5.2 – MIT, © 2010-2021 James Hall, 2015-2021 yWorks GmbH (the minified bundle keeps the headers of the small libraries it contains)
- Full texts: \`thunderbird-addon/lib/THIRD-PARTY-LICENSES.txt\`; Inter font: \`thunderbird-addon/fonts/OFL-Inter.txt\`

### Linux AppImage

The AppImage bundles system libraries of the build image (WebKitGTK, GTK, GLib, libsoup, … – mostly LGPL-2.1+/LGPL-3.0/BSD).
Their sources are those of the Ubuntu 22.04 packages (\`apt source <package>\`, https://packages.ubuntu.com); \`--appimage-extract\`
shows the exact files. The Windows build uses the WebView2 runtime of the system (Microsoft, not redistributed in this repository).

### Python (full release zip only – not in the repository or the small installer)

| Component | License | Source |
|---|---|---|`);
for (const f of python) P(`| ${f[0]} | ${f[1]} | ${f[2]} |`);
P(`
**PyMuPDF (AGPL-3.0).** The converter engine (\`converter-engine/\`) imports PyMuPDF. PyMuPDF is dual-licensed (GNU AGPL-3.0 or a
commercial license from Artifex). **\`converter-engine/ocr.py\` and \`pm_engine.py\` are therefore licensed AGPL-3.0-or-later** (\`LICENSES/AGPL-3.0-or-later.txt\`); see \`converter-engine/LICENSE-NOTE.md\`.

### Optional downloads (never shipped – fetched on a click in Settings → AI / Dictation, stored in the app's local data folder)

| Component | License | Source |
|---|---|---|
| llama.cpp (\`llama-server\`, Windows: Vulkan build with CPU backends; Linux: CPU build) | MIT (the Windows ZIP also carries LLVM OpenMP, see its LICENSE-LLVM-OpenMP) | © The ggml authors – github.com/ggml-org/llama.cpp (release assets, pinned by tag + SHA-256 in \`src-tauri/resources/ai-pins.json\`) |
| Qwen3-1.7B (weights, GGUF Q4_K_M) | Apache-2.0 | © Alibaba Cloud / Qwen team – huggingface.co/Qwen/Qwen3-1.7B; the GGUF quantisation is the \`unsloth/Qwen3-1.7B-GGUF\` repository (Apache-2.0), pinned by commit + SHA-256 |
| whisper.cpp (\`whisper-cli\`, Windows CPU build; offline dictation) | MIT | © The ggml authors – github.com/ggml-org/whisper.cpp (release asset, pinned by tag + SHA-256 in \`src-tauri/resources/speech-pins.json\`) |
| Whisper large-v3-turbo / small (weights, ggml quantised Q5_0 / Q5_1) | MIT | © OpenAI – github.com/openai/whisper; the ggml conversion is the \`ggerganov/whisper.cpp\` Hugging Face repository, pinned by commit + SHA-256 |

The files are downloaded directly from their publishers to the user's computer; this repository and the installers contain neither the runtime nor the model. The licence texts
of both are in the downloaded packages / model repository; the Apache-2.0 text is also in \`LICENSES/Apache-2.0.txt\`. Model answers are generated text, not statements of the licensors.

### Names and trademarks

Project Manager is an independent project, not affiliated with, endorsed or sponsored by any of the companies below.
Thunderbird and Mozilla are trademarks of the Mozilla Foundation; PowerFactory and DIgSILENT are trademarks of DIgSILENT GmbH;
Microsoft, Windows, Excel, Word, Outlook, OneDrive, SharePoint, Teams and WebView2 are trademarks of Microsoft Corporation;
IEC is a trademark of the International Electrotechnical Commission; GitHub is a trademark of GitHub, Inc.
Names are used only to say which products the app works with. No logos of these companies are included. Standards (IEC, VDE, grid codes)
are not bundled – the app only opens the user's own copies.

## 3. npm and cargo packages (${pkgs.length})
`);
for (const kind of ["npm", "cargo"]) {
  P(`### ${kind === "npm" ? "npm (UI)" : "Rust crates (backend)"}\n\n| Package | Version | License | Source |\n|---|---|---|---|`);
  for (const p of pkgs.filter(x => x.kind === kind).sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version)))
    P(`| ${p.name} | ${p.version} | ${p.license.replace(/\|/g, "/")} | ${p.home} |`);
  P("");
}
if (noText.length) {
  P(`### Packages that do not ship a license file\n\nTheir license is taken from the package metadata (SPDX id); the standard text of that license is in section 4a. Copyright holders as given by the authors in the metadata.\n\n| Package | Version | License | Authors |\n|---|---|---|---|`);
  for (const p of noText.sort((a, b) => a.name.localeCompare(b.name))) P(`| ${p.name} | ${p.version} | ${p.license.replace(/\|/g, "/")} | ${(p.authors || "see source").replace(/\|/g, "/")} |`);
  P("");
}
P(`## 4a. Standard license texts (for packages without their own file)

### MIT

\`\`\`text
Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR
ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
\`\`\`

### Apache-2.0

Full text: the \`LICENSE\` file of this project (identical).

### BSD-3-Clause

\`\`\`text
Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the
   documentation and/or other materials provided with the distribution.
3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this
   software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED
TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR
CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO,
PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF
LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
\`\`\`

### Zlib

\`\`\`text
This software is provided 'as-is', without any express or implied warranty. In no event will the authors be held liable for any damages
arising from the use of this software. Permission is granted to anyone to use this software for any purpose, including commercial
applications, and to alter it and redistribute it freely, subject to the following restrictions:
1. The origin of this software must not be misrepresented; you must not claim that you wrote the original software.
2. Altered source versions must be plainly marked as such, and must not be misrepresented as being the original software.
3. This notice may not be removed or altered from any source distribution.
\`\`\`

### MPL-2.0

Full text: https://www.mozilla.org/MPL/2.0/ . The MPL-2.0 crates are used unmodified; their source is available from crates.io / the repositories listed in section 3.

## 4. License texts\n\nEach text appears once; the packages that ship it are listed above it.\n`);
let i = 0;
for (const b of [...blocks.values()].sort((a, b) => b.users.size - a.users.size || a.text.localeCompare(b.text))) {
  const users = [...b.users].sort();
  P(`### Text ${++i}\n\nUsed by: ${users.slice(0, 40).join(", ")}${users.length > 40 ? `, … (+${users.length - 40})` : ""}\n\n\`\`\`text\n${b.text.replace(/```/g, "'''")}\n\`\`\`\n`);
}
writeFileSync(join(ROOT, "THIRD-PARTY-NOTICES.md"), out.join("\n"));
console.log(`packages: ${pkgs.length} (npm ${pkgs.filter(p => p.kind === "npm").length}, cargo ${pkgs.filter(p => p.kind === "cargo").length}); license texts: ${blocks.size}; no text: ${noText.length}; unknown license: ${unknown.map(p => p.name).join(",") || "none"}; copyleft: ${flagged.map(p => p.name + " " + p.license).join(", ") || "none"}`);
