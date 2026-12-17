# Kalkulačka

Vedecká kalkulačka so vzorcami pre siete. Tri spôsoby, ako ju otvoriť:

- plávajúce tlačidlo **🧮** (dá sa presunúť; vypnúť v Nastaveniach) alebo `Ctrl+Shift+C`,
- **⧉ samostatné okno**, ktoré ostáva navrchu – aj nad PowerFactory (globálne `Ctrl+Alt+Shift+C`),
- nástroj **Kalkulačka** v menu (všetko vedľa seba).

## Výpočty (ako na vedeckej kalkulačke s prirodzeným displejom)

- **▫/▫** nakreslí zlomok – čitateľ nad menovateľom. Na klávesnici stačí napísať `/`. Medzi čitateľom a menovateľom
  prechádzaš ▲ ▼ (alebo `Tab`), von zo zlomku ▶.
- Výsledky sú **presné**: zlomky, odmocniny (napr. (9√3 + 2√2)/6) a násobky π. **S⇔D** prepne na desatinné číslo.
- **SHIFT** = žlté popisky nad klávesami, **ALPHA** = ružové premenné A–D, x, y, M. **STO** (SHIFT + RCL) a potom
  premenná ju uloží, **RCL** ju vloží. `M+` / `M−` pamäť.
- Komplexné čísla: **j** a **∠** (napr. `3+4j`, `230∠-120`), v hlavičke displeja prepneš a+bj / r∠θ.
- **MODE** prepína DEG / RAD / GRA, **hyp** hyperbolické funkcie, **ENG** inžiniersky zápis.
- ▲ vráti predošlé výpočty. Desatinná čiarka aj bodka, `Enter` = výsledok, klik na výsledok ho skopíruje.

## Vzorce

| Vzorec | Čo počíta |
|---|---|
| Droop P(f) | ΔP a nový výkon zo zmeny frekvencie, alebo skutočnú statiku z nameranej ΔP |
| Droop Q(U) | ΔQ a Q zo zmeny napätia, alebo statiku z nameranej ΔQ |
| k-faktor | prídavný jalový prúd ΔIq pri poruche (aj v ampéroch), alebo k z nameraného ΔIq |
| Výkony a prúd | S, Q, cos φ, φ, I |
| Sieť | SCR, Ik″, R, X, približná zmena napätia ΔU |
| Kvadratická rovnica | korene, aj komplexné |

Klik na výsledok ho skopíruje.

## Pamäť podľa projektu

Hore vyber projekt (na stránke projektu sa vyberie sám) a daj **💾 Uložiť**. Uložené výpočty sú v záložke **🗂** a v
prehľade projektu; klik ich načíta späť so všetkými vstupmi. **📊 Export do Excelu** vyexportuje zoznam.

Znamienka: Q a P kladné = dodávka do siete. Variant k-faktora a pásmo necitlivosti sa medzi grid code líšia – over ich v
požiadavkách projektu.
