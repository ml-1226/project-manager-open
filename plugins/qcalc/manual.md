# Rýchly výpočet v hľadaní

Do **Ctrl+K** napíš číslo s jednotkou alebo príklad – výsledok sa ukáže hneď navrchu zoznamu (🧮), **Enter ho skopíruje** do schránky. Nič sa neukladá.

| Napíš | Dostaneš |
|---|---|
| `50 MVA 33 kV` | I = 874,8 A, Zbase = 21,78 Ω |
| `250 MVA 33 kV` (skratový výkon) | Ik″ = 4,374 kA |
| `5 MW cos 0,95` (alebo `5 MW 0,95`) | S = 5,263 MVA, Q = 1,643 Mvar |
| `10 MW 3 Mvar` | S = 10,44 MVA, cos φ = 0,9578 |
| `132 kV 1250 A` | S = 285,8 MVA |
| `Z 21,78 ohm 33 kV` | S = 50 MVA |
| `8 % 100 MVA 33 kV` | Z = 0,8712 Ω (z v % alebo pu na báze S a U) |
| `21 ohm 100 MVA 33 kV` | Z v pu a % na báze |
| `2500 kVA` | 2,5 MVA = 2500 kVA = 2 500 000 VA |
| `2500 kVA in MVA` (aj `na`, `->`) | 2,5 MVA |
| `33 kV * 1,1` | 36,3 kV |
| `33*1.1/sqrt(3)`, `2^10`, `(3+4)*2` | číslo |

Pravidlá: trojfázová súmerná sústava, **U je združené napätie**. Jednotky: VA, W, var, V, A, Ω (`ohm`) s predponami k, M, G (pri V, A, Ω aj `m` = mili; pri VA, W, var je `M` aj `m` = mega); `%` a `pu`. Samotné `v`, `a`, `w` (slovenské slová) sa ako jednotka neberú – píš `V`, `A`, `W`. Dátum ako `2026-12-01` sa nepočíta. Ak dotaz nie je výpočet, hľadanie funguje ako doteraz.
