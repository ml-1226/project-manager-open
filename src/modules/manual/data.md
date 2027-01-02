## Dáta, zálohy a nastavenia

### Kde sú dáta

Priečinok s dátami (predvolene `Dokumenty\Project Manager Data`, často v OneDrive) vidíš v **Nastavenia → Dáta a zálohy**. Obsahuje JSON súbory kolekcií (projekty, úlohy, vstupy, …), poznámky ako `.md`, tabule ako `.excalidraw`, knižnicu skriptov `scripts\library` a vlastné moduly `modules`.

| Tlačidlo | Čo robí |
|---|---|
| Otvoriť | otvorí priečinok |
| Zmeniť… | presunie dáta inam (napr. do OneDrive / sieťového disku) |

Zálohy, kôš a históriu zmien popisuje kapitola **Kôš a zálohy**.

### Nastavenia

Nastavenia majú vľavo kategórie a hore hľadanie:
- **Všeobecné** – zatvoriť do lišty, spustiť po štarte Windows, globálne skratky (rýchla úloha, lístky, Inbox), pripomienky.
- **Vzhľad** – téma, farba, rozloženie (Klasik / Pokoj / Pracovná plocha / **Štúdio** – tmavý rám, svetlé plátno, plochý čistý štýl), priehľadnosť (Mica / Acrylic), mierka, grafy (svetlé / tmavé), mriežka, animácie, meno a emoji.
- **Vzhľad** – téma, **farebná téma** (8 hotových ladených tém – Indigo, Les, Oceán, Západ slnka, Slivka, Ruža, Piesok, Grafit; po prejdení myšou sa ukáže náhľad v appke, klik ju použije a toast ponúkne **Späť**; funguje v svetlom aj tmavom režime a vo všetkých vzhľadoch; vlastná akcentová farba ostáva voľná; pri zapnutej priehľadnosti mení téma len akcent), farba, priehľadnosť (Mica / Acrylic), mierka, grafy (svetlé / tmavé), mriežka, animácie, meno a emoji.
- **Moduly** – zapnutie / vypnutie modulov, vlastné moduly (SDK).
- **Exporty a farby** – firemné farby Excel exportov, šablóna reportu do Wordu.
- **Dáta a zálohy**, **Súbory**, **Thunderbird**, **Kalendár**, **Lístky**, **Python**, **Aktualizácie** – viď príslušné kapitoly.

### Program a zdrojový kód

Zdrojový kód, Thunderbird doplnok a zoznam zmien (`CHANGELOG.md`) sú v GitHub repozitári. Vstavaný Python (priečinok `python` vedľa exe) v repozitári nie je – je v plnom zipe a pri bežných aktualizáciách sa nemení.

### Keď niečo nevyjde

Prázdna stránka a chyba ti vždy povedia, **čo sa stalo a čo kliknúť ďalej** – tlačidlo pod textom (napr. *Nový projekt*, *Zrušiť filter*, *Skúsiť znova*). Pri chybe je pod textom **Podrobnosti** s pôvodným hlásením.

| Hlásenie | Najčastejšia príčina | Čo spraviť |
|---|---|---|
| Súbor používa iný program | Excel, Word, OneDrive alebo antivírus drží súbor | zavri ho tam alebo chvíľu počkaj a skús znova – nič sa neprepísalo |
| Windows nepovolil zápis | priečinok bez práva zápisu | vyber priečinok v Dokumentoch |
| Priečinok alebo súbor sa nenašiel | bol presunutý, premenovaný, disk odpojený | vyber ho znova |
| Thunderbird nie je prepojený | Thunderbird nebeží alebo nemá doplnok | spusti ho (Nastavenia → Thunderbird) |
| Chýba internet | iba kontrola aktualizácií ho potrebuje | appka funguje offline, skús neskôr |
| Táto časť appky narazila na chybu | chyba v jednej stránke | dáta sú v poriadku – *Skúsiť znova* alebo *Obnoviť okno* |
