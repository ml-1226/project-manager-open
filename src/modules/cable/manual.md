## Výpočet káblov

Parametre kábla pre PowerFactory (typ kábla / vedenia). Hore sa prepína **spôsob výpočtu** (ako nástroje v Converteri):
**📋 Z tabuľky (IEC 60228)** a **📐 Z geometrie kábla**. Každý má vlastné rozloženie boxov a uložené sady.

### 📐 Z geometrie kábla

Pre jednožilové tienené káble v trojfázovom systéme (typicky VN). Z rozmerov z datasheetu vypočíta hodnoty pre **TypLne**:
R′ (AC pri prevádzkovej teplote), X′, C′ (B′), R0′, X0′, C0′.

| Krok | Vzorec / zdroj |
|---|---|
| R DC 20 °C | ρ20 / A · faktor stáčania (A z drôtov n·π·d²/4 alebo prierez); voliteľne vlastná hodnota alebo max. hodnota z IEC 60228 |
| R(T), R AC | R20·(1 + α(T−20)); skin + proximity podľa IEC 60287-1-1 (trojuholník / vedľa seba) |
| X′ | ω·0,2 mH/km·ln(GMD/GMR); GMR podľa počtu drôtov (61 drôtov: 0,772·r), GMD = osová vzdialenosť (vedľa seba ·∛2) |
| C′ | 2πε0εr / ln(r/q) – r, q = vonkajší / vnútorný polomer izolácie (PF TechRef, rov. 19) |
| Tienenie | oba konce: cirkulačné prúdy (ΔR, ΔX cez Xm = ω·0,2·ln(GMD/rs)); cross-bonding: bez nich; jeden koniec: bez prúdu tienením |
| R0′, X0′ | skupina jadier / tienení so spätnou cestou zemou (Carson, De = 658,5·√(ρ/f)); Z0 = Zc0 − Zm0²/Zs0 |

V **Medzivýsledkoch** sú A, dc, R DC, ys / yp, GMR, GMD, X′ bez tienenia, Xm, Rs. Ide o zjednodušený analytický model – pre plný model
vrstiev (Bessel, Carsonov rad) použi v PowerFactory **TypCabsys** (popis je v **Zdroje → PF TechRef – Cable System**).

Pôvodný skript `cables.py` (R z drôtov, X = 0,2·ln(GMD/GMR)) dáva rovnaké R′ a X′ (± 0,3 % – skript používa 0,7788·r, čo platí pre plný vodič).

### 📋 Z tabuľky (IEC 60228)

Postup pre 4-vodičové káble (3 fázy + neutrál) podľa **DIgSILENT FAQ „Cable modelling with neutral“** (v Zdrojoch):

| Vstup TypLne | Vzorec (FAQ) |
|---|---|
| R′, X′ (1,2) | z tabuľky alebo datasheetu (X = 2πf·L) |
| R0′, X0′ = Z0E | **Pomer k**: Z0E = k·Z1, alebo **IEC 60909-2 (32)** – viacžilový kábel s koncentrickým plášťom (rL, d, rsm, RS z tab. 12 / 14, rezistivita zeme → δ) |
| Väzba fáza–neutrál (Rpn′, Xpn′) = Z_earth | (Z0E − Z1) / 3 (rov. 1) |
| Neutrál (Rn′, Xn′) = Z_NE | Z_earth + Z_neutral (rov. 2); Z_neutral = Z1/n (**pomer prierezov**) alebo (Z0N − Z1)/3 (**Z0N/Z1**, rov. 3; 4 pri plnom neutráli) |

Pozor: automatické n = 0,5 (Cu nad 16 mm², Al nad 25 mm²) predpokladá **zmenšený neutrál** (napr. 3×70+35). Pre kábel s plným neutrálom
(4×70) zadaj n = 1 alebo prepni na Z0N/Z1 = 4.

- Vstupy: materiál, prierez, voliteľne vlastné R′ a X′ (potom sa vyberie najbližší prierez podľa impedancie), k = Z0/Z1, n-faktor neutrálu (auto: Cu ≤ 16 mm² / Al ≤ 25 mm² → 1,0, inak 0,5), dĺžka pre celkové hodnoty.
- Výstup: Basic Data (R′, X′, C′, R0′, X0′) a Detailed Data (Rn′, Xn′, Rpn′, Xpn′), **⧉ Kopírovať** (pre Excel) a **⬇ Export**.
- C′ pre 240 mm² chýbalo v pôvodnej tabuľke – 0,70 µF/km je interpolované (v appke je to označené).
- **📁 Uložené ▾** – pomenované sady vstupov.
- **📕 Zdroje** (zbalený panel dole) – normy a podklady k výpočtu (IEC 60228, PF TechRef Cable System, DIgSILENT FAQ 4-wire). PDF sú súčasťou balíka aplikácie (priečinok `docs\` vedľa exe) a zobrazia sa priamo v appke: strany, priblíženie, hľadanie, 🔖 záložky, ↗ otvoriť vo Windows. **＋ Pridať PDF** pridá ďalší podklad, ✕ ho odoberie, ↺ vráti pôvodné zdroje.
