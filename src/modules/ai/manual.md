## AI asistent (lokálny)

Voliteľný malý open-source jazykový model, ktorý beží **priamo na tvojom PC** (na grafickej karte, ak ju PC má, inak na procesore; bez internetu). Nie je súčasťou inštalátora – stiahne sa až po kliknutí v **Nastavenia → AI**.

| | |
|---|---|
| Model | Qwen3-1.7B (Q4_K_M, Apache-2.0), cca 1,1 GB |
| Model Kvalita (voliteľný) | Qwen3.5-4B (Q4_K_M, Apache-2.0), cca 2,7 GB – lepšia slovenčina a presnejšie bloky skriptov, na procesore 2–4× pomalší (podľa dĺžky vstupu) a berie okolo 3 GB pamäte. Stiahne sa zvlášť tlačidlom **Stiahnuť model Kvalita** (po štandardnom), prepínaš ho v **Nastavenia → AI → Model, ktorý odpovedá**; štandardný model ostáva. Ak nie je stiahnutý, odpovedá štandardný. Merané na procesore, rýchlosť na grafickej karte nie je overená. |
| Spúšťač | llama.cpp `llama-server` (MIT), vo Windowse zostava s Vulkanom (grafické karty AMD, Intel, NVIDIA) |
| Kde beží | **Nastavenia → AI → Kde sa model počíta**: *Automaticky* = prvá grafická karta, ktorú nájde Vulkan, inak procesor; *Iba procesor* = nikdy grafika. Pri integrovanej grafike (napr. Radeon 780M) si model berie zdieľanú pamäť RAM. Ak sa model na grafike nespustí alebo požiadavka spadne, appka ho spustí na procesore a v nastaveniach napíše prečo. Rýchlosť poslednej odpovede (tok/s) je v riadku **Výpočet**. NPU sa nepoužíva (pozri ADR-0005). |
| Odkiaľ | github.com a huggingface.co – pevné odkazy a kontrolné súčty SHA-256 sú v `ai-pins.json`; súbor s iným súčtom sa zmaže |
| Kde je uložený | `%LOCALAPPDATA%\sk.lukacin.projectmanager\ai` (nie v dátovom priečinku, aby sa 1 GB nesynchronizovalo na OneDrive) |
| Pamäť | model sa načíta pri prvej otázke a po nečinnosti (predvolene 2 min) alebo pri zatvorení appky sa uvoľní |
| Sieť | iba samotné stiahnutie; model počúva len na `127.0.0.1` s náhodným kľúčom |

### Čo vie

- **Vysvetliť chybu skriptu** – v logu behu (Skripty aj Staviteľ) tlačidlo **✨ Vysvetli chybu**. Doplní vstavané rady o odpoveď k tvojmu konkrétnemu skriptu.
- **Skript z vety** – v Staviteľovi pole **Opíš, čo chceš** → tlačidlo **✨ AI**. Model vyberie z existujúcich blokov; výsledok skontroluješ a použiješ tlačidlom „Použiť návrh“.

### Značky v appke
**✨** = tlačidlo alebo návrh, ktorý používa AI (alebo ju vie využiť; bez nej fungujú pravidlá). **💡** = návrh len z pravidiel, bez AI. Všetky nastavenia AI sú na jednom mieste: **Nastavenia → AI**. Karty AI sa na Dnes, v poznámkach a v projekte ukážu, až keď je AI zapnutá a stiahnutá – inak nič nezaberajú.

### Limity

Model má 1,7 miliardy parametrov – je to pomocník, nie expert. Slovenčinu rozumie, ale odpovedá jednoduchšie ako veľké modely; občas sa pomýli v názve stĺpca alebo vynechá krok. Preto:

- AI **nikdy nespúšťa kód sama** – navrhuje bloky; Python vzniká z blokov rovnako ako inak. Vzorce a vlastný kód, aj cesty k súborom, AI nevypĺňa.
- Text skriptov a logov sa posiela iba modelu na tomto PC.
- **Triedenie** – Sken vstupov (súbor → vstup), Compliance (požiadavka → norma z knižnice) a Inbox na Dnes (poznámka → úloha / poznámka / otázka / poznatok + projekt). Model vždy **vyberá číslo zo zoznamu** (alebo 0 = nič nesedí), odpoveď sa overí voči zoznamu a výsledok je len návrh s istotou ●●● / ●●○ / ●○○, ktorý potvrdíš klikom. Istotu určuje **zhoda s pravidlami** (zhoda slov, označenie normy), nie to, čo o sebe model tvrdí: model sám dá najviac ●●○, zhoda s pravidlami ●●●, nesúhlas ●○○.

### Ctrl+K – hľadanie podľa zmyslu (✨)
Hľadanie v Ctrl+K berie napísaný text ako celok („napätie merania“ nenájde „meranie napätia“). Tlačidlo **✨ Podľa zmyslu** (alebo **Tab**) hľadá po slovách, aj podľa tvarov slov („merania ~ meranie“), prekladov a synonym (SK ↔ EN, skratky ako SCR, FRT, PPC) a zoradí výsledky podľa toho, koľko slov z otázky obsahujú. To funguje aj **bez AI**.
So zapnutou AI model navyše navrhne pár ďalších hľadaných slov a z najlepších 15 nálezov vyberie tie, ktoré odpovedajú na otázku (poradie). **Nikdy nič neskryje** – čo nevyberie, zostane nižšie v poradí. Nové nálezy majú ✨. Model sa načíta až po kliknutí na ✨.

### Hľadanie v PDF a štítky
- **Knižnica noriem → ✨ Opýtať sa v PDF**: model k hľadaným slovám pridá synonymá a z 8 najlepších strán vyberie tie, čo odpovedajú (len bonus v poradí).
- **✨ AI štítky** pri úlohe, norme a poznatku: model vyberie z tvojich štítkov (číslovaný zoznam) a môže pridať ≤ 3 nové krátke. Návrh sa pridá až tvojím klikom.


### Ďalšie pomocníci
- **Návrh odpovede na mail**, **Výťah hodnôt z PDF** a **Čo vyšlo** po behu skriptu – pozri kapitoly Thunderbird a maily, Vstupy a Skripty. Spoločné pravidlo: čísla a fakty pochádzajú z dokumentu / logu / projektu, AI ich iba zaraďuje alebo formuluje, a nič sa neuloží ani neodošle bez tvojho kliknutia.

### Kontrola odpovedí
Malý model sa občas zacyklí, odpovie v zlom jazyku alebo si niečo vymyslí. Preto appka odpovede kontroluje: zacyklený text sa odreže, **ranný súhrn** si ponechá len vety, ktoré podporujú tvoje údaje (čísla, názvy), a ak nezostane nič spoľahlivé, ukáže sa obyčajný ranný riadok. **Zhrnutie** sa píše v jazyku textu (anglický e-mail → anglické zhrnutie; **🌐 Preložiť** je na jedno kliknutie).
