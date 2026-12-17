# ADR-0003: AI pomoc pri triedení (vstupy, normy, Inbox)

**Stav:** Prototyp (draft PR, stavané na PR 4 / ADR-0002)
**Dátum:** 2026-12-17
**Rozhoduje:** Martin Lukačin

## Kontext

ADR-0002 pridal voliteľný lokálny model (Qwen3-1.7B, llama-server, vypnutý predvolene). Model 1–2 mld je slabý na voľný text, ale **uspokojivý na výber jednej položky z krátkeho zoznamu**.
Triedenie je presne tento typ úlohy: „ktorý z mojich N vstupov / noriem / typov je toto?“. Platia rovnaké obmedzenia: nič nechodí von z PC, nič mimo dátového priečinka, AI vypnutá = appka funguje.

## Rozhodnutie

| Miesto | Čo sa triedi | Pravidlá bez AI (vždy) | Čo pridá AI |
|---|---|---|---|
| **Sken vstupov** (`inputs/Scan.jsx`) | súbor → vstup / nový vstup v skupine | zhoda slov v názve a podpriečinku (ako doteraz) + **štítky noriem** z označenia v názve (G99, P28, G5/5, RfG …) | pre súbory bez jasnej zhody: výber zo zoznamu vstupov z názvu, priečinka a prvých ~600 znakov textu |
| **Compliance** | požiadavka → norma z knižnice | označenie normy v texte požiadavky → záznam knižnice (`library/stdnames.js`) | výber zo zoznamu noriem knižnice pre ostatné |
| **Inbox** (plugin) | poznámka → úloha / poznámka / otázka / poznatok + projekt | projekt pomenovaný v texte | druh a projekt |

Spoločné pravidlá (`src/core/suggest.js`, `src/modules/ai/sort.js`):

- **Obmedzený výstup.** Model dostane číslovaný zoznam (max 30 položiek, pri dlhšom sa zoznam zreže podľa pravidlového poradia) a odpovie JSON `{pole: "<číslo alebo 0>", certainty}` podľa JSON schémy s `enum`. `0` = „nič nesedí“ je vždy dovolené. Odpoveď sa overí voči zoznamu; mimo zoznamu = žiadny návrh (nikdy sa nehádže).
- **Zoznam v system správe, položka v user správe.** Prefix je pre ďalšie položky rovnaký, llama-server ho znovu použije (`cache_prompt`) – dlhý prompt sa platí raz, nie 40-krát. Text súboru je v `<data>` a označený ako dáta (rovnako ako v ADR-0002).
- **Istota ●●● / ●●○ / ●○○ nepochádza z tvrdenia modelu**, ale zo **zhody s pravidlami** (`combine`): AI = pravidlá → vysoká; len jedno z nich → stredná (model sám max stredná, lebo malý model hovorí „high“ príliš často); nesúhlas → nízka (zobrazí sa, ale „Prijať istejšie“ ju nezoberie).
- **Nikdy automaticky.** Návrh je štítok; použije sa kliknutím (jednotlivo, alebo „Prijať istejšie návrhy“ = len ●●●), v skene až potom ešte tlačidlom Priradiť.
- **AI sa pýta len keď treba.** V skene sa model nevolá pre súbory s jasnou zhodou slov (skóre ≥ 2); v Compliance sa nevolá pre požiadavky s rozpoznaným označením normy.
- **Žiadny text noriem v repozitári.** `stdnames.js` obsahuje len označenia (G99, P28, G5/5, NC RfG, IEC 61000-3-6, VDE-AR-N 4110 …) a dopĺňa sa vlastnými kódmi z knižnice noriem používateľa. Súkromné know-how zostáva v súkromnom balíku.
- **Architektúra.** Ostatné moduly volajú iba `registry.services` (`aiSortOne`, `aiSortAll`, `sugCombine`); po vypnutí modulu AI zostanú pravidlá, zmiznú tlačidlá 🤖.

## Realistická presnosť

**Nameraná je len pravidlová základňa** (`node scripts/ai-sort-eval.mjs`, 36 súborov + 14 požiadaviek, syntetické názvy):

| Úloha | Návrhov | Správnych z návrhov | Vysoká istota |
|---|---|---|---|
| súbor → vstup (iba pravidlá) | 33 % súborov | 83 % | 3/3 správne |
| požiadavka → norma (iba označenie) | 50 % | 100 % | 7/7 správne |

**Model nebol z kontajnera spustiteľný** (CDN `us.aws.cdn.hf.co` je v sieťovom povolení zablokovaný, súbor modelu sa nedá stiahnuť), takže **presnosť AI nie je nameraná**. Odhad z vlastností modelu, nie meranie:

| Situácia | Očakávanie (odhad) |
|---|---|
| názov obsahuje slová zo vstupu, rovnaký jazyk | model aj pravidlá sa zhodnú, spoľahlivé |
| názov anglicky, vstup po slovensky (alebo naopak) alebo skratka (SCL, PCS, TX) | tu pomáha model najviac; 1,7 mld to zvládne len čiastočne, rátaj s tretinou až polovicou omylov |
| bezvýznamný názov (`Doc1.pdf`, `scan_0042.pdf`) | rozhoduje text; PDF bez textovej vrstvy = bez šance |
| dokument, ktorý nepatrí k žiadnemu vstupu | malý model sa zle prizná k „0“; preto je samotná AI maximálne ●●○ |
| ≥ 30 vstupov | zoznam sa reže, AI vidí len najlepších 30 podľa pravidiel |

Overenie na PC s modelom: `llama-server -m Qwen3-1.7B-Q4_K_M.gguf -c 3072 -np 1 --jinja --cache-ram 0 --port 8080` a `node scripts/ai-sort-eval.mjs --url http://127.0.0.1:8080 --key <kľúč> --verbose`.
Skript použije tie isté prompty, schému a pravidlá istoty ako appka a vypíše presnosť podľa úrovne istoty. **Kritérium:** návrhy so ●●● musia mať v praxi ≥ 95 % správnosť, inak sa „Prijať istejšie“ musí vypnúť.
Rýchlosť (CPU, 4 jadrá): neodmeraná; prvý prompt s 30 položkami ~600–900 tokenov, ďalšie súbory sa riadia cache prefixu – ráta sa s jednotkami sekúnd na súbor, minútami na priečinok.

## Čo nie je urobené

- Sken bez textovej vrstvy a Word/Excel obsah sa nečítajú (iba názov/priečinok); OCR cez Converter nie je napojené na sken.
- Súbory pretiahnuté na projekt (`projectDrop`) idú stále do jednej skupiny; triedenie by sa dalo spustiť po vložení.
- Kontrola „obsahuje dokument očakávané polia“ a návrh e-mailu z chýbajúcich vstupov (ADR-0002) – nerealizované.
- Mail z Thunderbirdu → vstup (prílohy) – nerealizované.
