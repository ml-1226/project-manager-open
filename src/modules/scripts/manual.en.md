## Scripts

A library of Python scripts with an input form, code editor, output and plots. A script stays a plain `.py` – the app only reads comments with markers.

### Where the scripts are

| Source | Description |
|---|---|
| Built-in | in the app (none in the public edition – load your own scripts into the library); locked – edits are saved as your copy (✎ edited), **↺ Original** deletes it |
| My library | `Documents\Project Manager Data\scripts\library` – new, loaded and pasted scripts |
| scripts folder | next to the exe – every `.py` there loads itself |
| More folders | Automatic scan → ＋ Folder |

**＋ New script** (from a template), **📂 Load .py**, **📋 Paste from clipboard**.

### Script menu (⋯)

✎ **Properties** (name, icon, description, packages – written into the file header), 📌 **Add as tool** / **Remove from tools**, 🔤 **Rename file**, ⧉ **Duplicate into My library**, 📂 **Show in folder**, 🗑 **Delete**, ↺ **Original**, 🙈 **Hide from the list** (“Hidden scripts” at the bottom shows them).

### Boxes

- **Inputs** – the form from the markers, ↺ restores the values of the script; **▶ Run here** (bundled Python). For PF scripts the app **generates the code with your values**: **⧉ Copy code** (paste into a Python script in PF) or **💾 Save .py**. Optional **link to a script in PF** – the app writes the code into the file the ComPython in the project points to. **▶ Run in PowerFactory – without GUI** (engine mode, advanced).
- **Code** – editor with highlighting; 🔒/🔓 lock, 💾 Save (`Ctrl+S`), ↶ Discard, 🏷 Mark (adds markers), ⧉ code with your values, ⬇ .py.
- **Plots** – a box per selected plot; ↗ open, 📂 folder.
- **Output** – the run log; it sits right under the Inputs (then Plots, Code and Run history). Until a required folder or file is chosen, ▶ is disabled and the line above it says what is missing.

### Markers in a script

```python
# @pm name: My plots
# @pm icon: 📊
# @pm desc: short description
# @pm runtime: python            # python | pf | pf if MODE=sim else python
# @pm needs: numpy, matplotlib
# @pm output: ROOT               # input holding the results folder (plots are looked for there)
# @pm plots: *__{plot}.png  # images; {plot} = value from the plot selection

ROOT = r"C:\data"   # @in folder | Folder with CSV | group=Files
SBASE = 21.053      # @in float | S base | group=Grid; unit=MVA; step=0.001
MODE = "eval"       # @in choice | Mode | options="eval":Evaluate,"sim":Simulate in PF
DT = 0.001          # @in float | Step | optional; when=MODE=sim
PLOTS = ["a", "b"]  # @in plots | Plots | options="a":Envelope,"b":Locus
```

Types: `str float int bool folder file choice multi plots floats list`. Keys: `group unit hint ph step min max optional when=KEY=value (or !=) options="value":Label,…`. A script without markers: the app offers all UPPER-CASE constants. The full guide is also in Scripts under **📖 How to mark inputs**.

### Python

The app has its own Python 3.12 with all libraries (folder `python` next to the exe). **Settings → Modules and scripts → Python**: package list, check and update, install more (e.g. `scipy pandas`).

### Choosing a folder or file
The field is one big button – a click opens the picker. Right below it you see whether the folder exists and what is in it (e.g. `12× CSV`).
- **✎** type or paste a path (also with the quotes of “Copy as path”), **🕘** recently used, **↗** open in Explorer.
- A folder or file can be **dragged** from Windows onto the field.
- In the picker the project folders are on the left; the bottom line says what will be chosen. When the path in the script does not exist, the picker opens one level up.

### Build from blocks (no coding)

**🧩 Build from blocks** (top of Scripts) opens the builder. You put a script together from ready-made blocks – each does one thing.

