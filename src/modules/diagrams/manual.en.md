## Diagrams

Any XY diagram (PQ diagram, U(t), P(f), …) defined by data – nothing is programmed. The chart redraws on every change.

### Templates

- **＋ New ▾** – from a built-in template (PQ diagram – G99, PQ empty, U(t), XY) or from **My templates**.
- **💾 Save as template** (Setup box or in Templates) – stores everything: parameters, series, columns, formulas, variants, rows, axes, style, reference lines. The same name overwrites the template (after confirming).
- **📚 Templates** – manager: rename your own directly in the list, description, ⋯ → overwrite with the current diagram, duplicate, export / load `.json`, delete. Built-in ones are locked – ⋯ → **Copy to edit**.

### Building a diagram

| Box | What you set |
|---|---|
| Setup | name, project, title, subtitle, axes (label, min, max, step – empty = auto), legend (bottom / right / inside / none), size in px, font, grid |
| Chart | live preview; above it **Step X / Step Y** (axis ticks, e.g. 0.1) and **Point values**; **⬇ Export**, **🖼 Copy image** (PNG to the clipboard → Word), **⬇ SVG** |
| Parameters | named values for formulas (`P`, `Pmax`, `Un` …); renaming a key updates every formula |
| Reference lines | `y =` / `x =` value, legend label, colour, dashed |
| Series | table: colour, name, 👁 hide, order, ⧉ duplicate, ✕ delete; which column is X and Y; line, markers, dashed, closed, fill, width, **Values** at the points; **📥 CSV** loads the rows from a file |

### Columns and formulas

Rename a column and its unit in its header. **⚙ / ƒ** opens the column editor:

- **Key** – the column's name in formulas (letters, digits, `_`); renaming updates data and formulas.
- **Input** – you type the values (also `Ctrl+V` of an Excel block); text in an empty cell (hint), e.g. `= P`.
- **ƒ Formula** – the column is calculated, e.g. `qn*P`, `q/def(p,P)`, `sqrt(3)*U*I`.
- ← → order, 🗑 delete, **＋** adds a column.

Formulas: `+ − * / ^`, brackets, comparisons `< <= > >= == !=`, functions `sqrt abs min max round exp ln log10 sin cos tan atan atan2 pi() if(condition, a, b)` and **`def(a, b)`** = `a`, or `b` when `a` is empty. Division by zero gives an empty cell. Formula errors and unknown names show right below the formula.

### Variants (Q/P ↔ Q/Pmax)

A series can have variants – a switch that changes the formulas / column labels with one click. In the PQ template:

| Series | Q/P | Q/Pmax |
|---|---|---|
| Requirement | `Q = qn·P` | `Q = qn·Pmax` |
| Model | `Qmax/P = q / def(p, P)` (empty P of a row = parameter P) | `Qmax/Pmax = q / Pmax` |

If you edit a formula by hand, the switch is not highlighted – your formula still applies.

### Excel

The export holds the parameters (yellow cells), every series as a block of columns – inputs as values, calculated columns as **real Excel formulas** – and a native XY chart with the axis steps. **⬇ All to Excel** puts every diagram on its own sheet.

### Point values, fill, reference lines

- **Point values**: ticking **Values** at a series shows its values (X; Y); the chart setting No / Y / X / X; Y sets the format for all series.
- **Fill** at a series: **the whole area** or **without the other series' areas** (e.g. P-Q capability without the requirement area).
- **Reference lines**: y = / x = value with label, colour and dashes (as in PowerFactory).
- Settings → Appearance → **Charts**: light (for reports) or dark on screen; exports stay white.
