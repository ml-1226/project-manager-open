## Cable calculation

Cable parameters for PowerFactory (cable / line type). At the top you switch the **calculation method**: **📋 From the table (IEC 60228)** and **📐 From the cable geometry**. Each has its own box layout and saved sets.

### 📐 From the cable geometry

For single-core screened cables in a three-phase system (typically MV). From the datasheet dimensions it calculates the values for **TypLne**: R′ (AC at operating temperature), X′, C′ (B′), R0′, X0′, C0′.

| Step | Formula / source |
|---|---|
| R DC 20 °C | ρ20 / A · lay factor (A from the strands n·π·d²/4 or the cross-section); optionally your own value or the max. value of IEC 60228 |
| R(T), R AC | R20·(1 + α(T−20)); skin + proximity per IEC 60287-1-1 (trefoil / flat) |
| X′ | ω·0.2 mH/km·ln(GMD/GMR); GMR by the number of strands (61 strands: 0.772·r), GMD = axial spacing (flat ·∛2) |
| C′ | 2πε0εr / ln(r/q) – r, q = outer / inner radius of the insulation (PF TechRef, eq. 19) |
| Screen | both ends: circulating currents (ΔR, ΔX via Xm = ω·0.2·ln(GMD/rs)); cross-bonding: none; single point: no screen current |
| R0′, X0′ | group of cores / screens with earth return (Carson, De = 658.5·√(ρ/f)); Z0 = Zc0 − Zm0²/Zs0 |

**Intermediate results** show A, dc, R DC, ys / yp, GMR, GMD, X′ without the screen, Xm, Rs. It is a simplified analytical model – for the full layer model (Bessel, Carson series) use **TypCabsys** in PowerFactory (see **Sources → PF TechRef – Cable System**).

The original script `cables.py` (R from the strands, X = 0.2·ln(GMD/GMR)) gives the same R′ and X′ (± 0.3 % – the script uses 0.7788·r, valid for a solid conductor).

### 📋 From the table (IEC 60228)

Method for 4-wire cables (3 phases + neutral) per the **DIgSILENT FAQ “Cable modelling with neutral”** (in Sources):

| TypLne input | Formula (FAQ) |
|---|---|
| R′, X′ (1,2) | from the table or the datasheet (X = 2πf·L) |
| R0′, X0′ = Z0E | **Ratio k**: Z0E = k·Z1, or **IEC 60909-2 (32)** – multi-core cable with a concentric sheath (rL, d, rsm, RS from tables 12 / 14, earth resistivity → δ) |
| Phase–neutral coupling (Rpn′, Xpn′) = Z_earth | (Z0E − Z1) / 3 (eq. 1) |
| Neutral (Rn′, Xn′) = Z_NE | Z_earth + Z_neutral (eq. 2); Z_neutral = Z1/n (**cross-section ratio**) or (Z0N − Z1)/3 (**Z0N/Z1**, eq. 3; 4 for a full neutral) |

Note: the automatic n = 0.5 (Cu above 16 mm², Al above 25 mm²) assumes a **reduced neutral** (e.g. 3×70+35). For a cable with a full neutral (4×70) enter n = 1 or switch to Z0N/Z1 = 4.

- Inputs: material, cross-section, optionally own R′ and X′ (then the nearest cross-section by impedance is chosen), k = Z0/Z1, neutral n-factor, length for totals.
- Output: Basic Data (R′, X′, C′, R0′, X0′) and Detailed Data (Rn′, Xn′, Rpn′, Xpn′), **⧉ Copy** (for Excel) and **⬇ Export**.
- C′ for 240 mm² was missing in the original table – 0.70 µF/km is interpolated (marked in the app).
- **📁 Saved ▾** – named sets of inputs, also assigned to a project (then in the project's Calculations and the PF data sheet).
- **📕 Sources** (collapsed panel at the bottom) – the standards behind the calculation (IEC 60228, PF TechRef Cable System, DIgSILENT FAQ 4-wire). The PDFs ship with the app (folder `docs\` next to the exe) and open right in the app: pages, zoom, search, 🔖 bookmarks, ↗ open in Windows. **＋ Add PDF** adds another source, ✕ removes it, ↺ restores the original sources.