0. **A ready-to-run example with data** – on the blank page, at the top: "Example: voltage dip", "daily PV and load profile", "bus voltages out of band", "a Word report". Pick only a folder for the results – press ▶, look at the output and the chart, then change e.g. the limit in the "Only if" block and run again. The data is made up and comes from the **Example data** block (Files group); to use your own data swap it for **Read CSV** or **Read Excel** – the other blocks stay.
0. **A ready-made recipe** – on the blank page pick e.g. "Merge every CSV of a folder" or "Chart from a CSV" and just tweak it.
1. **＋ Add a block** – pick from the list (Files, Data, Charts, Flow, PowerFactory, Other; search on top). Shortcuts: **/** opens the picker, **＋** between the cards inserts a block exactly there.
2. **Fill it in.** Variables from the previous blocks are picked from a list (a new block takes the latest suitable one itself); you can rename a new variable (the "→ Save as" field at the bottom of the card) – the later blocks follow.
3. **▶ Run** on top – the script runs right in the builder, even when it asks for inputs (if a folder or file still has to be chosen, the app says which; the **Run** tab on the right: inputs, output, plots, 📦 install of missing packages). **💾 Save** puts it into *My library* as a plain `.py` (marked 🧩).

The script name is typed straight into the title. A card shows its step number, an icon and a **one-line summary** of its settings; click the title to collapse a card (**Collapse all** on top).

| Control | What it does |
|---|---|
| ⠿ drag | order of the blocks (also into and out of "Repeat for each…" / "Only if a condition holds") |
| ⋯ on a block | ↑ ↓ move, ＋ a block below, ⧉ duplicate, ⭐ make an own block, 🗑 delete |
| ↶ ↷ (Ctrl+Z / Ctrl+Y) | **undo / redo** – typing in one field is one step (inside a field Ctrl+Z undoes the text) |
| 🎛 next to a field | **ask when the script runs** – the field appears in the form (folders and files are set up like this from the start) |
| Tabs on the right | **▶ Run** · **📊 Data** (file preview) · **🗺 Diagram** · **🐍 Code** (live Python, ⧉ copy, ⬇ .py) |
| Editor look | every block has **the colour of its category** (Files blue, Data purple, Charts orange, Flow green …) with the category name above its title; the script description sits under the title. The panel on the right is **tall and sticky** – **▶ Run here**, **⏭ Step by step** and **⏹ Stop** stay at the top, the **result** (log, charts) right below. Inputs **fold away** once a run starts so the result has room (click to open them). Check, intermediate results and the Python setting are in a folded row at the bottom. **⇤ / ⇥** in the tab bar makes the panel **wider / narrower**. |

#### Diagram – how the script works (export)
The **🗺 Diagram** tab draws a **flow chart** from the blocks: Start → steps (icon, name, one-line summary, chips with the variables it creates and 🎛 inputs "asked at run") → Done; loops and conditions sit in a framed box (↻ repeat). It follows the blocks. Buttons: **⬇ PNG** (2× resolution, white background), **⬇ SVG** (vector – for Word, PowerPoint, Inkscape) and **⧉ Copy image** to the clipboard (paste into an e-mail / document). Handy for the study documentation – it shows the procedure without code.

Blocks: **Files** – Folder, File, Find files, Read CSV (detects `;` `,` and the decimal comma), Read Excel, Save to CSV / Excel · **Data** – Filter rows, Pick a column, Sort a table, New column from a formula, Maximum / average / sum…, Formula · **Charts** – Chart (line / scatter / bar → PNG) · **Flow** – Repeat for each…, Only if a condition holds · **PowerFactory** – connect, find objects, load flow, read values (runs only in PF; not tested in PF) · **Other** – Show a result, Own Python code, Note.

Files are written to the **Output folder** (a field in the form); charts appear in the Plots window.

**Edit later:** ⋯ next to the script → **🧩 Edit in blocks** (or "Open a block script" in the builder). The program is stored in the last line of the file `# @blocks …`; if you edit the code by hand in the editor, the app warns when you open it in blocks that the manual changes get overwritten.

#### Data preview (CSV / Excel)
In the **📊 Data** tab pick a **sample file** – the same kind the script will read. It is shown as a table (read by the very same Python functions as in the script, so you see exactly what the script will see; rows are numbered like in Excel, columns have letters).
- The block you click into (it gets an outline) **shows its columns** in the table; the "Filter rows" block **highlights the rows that match the condition live** (the others fade, the count is on top).
- A **click on a column header** fills the "Column" field of the active block; a **click on a cell** in a filter fills the "Value" too. For a formula (Calculated column) `row["column"]` is inserted.
- The "Column" fields suggest the column names of the sample file. The sample is only for the preview – when the script runs it reads the file you choose in its form.

#### Own blocks (⭐ My blocks)
You define a block yourself: **name, icon, description**, **parameters** (text, number, yes/no, choice, folder, file, existing variable, **new variable**, formula) and the **Python code**, where a parameter is inserted as `${key}` (click a chip to insert it). The code preview is live. A block "Own Python code" becomes your own block with ⭐. Blocks can be edited, deleted, copied as JSON and pasted on another computer. A script keeps a copy of the custom blocks it uses, so it still works after the block is deleted.

#### Intermediate results – what exists after each block
After a run in the **▶ Run** tab (with **🔍 Intermediate results** on) every block shows below itself what it produced: a **table** (first rows and columns), a **list** (first items) or a **number / text**. You see exactly where the data went wrong – even if the script crashed halfway (the blocks that got to run are shown). A loop shows its last iteration and the number of repeats. Long tables are only a sample (8 rows, 30 columns). **✕ Hide intermediate results** removes them.

#### ⏭ Step by step – the script stops after every block
In the **▶ Run** tab, next to **▶ Run here**, there is **⏭ Step by step**. The script starts and **stops after every top-level block** (a loop or a condition counts as one block – it stops after it). The block it stopped after is highlighted on the left and shows what it produced (table, list, number); what was printed is in the log. The panel in the tab says which block is done and which one comes next:
- **⏭ Next step** – runs the next block (the last step is called **✓ Finish**),
- **⏩ Run to the end** – the rest runs without stopping,
- **⏹ Stop** – the script ends.
Use it when the result is wrong and you want to find the block where the data went wrong. A block that is running cannot be cancelled halfway – Stop ends the whole script. PowerFactory scripts (runtime ⚡) do not run step by step.
#### 🎓 Scripting lessons
On the empty builder page (or in the **⋯ → Scripting lessons** menu) there are seven short lessons (3 – 10 min): **1. Your first script**, **2. Calculations and variables**, **3. Values from a CSV**, **4. Every file in a folder** (a loop), **5. A chart from a CSV**, **6. Your own Python code** and **7. A script for a real job**.
A lesson is done right in the editor: above the program there is a **lesson card** with the current step. A step ticks itself off when you do it (add a block, fill a field, run the script, save it) – if you delete something, the card goes a step back. Buttons: **👀 Show me** (the app does the step for you so you see what it looks like), **💡 Hint**, **Skip**, **✕ End the lesson**.
Lessons 1, 2 and 6 need no files. Lesson 3 offers **Create a sample CSV** (columns t, U, I – a voltage dip and recovery) – save it anywhere and pick it when the script runs. A lesson starts from an empty script (if you have one in progress the app asks whether to discard it). Finished lessons are marked ✅; the progress can be reset.

#### Describe what you want (no AI, no internet)
On the empty page type what you need in Slovak or English – e.g. *"merge all csv of a folder and draw a chart"* – and **Suggest** builds a chain of blocks from keywords (folder, csv / excel, merge, filter, sort, maximum / minimum / average / sum / count, chart, report, save, PowerFactory). You see the suggestion as a list of steps; **Use the suggestion** inserts it and you edit it like any other script. It knows nothing beyond these words – then it tells you which words to try.

#### Change a script by describing the change (local AI)
With the local AI switched on and a script already in the builder, there is a **✨ Change by describing** row above the blocks. Type what should change – e.g. *"add an Excel export"*, *"sort by column P descending"*, *"remove the last step"* – and **Suggest a change** shows a list of changes: **➕ add** a block (after which step), **✎ change** the values of a block (old → new) or **🗑 delete** a block. Nothing changes until you press **Apply the change**; afterwards **Undo** takes it back. The AI only picks existing blocks and simple values (text, number, yes/no, a choice from a list, an existing variable) – it never sets formulas, own code, paths or names of output variables. A block whose result another step uses is not deleted. It is a small local model: check the change.

#### Report to Word / HTML
The **Report** group of blocks: **Report: text** (heading / paragraph), **value** (a line "label: value" from a variable), **table** (first N rows), **image** (a PNG of the output folder – the same file name as in the Chart block) and **Save the report**. Format: **Word (.docx)** (headings, a table with a grid, images fitted to the page; works without Word and without extra packages) or **HTML** (one file including the images – Ctrl+P → PDF in a browser). A ready recipe: **Report from a CSV (Word)**.

#### Scheduler (⏱ in Scripts)
**⏱ Script scheduler** runs a script by itself: **every day** at a given time (optionally weekdays only) or **when a file appears / changes in a folder** (e.g. `*.csv`; it starts once the file has been unchanged for a few seconds, and files the script creates itself do not start it again). A job can use the **values of a project** (see below). **▶** runs a job at once; each job shows its last result. It runs **locally while the app is open** (a missed daily run is made up for when the app starts); nothing is sent to the internet. PowerFactory scripts cannot be run this way.

#### Project ↔ script (run from the project card)
In the inputs panel of a script pick **📁 Project**: folders are filled with the project folder (not the output folder) and all values are **remembered for that project**. The **project card** (Projects) then shows **🧩 Scripts** with a ▶ button per script – it runs the script with the saved values and shows ✓ / ⚠ with the last output line (if something is missing it opens Scripts).

#### Shared block library
**⭐ My blocks → 🔗 Shared library → Folder with shared blocks** – pick a folder (e.g. on OneDrive) used by the whole team. Each block is one `*.pmblock.json` file. The folder's blocks show up in the block picker marked 🔗 *shared*; **↗ Share** writes your block to the folder, editing a shared block overwrites its file, 🗑 removes it from the shared folder (to the trash). A script carries a copy of the blocks it uses, so it works without the folder.

### Comparing two runs
After every run the app keeps the **inputs, the output and the result files** (plots PNG/SVG, tables CSV/Excel, JSON, small text files from the `# @pm output` folder). The runs are listed in **⇄ Runs and comparison** (started by hand, by the scheduler or from the project card).
**⇄ Compare the last two runs** (or **⋯ on a run → Compare with the previous / the newest**) opens the A ↔ B comparison – both runs can be changed in the top bar. Tabs:
- **📊 Tables** – every file (every sheet of an Excel file) separately; rows are matched by the first column (or by position, or by a column you choose). A changed cell shows the new value, the difference and the percentage; added and removed rows / columns are marked. **Tolerance** (0.01 – 5 %) hides insignificant changes, **Changes only** hides identical rows.
- **🖼 Plots** – *Side by side*, *Slider* (drag the border between A and B) or *Difference* (white = the same, coloured spots differ).
- **🎛 Inputs** – which form values were different.
- **🖥 Output** – lines of the script output and text files: what was added (+) and what disappeared (−).
A run can be **named**, **📌 pinned** (never deleted) or deleted. The app keeps the last 10 unpinned runs of a script; the copies of the results live in the data folder (`script-runs`), at most 24 MB per run, nothing is sent anywhere.

### Results as a Word table
On a run: **⋯ → 📋 Copy results as a Word table…** (shown when the run saved CSV / Excel / JSON). A window opens with the table from the script output (with several files and sheets you choose one at the top):
- **Units** are read from the header – `U [kV]`, `P (MW)`, `Q_Mvar`, `f / Hz` – and written as `U [kV]` (or in a separate row under the header). Fix a wrong or missing unit in the **Unit** column; the header in **Header** (underscores become spaces).
- **Rounding** is set per column by its unit (kV 2, MW 2, A 0, % 1, p.u. 3 …); without a unit it comes from the values (integers 0, otherwise 1 – 3 places). Choose your own in **Decimals**. Rounding is arithmetic (1.005 → 1.01), text and "n/a" stay as they are.
- **Decimal comma** or point, a space in thousands, alignment of numbers, full grid or horizontal lines only, an optional caption ("Table 3: …") and the choice of columns.
- **📋 Copy to Word** puts an HTML table on the clipboard – paste it into Word with Ctrl+V as a real table (bordered, shaded header), into Excel as cells. **⧉ Copy as text** copies tab-separated text. The preview shows the first 40 rows, the whole table is copied. The settings are remembered for the next runs of the same script.
### Check before running (🔍)
Next to ▶ (on the Scripts page and in the builder, tab Run) there is a **Check before running** box. The script is **not run** by it – only its text is read and Python looks up whether the packages and files exist. Instantly (no Python needed) it shows: `input()` (waits for a keyboard – the script hangs), `plt.show()`, `while True` without `break`, a path like `"C:\temp\x.csv"` in a normal string (`\t` is a TAB), `import powerfactory` in a script that runs in plain Python, and a package that is not in `# @pm needs`. The **Check** button adds a check in the real Python: a syntax error (with the line), a package that is not installed (with a **📦 Install** button), a name that is defined nowhere (typo), a chosen input file or folder that does not exist, and for CSV files the **columns, separator and encoding**: it warns when the script reads a column the table does not have (or spells it differently), or `read_csv` lacks the `sep` / `encoding` the file needs.
Before ▶ the check runs by itself (switch it off with the checkbox in the box); when it finds an **error** (⛔) it shows the list and asks whether to run anyway. Warnings (⚠) stop nothing. When the local AI is on (Settings → AI) there is also **✨ Read with AI** – the model reads the script and says in plain words what will probably fail and how to fix it. Each of its tips must point to a real line and may use only names and numbers that are in the script or the table; the rest is dropped. It is a tip, not a certainty; the AI never runs the code.
### Run for several cases (🗂)
To run the same script for **several variants of its inputs** (e.g. power 5, 10, 15 MW or winter / summer) use the box **🗂 Several cases** → **Run for several cases…**. The script runs once per case and the results land in **one table**.
1. **＋ Input** – pick the input that changes between the cases (there can be several). All other inputs come from the script's form.
2. **＋ Case** adds a row (with the values of the form); type the values and a name for the case. Faster: **🔢 Range of values…** (from – to – step creates a row per value) or **📋 Paste from Excel…** (copy a table with a header row – the input names – and paste it).
3. **▶ Run N cases** – the cases run one after another, **⏹ Stop** ends the batch. A bad entry (e.g. text instead of a number) is shown before the run.
The results are the output lines of the form `name = number` or `name: number` (e.g. `U_bus1 = 1.05`, `Losses: 0.52 MW`); if a name repeats within a case, the last one counts. The table has the columns: case, the changing inputs, every result found, and the status. The limits written at **Output** (📊 What came out) are used here too – a value outside its limit is red. A failed case gets the status *failed* (click shows the last lines of its output) and the batch goes on, or stops at the first error if you tick that.
**⧉ Copy the table** pastes as a table into Excel and Word, **💾 Save CSV** saves it. With an output folder set every case gets **its own sub-folder** inside a "Batch …" folder, so results are not overwritten. The batch is not written to the run history; the app keeps the table of the last batch of a script. Values outside the limits in the **result tables** (CSV / Excel) of a case count in its status (*OK (2⚠)*, a click shows which).

#### Several cases for a PowerFactory script
For a script that runs in PowerFactory it is the same window, but the app does not start the script once per case – PowerFactory runs it itself. The button **▶ Prepare for PowerFactory** writes **one script for all cases** into the file that PowerFactory runs (the same "Project Manager" script as for a single run – the one-time link is in the card *Run in PowerFactory*). Run it in PowerFactory (Execute); it runs all cases one after another (an error in one case does not stop the others, unless you tick *Stop at the first error*) and after every case writes the results into the file `pm_batch_results.json` in the batch folder. The app reads it every 2 s, so **the table fills by itself**; **⏹ Stop waiting** ends the waiting (it does not stop PowerFactory). If the *engine* fields (path and project) are filled in the card *Run in PowerFactory*, there is also **▶ Run in PF without a window (engine)** – the app runs all cases in the engine mode and the table fills the same way. The results are the lines the script prints (`print` and `app.PrintPlain / PrintInfo / PrintWarn / PrintError`) in the form `name = number`. **Not tried in a real PowerFactory** (only against a simulated `powerfactory` module).

### When something fails
Under the output a **💡 What happened** card explains the error in plain words (missing package, wrong path, file open in Excel, missing column …). For a missing package there is a **📦 Install** button; the packages a script needs (`# @pm needs`) can be installed with one click before the run, too. The Python path is hidden under **⚙ Python settings** – normally not needed.

### What came out (📊)
After a **successful** run there is a **What came out** box under the output. Write one limit per line into **Limits** (optional), e.g. `U 0.9 .. 1.1`, `I_line <= 100`, `THD < 5`. The program finds lines `name = number` in the log (e.g. `U_bus1 = 1.07`) and **at once** shows the values outside the limit (⚠). A limit that was not found in the log is marked **?** – this is not “OK”, nothing was checked. The check is plain code, not the AI, and works without it. The buttons **+ Voltage / + Loading / + Short circuit** add a typical limit (edit the value and the name to match what your script prints), and a log line with a value outside the limit is **red** right in the output.
With the local AI switched on, a short summary (3–5 sentences: what was computed, the key numbers, what needs attention; it **repeats** the limit check) is made **by itself** after every successful run – no click, also for runs from the scheduler or the project card. It is stored with the run, so you also see it in **Runs and comparison** (together with "outside limits: n"). Numbers in the text that are not in the log get a warning. Turn it off with **Summarise automatically after every run** (otherwise the model loads by itself after a run); the **✨ Summarise the result** button then stays. The limits are remembered per script.
Limits are also checked in the **result tables** (CSV, Excel) that the run wrote into the output folder (or its "Batch …" sub-folder): a column whose header holds the name of a limit as a whole word (e.g. `U [pu]`, `m:u` or `U_bus` for the limit `U`) is checked completely; a row is named by the first text column. The file the value comes from is shown. Empty cells and text are skipped, and a limit with no column and no log line is **?**. Files written during this run are checked (at most 12, up to 8 MB); for runs from the scheduler and from the project card the check is stored with the run.

### What does it do? (❔)
Every block of the builder has a **❔** button. It shows what the block is for, its settings in words, the **variables it creates** and the **Python of this block** (open “🐍”). It works without AI. With the AI the button **✨ Explain it simply** describes exactly this block with your settings in a few sentences. A sentence with a number that is not in the settings is dropped; the answer is plain text, nothing is run.

### What does this number mean? (click a number or a chart)
After a **successful** run the numbers in the output are **underlined with dots** (`U_bus3 = 1.08 pu`, also the numbers in a table the script prints). Click a number and a **card** opens under the output: what it probably is (guessed from the name and unit – labelled as a guess), whether it is inside **your limits** (the ones of the *What came out* box), how it **compares with the other similar values** of the same run (min, median, max, "far from the others") and what it was in the **previous run** of the script. All of this is computed by the **program** (not the AI), so you see it at once, with or without the AI. "Unusual" always means unusual against **your data** – what is normal in your project is set by the grid code or the project, not by the app.

With the local AI (Settings → AI) a few sentences in plain words for a beginner are added. The AI gets only these facts, and a sentence with a number that is not in the facts is dropped. For a single column of numbers (e.g. below a `Line loading:` line) the column name is used for the limits too.

For a **chart** (box *Plots from the output folder*) there is the button **❔ What the chart means**. The AI cannot see the picture – it reads the **data table next to it** (a CSV / Excel file in the same folder, the one with the same name first: `plot_1.png` + `plot_1.csv`; pick another table in the list). The program computes for every column min / max (and where), the course (rises / falls / goes up and down), large steps and values outside the limits. If the script does not save a table, the chart cannot be explained – add a CSV write to the script.
