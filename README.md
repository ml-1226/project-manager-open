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
Licenses of all bundled third-party components (libraries, fonts, stickers): [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md), also in the app (Settings → Other → Licenses).
Regenerate after changing dependencies: `npm ci && node scripts/gen-third-party.mjs`. The installer ships `LICENSE`, `NOTICE` and the notices in `licenses/`.

Third-party: pdf.js (Mozilla, Apache-2.0, license headers kept in the bundled files), TipTap (MIT), Excalidraw (MIT),
CodeMirror (MIT), OpenMoji stickers (CC BY-SA 4.0). Standards (IEC …) are never bundled – the app only opens them
from the user's own folders.

## Installer, updates and code signing

Every Release has `Project.Manager_<version>_x64-setup.exe` (NSIS, per user, no admin, `%LOCALAPPDATA%\Project Manager`) and the
portable `Project Manager.exe`, each with a `.sha256`. The app updates itself from the Release: it downloads the installer,
checks the SHA-256, closes, runs it silently (`/S /R`) and the new version starts. User data lives outside the install folder.

**Signing** (so Windows SmartScreen does not warn) happens during the Release build; it is switched on by repository
settings (Settings → Secrets and variables → Actions). One of:

| Service | Settings |
|---|---|
| **SignPath Foundation** (free for open source) | variables `SIGNPATH_ORGANIZATION_ID`, `SIGNPATH_PROJECT_SLUG`, `SIGNPATH_POLICY_SLUG`, `SIGNPATH_ARTIFACT_SLUG`; secret `SIGNPATH_API_TOKEN`. Signs the portable exe and the installer after a release approver confirms the request; the artifact configuration template is `.signpath/artifact-configuration.xml` |
| Azure Artifact Signing | secrets `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`, `AZURE_SIGN_ENDPOINT`, `AZURE_SIGN_ACCOUNT`, `AZURE_SIGN_PROFILE` (+ the dlib path `AZURE_SIGN_DLIB`, see `scripts/sign.ps1`) |
| Own certificate (.pfx) | secrets `SIGN_PFX_BASE64`, `SIGN_PFX_PASSWORD` (`scripts/sign.ps1`, signs the exe inside the installer too) |

No settings = an unsigned build (the workflow prints the signature status of every exe). The SHA-256 files read by the updater
are always written after signing. A certificate on a hardware token (Certum card, EV) cannot be used in GitHub Actions.

## Code signing policy

Free code signing provided by [SignPath.io](https://signpath.io), certificate by [SignPath Foundation](https://signpath.org).

- Signed: only the binaries built from this repository by `.github/workflows/release.yml` on GitHub-hosted runners.
- Roles: Authors, Reviewers and Approvers – [@ml-1226](https://github.com/ml-1226) (sole maintainer; every release signing request is approved manually).
- Privacy: the program runs locally and sends nothing anywhere; the only network use is the optional update check against GitHub Releases.
