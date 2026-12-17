## External Grid (PF)

From the DNO data (Ik'' and X/R for 3-phase and 1-phase faults, c-factor) it calculates the ElmXnet values for PowerFactory for any number of cases (Min, Max, Min s.s., … – add / rename them in the column header).

| Output | Formula |
|---|---|
| Sk'' | √3 · U · Ik'' |
| R/X | 1 / (X/R) – PowerFactory takes R/X |
| Zk | c · U² / Sk'' [Ω] |
| X1, R1 | X1 = Zk / √(1 + (R/X)²), R1 = X1 / (X/R) |
| X0/X1, R0/X0 | **as in the Excel sheet:** X0/X1 = 3·Ik3/Ik1 − 2, R0/X0 = coef. / (X/R)3ph · **exact:** from the 1-phase fault loop \|2Z1+Z0\| = √3·c·U/Ik1 with the angle from X/R (1ph) |

Enter Ik'' or Sk''. Export: **⧉ Copy**, **⬇ Export with formulas**. A warning shows a negative X0/X1 (Ik1 > 1.5·Ik3). **📁 Saved ▾** – sets for different nodes / projects.
