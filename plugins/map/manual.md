# Mapa projektov

Stránka **Plán → Mapa projektov** ukáže lokality projektov na mape. Funguje úplne offline: podkladová mapa (obrysy krajín) je súčasť programu,
na internet sa nič neposiela ani nesťahuje.

## Poloha projektu

Poloha je uložená v projekte (názov miesta + súradnice). Nastavíš ju tromi spôsobmi, všade v dialógu **Poloha**:

| Spôsob | Ako |
|---|---|
| Hľadanie miesta | napíš názov (napr. *Aberdeen*) – vstavaný zoznam má všetky väčšie miesta Británie a Írska a veľké mestá sveta; Enter vyberie prvý výsledok |
| Súradnice | `57.1497, -2.0943` · `57.1497; -2,0943` · `57.15N 2.09W` + voliteľný názov |
| Kliknutím na mape | **Vybrať na mape** → klikni na miesto (Esc zruší); názov sa doplní z najbližšieho mesta do 40 km |

Dialóg otvoríš z **Prehľadu projektu** (panel *Poloha*), z karty projektu na mape alebo tlačidlom **Nastaviť** v zozname *Bez polohy*.
Polohu zmeníš alebo odstrániš v tom istom dialógu.

## Mapa

- Farba bodu = zdravie projektu (to isté ako bodka v zozname projektov): **zelená** v poriadku, **oranžová** pozor, **červená** horí, **sivá** dokončený.
  Dutý bod = pozastavený alebo v príprave. Dokončené projekty sa ukážu po prepnutí **Všetky**.
- Kolieskom myši približuješ, ťahaním posúvaš, tlačidlá ＋ － a ⌖ (zobraziť všetky) sú vpravo hore.
- Blízke body sa spoja do jedného s počtom; klik ho priblíži (ak sú na tom istom mieste, ukáže ich zoznam vpravo).
- Klik na bod alebo na položku v zozname otvorí kartu projektu: klient, sieť, dôvody zdravia a **Otvoriť projekt**.

Podklad: Natural Earth (public domain), zjednodušený. Presnosť okolo 1 km – stačí na lokality, nie na trasy vedení.
Dáta sa generujú skriptom `scripts/gen-map-data.mjs`.
