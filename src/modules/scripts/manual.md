## Skripty

Knižnica Python skriptov s formulárom vstupov, editorom kódu, výstupom a grafmi. Skript zostáva obyčajný `.py` – appka iba číta komentáre so značkami.

### Kde sú skripty

| Zdroj | Popis |
|---|---|
| Vstavané | v appke (vo verejnej edícii žiadne – vlastné skripty načítaš do knižnice); zamknuté – úpravy sa uložia ako tvoja kópia (✎ upravený), **↺ Pôvodný** ju zmaže |
| Moja knižnica | `Dokumenty\Project Manager Data\scripts\library` – nové, načítané a vložené skripty |
| Priečinok scripts | vedľa exe – každý `.py` tam sa načíta sám |
| Ďalšie priečinky | Automatický sken → ＋ Priečinok |

**＋ Nový skript** (zo šablóny), **📂 Načítať .py**, **📋 Vložiť zo schránky**.

### Správa skriptu (⋯ pri skripte)

✎ **Vlastnosti** (názov, ikona, popis, balíčky – zapíšu sa do hlavičky súboru), 📌 **Pridať ako nástroj** / **Odobrať z nástrojov** (skript dostane vlastnú položku v ľavom menu pod Nástroje; otvorí sa samostatne, bez zoznamu skriptov – **🧪 Otvoriť v Skriptoch** ťa vráti do knižnice; názov a ikona v menu sa berú z hlavičky skriptu), 🔤 **Premenovať súbor** (Moja knižnica), ⧉ **Duplikovať do Mojej knižnice**, 📂 **Ukázať v priečinku**, 🗑 **Vymazať** (Moja knižnica), ↺ **Pôvodný** (upravený vstavaný), 🙈 **Skryť zo zoznamu** (vstavané a skripty z priečinkov – súbor zostane; „Skryté skripty“ dole ich ukáže).

### Okná

- **Vstupy** – formulár zo značiek, ↺ vráti hodnoty zo skriptu; spustenie: **▶ Spustiť tu** (vstavaný Python). Pri PF skriptoch appka **vygeneruje kód s tvojimi hodnotami**: **⧉ Kopírovať kód** (vložíš do Python skriptu v PF) alebo **💾 Uložiť .py**. Voliteľne **Prepojenie so skriptom v PF** – appka zapíše kód do súboru, na ktorý ukazuje ComPython v projekte (návod je v okne). Priamo z appky spustíš PF skript iba cez **▶ Spustiť v PowerFactory – bez GUI** (engine mode, pokročilé).
- **Kód** – editor s farbením; 🔒/🔓 zamknutie, 💾 Uložiť (`Ctrl+S`), ↶ Zahodiť, 🏷 Označiť (doplní značky), ⧉ kód s tvojimi hodnotami, ⬇ .py.
- **Grafy** – okno pre každý vybraný graf; viac obrázkov prepínaš výberom; ↗ otvoriť, 📂 priečinok.
- **Výstup** – log behu; je hneď pod Vstupmi (potom Grafy, Kód a História behov). Kým nie je vybraný povinný priečinok či súbor, ▶ je vypnuté a nad ním je napísané, čo chýba.

### Značky v skripte

```python
# @pm name: My plots
# @pm icon: 📊
# @pm desc: krátky popis
# @pm runtime: python            # python | pf | pf if MODE=sim else python
# @pm needs: numpy, matplotlib
# @pm output: ROOT               # vstup s priečinkom výsledkov (tam sa hľadajú grafy)
# @pm plots: *__{plot}.png  # obrázky; {plot} = hodnota z výberu grafov

ROOT = r"C:\data"   # @in folder | Priečinok s CSV | group=Súbory
SBASE = 21.053      # @in float | S base | group=Sieť; unit=MVA; step=0.001
MODE = "eval"       # @in choice | Režim | options="eval":Vyhodnotiť,"sim":Simulovať v PF
DT = 0.001          # @in float | Krok | optional; when=MODE=sim
PLOTS = ["a", "b"]  # @in plots | Grafy | options="a":Obálka,"b":Locus
```

Typy: `str float int bool folder file choice multi plots floats list`. Kľúče: `group unit hint ph step min max optional when=KĽÚČ=hodnota (alebo !=) options="hodnota":Popis,…`. Skript bez značiek: appka ponúkne všetky konštanty VEĽKÝMI písmenami. Podrobný návod je aj v Skriptoch pod **📖 Ako označiť vstupy**.

### Python

