# Kontrola dát

Stránka **Kontrola dát** (nájdete ju cez **Ctrl+K → Kontrola dát**, alebo ju pridajte do menu cez **Nástroje → Pridať nástroj**) prejde vaše dáta a nájde problémy. Pri každom ukáže **ponuku opravy** – **nič sa nezmení, kým nekliknete**. Po oprave sa objaví hlásenie s tlačidlom **↶ Späť**.

## Čo hľadá

| Problém | Ponúkaná oprava |
|---|---|
| **Duplicitné úlohy** – rovnaký názov aj termín v tom istom projekte | **Zlúčiť** – ostane úloha s najviac údajmi, poznámky sa pripoja, zapísané hodiny a závislosti sa presunú na ňu |
| **Duplicitné vstupy** – rovnaký názov v projekte | prázdnu kópiu (bez súboru, poznámky, stavu) **zmazať**; kópie s obsahom ostanú a spojíte ich ručne |
| **Projekty s rovnakým názvom** | len upozornenie a tlačidlo na otvorenie – projekty spájate vy |
| **Úlohy bez projektu** | návrh projektu podľa slov v názve (✨), vyberiete a **Priradiť**; **Prijať všetky návrhy** priradí naraz |
| **Záznamy zmazaného projektu** (úlohy, vstupy, poznámky, hodiny, register …) | **Priradiť** k inému projektu, (úlohy) nechať **Bez projektu**, alebo **Zmazať** |
| **Odkazy na zmazaný projekt** (napr. v knižnici noriem) | **Vyčistiť odkazy** |
| **Hodiny alebo úlohy, ktoré odkazujú na zmazanú úlohu** | **Odpojiť od úlohy** / **Zrušiť závislosť** – hodiny ostanú na projekte |
| **Chýbajúce súbory a priečinky** – vstupy, normy, súbory registra dokumentov, priečinok projektu | **Použiť nájdený** (ak sa súbor s rovnakým názvom nájde v priečinku projektu), **Nájsť…** (vyberiete nové miesto), alebo **Odstrániť odkaz** |

Čo je v poriadku (napr. zámerne dve podobné úlohy), dáte **Ignorovať** – už sa neukáže; dole je **Ukázať znova**.

## Bezpečnosť
- Program **nikdy nemaže ani nepresúva súbory na disku** – opravuje len záznamy a odkazy v ňom.
- Zmazané záznamy ostanú 30 dní v **Koši** (Nastavenia → Kôš) a oprava sa dá vrátiť tlačidlom **↶ Späť**.
- Súbory na disku sa kontrolujú len pri otvorení stránky a tlačidle **Skontrolovať znova**. Odkazy na internet (https://…) sa nekontrolujú.
- Na **Dnes** sa karta ukáže len pri duplicitách alebo záznamoch zmazaného projektu (vypnúť: Nastavenia). Úlohy bez projektu a chýbajúce súbory tam nie sú – pre mnohých je to bežný stav.
