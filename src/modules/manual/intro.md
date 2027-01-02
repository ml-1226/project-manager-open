## Úvod a ovládanie

Project Manager je lokálna aplikácia pre projekty štúdií (grid code compliance, PowerFactory). Všetko beží na tvojom počítači – dáta sú obyčajné súbory v priečinku s dátami, na internet sa nič neposiela (výnimkou je len kontrola aktualizácií, ak ju zapneš).

### Hlavné časti

| Časť | Na čo |
|---|---|
| Ľavý panel | menu, hľadanie (Ctrl+K), rýchla úloha, zoznam projektov (podľa klienta); dole Dokumentácia, Nastavenia, stopky ▶, stav Thunderbirdu, tlačidlo aktualizácie |
| Dnes | ranný súhrn, Inbox, Môj deň, úlohy, míľniky, stretnutia, termíny z mailov, kalendár, hodiny tohto týždňa |
| Projekty | karty projektov, v projekte Prehľad / Úlohy / Vstupy / Document control / Poznámky / Compliance / Simulácie / Pripomienky / Súbory / Tabule |
| Úlohy | kanban všetkých úloh |
| Plán | karty Kalendár, Časová os, Vyťaženie |
| Hodiny a prehľady | karty Hodiny, Týždenný prehľad, Podklad k faktúre, Štatistiky |
| Poznámky | karty Poznámky, Tabule, Znalosti |
| Dokumenty | karty Súbory, Odovzdané dokumenty, Knižnica noriem |
| Kontakty | ľudia a firmy |
| Nástroje | iba tie, ktoré si pridáš (pozri nižšie) |
| Dokumentácia | tento návod (vľavo dole pri Nastaveniach) |

### Menu a záložky

Menu má sedem položiek. Súvisiace stránky sú v jednej položke so záložkami navrchu: **Projekty** (Projekty, Kontakty), **Plán** (Kalendár, Týždeň, Časová os …), **Hodiny a prehľady**, **Poznámky a dokumenty** (Poznámky, Tabule, Znalosti, Súbory …). Zriedka používané záložky (Vyťaženie, Mapa projektov, Trackery, Podklad k faktúre, Odovzdané dokumenty, Knižnica noriem) sú schované za **⋯** vpravo od záložiek; aktívna záložka ostane viditeľná. Všetko sa nájde aj cez `Ctrl+K`.

Nastavenia majú sedem kategórií: Aplikácia, Vzhľad, Súbory a dáta, Pošta a kalendár, AI, Exporty a farby, Moduly a skripty. Zriedka používané možnosti vzhľadu (mierka, sklo, grafy, stĺpce, animácie) sú v zbalenom paneli **Vzhľad – rozšírené**.

### Nástroje v menu

Nástroje sú predvolene skryté, aby menu zostalo prehľadné. Pod nadpisom **Nástroje** klikni na **＋ Pridať nástroj** a zapni, čo používaš:

- **Vstavané** – Diagramy, Výpočet káblov, External Grid, Droop / LFSM, Prepočty sietí, Converter, Skripty.
- **Skripty** – ktorýkoľvek skript ako samostatný nástroj (vlastná ikona a názov). Pridáš ho aj v Skriptoch cez **⋯ → 📌 Pridať ako nástroj**.

Odobrať: **pravý klik** na nástroj v menu (s možnosťou **Späť**). Skryté nástroje nájdeš aj tak cez `Ctrl+K`.

### Ctrl+K – hľadanie a príkazy

`Ctrl+K` hľadá všade (projekty, úlohy, poznámky aj ich text, normy aj text PDF, kontakty, hodiny …) a spúšťa **príkazy** – napíš napr. „nová úloha“, „firemné farby“, „záloha“, „zapísať hodiny“. Filtre: `p:názov` = len jeden projekt, `t:` úlohy, `n:` poznámky, `s:` normy, `k:` znalosti, `c:` kontakty a otázky, `h:` hodiny, `m:` pripomienky, `i:` vstupy, `d:` dokumenty (napr. `p:hill t: FRT`).

### Klávesové skratky

