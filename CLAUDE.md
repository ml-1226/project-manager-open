# CLAUDE.md – Project Manager

Context for Claude Code. Owner: Martin Lukacin (power-systems engineer). Talk to him in **Slovak**,
technically precise and direct, values in tables, no made-up facts – if you do not know, say so.

## What this is

Local Windows desktop app (Tauri 2: Rust backend + React/Vite UI) for grid-code compliance study projects
(PowerFactory work), plus the Thunderbird add-on `thunderbird-addon/` (packaged into
`src-tauri/resources/project-manager.xpi`). Everything runs locally – nothing goes to a server (the only network
use is the optional GitHub update check).

## Layout

| Path | What |
|---|---|
| `src/core/` | app shell, registry, shared blocks: `Boxes` (List/Grid, reorder, width, lock), `Menu`, `Presets`, `ColorField`, `Markdown`, `Links`, `dialog`, `expr.js` (safe formulas + Excel), `useRecord`, `usePref`, `i18n.js`; `sdk.js` + `extmods.js` = module SDK and loader |
| `plugins/<id>/` | **modules on the SDK** (plain JS, no JSX): `module.json` + `module.js` + `manual.md` – bundled into the exe; the same format loads at runtime from `<app>modules` and `<data>modules` – see `plugins/README.md` |
| `tests/` | `npm test` (node --test) – calculations; runs in the release workflow with `cargo test` |
| `src/modules/<id>/` | one folder per feature; `index.js` manifest (nav, collections, i18n, settings, sideFoot, manual …) – see `src/modules/README.md` |
| `src/modules/*/manual.md` | chapter of the in-app Documentation (Slovak) – update it with every feature change |
| `src/modules/ai/` | optional local AI (llama.cpp + small GGUF, Settings → AI): `services.aiReady/aiAsk/aiJson`; Rust `src-tauri/src/ai.rs`, pins `src-tauri/resources/ai-pins.json` (`scripts/ai-pin.mjs`), see `adr/0002`; AI-assisted sorting (scan inputs, compliance standards, Inbox): `ai/sort.js`, `core/suggest.js`, `library/stdnames.js`, `adr/0003` |
| `src/modules/scripts/` | script library + builder (no built-in scripts in the public edition; `scripts_lib.rs` `BUILTIN` is empty) |
| `src-tauri/src/` | Rust: `main.rs` (commands), `store.rs`, `bridge.rs` (Thunderbird, 127.0.0.1), `files.rs`, `converter.rs`, `scripts.rs`, `scripts_lib.rs`, `xlsx.rs` (generic Excel writer), `updater.rs` (GitHub Releases) |
| `converter-engine/` | Python engine of the Converter (runs in the bundled Python) |
| `src/mock.js` | browser mock of `window.pm` for UI tests without Tauri |
| `CHANGELOG.md` | one entry per version – keep it up to date |

## Rules

- **New features = SDK modules in `plugins/<id>/`** (module.json + module.js with `export default sdk => manifest`,
  htm `html``…`` instead of JSX, own `css`, `i18n`, `manual.md`). Least work: no core change, no Rust, testable in
  the browser preview. Needs another module's function? → that module exports it in `services`. Needs a hook the
  core does not have? → add a generic manifest key in `core/registry.js` (never feature code in the core).
- **Platform + modules**: the base program (`src/core/`) knows no features. Built-in features live in
  `src/modules/<id>/` with an `index.js` manifest – found automatically, nothing else changes. Every module can be
  switched off in Settings → Modules (except `core: true`); give it `pkg`, `title`, `desc` (+ `requires`). Reuse the
  core blocks, never copy them. Do not rewrite working code to add a feature. Folder / file dialogs and "save as"
  go through the Files module automatically – just call `pm.pickFolder`, `pm.pickFile`, `pick_files`, `xlsx_save` …
- Test natively without touching real data: `PM_DATA_DIR=<folder>` (own config + data in that folder).
- Prefer Rust for heavy work; UI strings in `i18n` (sk + en); docs in `manual.md`.
- Everything the user creates must be editable / renamable / deletable in the UI.
- Version lives in three places: `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`.
- Before delivering: `npx vite build`, `npm test`, `cargo build --release`, test the UI in the browser (`VITE_MOCK=1 npx vite build && npx vite preview`, mock data – a normal build contains no mock/sample data) in several window sizes, no console errors. Secrets (GitHub token) go to the Windows
  Credential Manager (`secrets.rs`), never into settings.json (OneDrive).

## Build

Windows (native): Node 20+, Rust stable (MSVC, Visual Studio Build Tools with C++), WebView2 (in Windows 11).

```
npm ci
npx vite build
cd src-tauri && cargo build --release      # → src-tauri/target/release/project-manager.exe
```

Cross-build from Linux: `cargo zigbuild --release --target x86_64-pc-windows-gnu`.

Runtime package (what the user runs): folder `Project Manager/` with `Project Manager.exe`,
`WebView2Loader.dll` (gnu build only), `python/` (bundled CPython 3.12 + libraries, ~340 MB, **not in git** – take it
from the release zip), `converter-engine/`, `scripts/README.md`, `README.txt`.

## Releases

GitHub repo `ml-1226/project-manager-open`. Every version: update `CHANGELOG.md`, bump the
version, commit, push to `main`. The workflow `.github/workflows/release.yml` runs on every push to `main`: if the
tag `v<version>` (version from `package.json`) does not exist yet, it checks that all three versions match, builds
the exe on `windows-latest` (MSVC, static CRT) and creates the Release `v<version>` with `Project Manager.exe` +
`.sha256` (GitHub shows them as `Project.Manager.exe…`) and the CHANGELOG section as notes; the app's updater
(sidebar footer button) installs it. No version bump = no release.