Appka má vlastný Python 3.12 so všetkými knižnicami (priečinok `python` vedľa exe). **Nastavenia → Moduly a skripty → Python**: zoznam balíčkov, kontrola a aktualizácia, inštalácia ďalších (napr. `scipy pandas`).

### Výber priečinka a súboru
Pole je jedno veľké tlačidlo – klik otvorí výber. Hneď pod ním vidíš, či priečinok existuje a čo v ňom je (napr. `12× CSV`).
- **✎** napísať alebo vložiť cestu (aj s úvodzovkami z „Kopírovať ako cestu“), **🕘** nedávno použité, **↗** otvoriť v Prieskumníku.
- Priečinok či súbor môžeš na pole **pretiahnuť** z Windows.
- V okne výberu sú priečinky projektov vľavo; dole je napísané, čo sa vyberie. Ak cesta zo skriptu neexistuje, okno sa otvorí o úroveň vyššie.

### Postaviť z blokov (bez písania kódu)

**🧩 Postaviť z blokov** (hore v Skriptoch) otvorí Skladačku. Skript zložíš z hotových blokov – každý robí jednu vec.

0. **Hotový príklad s dátami** – na prázdnej stránke hore: „Príklad: pokles napätia“, „denný profil FV a spotreby“, „napätia uzlov mimo pásma“, „report do Wordu“. Vyberieš len priečinok na výsledky – stlač ▶, pozri výstup a graf, potom zmeň napr. limit v bloku „Len ak“ a spusti znova. Dáta sú vymyslené a dodáva ich blok **Ukážkové dáta** (skupina Súbory); na vlastné dáta ho nahraď blokom **Načítať CSV** alebo **Načítať Excel** – ostatné bloky zostanú.
0. **Hotový recept** – na prázdnej stránke si vyber napr. „Spojiť všetky CSV z priečinka“ alebo „Graf z CSV“ a len ho uprav.
1. **＋ Pridať blok** – vyber z ponuky (Súbory, Dáta, Grafy, Riadenie, PowerFactory, Ostatné; hľadanie hore). Skratky: **/** otvorí výber, **＋** medzi kartami vloží blok presne tam.
2. **Vyplň ho.** Premenné z predošlých blokov sa vyberajú z ponuky (nový blok si sám vezme poslednú vhodnú); názov novej premennej (pole „→ Uložiť ako“ dole v karte) môžeš zmeniť – ďalšie bloky ho nasledujú.
3. **▶ Spustiť** hore – skript sa spustí rovno v Skladačke (aj keď sa pýta na vstupy – ak ešte treba vybrať priečinok či súbor, appka napíše, ktorý; záložka **Spustiť** vpravo: vstupy, výstup, grafy, 📦 doinštalovanie balíčkov). **💾 Uložiť** ho dá do *Mojej knižnice* ako obyčajný `.py` (má 🧩).

Názov skriptu sa píše priamo do nadpisu hore. Pod kartou je krok (číslo), ikona a **jednoriadkový popis** nastavenia; kartu zbalíš kliknutím na názov (**Zbaliť všetko** hore).

| Ovládanie | Čo robí |
|---|---|
| ⠿ potiahnutie | poradie blokov (aj dovnútra a von z „Opakovať pre každý…“ / „Len ak platí podmienka“) |
| ⋯ pri bloku | ↑ ↓ posun, ＋ blok pod tento, ⧉ duplikovať, ⭐ na vlastný blok, 🗑 vymazať |
| ↶ ↷ (Ctrl+Z / Ctrl+Y) | **späť / znova** – písanie do jedného poľa je jeden krok (v poli pracuje Ctrl+Z s textom) |
| 🎛 pri políčku | **spýtať sa pri spustení** – políčko sa objaví vo formulári (priečinky a súbory sú takto nastavené hneď) |
| Záložky vpravo | **▶ Spustiť** · **📊 Dáta** (náhľad súboru) · **🗺 Schéma** (diagram) · **🐍 Kód** (živý Python, ⧉ kopírovať, ⬇ .py) |
| Vzhľad editora | každý blok má **farbu svojej kategórie** (Súbory modrá, Dáta fialová, Grafy oranžová, Riadenie zelená …) a jej názov nad menom; popis skriptu je pod názvom hore. Panel vpravo je **vysoký a drží sa pri okraji** – ▶ **Spustiť tu**, **⏭ Krok po kroku** a **⏹ Zastaviť** sú stále hore, **výsledok** (log, grafy) pod nimi. Vstupy sa po spustení **zbalia**, aby mal výsledok miesto (klik ich otvorí). Kontrola, medzivýsledky a nastavenie Pythonu sú dole v zbalenom riadku. Tlačidlo **⇤ / ⇥** v záložkách panel **rozšíri / zúži**. |

#### Schéma – ako skript funguje (export diagramu)
Záložka **🗺 Schéma** kreslí z blokov **vývojový diagram**: Štart → kroky (ikona, názov, jednoriadkový popis, čipy s vytvorenými premennými a 🎛 vstupmi „pýta sa pri spustení“) → Hotovo; cykly a podmienky sú v orámovanom rámčeku (↻ opakuj). Mení sa spolu s blokmi. Tlačidlá: **⬇ PNG** (2× rozlíšenie, biele pozadie), **⬇ SVG** (vektor – do Wordu, PowerPointu, Inkscapu) a **⧉ Kopírovať obrázok** do schránky (na vloženie do e-mailu / dokumentu). Hodí sa do dokumentácie štúdie – ukáže postup bez kódu.

Bloky: **Súbory** – Priečinok, Súbor, Nájsť súbory, Načítať CSV (rozpozná `;` `,` aj desatinnú čiarku), Načítať Excel, Uložiť do CSV / Excelu · **Dáta** – Filtrovať riadky, Vybrať stĺpec, Zoradiť tabuľku, Nový stĺpec zo vzorca, Maximum / priemer / súčet…, Vzorec · **Grafy** – Graf (čiary / body / stĺpce → PNG) · **Riadenie** – Opakovať pre každý…, Len ak platí podmienka · **PowerFactory** – pripojiť, nájsť prvky, toky výkonov, načítať hodnoty (beží len v PF; bez testu v PF) · **Ostatné** – Zobraziť výsledok, Vlastný Python kód, Poznámka.

Súbory sa zapisujú do **Výstupného priečinka** (políčko vo formulári); grafy sa ukážu v okne Grafy.

**Upraviť neskôr:** pri skripte ⋯ → **🧩 Upraviť v blokoch** (alebo „Otvoriť skript z blokov“ v Skladačke). Program je uložený v poslednom riadku súboru `# @blocks …`; ak kód upravíš ručne v editore, appka pri otvorení v blokoch upozorní, že ručné zmeny sa prepíšu.

#### Náhľad dát (CSV / Excel)
V záložke **📊 Dáta** vyber **vzorový súbor** – ten istý, aký bude skript načítavať. Zobrazí sa ako tabuľka (čítajú ho tie isté Python funkcie ako skript, takže vidíš presne to, čo uvidí skript; riadky sú číslované ako v Exceli, stĺpce majú písmená).
- Blok, do ktorého klikneš (je orámovaný), **ukáže svoje stĺpce** v tabuľke; blok „Filtrovať riadky“ naživo **zvýrazní riadky, ktoré spĺňajú podmienku** (ostatné zbledú, hore je počet).
- **Klik na hlavičku stĺpca** vyplní pole „Stĺpec“ aktívneho bloku; **klik na bunku** vo filtri vyplní aj „Hodnotu“. Pri vzorci (Vypočítaný stĺpec) sa doplní `row["stĺpec"]`.
- Polia „Stĺpec“ ponúkajú názvy stĺpcov zo vzorového súboru. Vzorový súbor slúži len na náhľad – skript pri spustení načíta súbor, ktorý vyberieš vo formulári.

#### Vlastné bloky (⭐ Moje bloky)
Blok si definuješ sám: **názov, ikona, popis**, **parametre** (text, číslo, áno/nie, výber, priečinok, súbor, existujúca premenná, **nová premenná**, vzorec) a **kód v Pythone**, v ktorom parameter vložíš ako `${kľúč}` (klik na čip ho vloží). Ukážka kódu sa počíta naživo. Z bloku „Vlastný Python kód“ spravíš vlastný blok tlačidlom ⭐. Bloky môžeš upraviť, vymazať, skopírovať ako JSON a vložiť na inom počítači. Skript má kópiu použitých vlastných blokov v sebe, takže funguje aj po zmazaní bloku.

#### Medzivýsledky – čo vzniklo po každom bloku
Po spustení v záložke **▶ Spustiť** (zapnuté **🔍 Medzivýsledky**) ukáže každý blok pod sebou, čo vytvoril: **tabuľku** (prvé riadky a stĺpce), **zoznam** (prvé položky) alebo **číslo / text**. Vidíš presne, kde sa dáta pokazili – aj keď skript spadol uprostred (ukážu sa bloky, ktoré stihli prebehnuť). Cyklus ukáže poslednú iteráciu a počet opakovaní. Pri dlhých tabuľkách je to len ukážka (8 riadkov, 30 stĺpcov). **✕ Skryť medzivýsledky** ich odstráni.

#### ⏭ Krok po kroku – skript sa po každom bloku zastaví
V záložke **▶ Spustiť** vedľa **▶ Spustiť tu** je tlačidlo **⏭ Krok po kroku**. Skript sa rozbehne a **po každom bloku najvyššej úrovne sa zastaví** (cyklus alebo podmienka sa berie ako jeden blok – zastaví sa až po nich). Zastavený blok je vľavo zvýraznený a pod ním vidíš, čo vzniklo (tabuľka, zoznam, číslo); čo sa vypísalo, je v logu. Panel v záložke ukáže, ktorý blok je hotový a ktorý ide ďalší:
- **⏭ Ďalší krok** – pustí ďalší blok (posledný krok sa volá **✓ Dokončiť**),
- **⏩ Dobehnúť do konca** – zvyšok prebehne bez zastavovania,
- **⏹ Zastaviť** – skript sa ukončí.
Hodí sa, keď výsledok nesedí a chceš nájsť blok, v ktorom sa dáta pokazili. Blok, ktorý sa práve vykonáva, nejde zrušiť v polovici – Zastaviť ukončí celý skript. Skript v PowerFactory (runtime ⚡) sa krok po kroku nespúšťa.
#### 🎓 Lekcie skriptovania
Na prázdnej stránke staviteľa (alebo v menu **⋯ → Lekcie skriptovania**) je sedem krátkych lekcií (3 – 10 min): **1. Prvý skript**, **2. Výpočet a premenné**, **3. Hodnoty z CSV**, **4. Všetky súbory v priečinku** (cyklus), **5. Graf z CSV**, **6. Vlastný Python kód** a **7. Vlastný skript na úlohu z práce**.
Lekcia sa robí priamo v editore: nad programom je **karta lekcie** s aktuálnym krokom. Krok sa odškrtne sám, keď ho spravíš (pridáš blok, vyplníš pole, skript sa spustí, uloží) – ak niečo vymažeš, karta sa vráti o krok späť. Tlačidlá: **👀 Ukáž mi** (appka krok spraví za teba, aby si videl, ako vyzerá), **💡 Nápoveda**, **Preskočiť**, **✕ Ukončiť lekciu**.
Lekcie 1, 2 a 6 nepotrebujú žiadne súbory. Lekcia 3 ponúkne **Vytvoriť ukážkový CSV** (stĺpce t, U, I – pokles a návrat napätia) – uložíš ho kam chceš a vyberieš ho pri spustení. Lekcia sa začína od prázdneho skriptu (ak máš rozpracovaný, appka sa opýta, či ho zahodiť). Hotové lekcie sa označia ✅, postup sa dá vynulovať.

#### Opíš, čo chceš (bez AI, bez internetu)
Na prázdnej stránke napíš po slovensky alebo anglicky, čo potrebuješ – napr. *„spoj všetky csv z priečinka a spravi graf“* – a **Navrhnúť** poskladá reťaz blokov z kľúčových slov (priečinok, csv / excel, spojiť, filter, zoradiť, maximum / minimum / priemer / súčet / počet, graf, report, uložiť, PowerFactory). Návrh uvidíš ako zoznam krokov; **Použiť návrh** ho vloží a upravíš ho ako každý iný skript. Nepozná nič nad rámec týchto slov – vtedy napíše, ktoré slová skúsiť.

#### Zmeniť skript opisom (lokálna AI)
Keď je zapnutá lokálna AI a v skladačke je už nejaký skript, nad blokmi je riadok **✨ Zmeniť opisom**. Napíš, čo sa má zmeniť – napr. *„pridaj export do Excelu“*, *„zoraď podľa stĺpca P zostupne“*, *„vyhoď posledný krok“* – a **Navrhnúť zmenu** ukáže zoznam zmien: **➕ pridať** blok (za ktorý krok), **✎ zmeniť** hodnoty bloku (pôvodná → nová) alebo **🗑 vymazať** blok. Nič sa nezmení, kým nestlačíš **Použiť zmenu**; potom ju vrátiš tlačidlom **Späť**. AI vyberá len existujúce bloky a jednoduché hodnoty (text, číslo, áno/nie, voľba zo zoznamu, existujúca premenná) – vzorce, vlastný kód, cesty a názvy výstupných premenných nikdy nenastavuje. Blok, ktorého výsledok používa iný krok, sa nevymaže. Je to malý lokálny model: zmenu si skontroluj.

#### Report do Wordu / HTML
Skupina blokov **Report**: **Do reportu: text** (nadpis / odsek), **hodnota** (riadok „názov: hodnota“ z premennej), **tabuľka** (prvých N riadkov), **obrázok** (PNG z výstupného priečinka – rovnaký názov súboru ako v bloku Graf) a **Uložiť report**. Formát: **Word (.docx)** (nadpisy, tabuľka s mriežkou, obrázky na šírku strany; funguje bez Wordu aj bez ďalších balíčkov) alebo **HTML** (jeden súbor aj s obrázkami – v prehliadači Ctrl+P → PDF). Hotový recept: **Report z CSV (Word)**.

#### Plánovač (⏱ v Skriptoch)
**⏱ Plánovač skriptov** spúšťa skript sám: **každý deň** o zadanej hodine (voliteľne len v pracovné dni) alebo **keď v priečinku pribudne / zmení sa súbor** (napr. `*.csv`; spustí sa, až keď je súbor pár sekúnd nezmenený, a súbory, ktoré skript sám vytvorí, ho znova nespustia). Úloha môže použiť **hodnoty projektu** (pozri nižšie). **▶** spustí úlohu hneď; pri každej je posledný výsledok. Beží **lokálne, kým je appka otvorená** (zmeškaný denný beh sa urobí pri otvorení); nič sa neposiela na internet. Skripty PowerFactory sa takto nespúšťajú.

#### Projekt ↔ skript (spustenie z karty projektu)
V paneli vstupov skriptu vyber **📁 Projekt**: priečinky sa vyplnia priečinkom projektu (výstupný priečinok nie) a všetky hodnoty sa **pamätajú pre tento projekt**. Na **karte projektu** (Projekty) sa potom objaví **🧩 Skripty** s tlačidlom ▶ pri každom skripte – spustí ho s uloženými hodnotami a ukáže ✓ / ⚠ s posledným riadkom výstupu (ak niečo chýba, otvorí Skripty).

#### Zdieľaná knižnica blokov
**⭐ Moje bloky → 🔗 Zdieľaná knižnica → Priečinok so zdieľanými blokmi** – vyber priečinok (napr. na OneDrive), ktorý používa celý tím. Každý blok je jeden súbor `*.pmblock.json`. Bloky z priečinka sa ukážu vo výbere blokov so značkou 🔗 *zdieľaný*; **↗ Zdieľať** zapíše tvoj blok do priečinka, úprava zdieľaného bloku prepíše jeho súbor, 🗑 ho zo zdieľaného priečinka odstráni (do koša). Skript má kópiu použitých blokov v sebe, takže funguje aj bez priečinka.

### Porovnanie dvoch behov
Po každom behu skriptu appka uloží **vstupy, výstup a výsledné súbory** (grafy PNG/SVG, tabuľky CSV/Excel, JSON, malé textové súbory z výstupného priečinka `# @pm output`). Beh sa ukáže v okne **⇄ Behy a porovnanie** (spustené ručne, plánovačom aj z karty projektu).
Tlačidlo **⇄ Porovnať posledné dva behy** (alebo **⋯ pri behu → Porovnať s predošlým / s najnovším**) otvorí porovnanie A ↔ B – behy A aj B môžeš v hornej lište zmeniť. Karty:
- **📊 Tabuľky** – každý súbor (pri Exceli každý hárok) zvlášť; riadky sa spárujú podľa prvého stĺpca (alebo podľa poradia, alebo podľa stĺpca, ktorý vyberieš). Zmenená bunka ukáže novú hodnotu, rozdiel a percentá; pridané a odstránené riadky/stĺpce sú označené. **Tolerancia** (0,01 – 5 %) skryje nepodstatné zmeny, **Len zmeny** skryje rovnaké riadky.
- **🖼 Grafy** – *Vedľa seba*, *Posuvník* (ťaháš hranicu medzi A a B) alebo *Rozdiel* (biela = rovnaké, farebné miesta sa líšia).
- **🎛 Vstupy** – ktoré hodnoty vo formulári boli iné.
- **🖥 Výstup** – riadky výstupu skriptu a textové súbory, čo pribudlo (+) a čo zmizlo (−).
Pri behu môžeš dať **názov**, **📌 pripnúť** (nezmaže sa) alebo ho zmazať. Appka drží posledných 10 nepripnutých behov skriptu; kópie výsledkov sú v dátovom priečinku (`script-runs`), max. 24 MB na beh, nič sa neposiela von.

### Výsledky ako tabuľka do Wordu
Pri behu: **⋯ → 📋 Skopírovať výsledky ako tabuľku do Wordu…** (ponuka je, keď beh uložil CSV / Excel / JSON). Otvorí sa okno s tabuľkou z výstupu skriptu (pri viacerých súboroch a hárkoch ju vyberieš hore):
- **Jednotky** appka prečíta z hlavičky – `U [kV]`, `P (MW)`, `Q_Mvar`, `f / Hz` – a zapíše ich ako `U [kV]` (alebo do samostatného riadku pod hlavičkou). Zlú alebo chýbajúcu jednotku prepíšeš v stĺpci **Jednotka**; hlavičku v stĺpci **Hlavička** (podčiarkovníky sa nahradia medzerou).
- **Zaokrúhlenie** je pre každý stĺpec iné podľa jednotky (kV 2, MW 2, A 0, % 1, p.u. 3 …); bez jednotky sa vyberie z hodnôt (celé čísla 0, inak 1 – 3 miesta). V stĺpci **Desatinné miesta** zvolíš vlastné. Zaokrúhľuje sa matematicky (1,005 → 1,01), text a „n/a“ zostanú, ako sú.
- **Desatinná čiarka** alebo bodka, medzera v tisícoch, zarovnanie čísel, celá mriežka alebo len vodorovné čiary, nepovinný titulok („Tabuľka 3: …“) a výber stĺpcov.
- **🖨 Tlač / PDF** dá tú istú tabuľku (jednotky, zaokrúhlenie, názvy stĺpcov) na A4: náhľad, **🖨 Tlačiť**, uloženie ako PDF alebo Excel. Tabuľka sa na ďalších stranách začína znova hlavičkou, dole je názov a číslo strany; tlačí sa najviac 3000 riadkov.
- **📋 Kopírovať do Wordu** dá do schránky HTML tabuľku – vo Worde ju vložíš Ctrl+V ako skutočnú tabuľku (orámovaná, tieňovaná hlavička), v Exceli ako bunky. **⧉ Kopírovať ako text** dá tabulátorom oddelený text. Náhľad ukazuje prvých 40 riadkov, kopíruje sa celá tabuľka. Nastavenie sa pamätá pre ďalšie behy rovnakého skriptu.
### Kontrola pred spustením (🔍)
Pri ▶ (na stránke Skripty aj v builderi, záložka Spustiť) je okienko **Kontrola pred spustením**. Skript sa pritom **nespúšťa** – číta sa len jeho text a v Pythone sa overí, či existujú balíčky a súbory. Okamžite (bez Pythonu) ukáže: `input()` (čaká na klávesnicu – skript sa zasekne), `plt.show()`, `while True` bez `break`, cestu typu `"C:\temp\x.csv"` v bežnom reťazci (`\t` je TAB), `import powerfactory` v skripte, ktorý beží v obyčajnom Pythone, a balík, ktorý nie je v `# @pm needs`. Tlačidlo **Skontrolovať** pridá kontrolu v skutočnom Pythone: chybu v zápise (riadok), nenainštalovaný balík (s tlačidlom **📦 Doinštalovať**), meno, ktoré sa nikde nedefinuje (preklep), vybraný vstupný súbor alebo priečinok, ktorý neexistuje, a pri CSV aj **stĺpce, oddeľovač a kódovanie**: upozorní, keď skript číta stĺpec, ktorý v tabuľke nie je (alebo je len inak napísaný), alebo `read_csv` nemá `sep` / `encoding`, ktoré súbor potrebuje.
Pred ▶ sa kontrola spustí sama (vypnúť: zaškrtávacie políčko v okienku); ak nájde **chybu** (⛔), ukáže zoznam a spýta sa, či spustiť aj tak. Upozornenia (⚠) nezastavia nič. Keď je zapnutá lokálna AI (Nastavenia → AI), je tu aj **✨ Prečítať AI** – model skript prečíta a povie po ľudsky, čo ešte asi zlyhá a ako to opraviť. Každý jeho tip musí ukazovať na skutočný riadok a môže použiť len mená a čísla, ktoré sú v skripte alebo v tabuľke; ostatné sa zahodia. Je to tip, nie istota; kód AI nikdy nespúšťa.
### Spustiť pre viac prípadov (🗂)
Keď chceš ten istý skript pustiť pre **viac variantov vstupov** (napr. výkon 5, 10, 15 MW alebo zima / leto), použi box **🗂 Viac prípadov** → **Spustiť pre viac prípadov…**. Skript prebehne pre každý prípad zvlášť a výsledky skončia v **jednej tabuľke**.
1. **＋ Vstup** – vyber vstup, ktorý sa medzi prípadmi mení (môže ich byť viac). Všetky ostatné vstupy sa berú z formulára skriptu.
2. **＋ Prípad** pridá riadok (s hodnotami z formulára), napíšeš hodnoty a názov prípadu. Rýchlejšie: **🔢 Rozsah hodnôt…** (od – do – krok vytvorí riadok za každú hodnotu) alebo **📋 Vložiť z Excelu…** (skopíruj tabuľku s hlavičkou – názvy vstupov – a vlož ju).
3. **▶ Spustiť N prípadov** – prípady bežia jeden po druhom, **⏹ Zastaviť** ukončí dávku. Zlý zápis (napr. text namiesto čísla) appka ukáže ešte pred spustením.
Výsledky sú riadky výstupu tvaru `názov = číslo` alebo `názov: číslo` (napr. `U_bus1 = 1.05`, `Straty: 0.52 MW`); ak sa názov v prípade opakuje, platí posledný. Tabuľka má stĺpce: prípad, meniace sa vstupy, všetky nájdené výsledky a stav. Limity napísané pri **Výstupe** (📊 Čo vyšlo) sa použijú aj tu – hodnota mimo limitu je červená. Nevydarený prípad má stav *nevyšlo* (klik ukáže posledné riadky výstupu) a dávka pokračuje, alebo sa zastaví pri prvej chybe, ak to zaškrtneš.
**⧉ Kopírovať tabuľku** ju vloží ako tabuľku do Excelu aj Wordu, **💾 Uložiť CSV** ju uloží. Každý prípad má (ak je nastavený výstupný priečinok) **vlastný podpriečinok** v priečinku „Batch …“, takže sa výsledky neprepisujú. Dávka sa nezapisuje do histórie behov; appka drží tabuľku poslednej dávky skriptu. Hodnoty mimo limitov v **tabuľkách výsledkov** (CSV / Excel) prípadu sa započítajú do stavu (*OK (2⚠)*, klik ukáže ktoré).

#### Viac prípadov pre PowerFactory skript
Pri skripte, ktorý beží v PowerFactory, je to isté okno, ale appka nespúšťa skript pre každý prípad zvlášť – PowerFactory si ho pustí sám. Tlačidlo **▶ Pripraviť pre PowerFactory** zapíše **jeden skript pre všetky prípady** do súboru, ktorý spúšťa PowerFactory (ten istý skript „Project Manager“ ako pri jednom spustení – jednorazové prepojenie je v karte *Spustiť v PowerFactory*). V PowerFactory ho spusti (Execute); skript prebehne všetky prípady za sebou (chyba jedného prípadu nezastaví ostatné, alebo sa zastaví, ak zaškrtneš *Zastaviť pri prvej chybe*) a po každom zapíše výsledky do súboru `pm_batch_results.json` v priečinku dávky. Appka ho číta každé 2 s, takže **tabuľka sa plní sama**; **⏹ Prestať čakať** ukončí čakanie (PowerFactory sa tým nezastaví). Ak je v karte *Spustiť v PowerFactory* vyplnené *engine* (cesta a projekt), je tam aj **▶ Spustiť v PF bez okna (engine)** – appka spustí všetky prípady v engine móde a tabuľka sa naplní rovnako. Výsledky sú riadky, ktoré skript vypíše (`print` aj `app.PrintPlain / PrintInfo / PrintWarn / PrintError`) v tvare `názov = číslo`. **Netestované v skutočnom PowerFactory** (overené len proti simulovanému modulu `powerfactory`).

### Keď niečo nejde
Pod výstupom sa ukáže **💡 Čo sa stalo** – chyba po ľudsky (chýbajúci balíček, zlá cesta, súbor otvorený v Exceli, chýbajúci stĺpec …). Pri chýbajúcom balíčku je tlačidlo **📦 Doinštalovať**; balíčky, ktoré skript potrebuje (`# @pm needs`), doinštaluješ jedným klikom aj pred spustením. Cesta k Pythonu je schovaná pod **⚙ Nastavenie Pythonu** – bežne ju netreba.

### Čo vyšlo (📊)
Po **úspešnom** behu je pod výstupom box **Čo vyšlo**. Do **Limitov** (nepovinné) napíš jeden limit na riadok, napr. `U 0.9 .. 1.1`, `I_line <= 100`, `THD < 5`. Program nájde v logu riadky `názov = číslo` (napr. `U_bus1 = 1.07`) a **hneď** ukáže hodnoty mimo limitu (⚠). Limit, ktorý sa v logu nenašiel, je označený **?** – nie je to „OK“, nič sa nekontrolovalo. Kontrolu robí kód, nie AI, a funguje aj bez nej. Tlačidlá **+ Napätie / + Zaťaženie / + Skrat** pridajú typický limit (uprav hodnotu a názov podľa toho, čo skript vypisuje) a riadok logu s hodnotou mimo limitu je **červený** priamo vo výstupe.
Keď je zapnutá lokálna AI, krátke zhrnutie (3–5 viet: čo sa počítalo, najdôležitejšie čísla, čo si žiada pozornosť; **zopakuje** kontrolu limitov) sa vytvorí **samo** po každom úspešnom behu – bez kliknutia, aj pri behoch z plánovača alebo z karty projektu. Uloží sa k behu, takže ho vidíš aj v **Behoch a porovnaní** (spolu s „mimo limitov: n“). Čísla v texte, ktoré nie sú v logu, sa označia varovaním. Vypnúť to môžeš políčkom **Zhrnúť automaticky po každom behu** (model sa inak po behu načíta sám); vtedy zostane tlačidlo **✨ Zhrň výsledok**. Limity sa pamätajú pri skripte.
Limity sa kontrolujú aj v **tabuľkách výsledkov** (CSV, Excel), ktoré beh zapísal do výstupného priečinka (alebo jeho podpriečinka „Batch …“): stĺpec, v ktorého hlavičke je názov limitu ako celé slovo (napr. `U [pu]`, `m:u` alebo `U_bus` pre limit `U`), sa skontroluje celý; riadok je pomenovaný podľa prvého textového stĺpca. Ukáže sa, z ktorého súboru hodnota je. Prázdne bunky a text sa preskočia, limit bez stĺpca aj bez riadku v logu je **?**. Kontrolujú sa súbory zapísané počas tohto behu (najviac 12, do 8 MB); pri behoch z plánovača a z karty projektu sa kontrola uloží aj s behom.

### Čo to robí? (❔)
Pri každom bloku v skladačke je tlačidlo **❔**. Ukáže, na čo blok je, jeho nastavenia slovami, **premenné, ktoré vytvorí**, a **Python tohto bloku** (rozbaľ „🐍“). Funguje bez AI. S AI je tlačidlo **✨ Vysvetli jednoducho**: model v pár vetách opíše presne tento blok s tvojimi nastaveniami. Vety s číslom, ktoré v nastaveniach nie je, sa vypustia; odpoveď je len text, nič sa nespúšťa.

### Čo znamená toto číslo? (klik na číslo alebo graf)
Po **úspešnom** behu sú čísla vo výstupe **podčiarknuté bodkami** (`U_bus3 = 1.08 pu`, aj čísla v tabuľke, ktorú skript vypíše). Klikni na číslo a pod výstupom sa otvorí **karta**: čo to pravdepodobne je (odhad z názvu a jednotky – označený ako odhad), či je v **tvojich limitoch** (tie z boxu *Čo vyšlo*), ako sa **porovnáva s ostatnými podobnými hodnotami** toho istého behu (min, medián, max, „je ďaleko od ostatných“) a čo bolo v **minulom behu** toho skriptu. Toto všetko počíta **program** (nie AI), takže to vidíš hneď a aj bez AI. Význam „nezvyčajné“ je vždy len voči **tvojim dátam** – čo je v tvojom projekte normálne, určuje norma alebo projekt, nie appka.

S lokálnou AI (Nastavenia → AI) pribudne pár viet slovami pre začiatočníka. AI dostane len tieto fakty, vety s číslom, ktoré vo faktoch nie je, sa vyhodia. Pri samostatnom stĺpci čísel (napr. pod riadkom `Line loading:`) sa názov stĺpca použije aj na limity.

Pri **grafe** (box *Grafy z výstupného priečinka*) je tlačidlo **❔ Čo znamená graf**. AI obrázok nevidí – číta **tabuľku dát vedľa neho** (CSV / Excel v tom istom priečinku, najprv s rovnakým menom: `plot_1.png` + `plot_1.csv`; inú tabuľku vyberieš v zozname). Program z nej spočíta pre každý stĺpec min / max (a kde), priebeh (rastie / klesá / kolíše), veľké skoky a hodnoty mimo limitov. Ak skript tabuľku neukladá, graf sa vysvetliť nedá – pridaj do skriptu zápis CSV.
