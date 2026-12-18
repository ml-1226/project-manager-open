# Kôš a zálohy

## Kôš
Všetko, čo vymažeš (úlohy, poznámky, lístky, projekty, udalosti, dokumenty…), sa najprv presunie do **koša aplikácie**.

- Hneď po vymazaní sa dole zobrazí hláška **„Vymazané: … ↶ Späť“** – kliknutím sa záznam vráti.
- Neskôr ho nájdeš v **Nastavenia → Dáta → Kôš**, odkiaľ ho obnovíš alebo natrvalo vymažeš.
- Vymazanie projektu je v koši jedna položka – obnovením sa vráti projekt aj jeho úlohy a prepojenia.
- Kôš drží záznamy **30 dní** (dá sa zmeniť na 7 – 90 dní), staršie sa pri spustení zmažú natrvalo.

## Automatické zálohy
Desktopová aplikácia raz denne pri spustení skopíruje celý priečinok dát do jeho podpriečinka **`_backups`** (program nič nedrží mimo priečinka dát; zálohy sa do ďalších záloh ani do kópií priečinka nekopírujú). Zálohy z verzií do 1.0.3 (`%APPDATA%\sk.lukacin.projectmanager\backups`) sa pri prvom spustení presunú sem. Ponechá sa posledných 14 záloh (nastaviteľné).

- **Zálohovať teraz** – okamžitá záloha.
- **Obnoviť** – dáta sa prepíšu stavom zo zálohy. Aktuálny stav sa predtým uloží ako záloha „pred-obnovou“, takže sa obnova dá vrátiť.
- **Kópia vedľa priečinka dát** – pôvodná ručná záloha (priečinok „… backup dátum“ vedľa priečinka dát).
