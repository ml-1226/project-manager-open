## Chart in one click

Turn a table (CSV or Excel) into a chart for a report with one click. The app picks the X axis and what to draw on Y by itself; then you copy the picture and paste it into Word.

### Where to start

| Where | What |
|---|---|
| **Ctrl+K → Chart from a table** | pick a `.csv` / `.tsv` / `.txt` file |
| **Diagrams → 📈 From a table** | the same, from the Diagrams page |
| **Scripts → 📈 Chart from the result** | tables (CSV / Excel) in the script's output folder, newest first (also in the ▶ Run tab of the script builder) |
| **Scripts → Runs → ⋯ → 📈 Chart from the result** | tables of a chosen run from the history |

### How the guess works

- **X axis:** a column with a time (`00:01:30`), a date (`2026-01-31`), or the first column when its numbers only grow (e.g. `t [s]`). Otherwise the row number is used.
- **Y axis:** all numeric columns (up to 6). Columns with very different sizes of values (e.g. U ≈ 1 and P ≈ 1000) are off – on one chart the smaller ones would be squashed into a line. Tick them by hand.
- Decimal comma or point, separator `;` `,` or tab. The first row is the header; a unit in brackets (`U [pu]`) goes into the axis title.
- Gaps in the data are skipped. More than 2000 rows are evenly thinned (the first and the last point stay).

### What to do with the chart

- **🖼 Copy image** – a PNG in the clipboard, paste it with Ctrl+V into Word / e-mail.
- **⬇ PNG / ⬇ SVG** – saves a file (white background, same look as in Diagrams).
- **📈 Save as a diagram** – keeps the chart in **Diagrams** (also under the chosen project); tune the axes, colours and limit lines there and export to Excel.

The title, X axis and Y columns can be changed right in the window; the chart redraws. An Excel file with several sheets has a sheet picker at the top.
