# Licencie

Project Manager je open source pod **Apache License 2.0** (súbory `LICENSE` a `NOTICE`). Texty sú priamo v aplikácii: **Nastavenia → Licencie**
(funguje aj offline a v prenosnom `.exe`).

| Čo | Licencia |
|---|---|
| Program (UI, Rust, Thunderbird doplnok, moduly) | Apache-2.0 |
| Konvertor PDF/OCR (`converter-engine/ocr.py`, `pm_engine.py`) | AGPL-3.0-or-later (importuje PyMuPDF) |
| Knižnice a písma tretích strán | vlastné licencie, zoznam v `THIRD-PARTY-NOTICES.md` |
| Nálepky OpenMoji | CC BY-SA 4.0 (nevzťahuje sa na ne Apache-2.0) |

Pri vydaní novej verzie s novými knižnicami spusti `node scripts/gen-third-party.mjs` a commitni nový `THIRD-PARTY-NOTICES.md`.
