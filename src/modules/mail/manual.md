## Thunderbird a maily

Doplnok **Project Manager** v Thunderbirde triedi maily do projektov a posiela appke (len lokálne, 127.0.0.1) termíny, stretnutia a prílohy.

### Prepojenie

1. Nastavenia → Thunderbird – nainštaluj priložený doplnok (🧩 Pridať do Thunderbirdu).
2. V Thunderbirde: Project Manager → Nastavenia → Desktop aplikácia → zapnúť, zadať **kód** a **port** z appky.
3. Stav prepojenia je vľavo dole (zelená bodka = pripojený); ⚙ vedľa neho otvorí nastavenia doplnku priamo z appky.

Prepojenie počúva iba na 127.0.0.1 a odmieta požiadavky z webových stránok (hlavička `Origin` http/https) aj z cudzích názvov hostiteľa (ochrana pred DNS rebindingom). Veľké telá požiadaviek (prílohy) prijme len s platným kódom.

### Čo z toho máš

| Funkcia | Kde |
|---|---|
| Termíny z mailov | Dnes, Prehľad projektu, časová os; ☑ odklikneš ako hotové, dvojklik = upraviť / skryť |
| Stretnutia | Dnes (Pripojiť), Prehľad projektu, pripomienka pred začiatkom |
| Posledné dokumenty | prílohy projektu – otvoriť mail, otvoriť / stiahnuť prílohu do priečinka projektu |
| Čakám na odpoveď | odoslané maily bez odpovede (odhad doplnku podľa vlákna) **plus vlastné položky** (＋ Pridať): na čo čakáš, od koho, kedy, pripomenúť, poznámka; ✓ Odpovedali |

### Triedenie do priečinkov (doplnok 5.23)
- Do priečinka projektu sa **presúvajú len prijaté maily**, a to len do **prvého** projektu, ktorý sedí. Ďalšie projekty dostanú iba štítok.
- **Odoslané maily sa nekopírujú** – zostanú v Odoslaných, dostanú len štítok projektu.
- **Duplicitné maily**: pravý klik na priečinok → *Project Manager: vymazať duplicitné maily* – priečinok s podpriečinkami alebo celý účet. Najprv ukáže, koľko a kde, potom ich presunie do **Koša** (ponechá jeden, prednostne v Odoslaných / Doručených).

### Úloha z e-mailu (✨)
- V Thunderbirde vyber e-mail a v appke daj **Ctrl+K → „Úloha z vybraného e-mailu“**, alebo klikni na **✨** pri termíne z mailu na stránke Dnes. Thunderbird pošle appke text jedného mailu (predmet, odosielateľa, začiatok textu, dátumy v texte a projekt podľa pravidiel doplnku).
- Otvorí sa **návrh úlohy**: názov, projekt, termín a poznámka (zhrnutie). Bez AI ho robia pravidlá (predmet bez „Re:“, projekt podľa pravidiel doplnku, prvý nájdený dátum). So zapnutou **AI** (Nastavenia → AI) model **iba vyberá zo zoznamu** – projekt z tvojich projektov a termín z dátumov nájdených v maili (alebo „žiadny“) – a napíše krátky názov a zhrnutie. Vymyslieť projekt ani dátum nevie. Pri každom poli vidíš, odkiaľ je (pravidlá / AI / AI = pravidlá / upravené); ak sa AI a pravidlá líšia v projekte, AI ho len ponúkne.
- **Nič sa nevytvorí samo** – úloha vznikne až kliknutím na „Vytvoriť úlohu“. Text mailu sa spracúva len v pamäti (nezapisuje sa na disk ani do logu) a nikam sa neposiela; úloha si uloží len odkaz na mail (id, predmet, odosielateľ).
