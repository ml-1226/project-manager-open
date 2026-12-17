# ADR-0004: AI pomáha pri úlohe z e-mailu a pri hľadaní (Ctrl+K)

**Stav:** Prototyp (PR čaká na schválenie)  **Dátum:** 2026-12-17  **Rozhoduje:** Martin Lukačin

## Kontext
Dve existujúce veci robia používateľa ručne: úlohu z mailu (dnes len „＋ Úloha“ z termínu v maili) a hľadanie v Ctrl+K (modul hľadá celý napísaný text ako podreťazec názvu).
Používame **tú istú** voliteľnú AI vrstvu (ADR-0002: `services.aiReady / aiAsk`, vypnutá predvolene, model sa načíta na prvú otázku) – žiadna nová závislosť, žiadny druhý model.

## Rozhodnutia
| Téma | Rozhodnutie |
|---|---|
| Najprv pravidlá | Obe funkcie fungujú aj **bez AI**. Úloha z mailu: predmet bez „Re:“, projekt podľa pravidiel doplnku, prvý nájdený dátum. Hľadanie: po slovách + kmeň slova + tabuľka synoným SK ↔ EN (`core/smartsearch.js`). AI je len vylepšenie. |
| Obmedzený výstup | Model **vyberá zo zoznamu** (projekt z projektov, termín z dátumov nájdených v maili, `0` = nič; JSON schéma s `enum`) a píše len krátky názov + zhrnutie (schéma s `maxLength`). Pri hľadaní vracia ≤ 6 krátkych slov a ≤ 8 čísel z očíslovaného zoznamu. Všetko sa validuje (`mailtask.js`, `ai/smartsearch.js`), čo nesedí, sa zahodí. Znovu použité `ai/sort.js` (výber z očíslovaného zoznamu, ako pri triedení). |
| Nič sa nepoužije samo | Úloha vznikne až kliknutím v dialógu (polia sa dajú upraviť, pri každom je zdroj: pravidlá / AI / zhoda / upravené). Hľadanie nič neskrýva: AI len zmení poradie a pridá slová na hľadanie; čo nevyberie, zostane nižšie. Projekt z pravidiel doplnku vyhráva nad AI (AI ho len ponúkne). |
| Súkromie | Text mailu: doplnok → `127.0.0.1` → udalosť do UI → pamäť dialógu. **Nezapisuje sa** (ani do súboru, ani do logu, ani do `localStorage`); `bridge.rs` ho orezáva (6 000 znakov, 8 dátumov) a prijme len na požiadavku s platným `req` (60 s). Model dostane ≤ 1 800 znakov bez citovaných riadkov. V úlohe zostane len `mail { hmid, subject, from }` ako doteraz. |
| Hľadanie spúšťa používateľ | ✨ / Tab. Model sa nenačítava pri písaní, iba po kliknutí (RAM rozpočet appky ~2 GB, model sa po nečinnosti uvoľní). |

## Čo nie je overené
Pozri správu v PR: presnosť skutočného modelu sa meria `scripts/ai-mail-eval.mjs` a `scripts/ai-search-eval.mjs` na syntetických dátach (`tests/fixtures/ai-*-cases.json`); beh v appke na Windows (Thunderbird ↔ app, výber mailu) nebol skúšaný.
