## Droop / LFSM

Expected power response to frequency steps (LFSM-O, LFSM-U, FSM), the tolerance band and the real droop from a measurement / simulation.

| Input | Meaning |
|---|---|
| Preset | LFSM-O (upper deadband only), LFSM-U (lower only), FSM (both) |
| fn, droop s, deadband high / low | empty deadband = no response on that side |
| Pmax, P setpoint | Pmax = Preg / P_POC rated, P setpoint = P initial |
| Droop based on | **Pmax** or **P setpoint** (each sheet / grid code differs) |
| Tolerance | % of Pmax or of P setpoint |
| Limit to Pmin … Pmax | P exp never exceeds Pmax / goes below Pmin |

Calculation: Δf = f − f_deadband; ΔP = −(Δf/fn)/(s/100)·P_base; P exp = P_set + ΔP; band = P exp ± tol; s real = −(Δf/fn)/(ΔP_real/P_base)·100.

For each step enter the frequency and the measured P → ΔP real, s real and OK / FAIL. Chart P(f) with the band and the measured points, **⧉ PNG**, **⬇ Export with formulas**, **📁 Saved ▾**.

- Chart: **Point values** (f and P at the points) and **Reference lines** (x = / y = with a label, e.g. LFSM limits).
