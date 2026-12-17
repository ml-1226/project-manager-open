# ADR-0002: Voliteľný lokálny AI asistent

**Stav:** Prototyp (PR čaká na schválenie)
**Dátum:** 2026-12-17
**Rozhoduje:** Martin Lukačin

## Kontext

Appka má byť užitočnejšia pre začiatočníka (vysvetliť chybu skriptu, skript z vety), ale: nič nesmie odchádzať z PC, appka nesmie žrať RAM
(cieľ celej appky aj s modelom okolo 2 GB), model sa nesmie dostať do inštalátora a licencie musia sedieť na redistribúciu.

## Porovnanie modelov

Všetky hodnoty z modelových kariet (huggingface.co) k 2026-12-17; rýchlosť a RAM **nie sú v appke zmerané** (kontajner bez modelu) – pozri „Čo nie je overené“.

| Model | Parametre | Licencia | Q4_K_M súbor | Slovenčina | RAM ~ (súbor + kontext 3k) | Záver |
|---|---|---|---|---|---|---|
| **Qwen3-1.7B** | 1,7 mld | **Apache-2.0** | **1,11 GB** (unsloth GGUF) | v oficiálnom zozname jazykov Qwen3 | ~1,4–1,6 GB (odhad) | **vybraný** |
| Qwen3-0.6B | 0,6 mld | Apache-2.0 | cca 0,4 GB | rovnaká rodina, ale 0,6 mld je na návrh blokov príliš málo | ~0,6 GB (odhad) | záložná „ešte menšia“ možnosť |
| Gemma 3 1B | 1,0 mld | Gemma (vlastné podmienky, treba ich prijať) | – | „140+ jazykov“ (tvrdenie výrobcu) | – | licencia nie je Apache/MIT |
| Llama 3.2 1B | 1,23 mld | Llama 3.2 Community (vlastná) | – | slovenčina **nie je** medzi podporovanými | – | licencia aj jazyk |
| SmolLM2-1.7B | 1,7 mld | Apache-2.0 | – | iba angličtina | – | slovenská appka |
| Phi-4-mini | 3,8 mld | MIT | ~2,4 GB (odhad) | slovenčina nie je v zozname jazykov | ~3 GB | nad rozpočet RAM |
| Qwen3-4B-Instruct-2507 | 4,0 mld | Apache-2.0 | 2,5 GB | rovnako Qwen3 | ~3 GB | nad rozpočet RAM |

Spúšťač: **llama.cpp `llama-server`** (MIT), CPU zostava. Žiadna Rust knižnica na inferenciu – appka sa nemusí prekladať s C++ a model beží v **samostatnom procese**, ktorý
sa dá zabiť a tým vráti všetku pamäť.

## Rozhodnutie

- Model Qwen3-1.7B Q4_K_M, pripnutý na commit `d7f544ee…` repozitára `unsloth/Qwen3-1.7B-GGUF`, SHA-256 `b139949c…1897`, 1 107 409 472 B (overené cez hlavičky HF).
- Nič v inštalátore. **Nastavenia → AI** (predvolene vypnuté): stiahne spúšťač z GitHub Releases a model z Hugging Face po kliknutí; `src-tauri/resources/ai-pins.json` drží URL + SHA-256 + veľkosť,
  prázdny alebo zlý pin sťahovanie odmietne, súbor s iným súčtom sa zmaže. `scripts/ai-pin.mjs` pin doplní / skontroluje (`--check`).
