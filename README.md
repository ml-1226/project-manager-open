# Project Manager

Local desktop app (Tauri 2 / Rust + React) for power-system study projects, with a Thunderbird add-on.
Everything runs on the computer – no server. Vibecoded by Martin Lukacin.

| Folder | What |
|---|---|
| `src/` | UI (React), one folder per module in `src/modules/` |
| `src-tauri/` | Rust backend (storage, Thunderbird bridge, scripts, converter, Excel writer, updater) |
| `converter-engine/` | Python engine of the Converter |
| `thunderbird-addon/` | source of the Thunderbird add-on (packaged as `src-tauri/resources/project-manager.xpi`) |
| `CHANGELOG.md` | changes per version |

Build (Windows target from Linux): `npm ci && npx vite build && cd src-tauri && cargo zigbuild --release --target x86_64-pc-windows-gnu`.
Linux AppImage (Ubuntu/Debian: `libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libdbus-1-dev libxdo-dev file patchelf`):
`npm ci && npx vite build && npx @tauri-apps/cli@2 build --bundles appimage --config '{"bundle":{"targets":["appimage"]}}'`
→ `src-tauri/target/release/bundle/appimage/`. On Linux the Scripts / Converter use the system `python3`.
The bundled Python (`python/` next to the exe) is not in the repository – it is in the full release zip.

Releases: each tag `vX.Y.Z` has the installer, `Project Manager.exe` and `Project-Manager-x86_64.AppImage` (+ `.sha256`); the app offers it in the sidebar.

## License

Licensed under the [Apache License 2.0](LICENSE) – copyright 2026 Martin Lukacin. See [NOTICE](NOTICE).
Exception: `converter-engine/ocr.py` and `pm_engine.py` import PyMuPDF and are **AGPL-3.0-or-later** ([note](converter-engine/LICENSE-NOTE.md)).
Licenses of all bundled third-party components (libraries, fonts, stickers): [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md), also in the app (Settings → Modules and scripts → Licenses).
Regenerate after changing dependencies: `npm ci && node scripts/gen-third-party.mjs`. The installer ships `LICENSE`, `NOTICE` and the notices in `licenses/`.

Third-party: pdf.js (Mozilla, Apache-2.0, license headers kept in the bundled files), TipTap (MIT), Excalidraw (MIT),
CodeMirror (MIT), OpenMoji stickers (CC BY-SA 4.0). Standards (IEC …) are never bundled – the app only opens them
from the user's own folders.

## Installer, updates and code signing

Every Release has `Project.Manager_<version>_x64-setup.exe` (NSIS, per user, no admin, `%LOCALAPPDATA%\Project Manager`) and the
portable `Project Manager.exe`, each with a `.sha256`. The app updates itself from the Release: it downloads the installer,
checks the SHA-256, closes, runs it silently (`/S /R`) and the new version starts. User data lives outside the install folder.

**Signing** (so Windows SmartScreen does not warn) is done by `scripts/sign.ps1` during the Release build, for the exe inside
the installer and for the installer. It is switched on by repository secrets (Settings → Secrets and variables → Actions):

| Service | Secrets |
|---|---|
| Azure Artifact Signing | `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`, `AZURE_SIGN_ENDPOINT`, `AZURE_SIGN_ACCOUNT`, `AZURE_SIGN_PROFILE` (+ the dlib path `AZURE_SIGN_DLIB`, see the script) |
| Own certificate (.pfx, e.g. Certum / SSL.com) | `SIGN_PFX_BASE64`, `SIGN_PFX_PASSWORD` |

No secrets = an unsigned build (the workflow prints the signature status of every exe). A certificate on a hardware token
(Certum card, EV) cannot be used in GitHub Actions – use a cloud-signing service for that.
