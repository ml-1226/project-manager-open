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
