# Čo je nové

Po **aktualizácii** programu sa raz ukáže okno **✨ Čo je nové vo verzii …** – krátky zoznam noviniek. Pri každej je tlačidlo **Vyskúšať**, ktoré otvorí danú funkciu rovno v programe. Po kliknutí sa okno zavrie a dole sa na pár sekúnd objaví **Späť na novinky**.

- **Znova otvoriť:** Ctrl+K → *Čo je nové*, alebo Nastavenia → *Čo je nové* → **Zobraziť novinky** (ukáže všetky novinky zo všetkých verzií).
- **Vypnúť:** Nastavenia → *Čo je nové* → odškrtni *Ukázať novinky po aktualizácii* (alebo vypni modul v Nastavenia → Moduly).
- Každý počítač si pamätá svoju poslednú videnú verziu zvlášť, takže po aktualizácii na druhom PC sa okno ukáže aj tam. Nový počítač bez dát ho neukáže.

## Pre autorov modulov
Novinku pridáš riadkom v `plugins/whatsnew/entries.js`, alebo kľúčom `whatsNew: [ … ]` v manifeste vlastného modulu:

```js
{ id: "qcalc", since: "1.7.0", icon: "🧮",
  title: { sk: "Výpočet v Ctrl+K", en: "Calculator in Ctrl+K" },
  text:  { sk: "Napíš 33 kV * 1,2 a odpoveď je hneď pod hľadaním.", en: "Type 33 kV * 1.2 …" },
  try:   { route: { view: "today" } } }
```

`since` = verzia, ktorá novinku prináša (ukáže sa po aktualizácii na ňu alebo novšiu). `try`: `{ route }` otvorí stránku (karta projektu: `{ view: "project", projectId: "$project", tab: "assume" }` – prvý aktívny projekt), `{ overlay, props }` otvorí okno modulu, `{ run: (actions, data) => … }` čokoľvek iné. Bez `try` nie je tlačidlo.
