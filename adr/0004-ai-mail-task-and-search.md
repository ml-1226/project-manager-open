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

## Namerané (2026-12-17, skutočný Qwen3-1.7B Q4_K_M, `llama-server` s flagmi appky `-c 3072 -np 1 --jinja --cache-ram 0`, 4 jadrá CPU, bez GPU)
Syntetické sady (`tests/fixtures/ai-*-cases.json`, písal ich ten istý autor ako tabuľku synoným, prompt sa na nich nelaďoval – prvý beh). Malé sady: ber ako orientáciu, nie ako záruku.
| Úloha z e-mailu (20 mailov) | pravidlá | model sám | dialóg (pravidlá + model) |
|---|---|---|---|
| projekt správne | 70 % (14/20) | 85 % (17/20) | **95 % (19/20)** |
| termín správne (vrátane „žiadny“) | 75 % (15/20) | 95 % (19/20) | **95 % (19/20)** |
| čas na mail | – | – | ~4 s (vrátane prvého načítania modelu) |

| Hľadanie (17 dotazov, 30 položiek) | dnešné | pravidlá ✨ | pravidlá + AI ✨ |
|---|---|---|---|
| aspoň jeden dobrý nález v top 3 | 3/17 | 16/17 | **17/17** |
| podiel dobrých nálezov v top 5 | 14 % | 84 % | 90 % |
| čas na hľadanie | 0 | 0 | ~3,4 s |
Prínos AI pri hľadaní prišiel z navrhnutých slov (`terms`); preraďovanie (`rerank`) samo nezmenilo nič (neutrálne, +0,6 s) – je obmedzené bonusom ≤ 0,3, takže malý model nezahrabe jasný nález. Výstup modelu nie je deterministický (beh od behu ±1 mail / dotaz).

## Čo nie je overené
Beh v appke na Windows (Thunderbird ↔ app, výber mailu cez `mailTabs`), slovenské maily s reálnou štruktúrou (podpisy, vlákna), súbory prílohy; pamäť (RAM) a rýchlosť na cieľovom PC; sady sú malé a syntetické.
