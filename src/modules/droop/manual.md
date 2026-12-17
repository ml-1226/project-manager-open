## Droop / LFSM

Očakávaná odozva výkonu na frekvenčné skoky (LFSM-O, LFSM-U, FSM), tolerančné pásmo a skutočná statika z merania / simulácie.

| Vstup | Význam |
|---|---|
| Predvoľba | LFSM-O (len horná necitlivosť), LFSM-U (len dolná), FSM (obe) |
| fn, statika s, f necitl. horná / dolná | prázdna necitlivosť = bez odozvy na tú stranu |
| Pmax, P setpoint | Pmax = Preg / P_POC rated, P setpoint = P initial |
| Droop sa počíta z | **Pmax** alebo **P setpoint** (každý hárok / grid code inak) |
| Tolerancia | % z Pmax alebo z P setpoint |
| Obmedziť na Pmin … Pmax | P exp neprekročí Pmax / neklesne pod Pmin |

Výpočet: Δf = f − f_necitl.; ΔP = −(Δf/fn)/(s/100)·P_base; P exp = P_set + ΔP; pásmo = P exp ± tol; s real = −(Δf/fn)/(ΔP_real/P_base)·100.

Pre každý skok zadáš frekvenciu a namerané P → ΔP real, s real a OK / FAIL. Graf P(f) s pásmom a nameranými bodmi, **⧉ PNG**, **⬇ Export so vzorcami**, **📁 Uložené ▾**.

- Graf: **Hodnoty bodov** (f a P pri bodoch) a **Referenčné čiary** (x = / y = s popisom, napr. hranice LFSM).
