# ADR-0001: Thunderbird doplnok – čo v ňom nechať

**Stav:** Prijaté 2026-12-08 (možnosť B)
**Dátum:** 2026-12-08
**Rozhoduje:** Martin Lukačin

## Kontext

Doplnok (5.24) má asi 12 800 riadkov, z toho asi 3 500 (27 %) len niečo zobrazuje: mačka a panel pod priečinkami
(experimentálne API, 1 390 riadkov), dashboard, stránka projektu, týždenný prehľad, príprava na stretnutie.

Sily, ktoré tlačia na zmenu:

- Appka má vlastné „Dnes“, prehľad projektu, kalendár, týždenný prehľad, hodiny a štatistiky. Z doplnku už zobrazuje
  stretnutia, termíny, čakanie na odpoveď a dokumenty.
- Chceš sa zbaviť duplicít v UI aj v kóde.
- Doplnok zaťažoval PC. Príčinou bola synchronizácia (opravená v 5.24), nie zobrazovacie časti.
- Experimentálne API má plný prístup k Thunderbirdu a môže sa rozbiť pri jeho aktualizácii.

Čo appka z doplnku **nezobrazuje**: poznámky zo stretnutí, odhad hodín z pošty, kontakty a štatistiky pošty. Tlačidlo
prípravy na stretnutie v appke dnes otvára stránku v doplnku.

## Rozhodnutie (návrh)

**Možnosť B:** doplnok robí to, čo vie len Thunderbird (práca s poštou a zber údajov). Prezeranie je v appke.

## Možnosti

### A: Nechať tak

| Hľadisko | Hodnotenie |
|---|---|
| Práca na zmene | žiadna |
| Údržba | vysoká – dve UI, dva preklady, experimentálne API |
| CPU / RAM | po 5.24 by mal byť v poriadku, u teba zatiaľ neoverené |
| Čo stratíš | nič |

**Za:** nič sa nepokazí; prehľady v Thunderbirde fungujú aj bez spustenej appky.
**Proti:** každá nová vec sa robí alebo opravuje na dvoch miestach.

### B: Odstrániť duplicitné zobrazovanie (odporúčané)

| Hľadisko | Hodnotenie |
|---|---|
| Práca na zmene | stredná – hlavne mazanie, plus príprava a poznámky zo stretnutí do appky |
| Údržba | výrazne nižšia, bez experimentálneho API |
| CPU / RAM | malá úspora (zmizne obnova panelu každú minútu), nemeraná |
| Čo stratíš | mačku a panel v Thunderbirde, dashboard a prehľady bez appky |

**Ostáva v doplnku:** triedenie, štítky, prílohy, kontrola pri odosielaní, pripomienka bez odpovede, odloženie mailu,
šablóny, lišta príloh a pozvánok, export mailov, duplicity, archív, hľadanie v pošte, zber termínov, stretnutí a
dokumentov, nastavenia. Kontakty ostávajú, používa ich kontrola pri odosielaní.

**Za:** jedno miesto na prezeranie; menší a odolnejší doplnok.
**Proti:** bez appky nevidíš prehľady; odhad hodín z pošty zanikne, ak ho appka neprevezme.

### C: Tenký most (logika aj údaje v appke)

| Hľadisko | Hodnotenie |
|---|---|
| Práca na zmene | vysoká – prepis pravidiel, termínov a stretnutí do appky, presun údajov |
| Údržba | najnižšia |
| CPU / RAM | v Thunderbirde najmenej |
| Čo stratíš | triedenie, keď appka nebeží |

**Za:** jeden zdroj pravdy, logika testovateľná mimo Thunderbirdu.
**Proti:** veľký prepis práve opravenej časti; appka musí bežať stále.

## Porovnanie

C je najčistejšie, ale prepisuje triedenie, ktoré pracuje s tvojou poštou, a chyba tam stojí najviac (pozri kopírovanie
mailov v starších verziách). B odstráni väčšinu duplicít mazaním, bez zásahu do toho, čo hýbe poštou. C sa dá urobiť
neskôr, B tomu nebráni.

## Dôsledky

- **Ľahšie:** zmeny UI na jednom mieste, menej prekladov, menej starostí pri novom Thunderbirde.
- **Ťažšie:** appka musí prevziať prípravu a poznámky zo stretnutí.
- **Vrátiť sa k tomu:** či má appka počítať hodiny z pošty; či má zmysel C.

## Kroky

1. [ ] Nainštalovať 5.24 a pár dní sledovať záťaž.
2. [x] Overené u používateľa: mačku, panel, dashboard, stránku projektu, týždenný prehľad ani hodiny nepoužíva.
3. [ ] Príprava a poznámky zo stretnutí do appky.
4. [x] Zmazať panel, mačku, dashboard, stránku projektu, týždenný prehľad a štatistiky pošty z doplnku.
5. [x] Skontrolovať nastavenia doplnku a zmazať to, čo po kroku 4 nič nerobí.
