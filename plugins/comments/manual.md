# Pripomienky DNO / TSO

Záložka projektu **Pripomienky** – register pripomienok k štúdii.

- V Exceli od DNO/TSO označ stĺpce **Číslo · Článok · Autor · Pripomienka**, daj **Ctrl+C** a klikni **📋 Vložiť z Excelu**. Pri 2 stĺpcoch sa berie číslo + text, pri jednom len text.
- Ku každej pripomienke napíš **odpoveď** (stav sa sám zmení na *zodpovedané*), **＋☑** z nej urobí úlohu.
- Stavy: otvorené → rieši sa → zodpovedané → uzavreté. **Kolá** (1, 2, …) oddelia ďalšie kolo pripomienok.
- **⬇ Export** vyexportuje vyplnený sheet (číslo, článok, autor, pripomienka, odpoveď, stav) vo firemných farbách.
- Otvorené pripomienky sú v rannom súhrne a Ctrl+K v nich hľadá.

## Ich súbor s pripomienkami

Pod hlavičkou kola daj **📎 Priložiť súbor** (alebo ho tam pretiahni).

- **⤓ Načítať pripomienky** – z Excelu (.xlsx / .xlsm) pridá pripomienky, ktoré v appke ešte nie sú. Hľadá hlavičku so
  stĺpcom „Comment“ / „Pripomienka“, prípadne Číslo, Článok, Autor a Odpoveď.
- **💾 Odpovede do ich súboru** – uloží **kópiu** ich Excelu s vyplnenými odpoveďami. Mení sa len stĺpec odpovedí,
  formátovanie ostáva; ich originál sa nemení.
- **✏ ONLYOFFICE** / **Otvoriť** – úprava celého dokumentu (aj Word a PDF) v ONLYOFFICE alebo v predvolenom programe.

## ✨ Návrh odpovede od AI

Keď je zapnutá lokálna AI (Nastavenia → AI), pri každej pripomienke je tlačidlo **✨** a nad zoznamom **✨ Návrhy odpovedí**.

- **✨ → Navrhnúť odpoveď** – AI napíše 1–4 vety do bunky „Odpoveď“ (bez pozdravu a podpisu) v jazyku pripomienky. Vychádza len z údajov tohto projektu:
  **potvrdené predpoklady a rozhodnutia** (modul Predpoklady), vstupy, úlohy (aj úloha prepojená s pripomienkou), míľniky, poznámky a **tvoje skoršie odpovede** (aby ostal rovnaký postoj aj rovnaké slová).
- **✨ → Navrhnúť podľa mojej vety…** – napíšeš jednou vetou, čo chceš povedať („prijaté, doplníme do rev B“), AI to len vyjadrí slovami.
- **✨ Návrhy odpovedí** (hore) – navrhne odpovede ku všetkým otvoreným pripomienkam bez odpovede, jednu po druhej; **⏹ Zastaviť** skončí po aktuálnej.
- Návrh je **len pod pripomienkou**, nič sa nezapíše ako odpoveď, nič sa neodošle ani nepíše do ich Excelu. Môžeš ho prepísať, **✓ Použiť ako odpoveď**, **↻ Znova** alebo **✕ Zahodiť**. **Z čoho vychádza** ukáže údaje, ktoré AI dostala.
- Čo AI nemá v údajoch (výsledok, hodnota, číslo obrázka, dokument), **nehádá**: napíše ho do hranatých zátvoriek **[doplniť: …]**. Odpoveď s takým miestom sa po ✓ neoznačí ako zodpovedaná (ostane „rieši sa“) a pri **Export** aj **Odpovede do ich súboru** sa opýta, či chceš pokračovať.
- Veta s číslom, ktoré nie je v pripomienke ani v údajoch projektu, sa z návrhu **vypustí** (pod návrhom je poznámka). Malý lokálny model sa môže mýliť – každý návrh prečítaj.
