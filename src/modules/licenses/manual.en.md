# Licenses

Project Manager is open source under the **Apache License 2.0** (`LICENSE` and `NOTICE`). The texts are inside the app: **Settings → Licenses**
(works offline and in the portable `.exe`).

| What | License |
|---|---|
| The program (UI, Rust, Thunderbird add-on, modules) | Apache-2.0 |
| PDF/OCR converter (`converter-engine/ocr.py`, `pm_engine.py`) | AGPL-3.0-or-later (imports PyMuPDF) |
| Third-party libraries and fonts | their own licenses, listed in `THIRD-PARTY-NOTICES.md` |
| OpenMoji stickers | CC BY-SA 4.0 (Apache-2.0 does not apply to them) |

When a release adds libraries, run `node scripts/gen-third-party.mjs` and commit the new `THIRD-PARTY-NOTICES.md`.
