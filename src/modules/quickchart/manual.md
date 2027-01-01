## Graf jedným klikom

Z tabuľky (CSV alebo Excel) urobíš graf do správy jedným kliknutím. Program sám vyberie os X a čo kresliť na os Y; potom obrázok skopíruješ a vložíš do Wordu.

### Odkiaľ začať

| Kde | Čo |
|---|---|
| **Ctrl+K → Graf z tabuľky** | vyberieš súbor `.csv` / `.tsv` / `.txt` |
| **Diagramy → 📈 Z tabuľky** | to isté, z stránky Diagramy |
| **Skripty → 📈 Graf z výsledku** | tabuľky (CSV / Excel) z výstupného priečinka skriptu, najnovšia hore (aj v tabe ▶ Spustiť v Skladaní skriptu) |
| **Skripty → Behy → ⋯ → 📈 Graf z výsledku** | tabuľky z vybraného behu skriptu z histórie |

### Ako program hádá

- **Os X:** stĺpec s časom (`00:01:30`), dátumom (`2026-01-31`), alebo prvý stĺpec, ak čísla v ňom len rastú (napr. `t [s]`). Inak sa použije číslo riadku.
- **Os Y:** všetky číselné stĺpce (najviac 6). Stĺpce s veľmi inou veľkosťou hodnôt (napr. U ≈ 1 a P ≈ 1000) sú vypnuté – v jednom grafe by sa menšie zlisovali do čiary. Zaškrtneš ich ručne.
- Desatinná čiarka aj bodka, oddeľovač `;` `,` alebo tabulátor. Prvý riadok je hlavička; jednotka v hranatých / okrúhlych zátvorkách (`U [pu]`) ide do popisu osi.
- Medzery v údajoch sa preskočia. Viac ako 2000 riadkov sa rovnomerne zriedi (prvý a posledný bod ostáva).

### Čo s grafom

- **🖼 Kopírovať obrázok** – PNG v schránke, vložíš ho Ctrl+V do Wordu / e-mailu.
- **⬇ PNG / ⬇ SVG** – uloží súbor (biele pozadie, rovnaký vzhľad ako v Diagramoch).
- **📈 Uložiť ako diagram** – graf sa uloží do **Diagramov** (aj k vybranému projektu); tam doladíš osi, farby, čiary limitov a exportuješ do Excelu.

Nadpis, os X a stĺpce Y sa dajú zmeniť hneď v okne; graf sa prekreslí. Pri Excel súbore s viacerými hárkami je hore výber hárka.