Klávesa **?** (alebo **F1**, alebo **Ctrl+/** – aj keď práve píšeš do poľa) ukáže **všetky skratky na jednom mieste**, rozdelené podľa stránok a nástrojov; do poľa hore môžeš napísať časť názvu alebo klávesu a zoznam sa zúži. Zoznam sa skladá sám z toho, čo sú zapnuté moduly, takže nikdy neukazuje skratku, ktorá nefunguje.

Pravidlá, podľa ktorých sú skratky v celej appke rovnaké:

- `Ctrl+písmeno` = základ appky (hľadanie, menu, nová úloha, nastavenia).
- `Ctrl+Shift+písmeno` = nástroj alebo modul (stopky, kalkulačka, Inbox, Fokus, diktovanie, AI asistent …).
- `Alt+←` / `Alt+→` = predošlé / ďalšie obdobie alebo krok v histórii (mesiac, týždeň, priečinky); `Alt+↑` / `Alt+↓` = predošlá / ďalšia položka (úloha v paneli, nadradený priečinok).
- `Esc` zatvára **vždy len vrchné okno** – keď je nad dialógom otvorená nápoveda alebo výber, prvý Esc zavrie len ju.
- `Ctrl+Enter` potvrdí otvorený dialóg (hlavné tlačidlo) aj z viacriadkového poľa.

Najdôležitejšie:

| Skratka | Akcia |
|---|---|
| `Ctrl+K` | hľadať a príkazy |
| `Ctrl+N` | rýchla úloha |
| `Ctrl+F` | presunie kurzor do poľa hľadania na stránke |
| `Ctrl+,` | Nastavenia |
| `?` / `F1` / `Ctrl+/` | všetky skratky |
| `Ctrl+Shift+I` | Inbox – rýchly zápis (globálne `Ctrl+Alt+I`) |
| `Ctrl+Shift+T` | spustiť / zastaviť stopky |
| `Ctrl+Shift+L` | lístky (globálne `Ctrl+Alt+L`) |
| `Ctrl+B` | zbaliť / rozbaliť ľavý panel |
| `Ctrl+Shift+D` | hustota: kompaktná / normálna / vzdušná |
| `Ctrl+1 … 9` | prepnúť na položku menu |
| `Esc` | zavrie vrchné okno / menu |
| `Ctrl+Enter` | potvrdí dialóg |

### Rozloženie boxov – Zoznam / Mriežka

Stránky s boxmi (Dnes, Prehľad projektu, Nastavenia, nástroje) majú vpravo hore prepínač:

- **☰ Zoznam** (predvolené) – boxy pod sebou.
- **▦ Mriežka** – boxy v stĺpcoch podľa šírky okna; **Stĺpce**: predvolené / Auto / max. 1–6 (predvolenú hodnotu nastavíš v Nastavenia → Vzhľad).
- **🔒 / 🔓 Úpravy** – po odomknutí ťahaním za **⠿** zmeníš poradie, v Mriežke **1 · 2 · 3** nastaví šírku boxu.
- **↺** vráti pôvodné poradie, šírky, výšky a skryté dlaždice.

**Dnes ako nástenka.** Dnes sa otvára ako mriežka dlaždíc (prepínačom hore vpravo sa dá vrátiť na zoznam). Po **🔓 Úpravy** má každá dlaždica: **⠿** presun, **1 · 2 · 3** šírku, **↕** výšku (auto → S → M → L, obsah sa v dlaždici posúva) a **✕** skrytie. Skrytú dlaždicu vrátiš cez **＋ Pridať dlaždicu** v lište. Rozloženie sa pamätá.

### Spoločné ovládanie

- **⋯** pri položke otvára menu so správou (premenovať, duplikovať, vymazať …).
- Vymazané veci idú do **koša** – hneď po zmazaní je v hlásení **↶ Späť**. **🕘** ukáže predošlé verzie záznamu.
- **📁 Uložené ▾** v nástrojoch ukladá pomenované sady vstupov (aj k projektu).
- Väčšina polí sa ukladá sama pri písaní. Tabuľky s číslami berú aj desatinnú čiarku; blok buniek z Excelu vložíš `Ctrl+V`.
- Súbory môžeš z Windows **pretiahnuť** na projekt, do Knižnice noriem alebo do Súborov.
