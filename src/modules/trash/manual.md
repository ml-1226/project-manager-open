# Kôš a zálohy

## Kôš
Všetko, čo vymažeš (úlohy, poznámky, lístky, projekty, udalosti, dokumenty…), sa najprv presunie do **koša aplikácie**.

- Hneď po vymazaní sa dole zobrazí hláška **„Vymazané: … ↶ Späť“** – kliknutím sa záznam vráti.
- Neskôr ho nájdeš v **Nastavenia → Súbory a dáta → Kôš**, odkiaľ ho obnovíš alebo natrvalo vymažeš.
- Vymazanie projektu je v koši jedna položka – obnovením sa vráti projekt aj jeho úlohy a prepojenia.
- Kôš drží záznamy **30 dní** (dá sa zmeniť na 7 – 90 dní), staršie sa pri spustení zmažú natrvalo.

## Automatické zálohy
Desktopová aplikácia podľa nastavenia skopíruje celý priečinok dát do jeho podpriečinka **`_backups`** (program nič nedrží mimo priečinka dát; zálohy sa do ďalších záloh ani do kópií priečinka nekopírujú). Zálohy z verzií do 1.0.3 (`%APPDATA%\sk.lukacin.projectmanager\backups`) sa pri prvom spustení presunú sem. Ponechá sa posledných 14 záloh (nastaviteľné).

**Nastavenia → Súbory a dáta → Automatické zálohy**

| Čo | Ako |
|---|---|
| **Zálohovať** | každú hodinu / 6 / 12 hodín / **raz denne** (predvolené) / každé 3 dni / raz týždenne. Kontrola prebieha pri spustení a potom každú hodinu, kým aplikácia beží |
| **Posledná záloha** | kedy a pred koľkými hodinami; ⚠ keď je záloha staršia než dva intervaly + deň alebo posledný pokus zlyhal (aj s dôvodom) |
| **Druhé miesto** | USB / externý disk / sieťový disk **alebo priečinok, ktorý synchronizuje OneDrive** – najnovšia záloha sa tam skopíruje (cez dočasný priečinok `.partial`, takže nedokončená kópia sa nikdy nepočíta). Program nič nenahráva do cloudu, kopíruje len do priečinka; OneDrive ho zosynchronizuje sám. Keď miesto nie je pripojené, stav ukáže ⚠ a skopíruje sa až po pripojení. Miesto nesmie ležať v priečinku dát |
| **Zálohovať teraz** | okamžitá záloha |
| **Obnoviť** | dáta sa prepíšu stavom zo zálohy – aj zo **zálohy na druhom mieste** (zoznam „Na druhom mieste“). Aktuálny stav sa predtým uloží ako záloha „pred-obnovou“, takže obnova sa dá vrátiť |
| **Kópia vedľa priečinka dát** | pôvodná ručná záloha (priečinok „… backup dátum“ vedľa priečinka dát) |

Zálohy sa vytvárajú po jednej (hodinová kontrola, tlačidlo a obnova sa neprekrývajú). Z druhého miesta sa mažú len staré priečinky s názvom `rrrr-mm-dd-hh-mm`, iné súbory a priečinky sa nedotknú.
