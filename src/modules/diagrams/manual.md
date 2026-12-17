## Diagramy

Ľubovoľný XY diagram (PQ diagram, U(t), P(f), …) definovaný dátami – nič sa neprogramuje. Graf sa prekresľuje hneď pri zmene.

### Šablóny

- **＋ Nový ▾** – z vstavanej šablóny (PQ diagram – G99, PQ prázdny, U(t), XY) alebo z **Mojich šablón**.
- **💾 Uložiť ako šablónu** (box Nastavenie alebo v Šablónach) – uloží úplne všetko: parametre, série, stĺpce, vzorce, varianty, riadky, osi, štýl, referenčné čiary. Pri rovnakom názve sa šablóna prepíše (po potvrdení).
- **📚 Šablóny** – správca: vlastné premenuješ priamo v zozname, popis, ⋯ → prepísať aktuálnym diagramom, duplikovať, exportovať / načítať `.json`, vymazať. Vstavané sú zamknuté – ⋯ → **Kopírovať na úpravu**.

### Stavba diagramu

| Box | Čo nastavuješ |
|---|---|
| Nastavenie | názov, projekt, nadpis, podnadpis, osi (popis, min, max, krok – prázdne = auto), legenda (dole / vpravo / v grafe / bez), veľkosť v px, písmo, mriežka |
| Graf | živý náhľad, **⬇ Export**, **🖼 Kopírovať obrázok** (PNG do schránky → Word), **⬇ SVG** |
| Parametre | pomenované hodnoty pre vzorce (`P`, `Pmax`, `Un` …); zmena kľúča sa prepíše vo všetkých vzorcoch |
| Referenčné čiary | `y =` / `x =` hodnota, popis do legendy, farba, prerušovaná |
| Séria | tabuľka: farba, názov, 👁 skryť, poradie, ⧉ duplikovať, ✕ vymazať; ktorý stĺpec je X a Y; čiara, body, prerušovaná, uzavretá, výplň, hrúbka |

### Stĺpce a vzorce

V hlavičke stĺpca prepíšeš názov a jednotku. **⚙ / ƒ** otvorí editor stĺpca:

- **Kľúč** – meno stĺpca vo vzorcoch (písmená, číslice, `_`); premenovanie sa prepíše v dátach aj vzorcoch.
- **Vstup** – hodnoty zadávaš (aj `Ctrl+V` bloku z Excelu); text v prázdnej bunke (nápoveda), napr. `= P`.
- **ƒ Vzorec** – stĺpec sa počíta, napr. `qn*P`, `q/def(p,P)`, `sqrt(3)*U*I`.
- ← → poradie, 🗑 vymazať, **＋** pridá stĺpec.

Vzorce: `+ − * / ^`, zátvorky, porovnania `< <= > >= == !=`, funkcie `sqrt abs min max round exp ln log10 sin cos tan atan atan2 pi() if(podmienka, a, b)` a **`def(a, b)`** = `a`, a ak je prázdne, tak `b`. Delenie nulou dá prázdnu bunku. Chyba vo vzorci a neznáme názvy sa ukážu hneď pod vzorcom.

### Varianty (Q/P ↔ Q/Pmax)

Séria môže mať varianty – prepínač, ktorý jedným klikom zmení vzorce / popisy stĺpcov. V šablóne PQ diagramu:

| Séria | Q/P | Q/Pmax |
|---|---|---|
| Požiadavka | `Q = qn·P` | `Q = qn·Pmax` |
| Model | `Qmax/P = q / def(p, P)` (prázdne P riadku = P parametra) | `Qmax/Pmax = q / Pmax` |

Ak vzorec upravíš ručne, prepínač nebude zvýraznený – stále platí tvoj vzorec.

### Excel

Export obsahuje parametre (žlté bunky), každú sériu ako blok stĺpcov – vstupy ako hodnoty, vypočítané stĺpce ako **skutočné Excel vzorce** (odkazy na parametre a stĺpce v riadku) – a natívny XY graf. **⬇ Všetky do Excelu** dá každý diagram na vlastný hárok.

> Staré PQ prípady z predošlých verzií sa pri prvom otvorení Diagramov presunú medzi diagramy automaticky.

### Hodnoty bodov, výplň, referenčné čiary

- **Hodnoty bodov** (nastavenia grafu): Nie / Y / X / X; Y – hodnoty pri bodoch všetkých sérií; pri sérii sa dajú vypnúť (**Hodnoty**).
- **Vyplniť** pri sérii: **celú plochu** alebo **bez plochy iných sérií** (napr. P-Q schopnosť bez plochy požiadavky).
- **Referenčné čiary**: y = / x = hodnota s popisom, farbou a prerušovaním (ako v PowerFactory).

- Nad grafom: **Krok X / Krok Y** (vzdialenosť značiek na osiach, napr. 0,1 – platí aj v Exceli) a **Hodnoty bodov**. Zaškrtnuté **Hodnoty** pri sérii ukážu jej hodnoty aj bez nastavenia celého grafu.
- **📥 CSV** pri sérii načíta riadky zo súboru (oddeľovač ; , alebo tab, desatinná čiarka, hlavička pomenuje stĺpce).
