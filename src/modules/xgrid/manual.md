## External Grid (PF)

Z údajov od DNO (Ik'' a X/R pre 3f a 1f poruchu, c-faktor) vypočíta hodnoty pre ElmXnet v PowerFactory pre ľubovoľné prípady (Min, Max, Min s.s., … – pridávaš / premenuješ v hlavičke stĺpca).

| Výstup | Vzorec |
|---|---|
| Sk'' | √3 · U · Ik'' |
| R/X | 1 / (X/R) – PowerFactory zadáva R/X |
| Zk | c · U² / Sk'' [Ω] |
| X1, R1 | X1 = Zk / √(1 + (R/X)²), R1 = X1 / (X/R) |
| X0/X1, R0/X0 | **ako v Exceli:** X0/X1 = 3·Ik3/Ik1 − 2, R0/X0 = koef. / (X/R)3f · **presne:** zo slučky 1f poruchy \|2Z1+Z0\| = √3·c·U/Ik1 s uhlom z X/R (1f) |

Zadávať môžeš Ik'' alebo Sk''. Export: **⧉ Kopírovať**, **⬇ Export so vzorcami**. Upozornenie ukáže záporné X0/X1 (Ik1 > 1,5·Ik3). **📁 Uložené ▾** – sady pre rôzne uzly / projekty.
