# Quick calculator in search

Type a number with a unit or a sum into **Ctrl+K** – the result appears at the top of the list (🧮), **Enter copies it** to the clipboard. Nothing is stored.

| Type | You get |
|---|---|
| `50 MVA 33 kV` | I = 874.8 A, Zbase = 21.78 Ω |
| `250 MVA 33 kV` (fault level) | Ik″ = 4.374 kA |
| `5 MW cos 0.95` (or `5 MW 0.95`) | S = 5.263 MVA, Q = 1.643 Mvar |
| `10 MW 3 Mvar` | S = 10.44 MVA, cos φ = 0.9578 |
| `132 kV 1250 A` | S = 285.8 MVA |
| `Z 21.78 ohm 33 kV` | S = 50 MVA |
| `8 % 100 MVA 33 kV` | Z = 0.8712 Ω (z in % or pu on the base S and U) |
| `21 ohm 100 MVA 33 kV` | Z in pu and % on the base |
| `2500 kVA` | 2.5 MVA = 2500 kVA = 2,500,000 VA |
| `2500 kVA in MVA` (also `to`, `->`) | 2.5 MVA |
| `33 kV * 1.1` | 36.3 kV |
| `33*1.1/sqrt(3)`, `2^10`, `(3+4)*2` | a number |

Rules: three-phase balanced system, **U is the line-to-line voltage**. Units: VA, W, var, V, A, Ω (`ohm`) with prefixes k, M, G (for V, A, Ω `m` is milli; for VA, W, var both `M` and `m` mean mega); `%` and `pu`. A bare `v`, `a`, `w` (Slovak words) is not taken as a unit – write `V`, `A`, `W`. A date such as `2026-12-01` is not calculated. When the query is not a calculation, the search works as before.