- Úložisko: `%LOCALAPPDATA%\sk.lukacin.projectmanager\ai` (mimo dátového priečinka kvôli OneDrive).
- Beh: `llama-server` na `127.0.0.1`, náhodný port a kľúč, štartuje pri prvej otázke, po 2 min nečinnosti (nastaviteľné) a pri zatvorení appky sa zabije. Kontext 3072, jedna požiadavka naraz.
- Bezpečnosť: odpoveď modelu je nedôveryhodný text. Vysvetlenie chyby sa ukazuje ako čistý text. „Skript z vety“ vracia JSON podľa schémy, ktorý sa **prísne validuje**
  (`scripts/ai-blocks.js`): len existujúce bloky, len text / číslo / áno-nie / voľba zo zoznamu / odkaz na krok; vzorce, vlastný kód, cesty a názvy premenných AI nenastavuje.
  Python vzniká z blokov ako vždy a výsledok pred použitím vidíš v blokoch.
- Sieť: iba samotné stiahnutie (`curl`, https, hostitelia github.com a huggingface.co). Inak nič.
- Architektúra: modul `src/modules/ai/` ponúka `services.aiReady / aiAsk / aiJson / aiExplainError`; iné moduly (skripty) ho používajú iba cez ne, takže po vypnutí modulu AI tlačidlá zmiznú.

## Čo nie je overené

| Vec | Stav |
|---|---|
| Beh proti skutočnému `llama-server` + modelu | nespustené (HF bolo z kontajnera dostupné len na metadáta); celá cesta je otestovaná s falošným serverom (`cargo test ai::`). Treba jeden overovací test na Windows. |
| RAM a rýchlosť | **neodmerané**. Orientačne: model 1,11 GB + KV cache kontextu 3072 (z architektúry ~0,35 GB). Namerať v Správcovi úloh: appka bez AI / s načítaným modelom. |
| Flagy `llama-server` (`--cache-ram 0`, `--jinja`, `--no-webui`, `-c`) | v `ai-pins.json → settings.args`, dajú sa upraviť bez prekladu; chybu štartu appka ukáže (posledný riadok stderr). |
| Pin spúšťača (tag, SHA-256 ZIP) | **prázdny**: GitHub Releases `ggml-org/llama.cpp` z kontajnera nie sú dostupné. Doplní `node scripts/ai-pin.mjs` na PC s internetom. Dovtedy je sťahovanie vypnuté. |
| Kvalita slovenčiny / návrhov blokov | nehodnotené na reálnych vetách |

## Kde by AI pomohla ďalej (nerealizované)

Realistické limity modelu 1–2 mld: kontext ~3 000 tokenov (≈ 2 strany textu), spoľahlivo triedi a vyberá z krátkeho zoznamu, vytiahne pár polí z krátkeho textu; **nespoľahlivo** počíta, číta tabuľky a posudzuje súlad s normou.

| Miesto | Čo by AI robila | Realistické | Limit |
|---|---|---|---|
| **Skenovať vstupy** (`inputs/Scan.jsx`, dnes zhoda slov v názve) | nejasné súbory (skóre pod prahom) priradiť k vstupu: názov + prvých ~600 znakov textu, výber z `enum` ID vstupov (schéma ako pri blokoch) | áno – klasifikácia z krátkeho zoznamu (≤ 30 vstupov) | sken bez textovej vrstvy treba najprv cez Converter → OCR; návrh vždy potvrdí človek |
| **Kontrola prijatého dokumentu** | „obsahuje dokument: Pn, Sn, napätie, impedancia…?“ – pre každé očakávané pole citát zo strany + hodnota | čiastočne – krátke datasheety, vždy s citátom na overenie | dlhé PDF treba deliť; čísla z tabuliek nespoľahlivé → nikdy sa nezapíšu automaticky |
| **Normy / grid code** | nájsť článok (hľadanie v knižnici noriem už je) a **zhrnúť jeden článok** slovensky | áno pri jednom článku | posúdenie súladu modelu voči norme je mimo možností 1–2 mld modelu |
| **Vyžiadať chýbajúce** | návrh slovenského / anglického e-mailu z chýbajúcich vstupov | áno | krátky text, bez rizika |
| **Converter → OCR** | oprava OCR chýb, krátke zhrnutie strany | obmedzene | OCR chyby v číslach sa nesmú „opraviť“ modelom |
