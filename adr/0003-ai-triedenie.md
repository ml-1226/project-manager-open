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

Meranie: `node scripts/ai-sort-eval.mjs` (36 súborov + 14 požiadaviek, syntetické názvy). Pravidlová základňa je nameraná v tomto repozitári; beh so skutočným Qwen3-1.7B Q4_K_M (llama-server, Linux, 4 jadrá) urobil thread „Prototype optional local AI assistant“ po ladení promptu (príklady, minItems) a uviedol tieto čísla:

| Úloha | Iba pravidlá | Pravidlá + model | Vysoká istota (●●●) |
|---|---|---|---|
| súbor → vstup (správne celkovo) | 44 % | **81 %** | 10/10 správnych |
| požiadavka → norma (správne celkovo) | 71 % | **86 %** | 7/7 správnych |

Pravidlová základňa podrobnejšie: súbor → vstup 33 % súborov dostane návrh a z nich je 83 % správnych; požiadavka → norma 50 % a z nich 100 %.

**Výhrada: sada je malá (50 prípadov) a vznikla v tom istom threade ako prompty a pravidlá, takže čísla sú orientačné a pravdepodobne optimistické.** Skutočná presnosť sa ukáže na reálnych priečinkoch Martinových projektov; na ●●● treba stále dohliadať, kým nebude pár desiatok potvrdených návrhov. Nemerané: Windows a rýchlosť triedenia celého priečinka.

Očakávania podľa situácie (úsudok z vlastností modelu, nie meranie):

| Situácia | Očakávanie |
|---|---|
| názov obsahuje slová zo vstupu, rovnaký jazyk | model aj pravidlá sa zhodnú, spoľahlivé |
| názov anglicky, vstup po slovensky (alebo naopak) alebo skratka (SCL, PCS, TX) | tu pomáha model najviac, ale 1,7 mld to zvládne len čiastočne |
| bezvýznamný názov (`Doc1.pdf`, `scan_0042.pdf`) | rozhoduje text; PDF bez textovej vrstvy = bez šance |
| dokument, ktorý nepatrí k žiadnemu vstupu | malý model sa zle prizná k „0“; preto je samotná AI maximálne ●●○ |
| ≥ 30 vstupov | zoznam sa reže, AI vidí len najlepších 30 podľa pravidiel |

Opakovanie merania na PC s modelom: `llama-server -m Qwen3-1.7B-Q4_K_M.gguf -c 3072 -np 1 --jinja --cache-ram 0 --port 8080` a `node scripts/ai-sort-eval.mjs --url http://127.0.0.1:8080 --key <kľúč> --verbose`.
Skript použije tie isté prompty, schému a pravidlá istoty ako appka a vypíše presnosť podľa úrovne istoty. **Kritérium:** návrhy so ●●● musia mať v praxi ≥ 95 % správnosť, inak sa „Prijať istejšie“ musí vypnúť.
Rýchlosť triedenia priečinka: neodmeraná (model všeobecne ~15 tok/s, s JSON gramatikou ~6,5 tok/s); prvý prompt s 30 položkami ~600–900 tokenov, ďalšie súbory sa riadia cache prefixu – ráta sa s jednotkami sekúnd na súbor, minútami na priečinok.

## Dodatok: zložky knižnice noriem (2026-12-19)

Rovnaký princíp (číslo zo zoznamu, `0` = nič, návrh potvrdzuje človek) sa použil pre **zložky** noriem v knižnici (`ai/folders.js`, `library/foldersort.js`). Navyše smie model, **iba keď odpovie `0`**, navrhnúť jeden názov novej zložky: 1–3 slová, bez „Other / Ostatné“, duplicity (veľkosť písmen, diakritika, množné číslo) sa mapujú na existujúcu zložku. Nová zložka vzniká až po potvrdení a len ak ju niektorá zaškrtnutá norma používa. Model sám je najviac ●●○, pri `certainty: low` je riadok predvolene odškrtnutý. Nemerané s reálnym Qwen3-1.7B (iba mock).

Oprava štítkov: označenie (G99, PPC …), ktoré text neobsahuje, sa z AI návrhu zahodí; tip bez opory v texte je „slabý“ (max 1, nepridáva sa cez „Pridať všetky“).

## Čo nie je urobené

- Sken bez textovej vrstvy a Word/Excel obsah sa nečítajú (iba názov/priečinok); OCR cez Converter nie je napojené na sken.
- Súbory pretiahnuté na projekt (`projectDrop`) idú stále do jednej skupiny; triedenie by sa dalo spustiť po vložení.
- Kontrola „obsahuje dokument očakávané polia“ a návrh e-mailu z chýbajúcich vstupov (ADR-0002) – nerealizované.
- Mail z Thunderbirdu → vstup (prílohy) – nerealizované.
