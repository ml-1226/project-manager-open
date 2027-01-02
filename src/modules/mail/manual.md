## Thunderbird a maily

Doplnok **Project Manager** v Thunderbirde triedi maily do projektov a posiela appke (len lokálne, 127.0.0.1) termíny, stretnutia a prílohy.

### Prepojenie

1. Nastavenia → Pošta a kalendár → Thunderbird – nainštaluj priložený doplnok (🧩 Pridať do Thunderbirdu).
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

### Návrh odpovede na e-mail (✉)
**Ctrl+K → „Návrh odpovede na vybraný e-mail“** (alebo tlačidlo **Navrhnúť odpoveď** v dialógu Úloha z e-mailu). Vyber projekt a appka napíše **krátku odpoveď zo stavu projektu**: ktoré vstupy ešte chýbajú, ktoré sú vyžiadané a čakáš na ne. Jazyk je podľa mailu (SK / EN).
- Bez AI je to **šablóna** („ďakujem za správu, chýbajú nám tieto vstupy …“). So zapnutou AI napíše text lokálny model, ale smie použiť **iba** fakty o projekte a z mailu – nevymýšľa čísla, termíny ani sľuby. Ak fakty na otázku neodpovedajú, napíše, že sa k tomu vráti.
- Text je v poli na **úpravu**; **Kopírovať** ho dá do schránky, vložíš ho do odpovede v Thunderbirde. **Nič sa neodosiela** a nikam neukladá.

> Okno **Úloha z e-mailu** má s lokálnou AI aj lištu **✨ AI**: **🌐 Preložiť** (SK ⇄ EN) a automatické **zhrnutie** dlhého mailu (nikam sa neukladá) – pozri kapitolu *AI v práci*.
