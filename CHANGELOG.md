# Changelog – Project Manager (desktop) + Thunderbird add-on

Versions are tagged `vX.Y.Z`; each one is a GitHub Release with the installer, `Project Manager.exe`, `Project-Manager-x86_64.AppImage` and their `.sha256`.
The app checks the latest Release (Settings → Updates).

## Unreleased
- **Simpler menu and settings** (tuning, no new features). The menu has 7 items: **Contacts** moved into **Projects** (tabs), **Documents** (Files, Register, Library) joined **Notes** as **Notes & documents**.
  Rarely used tabs (Workload, Project map, Trackers, Invoice basis, Register, Library) hide behind a **⋯** button next to the tabs (the open one stays visible; `nav.rare` in a module manifest).
  Settings: 13 → 7 categories (Application, Appearance, Files and data, Mail and calendar, AI, Exports and colours, Modules and scripts); panels sorted sensibly inside a category;
  scale, glass, chart theme, default columns and animations moved to a folded panel *Appearance – advanced*. Manuals updated; no data changes.
- **Limit check also for CSV and Excel results.** The limits of a script (box *What came out*) were only compared with `name = number` lines of the log. Now the tables the run wrote into the output folder (CSV, TSV, xlsx; this run only, at most 12 files up to 8 MB) are checked too: a column whose header holds the limit's name as a whole word (`U [pu]`, `m:u`, `U_bus` for the limit `U`) is checked cell by cell, rows are named by the first text column, and the file is shown next to a value outside its limit (`Wind 2 · U [pu] = 1.065 (U 0.9 .. 1.03 · file results.csv)`). A limit with neither a log line nor a column stays **?** (never OK). It works in the run summary (Scripts page and builder), in the stored check of runs from the scheduler / project card, and for several cases (below): the status of a case then reads *OK (2⚠)* and a click lists the values. Pure code in `summary.js` (`tableFindings`, `mergeChecks`), file handling in `filecheck.js`; tests `tests/filecheck.test.js`.
- **Run for several cases also for PowerFactory scripts.** The box *Several cases* no longer stops at PF scripts. **▶ Prepare for PowerFactory** writes ONE script that runs all cases one after another (each with its own values and output folder; an error in one case does not stop the others, optionally stop at the first) into the runner file PowerFactory runs; the script writes what every case printed (`print` and `app.Print*`) into `pm_batch_results.json` in the batch folder after each case, the app reads it every 2 s and fills the same table (copy, CSV, limits) live. With the engine settings filled in, **▶ Run in PF without a window (engine)** does the same without the GUI. `batchpf.js` (pure), `batchpfrun.js`; tests `tests/batchpf.test.js` run the generated Python against a fake `powerfactory` module. **Not tried in a real PowerFactory.**
- **Speed after 1.7.0** (no feature changes; measured in the browser preview with 3000+ tasks / 800 inputs / 300 notes and the CPU slowed 4×, not on Windows): the three fonts (UI text, icons) now start loading with the page,
  so the whole page is not laid out a second time when they swap in – layout work at start −50 % (≈ 510 → 260 ms), time to the first menu 1420 → 1260 ms (1.6.0: 1250 ms); cached date / number formatters no longer build a key
  string per call; menu badges, the morning summary and the day plan are computed once per data load instead of on every render; the hours list looks tasks up by id; the code of Scripts and Notes is loaded in the background
  a few seconds after start (first open of Scripts 210 → 90 ms). Memory: JS heap 13 MB after opening every page 8×, no growth in DOM nodes / listeners.
- **Ready-to-run example scripts** (Scripts → block builder, blank page): four examples with made-up data (only the results folder to pick) – voltage dip (minimum, limit check, chart), daily PV and load profile (new column from a
  formula, max / min, chart, CSV), bus voltages out of band (filter, sort, CSV; shaped like a PowerFactory result) and a Word report. Press ▶, then change a value and run again. New block **Example data**
  (Files) supplies the data; swap it for Read CSV / Read Excel to use your own. No version bump.
- **🧭 First-launch guide** (module `welcome`, no Rust). On the very first start a short guide replaces the plain welcome cards: **1 data folder** (shows where the data lives and whether it is synchronised; choosing another folder only switches to it – nothing is copied or overwritten, data from another PC opens at once),
  **2 look** (language, light / dark, colour theme, layout – every change is live and saved), **3 first project** (name, client, first task + due date, or pick a study template), **4 done** (Ctrl+K, `?`, Settings, the old short tour). Every step can be skipped.
  Again any time: Ctrl+K → *Initial setup*. New generic manifest key `firstRun` (core/registry.js) – the guide of a module replaces the first-start tour; without the module the old tour is shown. Tests: `tests/welcome.test.js`.
- **Quick add for a task, a note and hours** (Ctrl+N, the left-panel button or the global shortcut): the quick-task window now has three kinds – **Task / Note / Hours**. Tab (or Alt+1/2/3) switches; the text is
  understood while you type: `Note title: text #project` (first line or text before the colon = title), `1,5h #project review yesterday` (hours `1,5` / `1:30` / `90min`, day today / yesterday / `-2d` / `3.1.`, ➕ Extra work toggle).
  Ctrl+Enter saves and keeps the window open. Ctrl+K gets "Quick note" and "Quick log hours". Note / Hours appear only when those modules are on. No new shortcut (nothing clashes with the shortcut unification).
- **Edit many tasks at once, easier**: every task card has a checkbox (on hover) – no more hidden Ctrl+click; **Shift+click** selects a range, a column header checkbox selects the whole column, the bar now also works on **Today**. New in the bar: **due date quick choices** (Today, Tomorrow, Next Monday, Postpone by a day / week / month, No due date) next to the exact date, **add / remove a tag**, tasks that would not change are skipped (and counted). Dragging one selected card to another column moves all selected cards. One **Ctrl+Z** / **Undo** takes back the whole bulk change. A selected task that leaves the view (filter, moved project) leaves the selection.
- **Ctrl+Z undoes the last delete or move** (not while typing in a field – there it still undoes the text; not over an open dialog; the script block editor keeps its own undo). Repeating it goes back step by step; the same is the **↶ Undo** button in the toast and the Ctrl+K command *Undo the last change*. Covered: deleted records (from the trash, also after the toast is gone), task moves between statuses / My day / days (board, calendar, week, bulk changes), library standards moved between folders (drag, AI sorting, moving a file), document revision order, script rename / delete, custom block delete, file manager operations, a tool removed from the menu. Entries are kept for an hour in the open window. New core `core/undo.js` (`undoable(label, run)` records every record / document written through `api` while `run` executes), offered to modules as `sdk.undo`. Manual: Trash and backups.
- **Empty pages and errors say what happened and what to click next** (no new features, no data changes).
  - New shared blocks `Empty` and `ErrorNote` (core/ui.jsx, also in the module SDK as `ui.Empty`, `ui.ErrorNote`, `errText`, `explainError`) and `core/errors.js`, which turns raw errors (Windows
    "os error 32", "Access is denied", "folder not found", Thunderbird not connected, no internet …) into two sentences: what happened + what to do. The raw text stays under "Details".
  - The generic "Nothing here 🎉" is gone: Today (tasks, next days, milestones), Notes, Timeline, Events, Leave, Hours, hidden mail items, filtered Inputs, Projects (no project yet / filter hides them,
    with a button for each), search without hits (hint), Files (no folder picked / empty / cannot be opened + Try again), Thunderbird setup (waiting) and a project that was not found.
  - About 50 error toasts (⚠ …) across the app, the save-failed message, the start-up error, the update check, the inputs folder scan and all "The AI did not answer: …" lines use the same wording.
    A crash of one page (SafeArea) now says that your data is fine and offers Try again / Reload the window.
  - Tests: `tests/errors.test.js`.
- **One set of keyboard shortcuts across the app.** A new `src/core/keys.js` holds the core keys, matching, the conflict check and the overview; modules keep registering tool keys with `keys` and now also page-only keys with the new manifest key `hotkeys` (documentation only – the page handles the key).
  - **? / F1 / Ctrl+/** open the overview – now with a search box, grouped by Application, Tools, Search, Tasks, Files, Scripts, Calendar, Week, Presentation and the global Windows shortcuts (inbox, calculator … included). It is built from the enabled modules, so it cannot drift from what works. F1 and Ctrl+/ also work while typing in a field.
  - **New:** **Ctrl+F** jumps to the search box of the page, **Ctrl+,** opens Settings, **Ctrl+Enter** confirms the open dialog (its main button, never a destructive one).
  - **Esc closes only the top layer.** Before, every dialog had its own listener, so one Esc closed a help window and the dialog under it. Now all dialogs, panels and pop-ups register through `useEsc` (also `sdk.useEsc` for modules) and only the newest one closes.
  - Module keys now also respect Alt; a duplicate shortcut is reported in the console at start and `tests/keys.test.js` fails when a module takes a core or reserved key (copy, paste, undo …) or a key outside the Ctrl+Shift convention. Conventions are in the header of `src/core/keys.js`.
- **Look pass (no new features):** Today – the Inbox row no longer overflows its box (action buttons wrap, stay quiet until hover / focus), titles in *Day plan* and *Milestones* (and every list row) wrap to two lines instead of "Upraviť PP…"; Settings → Look – the 8 colour themes sit in an even grid (4 + 4, or one row of 8) instead of 6 + 2. Checked all pages × Classic / Calm / Workbench / Studio × light / dark × compact / normal / airy × 1366 / 1024 / 760 px and all 8 colour themes: no horizontal overflow, no console errors.
- **Today:** *My day* no longer shows as an empty tile in the default layout – it appears as soon as a task is in it (☀ in a task, or *Accept the plan*); a layout you arranged or are editing keeps it as it is. The cat and the calculator button start docked at the right window edge (over the page padding, so they never cover content) and slide out when pointed at; drag them anywhere and they stay there. Settings panels: a warning / error box and the small print under a button row keep a gap (AI assistant panel).
- **Linux AppImage: AI model download fixed** (`curl: symbol lookup error … libcurl.so.4: undefined symbol: nghttp2_…`). The AppImage's own library folder was passed on to the programs the app starts, so the system `curl` loaded
  the wrong (older) libraries. Child programs (curl, tar, Python, llama-server, whisper, update helper) now get the library path without the AppImage folders. No version bump.
- **Printing and PDF.** The export window (Excel / PDF preview, used by every export in the app) got a **🖨 Print** button: it makes the PDF and opens it in the system PDF viewer (its print dialog is Ctrl+P); **Save PDF / Excel** works as before. The PDF itself is now made for paper: **10 mm margins** (15 mm at the bottom) so nothing is cut off by the printer, a **footer** with the report name, date and **page n / N**, a table **header that repeats on every page**, characters the font does not have (emoji) are left out instead of printing empty boxes. Sheets can ask for `repeatRows` and `landscape` (SDK, `plugins/README.md`).
  - **Project**: *Status report ▾ → 🖨 Print / PDF* opens the report straight on the PDF preview. Fix: the report columns were shifted by one (an empty wide column A, the Note column cut off at the page edge) – in Excel too.
  - **Week**: new **🖨 Print** button on Plan → Week – the shown week on A4 (per day: milestones and deadlines, tasks with status and estimate, logged hours; overdue tasks at the end).
  - **Script results**: in the *Copy results as a Word table* window a new **🖨 Print / PDF** – the same table (units, rounding, column titles as set there) on A4, up to 3000 rows.
  - New Rust command `print_pdf` (PDF → private scratch folder → system viewer; swept on the next start). Tests: `tests/print-pdf.test.js`, `tests/weekprint.test.js`. Not tried on Windows: opening the PDF in the default viewer, Century Gothic in the PDF, printing on a real printer.
- **AI answers tuned on the real model (Qwen3-1.7B Q4, llama.cpp b13417 – no new features, no version bump).** Every AI prompt was run on the real model and the weak answers were fixed:
  - **Echo instead of explanation.** A prompt that ended with the closing `</data>` tag made the model repeat the facts back. Prompts for *explain a number / chart / block / clause*, the weekly report, the tidy note and the handover now give plain facts plus a trailing task line; an echo (tags or ≥ 50 % verbatim lines) is detected and dropped (`ground.js` `isEcho`).
  - **Slovak.** Slovak facts + Slovak rules give grammatical Slovak; free paraphrase does not. Slovak summaries (morning brief, weekly report, handover, reminder intro) pass a **vocabulary gate**: a sentence is kept only if most of its words occur in the facts. Code explanations (script check, error) are always written in English – Slovak text about code came out as gibberish that still passed the checks.
  - **Bugs found on the way:** `findDates` never found accented Slovak months ("15. januára") and read "12.⏎Martin" as 12 March; `vetSummary` cut sentences at decimal points ("0.15 s"); brief / tasks deadlines are now decided by rules (a date in the task's quote wins), "niekto / skupina" is no assignee.
  - **Invented content is dropped:** unrelated script edit requests (`{"ops":[]}`, a `set` / `remove` the request does not mention is dropped with the note "not related to the request"), comment-reply placeholders that are not real gaps, day-plan notes with made-up words or foreign numbers, reminder intros that loop or do not match the draft, tidy notes that lost or invented numbers (one retry with a hint; `tidyChunk`), translations with repeated lines (warning).
  - Minutes are read in 400-character chunks; the weekly report and morning brief got extra facts (hours total, who we wait for).
  - Tests: extended in `explain*`, `aiwork`, `handover`, `chaser`, `cmtreply`, `dayplan`, `aiedit`, `check`, `aitext`. Measured and unchanged: mail → task (95 % project, 75 % due), search (93 % found@5), sorting (100 % high / medium confidence).
  - **Still weak on this model (left as is, the checks hide or mark it):** EN → SK translation (Czech words), finding all assumptions / decisions (1 of 2–3), tidy into a table (values can land in the wrong column), a value is sometimes compared with the neighbouring line. A bigger model is a settings change, not a code change.

## 1.7.0 – 2027-01-01
- **New script editor look** (block builder, no data or feature changes): each block in the colour of its category (solid icon tile, tinted header, coloured rail, category name above the title), description moved under the
  title, a calmer status bar, undo/redo grouped. The panel on the right is tall and sticky: **▶ Run here / ⏭ Step by step / ⏹ Stop** always on top, the result (log, plots, summary) right below, inputs fold away after a run
  starts, check / intermediate results / Python setting folded at the bottom; **⇤ / ⇥** makes the panel wider or narrower. Works in all looks (Studio too), light / dark, compact / airy; single column below ~1000 px.
- **New look: Studio** (Settings → Appearance → Look → *Studio*). The Workbench structure (project tabs on top, menu on the left, project page with the status panel) in a new skin: a dark ink frame
  (title bar, project tabs, side menu) around a bright canvas; flat and clean – hairlines instead of shadows and glass, plain sentence-case section headings instead of small capitals, bigger page
  titles and numbers, a filled pill for the open menu item, solid dialogs and menus. Works in light and dark theme with any accent colour. Classic, Calm and Workbench are unchanged; no data or
  feature changes (no version bump).
- **Two new SDK modules** (`plugins/`, no core change, no Rust; all local, nothing is sent or logged by itself):
  - **🧮 Quick calculator in search** (`qcalc`, Ctrl+K). Type a quantity or a sum and the answer is the first row of the list, **Enter copies it**: `50 MVA 33 kV` → I = 874.8 A, Zbase = 21.78 Ω · `5 MW cos 0.95` → S, Q · `10 MW 3 Mvar` → S, cos φ ·
    `132 kV 1250 A` → S · `Z 21.78 ohm 33 kV` → S · `8 % 100 MVA 33 kV` → Z in Ω · `2500 kVA in MVA` → 2.5 MVA · `33 kV * 1.1` → 36.3 kV · `33*1.1/sqrt(3)`. Three-phase, U line-to-line; decimal comma works; a date or an ordinary word
    (`5 a 3`, `FRT 150 ms`) is never taken for a calculation. Tests: `tests/qcalc.test.js`.
  - **🎯 Focus** (`focus`, Today, Ctrl+Shift+F, task panel). One task, 25 / 50 / 90 min (or your own): a countdown bar at the bottom of the window (pause, +10 min, task done, end). **💭 Side thought** – Enter parks it in the Inbox (with the task's project)
    and you keep working. When time is up: a notification and one click **⏱ Log hours** (quarter hours, opens the normal entry window), **☕ Break 5 min**, +10 or Done. Finished blocks are listed on Today (deletable); a running block survives a restart.
    Tests: `tests/focus.test.js`.
- **✨ Find assumptions and decisions in a text** (module `assume`, under a note and under an e-mail, needs the local AI). The model reads the text and proposes what the study has to take as given and what was agreed (text + type + quote); you edit, untick and press
  *Add to assumptions* (state "to be confirmed", source = note / e-mail title). **Grounded:** a proposal with a number that is not in the text, or with words that are not in the text, is dropped; proposals already in the project's list are greyed out; nothing is saved by itself.
  `assume/ai.js` (pure), tests: `tests/assume-ai.test.js`; the browser mock answers the new prompt. Not tried on the real Qwen3-1.7B (quality on Slovak e-mails).
- **Reliability pass (no new features).**
  - **Locked files no longer cost data.** On Windows OneDrive, antivirus or the indexer can hold a data file for a moment. Before, a file that could not be read looked empty and the next save replaced it with just the new record; a note that could not be read opened as empty text. Now reads and the final rename are retried a few times, and if the file is still locked the save is **refused** (nothing is overwritten) and the text opens as an error instead of an empty note.
  - **Failed saves are visible.** Saving a record, note, document or setting that fails (disk full, locked file, folder gone) shows "Saving failed: …" instead of being lost silently.
  - **config.json is written atomically** (with a `.bak` copy); a damaged one is kept as `config.json.corrupt` and the last good copy is used – before, an empty config (power cut while writing) made the app forget the data folder and the Thunderbird pairing. Pasted / imported images are written atomically too.
  - One failed command can no longer lock up the whole backend (a panic under a lock); backup names with `:` are refused (`C:` would have meant "the current folder on C:").
  - **Formulas:** names like `constructor`, text values and overflow (`1e308*10`) now give an empty value instead of `NaN` / `Infinity`. *Typical next step*: "today" for waiting inputs uses the local date (it was UTC: wrong between midnight and 2:00 in summer).
  - Tests: unreadable file, atomic binary write, formula edge cases.
- **Scripts: change a block script by describing the change (local AI).** In the block builder, the row **✨ Change by describing** (only with the local AI on and a script open): *"add an Excel export"*,
  *"sort by P descending"*, *"remove the last step"*. The model sees the script as a numbered list and answers with at most 6 operations (add / change / delete a block); they are validated like "script from
  a sentence" (only existing blocks and simple values, never formulas, code, paths or output names; a block whose result another step uses is not deleted; max 40 blocks), shown as a list of changes, and applied
  only after **Apply the change** – one step of Undo. New: `ai-edit.js`, `ChangeAi.jsx`; tests `tests/aiedit.test.js`. Not verified with the real Qwen3-1.7B model on Windows.
- **Scripts: ⏭ Step by step.** New button next to ▶ in the block builder's Run tab: the script stops after every top-level block, the block is highlighted and shows what it produced (table / list / number), and a panel
  offers *Next step*, *Run to the end* and *Stop* (it also names the block that comes next). Rust: `script_run` takes `interactive` (stdin piped) and a new command `script_input`; the script side is `_pm_pause` in the
  builder prelude (also: a variable called `uid` no longer breaks the intermediate results). Test: `tests/blocks.test.js`.
- **Scripts: scripting lessons in the block builder.** Seven short lessons (first script, calculations and variables, values from a CSV, a loop over every file, a chart, own Python code, a script for a real job) on the empty builder page and in the **⋯** menu. The lesson card above the program shows the current step, ticks it off by itself when you do it (block added, field filled, script run, script saved) and goes back if you undo it; **Show me** does the step for you, plus a hint, skip and end. The CSV lesson can create a sample file. New: `Lessons.jsx`, `lessons.js` (lesson data + checks, pure), `lessons.css`, `lessons-i18n.js`; tests `tests/lessons.test.js` (every lesson can be finished with "Show me", generates valid Python and the no-input ones really run).
- **📥 Sort dropped files** (new SDK module `plugins/dropsort`, no Rust). Drop a file – or an e-mail saved as `.eml` – on a project **anywhere in the app** (project card, its entry in the side menu or project bar, the project page) or on nothing at all, and a window proposes where each file belongs: an input the project is waiting for, a Document control document (sent file of the last revision), a task from the e-mail, or a new received input. Rules propose at once (file in the project folder, shared words); the optional local AI only picks from that short list (agreement with the rules = high confidence). Nothing is filed until **File them**. Switch it off in Settings to keep the old quick add.
  Core: `data-drop-project` targets and a drop on nothing (`actions.dropFiles`), manifest key `projectDropOrder`, SDK `suggest` + `pdfText`.
- **✨ AI draft of a response to a DNO / TSO comment** (`plugins/comments` 1.2.0, no core change). ✨ on a comment (and **✨ Draft responses** for all open ones) – the local AI writes 1–4 sentences for the Response cell in the language of the comment,
  from the data of the project only: confirmed assumptions / decisions, inputs, tasks (also the linked one), milestones, notes and our earlier responses. **✨ Draft from my sentence…** puts your own sentence into words.
  The draft sits under the comment (editable, ✓ Use / ↻ Again / ✕ Discard, "What it is based on"); nothing is saved as a response, sent or written into their Excel by itself. What the data do not say becomes a visible
  **[to add: …]** gap (such a response is not marked answered, and Export / "Responses into their file" ask before going on); a sentence with a number that is in neither the comment nor the data is dropped.
  Tests: `tests/cmtreply.test.js`. **Not verified with the real Qwen3-1.7B** (quality of the wording, speed).
- **📈 Chart in one click** (module `quickchart`, uses the Diagrams chart; no Rust, nothing leaves the PC). From a CSV / TSV / txt or an Excel file (every sheet) the app guesses the X axis (time `hh:mm:ss`, date, or a first column that only grows; otherwise the row number)
  and the Y columns (numeric, up to 6; columns of a very different size stay off so they do not squash the small ones), draws the chart with axes from the headers (`U [pu]` → unit) and offers **🖼 Copy image** (PNG to the clipboard for Word), **⬇ PNG**, **⬇ SVG** and
  **📈 Save as a diagram** (kept in Diagrams under a project, tune it there). Title, X and Y can be changed in the window. Start: Ctrl+K → *Chart from a table*, Diagrams → *From a table*, Scripts → *Chart from the result*
  (tables in the output folder, also in the ▶ Run tab of the builder) and Scripts → Runs → ⋯ → *Chart from the result* (tables of a chosen run). Diagrams can now be opened on a given diagram (`route.diagramId`, also from links). Tests: `tests/quickchart.test.js`.
- **Scripts: results as a Word table.** Run menu (**⋯ → 📋 Copy results as a Word table…**) for every run that saved a CSV / Excel / JSON: the table of the result with **units read from the header** (`U [kV]`, `P_MW`, `f / Hz`), **rounding by unit** (kV 2, A 0, % 1, p.u. 3 …, or your own per column), decimal comma / point, renamed headers, chosen columns, optional caption, grid or horizontal lines, and a preview. **Copy to Word** puts an HTML table on the clipboard (Word pastes a real table with a shaded header), **Copy as text** tab-separated text. Settings are remembered per script. New: `wordtable.js` (pure, `tests/wordtable.test.js`), `WordTable.jsx`.
- **Scripts: check before running.** A new box *Check before running* at ▶ (Scripts page and the builder's Run tab) says what will probably fail **before** the script runs – the script itself is never
  executed. Instantly: `input()`, `plt.show()`, a `while True` that never ends, `"C:\temp\…"` in a normal string, `import powerfactory` in plain Python, a package missing from `# @pm needs`.
  **Check** adds a probe in the real Python: syntax error with the line, package not installed (one-click install), a name defined nowhere, a chosen input file / folder that does not exist, and for CSV
  the columns, separator and encoding the script does not match. Before ▶ it runs by itself (switchable) and asks only when it found an error. With the local AI on, **✨ Read with AI** adds what else
  the model expects to fail – every tip must point to a real line and may use only names and numbers from the script / table. Code: `modules/scripts/check.js` (pure), `checkrun.js`, `Check.jsx`; tests in `tests/check.test.js`.
- **Compact / airy density.** One switch for the whole app: *compact* (tighter gaps, lower rows, more on the screen), *normal* (as before) or *airy* (more room around everything). Button in the title bar (cycles the three),
  **Ctrl+Shift+D**, Ctrl+K → "Density", or Settings → Look → Density. Works in every look (Classic, Calm, Workbench), dark and light; the spacing of pages, panels, rows, cards, tables, fields, side menu and the
  boxes' gaps follows it (`src/density.css`, `core/density.js`). Saved in the settings as `density`; "normal" changes nothing.
- **🎨 Ready-made colour themes** (Settings → Look → Colour theme). Eight matched themes – Indigo (as before), Forest, Ocean, Sunset, Plum, Rose, Sand, Graphite – each with its own light and dark surfaces, text and accent. Each tile shows a small preview of the window; pointing at it shows the theme on the real app (nothing is saved), a click applies it and the toast offers **Undo**. Works in every look (Classic, Calm, Workbench and the Studio frame takes the theme's ink colour); your own accent colour stays free, with transparency on a theme only changes the accent. Contrast is checked in `tests/themes.test.js` (text 7:1, muted text and accent text 4.5:1 on every surface, both modes). Code: `core/themes.js`, `core/ThemePicker.jsx`.
- **✨ What's new after an update** (`plugins/whatsnew`, SDK module, no Rust). After updating to a newer version the app shows one window with the new things, each with a **Try it** button that opens the feature (a page, a project tab or a module window); *Back to the news* stays in a toast. Open it again with Ctrl+K → *What's new* or Settings → *What's new* (also switch it off there). Every module can declare entries with the new manifest key `whatsNew` (or a row in `plugins/whatsnew/entries.js`: `{ id, since, icon, title, text, try }`, see its manual). The last seen version is remembered per computer; an existing installation without a record counts as coming from 1.6.0, a new one shows nothing. Tests: `tests/whatsnew.test.js`.
- **🗓 Week on one page** (new SDK module `weekplan`, *Plan → Week*, Ctrl+K → Week; no core change, no Rust). Mon–Fri in columns (Sat/Sun appear when something is there, or with the *Weekend* button): tasks due
  that day, milestones, deadlines, meetings, own events and the hours you logged, with a load bar per day (logged / planned remaining estimate against free capacity = working hours − meetings; holidays and leave = 0).
  A day that is overbooked turns red, the header sums the week. **Drag** a task, a milestone or an own event to another day (toast with *Undo*); tasks without a date and overdue ones wait in the *No date* tray –
  drag a task from it onto a day to give it a date, or back to remove the date. Tick a task as done in place, type a title under a day to add a task, ⏱ logs hours on that day, project filter, Alt+← / Alt+→.
  Working hours per day = the setting of the Day plan (default 7 h). Tests: `tests/weekplan.test.js`.
- **▶ Presentation mode** (module `present`, no core change). A project in full screen, clean and ready to show at a meeting: button **▶ Present** in the project header or Ctrl+K → *Present project: …*.
  Slides (empty ones are left out): overview (status, health, phase, client, three key numbers), milestones timeline, tasks by column with progress, inputs still missing, assumptions waiting for confirmation, hours vs budget with the last 6 weeks.
  Keys: arrows / space / click = next, 1–9 = slide, **C** = client view (hides the hours), **D** = light / dark, **F** = full screen, Esc = exit. The control bar and the pointer fade out while idle; the text scales from a small laptop to 4K.
  Read-only – it saves and changes nothing. Adds the window permission `set-fullscreen` (capabilities). Tests: `tests/present.test.js`.
- **Project colour + icon.** Every project has a colour (as before) and now also an **icon** (32 line icons: zap, battery, sun, hard hat, map …, or none = initials). Click the mark in the project header (or use the *Colour and icon* block on the Overview) to pick a palette colour, **your own colour** (spectrum / HEX) and the icon. The mark shows everywhere the project name does: side menu (also in the narrow rail), the project tabs of the Workbench look, project cards, tasks, Today focus card, hours, timeline, client view, document register, files, library and the **calendar** (an icon replaces the type symbol on the project's items; the project filter shows it too). A project without an icon looks as before (coloured dot; initials tile on the cards). Tests: `tests/project-icon.test.js`.
- **Scripts: run one script for several cases.** New box **🗂 Several cases** on the script page (no PowerFactory): pick the inputs that change, add cases by hand, as a **range** (from – to – step) or
  **pasted from Excel**, press ▶ – the script runs once per case and the results of all cases land in **one table** (case, changing inputs, every `name = number` found in the output, status).
  Values outside the script's limits are red, a failed case does not stop the batch (or does, if you tick it), each case gets its own output sub-folder, the table copies into Excel / Word and saves as CSV
  (decimal comma in the Slovak UI). Logic `batch.js` (tested in `tests/batch.test.js`), runs `batchrun.js`, dialog `Batch.jsx`; the table of the last batch is in the doc `script-batches`.
- **🎙 Offline dictation** (new SDK module `plugins/dictate`, Rust `speech.rs`; Windows). Speak a task or a note – the app transcribes it **without internet** (whisper.cpp + a Whisper model,
  downloaded on a click in Settings → AI → Dictation, pinned + SHA-256 like the local AI, nothing is sent anywhere). **Ctrl+Shift+M** (or Ctrl+K → Dictate; in a note the 🎙 button dictates to its end).
  Recording starts at once, Enter stops it; the text lands in an editable box first. *Tasks:* project, day ("do piatku", "zajtra", "15. marca", "o dva týždne") and priority ("vysoká priorita") are read
  from the sentence by rules (the quick-add parser), several tasks with "ďalšia úloha", every field editable, created only by a click. *Note / text only* as alternatives. Optional ✨ split of a long
  dictation into tasks by the local AI (only words that were said). Models: **Accurate** (large-v3-turbo Q5, 574 MB) and **Fast** (small Q5, 190 MB – Slovak is weak there). Measured on real Slovak speech
  (FLEURS sk): 11.1 % wrong words (Accurate, default settings) → 9.5 % and 2.7× faster with greedy decoding and an encoder window that fits the recording; Fast 36.5 %. Fixed language is 2× faster than auto-detect.
  Core: `tasks` exports `parseQuick` as a service, note text tools get `append`, `ai.rs` shares its download helpers. Tests: `tests/dictate.test.js`, `cargo test speech`.
- **Today as a dashboard of tiles.** Today opens as a grid (List is one click away). Unlocked (🔓), every tile can be moved (⠿), widened (1 · 2 · 3), given a height cap (↕ auto / S / M / L – the content scrolls) and **hidden** (✕); *＋ Add tile* brings hidden ones back, ↺ resets. Generic option `tiles` of `Boxes` (core), used by Today; Today starts as a grid for new layouts (a saved List/Grid choice is kept).
- **Scripts: click a number or a chart and get an explanation.** After a successful run the numbers in the output (`U_bus3 = 1.08 pu`, numbers in printed tables) are clickable. A card shows what the number probably is
  (guessed from the name and unit), whether it is inside the limits of the script, how it compares with the other similar values of the run (min / median / max, far from the others) and with the previous run.
  All of it is computed by the program, so it works without the AI; with the local AI the same facts are put into words (sentences with numbers that are not in the facts are dropped). The ❔ button of a chart
  explains it from the CSV / Excel table next to it (same name first): min / max and where, course, large steps, values outside the limits. Works on the Scripts page and in the block builder's Run tab.
  "Unusual" is judged only against your own data, never against general "normal" ranges. Windows check pending (real PF logs, real Qwen3 answers).
- **✨ AI assistant in a side panel** (`aiwork`, floating panel, no core change). Ask about the open project from any page without switching: Ctrl+Shift+A, the ✨ tab on the right edge or Ctrl+K. It follows the open project page (remembers the last one; a pin in the header picks one project or all), keeps the conversation per project while the app runs, completes a short follow-up ("and from whom?") with the previous question, and shows the source records (click opens the task / project) with copy. Docked beside the page in a wide window, over it in a narrow one. Same facts, checks and limits as the Ask card (`runAsk` is now shared); works without the AI as a search. Tests: `tests/aiside.test.js`.
- **Scripts: limit check you can see.** A log line with a value outside the limits (written at *What came out*) is red in the output itself, with a tooltip; buttons **+ Voltage / + Loading / + Short circuit** add a typical limit line to edit. Same limits as the run history and the many-cases table. Tests: `tests/summary.test.js`.

## 1.6.0 – 2026-12-25
- **Design pass 3 (no new features).** Page titles are plain text on every page (the side menu already shows the icon – before, half of the pages had an icon in the title and half did not); the page starts
  right under the hub tabs (no extra gap); the right-hand controls of a toolbar (Hours, Calendar) move together to a second row at the right edge in a narrow window instead of breaking up; the cat and the
  calculator button are smaller and quieter until you point at them and the page keeps more room under its last row; "Add a tool" in the side menu is no longer cut off.
- **Files:** the preview pane is a narrow strip until you select a file (then it opens wide as before); a long path shows its end (the folder you are in) instead of cutting it off; the tool row
  (filter, new folder, view) no longer breaks into three uneven rows. Task panel and task dialog: fields sit in columns only when each has room for its text (project names are no longer cut off).
- **Scripts: a shorter way from nothing to the first result.** ▶ in the block builder now runs the script at once even when it asks for inputs (before: only scripts without inputs; with inputs you had to press a second ▶ in the tab); if a folder or file is still empty, the app says which one (message + line above the button, ▶ disabled) instead of failing in Python. Same hint on the Scripts page. The Scripts page shows the **Output** (and plots) right under the inputs, the code editor comes after (an order you saved yourself is kept). The new-script template is in the app language, starts with an empty output folder (no more non-existent `C:\PF_export\data`) and creates the folder itself. Tests: `tests/scripts-start.test.js`.
- **Three new SDK modules** (`plugins/`, no core change, no Rust; all local, nothing is sent or changed by itself):
  - **📌 Assumptions and decisions** (`assume`, project tab *Assumptions*, Ctrl+K → New assumption). What the study rests on: assumptions and decisions with a state *to be confirmed → confirmed → rejected* (who, when, source, note), quick add with Enter,
    filters, **✉ Ask for confirmation** (draft e-mail with the open ones, never sent by itself) and export for the report appendix (table to the clipboard, `.md`, Excel). Project overview card + a line in the morning summary while something waits for confirmation.
  - **☑ Checklists** (`checklists`, project tab *Checklists*, Ctrl+K → Start list). Your own repeatable lists (model check before simulation, before sending a report, project start …): templates edited as one item per line,
    *Add example lists* inserts three basic ones; a started list is a copy on the project with ticks (date), progress, own items, copy as text; unfinished lists on the project overview. Quick ticking never loses a click.
  - **🌙 End of day / ↩ Where I stopped** (`resume`, Today). One sentence per project in the evening (projects with hours / changed tasks today are offered), unfinished *My day* tasks can move to the next working day, today's hours with *Log hours*.
    In the morning the card *Where I stopped* on Today, the project overview and the morning summary bring it back.
  - Tests: `tests/assume.test.js`, `tests/checklists.test.js`, `tests/resume.test.js`.
- **✨ AI features tuned** (measured on the real Qwen3-1.7B, no new modules). **One mark:** ✨ = uses the AI, 💡 = rules only (the old 🤖 and the ✨ on non-AI buttons – project template, suggest in Library / Scan / Documents, animations – are gone). **One place:**
  Settings → **AI** now holds the model, AI at work, translate / summarise and the auto day plan. **Prompts:** *morning summary* (days in whole words – "12 d" was read as 12 December, language also in the user message, every overdue item named; sentences the data do not support, invented times and the date header
  are dropped, nothing reliable left = the plain morning line stays); *translation* (the text goes bare as the user message – with `<data>` tags the model returned the original or kept the tags); *summary* (language of the text, no greeting / signature, name of the greeting cut);
  a looping answer ("zabezpečenia zabezpečenia …") is cut off in `aiAsk`. Tests: `trimLoop`, `groundBrief`, prompts.
- **⚡ Speed (start, page switching, saving).** Measured in the browser preview with 3 000 tasks, 1 500 inputs, 60 projects and the CPU slowed 4×: start **5.5 s → 1.4 s**, Tasks page **1.6 s → 0.13 s**, Today **0.9 s → 0.13 s**.
  - Dates, times and numbers are formatted with cached `Intl` formatters (`dtf`, `nf`, `coll` in `core/util.js`; `date.toLocaleDateString(loc, options)` builds a new formatter on every call – 130–220 ms per page with a few thousand rows), the text sorts use one collator.
  - **Boxes** (Today, project overview …) no longer measure every panel again after each render (a forced layout of the whole page each time); lookups per card are O(1) (`byId`, hours per task).
  - Long lists show the first rows and **Show more (n)**: the board columns (40; the Done column grows for years), Today → My tasks (30 / 30 / 15). The menu badge of the trackers is counted only when inputs, projects or the day change.
  - The start-up bundle is 27 % smaller (script page and its code editor load when opened; the scheduler window `scriptJobs` is an overlay on demand).
  - Backend: all data commands (collections, documents, files, UI state, backups, module list, script library, file helpers) run on worker threads instead of the window's main thread – saving no longer freezes the window; the UI sends them in order through one queue
    (`tauri-bridge.js`), so "save, then read" behaves as before. The data files are read into the cache while the web view starts, the scratch-folder clean-up runs in the background, a write no longer parses the old file again to keep it as `.bak`
    (only a file this program read or wrote itself skips that check; a damaged file never replaces the good `.bak` – tests added).
  - Tests: `tests/perf-helpers.test.js` (formatters equal `toLocale*String`, collator, id maps, hours), `store::tests` (backup rule, warm-up).

## 1.5.0 – 2026-12-20
- **🛡 Check of new input files (duplicates, suspicious changes).** When a file is added to an input (input detail, Scan inputs, drop on a project) the app checks it in the background – **rules only, no AI model, files are only read and nothing is changed**; the result is a warning (✕ to dismiss) in the Inputs tab and the project Overview, the tab label shows `⚠n`.
  **Duplicates:** same path in another input, same PDF text (fingerprint), same size + name, same size, same name apart from the revision mark (`rev B`, `v2`, `(1)`, `copy`) = new version / changed without a new revision.
  **Suspicious change:** fault level max / min, X/R and impedance found in the PDF (`findCandidates`) against earlier files of the project and the saved key values – ×2 notable, ×10 strong, ≈ ×1000 "possible unit slip MVA ↔ GVA"; units are converted, a value close to any earlier one (several busbars) is fine; voltage / frequency / clearing time are not compared.
  **Contradiction:** minimum fault level above the maximum in one document. Warnings and the values of checked files live in the document `input-checks` (≤ 200 warnings, ≤ 300 files); Settings → Files switches it off. `inputs/checks.js` (pure, `tests/checks.test.js`), `guard.js` (runner), `Checks.jsx`.
- **🗓 Day plan** (module `dayplan`, Today). The tasks worth doing today (overdue, due within 3 days, in progress, high priority, in *My day*) in a proposed order with the reasons from your data
  ("2 d overdue", "due today", "in progress"), the remaining estimate (estimate − logged hours) and a line where the day is full (working hours − today's meetings; Settings → Day plan). The base order
  comes from rules; the optional local AI re-orders it once on the first open of Today each day (↻ again) and adds one sentence – an overdue task can never be put behind one without a deadline, unknown
  numbers are dropped. ↑ ↓, ▶ stopwatch, done box; **Accept the plan** puts the tasks that fit into *My day* (nothing changes before that).
- **⏱ Auto hours** (module `autohours`, Today). The app notes **locally** per day and project the seconds the project page was open with the window in front and the mouse / keyboard in use, and the names of files
  from the project's folder opened from the app (90 minutes of outside work count after opening, e.g. PowerFactory; sleep / lock is not counted, a running stopwatch is not counted twice). The card *Proposed hours*
  shows tracked − already logged, in quarters of an hour, with a note from the tasks you changed – **Log**, edit in the row, open the editor, or dismiss. Never logs by itself. Settings → Auto hours: off + delete.
- **📤 Project handover** (module `handover`, project tab *Handover*, 📊 menu, Ctrl+K). One click: a short overview for a colleague who takes the project over – status, hours vs budget, overdue / in progress /
  waiting tasks, missing inputs, open comments and questions, mails without a reply, milestones, meetings, deadlines from mails, last changes, contacts, notes. Built from the data by rules; *Add an AI summary*
  puts 3–5 sentences on top (sentences with numbers that are not in the data are dropped). Editable, copy / save .md / e-mail / save as a project note.
- Tests: `tests/dayplan.test.js`, `tests/autohours.test.js`, `tests/handover.test.js`. No version bump.
- **Translate (SK ⇄ EN) and automatic summary of long notes / e-mails** (module "AI at work", needs the local AI; nothing is stored except the summaries of notes, nothing is applied by itself).
  Under every note and in the "Task from an e-mail" window: **🌐 Translate** (language recognised by rules, ⇄ turns the direction, long text in parts with the original paragraphs / Markdown, a glossary of grid-code terms in the prompt,
  numbers compared with the original, result next to the original – copy or save as a new note) and a **3–4 sentence summary** that appears by itself under a long text (notes ≥ 1 500 characters, e-mails ≥ 750; after you stop typing;
  a sentence with a number that is not in the text is dropped; kept per note, redone after a > 30 % change; off / threshold in Settings → Other). Also a "Translate and summarise" tab on the AI at work page.
  New generic manifest key `textTools` (`slot: "note" | "mail"`), `plugins/aiwork/text.js` (pure), `tests/aitext.test.js`; the e-mail dialog now also gets the whole body with line breaks (`bodyKeepLines`). Not verified with the real Qwen3-1.7B (quality / speed of Slovak ⇄ English).
- **Automatic backup – your schedule, status, restore from the second place.** Settings → Data → Automatic backups: **Back up** every hour / 6 / 12 h / once a day (default, as before) / every 3 days /
  weekly – checked at start and then every hour while the app runs. A **status** shows the last backup (and how long ago) and the second place; ⚠ when the backup is late, the last attempt failed
  (with the reason) or the second place is not connected. The **second place** (USB drive or a folder that OneDrive syncs – the app only copies into the folder, nothing goes to a cloud API) is now
  copied through a `.partial` folder, must not lie inside the data folder, is reported when it fails, and **backups on it can be restored** (list "On the second place"). Only one backup runs at a time;
  rotation of the second place only deletes folders named `yyyy-mm-dd-hh-mm`. Rust: `autobackup.rs` (`backup_auto(everyHours)`, `backup_list(mirror)`, `backup_restore(from)`), tests for the schedule.
- **Input reminders (module `chaser`, SDK).** An input that is overdue by N days (default 3) gets a **reminder e-mail draft ready on Today**, one per project + provider: the list of inputs is written by the
  app, the tone gets firmer with each reminder, optional **✨ AI rewrites only the opening** (facts-only prompt, bounded JSON). The draft opens in Thunderbird (or goes to the clipboard) – **never sent by
  itself**; taking it marks the inputs (date + count, "missing" → "requested") with **Undo**, and a reminded input rests for N days (default 7); 💤 snoozes for 3 days. Settings → Input reminders:
  threshold, repeat interval, provider filter (e.g. `DNO, TSO`); the morning summary mentions the count. Tests: `tests/chaser.test.js`. No version bump.
- **One-click project set-up from a study template.** The built-in templates (G99, RfG / Synergrid, small study) now also bring **required inputs** (SLD, fault levels, inverter / transformer data, PPC settings, protection settings …, status "missing")
  and a **folder structure** (`01 Inputs/Grid`, `02 Model`, `03 Simulations/RMS`, `04 Report` …). *New project* creates all of it in one click: milestones, tasks, inputs and the project folder `<chosen root>\<name>\…`
  (root remembered, can be switched off; a folder error never blocks the project). Own templates get a **Project folders** list in the template manager.
- **✨ Fill from a template** in the project header: adds only what an existing project is missing (same title / input name = already there), suggests the template by the project's grid code, creates missing folders.
- Rust: `fs_ensure_dirs` (idempotent, relative names only – no `..`, no drive, nothing outside the base) + unit test. Tests: `tests/ptemplates.test.js`. No version bump.
- **Hours estimate + next step (module `plugins/aiplan`; rules always, the optional local AI only judges a short numbered list; nothing happens without a click).**
  *Task form (dialog and docked panel):* while you type a title and **Estimate** is empty, a box suggests **≈ 8 h (7,5–9 h) from 3 similar finished tasks** – median of their logged hours (else their estimate), similarity by the Ctrl+K rules (stems, SK ↔ EN synonyms),
  list of the tasks behind it, **Use 8 h** / ✕; an estimate that is > 2× off from similar tasks gets a note. **✨ AI check**: the model sees titles only (no hours) and picks which tasks are the same kind of work, hours are recomputed from those.
  *Project overview, card 🧭 Next step:* steps that projects and study templates of the same framework (G99, RfG …) had after the point this project has reached (**→ typically next**), steps they had *earlier* that are missing here (**↩**),
  inputs waited for ≥ 10 days (**⏳**); each with how many similar projects had it, `≈ h`, **＋ Task** and ✕ (hidden steps come back with ↺). **✨ What fits now**: the model picks ≤ 2 of the candidates for the current state with a short reason (a reason with unknown numbers is dropped).
  New generic manifest key `taskFields` (extra block in the task form), `services.studyTemplates` (ptemplates). Tests: `tests/aiplan.test.js`. Real Qwen3-1.7B not measured (mock only).
- **📜 Explain a clause of a standard (Library, Compliance).** Type a reference – "RfG čl. 20", "G99 clause 10.4", "Art. 13(2)" – in *Explain a clause of a standard* (Library) or press **❔** on a compliance requirement (its reference is used). The program finds the clause in the page-indexed text of your library (rules, no AI: skips the table of contents, ends at the next article, continues over page breaks, cuts out paragraph (2) / point (b) when asked) and shows the text with a link to the page. With the optional local AI a short explanation **of that text** follows; sentences with a number that is not in the clause are dropped (`ai/ground.js`). When the clause is not in the library only a **general explanation** is offered, marked as *not from your copy* and without numbers (the model may answer "not sure"). New: `library/explain.js`, `library/ExplainRef.jsx`.
- **❔ "What does it do?" on every block of the script builder.** Shows what the block is for, its settings in words, the variables it creates and its **Python** – without AI; with the local AI a button writes a short explanation of exactly this block with these settings (numbers not in the facts are dropped). New: `scripts/explain.js`, `scripts/ExplainBlock.jsx`, `blockCode()` in `blocks.js`.
- Tests: `tests/explain.test.js`. No version bump.

- **Automatic summary of every script run.** After a successful run the **limit check** (plain code, when you wrote limits) and – with the local AI switched on – a short **🤖 summary** are made **by themselves**, no click;
  they are stored with the run (history of runs shows "⚠ outside limits: n" and the summary text), also for runs from the scheduler / project card. Numbers in the AI text that are not in the log get a warning.
  One question at a time; switch in the box "What came out" (**Summarise automatically after every run**, on by default – turn it off if you do not want the model loaded after each run). The log box grows with the summary instead of clipping it.
- **Pre-submission completeness check (rule-based, no AI).** When a project is set to **done** or a milestone is **submitted** (project page, Today), the app first lists what is still missing and lets you
  *go back and fix it* or *continue anyway* (Enter does not confirm; nothing is blocked silently, an item opens its tab). It looks at: inputs not received (and received ones with neither a file nor a note), open tasks
  (for a milestone only those due until its date), unsubmitted milestones (for a milestone only the earlier ones), open DNO/TSO comments, unanswered questions to the client, compliance requirements neither met nor
  n/a, simulation cases without *pass*, Document control (document without a revision, last revision not checked / approved, no files attached) and the **expected outputs of the study template**.
  The same list is the **✅ Completeness check** panel in the project overview, where the expected outputs (documents that must exist in Document control and be submitted) can be edited.
  Templates got **Expected outputs** (template manager; built-in templates have one; *📋 save as template* takes them from the project and its documents); a project created from a template remembers them
  (and the names of the template inputs) as `project.expect`. New plugin `plugins/precheck/` (switch off in Settings → Modules); the core got only the generic `gates` manifest key + `core/gates.js` + a list dialog.
  Tests: `tests/precheck.test.js`.
- **AI morning summary runs by itself (module aiwork, on by default, Settings → Other → AI at work).** The summary is made at the **first opening of Today** in a day and at the morning-summary hour of the
  reminders, where the **Windows notification** now carries its first sentences instead of the plain counts (plain notification as before when the AI is off / not downloaded / fails; waits max 3 min).
  One generator serves the card and the notification, so the model runs once a day; the result is saved for the day together with "what it is based on". No background service: it works while the app runs
  (tray + start with Windows recommended); opened after the morning hour, it runs right after start. New generic manifest key `morningAsync` (`async data => text|null`) in the registry / `core/reminders.js`.
- **AI can file standards into folders and create a new folder when none fits.** Library → folders → **✨ Sort automatically** now opens a review of all standards without a folder:
  rules first (designation → UK / EU / IEC …, 💡), the optional local AI for the rest (🤖). The model picks a folder from the numbered list or – only when none fits – proposes ONE new folder
  (validated: 1–3 words, no catch-alls like "Other", never a duplicate of an existing folder, the same name from several standards = one folder). New folders are listed with an editable name / short label / colour
  and are created only when you press **File them** and at least one ticked standard uses them; the model alone is never ●●● and low-confidence rows start unticked. The standard editor has **🤖 AI folder** for one standard.
  `services.aiFolder`, `ai/folders.js`, `library/foldersort.js`, `library/FolderSort.jsx`. AI off = the rules still work (same dialog).
- **Fix: wrong AI tags** (a cable standard got "power quality" and "G99"). The tag prompt no longer contains example designations the small model copied; a designation tag (G99, PPC, EN 50549 …) that is not
  written in the text is dropped, any other AI tag without support in the text is shown last as "?" (max 1) and is left out of "Add all".
- **Fix: "no graphics card found" stayed in Settings → AI after updating the runtime.** The GPU probe made with the old CPU runtime was kept, and the page only probed when it was opened.
  Now an update clears the old probe result and the page probes again as soon as the update finishes. If the card is still not found, Settings → AI → Diagnostics shows the output of `llama-server --list-devices`.

## 1.4.1 – 2026-12-19
- **AI-assisted sorting (needs the optional local AI of 1.2.0; every feature also has a rule-based fallback and nothing is applied without a click)**:
  Scan inputs gets **🤖 AI suggestions for unsorted** (file → input, from the name, folder and the first page of the text) and **📚 standard tags** from the designation in the file name (G99, P28, G5/5, RfG …);
  Compliance gets **Suggest standards** (requirement → library standard: designation rules first, the model picks from the list for the rest) and a **by topic / by standard** grouping;
  the Inbox on Today gets **🤖** (note → task / note / question / finding + project). The model only chooses a number from a short list; the confidence level (●●● / ●●○ / ●○○) comes from agreement with the rules,
  not from the model's own claim. `services.aiSortOne / aiSortAll`, `src/core/suggest.js`, `scripts/ai-sort-eval.mjs` (accuracy check on a labelled set). See ADR-0003.

## 1.4.0 – 2026-12-19
- **Ask your PDFs (✨, Library).** Type a question – "kde je limit napätia v G99?" – and the library answers with the **pages** that fit, each with a short excerpt (hits highlighted); a click opens
  the PDF at that page. Rules, no AI needed (`core/pdfsearch.js`): the question is split like Ctrl+K does (stems, SK ↔ EN synonyms: *napätie* finds *voltage*), question words are dropped, a word
  with a digit that names a document ("G99") limits the search to it, pages are ranked BM25-style per word-with-synonyms, higher when the words stand close together. With the optional local AI the model
  adds a few search words and says which of the best 8 pages really answer the question – only a bonus, it can not bury a clear hit. Text stays in this window's memory (≤ 60 M characters).
  **The PDF text index now stores pages** (form feed between pages): the "Index PDF text" button offers a one-time re-index of the standards indexed before; Ctrl+K full-text search is unchanged.
- **Tags with suggestions (tasks, standards, findings).** Tasks have tags now (chips on the card, `#frt` in the task filter / Ctrl+K), standards and findings keep theirs – one shared field
  (`core/TagField.jsx`) with remove ×, autocomplete from the tags you already use and **dashed suggestion chips** you click to accept (or dismiss ×, or "Add all"): tags already used whose word
  or synonym is in the text, abbreviations in capitals (PPC, FRT, G99). The quick-add dialog (Ctrl+N) shows them while you type. **✨ AI tags** (local AI on): the model picks from your tags (numbered
  list, ≤ 5) and may propose ≤ 3 new short ones; for a standard it also reads the first ≈ 1 200 characters of the indexed PDF. Nothing is ever added by itself.
- Tests: `tests/pdfsearch.test.js`, `tests/tags.test.js`; ADR-0006. No version bump.
- **✉ Reply draft for a mail.** Ctrl+K → "Reply draft for the selected e-mail" (or *Draft a reply* in the task dialog): pick the project and get a short reply from the project state (inputs missing / requested, language of the
  mail). Without the AI a template, with the local AI a model text that may use only those facts (fenced as data, bounded JSON). Shown in an editable field, *Copy* → paste into Thunderbird; **never sent or stored**.
- **🔎 Key values from a PDF.** A PDF in an input (DNO / TSO report) → fault level max/min, X/R, impedance, voltage, frequency, clearing time with the **page** and the **sentence** (page viewer in the dialog). Numbers are found
  by regular expressions in the PDF text (never invented), rules say which quantity, the optional AI only files each number under a quantity (0 = none; a quantity whose unit does not fit is refused). Rules + AI agree = "AI = rules";
  only ticked rows are saved (input detail → *Key values*, chips in the Files view). `core/PdfView.jsx`: new `pdfPages()`.
- **📊 What came out.** After a successful script run (Scripts and the builder's Run tab): optional limits (`U 0.9 .. 1.1`, `I <= 100`) are checked against `name = number` lines of the log by plain code – outside values shown at once,
  a limit with no value in the log is marked "?" (not OK). With the AI the button *Summarise the result* writes 3–5 sentences that repeat that check.
- Tests: `tests/mailreply.test.js`, `tests/extract.test.js`, `tests/summary.test.js`. ADR-0007.
- **Comparison of two script runs.** Every run of a script (by hand, scheduler or project card) is now kept: inputs, output and the result files from the output folder (PNG/SVG plots, CSV / Excel / JSON tables,
  small text files) are copied to `<data>/script-runs/` by the new Rust command `run_snapshot` (8 MB per file, 24 MB / 60 files per run, last 10 unpinned runs per script; runs can be named, pinned, deleted).
  The new box "Runs and comparison" on the script page opens a side-by-side comparison A ↔ B: tables with changed cells, Δ and Δ %, added / removed rows and columns (rows matched by key column, tolerance, own
  .xlsx reader – no dependency), plots side by side / slider / difference, changed inputs, output line diff. Logic in `compare.js` + `xlsxread.js` (tests/compare.test.js), UI in `Runs.jsx` / `Compare.jsx`.
- **Converter: smarter adding of files.** The engine (1.1.0, `--scan`) only looks into a new PDF / image: which pages are a drawing, a scan or text, and the sheet size. Under the file
  list the app suggests the tool ("2× drawing A1 → Drawing from PDF", one click); files dropped on a tool that does not take them switch to one that does. Rules only, no AI needed.
- **Converter: names from the content (✨).** Reads the title block (bottom-right corner) or the header and proposes `HWF-E-102 Single line diagram` instead of `…_page3`; a PDF with
  several drawings gets a name per page (`outs` in the job file). Printed labels (Drawing No / Číslo výkresu / Title / Názov) first, the local AI fills the gaps; its answer is used
  only when the number is in the text letter for letter (grounded) – it cannot invent a name. The suggestion is editable, ↺ restores the original name, duplicate outputs block the run.
- **Converter: an error explained.** Known engine messages (password, no OCR language, output file open, memory, Word, sheet too large for Word, page range, missing / damaged file) are
  explained at once by rules; for any other and with the AI on, "Explain (AI)".
- Code: `src/modules/converter/smart.js` (pure, `tests/converter-smart.test.js`), `conv_scan` command, `converter-engine/pm_engine.py` (AGPL part) `--scan` and per-page `outs`.
- **Map of projects (Plan → Project map).** Every project can have a site (place or coordinates); the map shows them coloured by project health (green / orange / red / grey, hollow = on hold or
  preparation), with zoom, pan, merging of close points and a project card. The site is set in the project overview (new *Site* panel), in the map's dialog – place search from a built-in list
  (Britain + Ireland in detail, big cities of the world), coordinates (`57.15, -2.09`, `57.15N 2.09W`) or a click on the map. **Offline:** the base map is a simplified Natural Earth outline
  bundled with the app (≈200 kB, loaded only when the map opens) – no tiles, no network. SDK module `plugins/map/`, data from `scripts/gen-map-data.mjs`, tests in `tests/map.test.js`.
- **New module "AI at work" (`plugins/aiwork`, needs the AI module)** – five helpers on the local model, nothing is ever applied without a click, everything is also shown as plain records the model was given:
  - **Morning summary** card on Today (button, not automatic): late / due soon / waiting for / meetings / what changed since yesterday, in a few sentences + "What it is based on".
  - **Ask the project** (page *Tools → AI at work*, Ctrl+K, tab ✨ in every project): the records are ranked by the Ctrl+K search rules (new `sdk.text`) and the best ~3 200 characters go to the model; the answer lists its source records (click opens them); works as a plain search without the AI.
  - **Meeting notes → tasks**: dates by rules, the model only picks a date number; invented tasks are dropped; other people's tasks unticked and created as "waiting"; confirm before creating.
  - **Weekly report** from hours, done tasks, inputs and the change history – built by rules, the AI adds the summary paragraph; Copy / Save .md / E-mail.
  - **Tidy up a note** into text / list / table as a proposal, with a check of lost / added numbers; replace (old version stays in the history) or save as a new note.
- `sdk.text` (`queryWords`, `score`, `norm`, `stem` of the Ctrl+K search) for modules; mock stand-in answers for these prompts in `src/mock.js`; `tests/aiwork.test.js`.
- **UI polish pass (no new features).** Project tabs (Overview, Tasks, Inputs …) now scroll down to the window edge instead of being cut in the middle of a card above an empty 84 px strip (the room for the floating buttons moved inside the scroller; all three looks). Drop-down lists no longer clip their text (Standards library filters, Settings, toolbars). Timeline: the ‹ Today › buttons stay together instead of the "›" wrapping alone. Workload: legend for the green capacity bar and the estimate bar. Knowledge: empty state no longer shows the message twice. Standards library: group "Bez štítku" without the English word.

## 1.3.2 – 2026-12-18
- **Fix: the GPU was never used after an update from 1.2.x.** The update kept the old CPU runtime (no `ggml-vulkan.dll`), so Settings said "no graphics card with Vulkan found".
  The runtime folder now carries a marker with the SHA-256 of the archive it came from; an older / unmarked runtime is flagged **outdated** and Settings → AI shows
  **⬆ Update the runtime** (only the ~30 MB runtime is downloaded, the model stays). Found on the real PC: the folder listing had only `ggml-cpu-*.dll`.
- **Local AI: GPU diagnostics.** Settings → AI → "Graphics card diagnostics" shows the output of `llama-server --verbose --list-devices` (which backends were loaded, whether
  Vulkan found a device, or why not) with Copy / Check again; the GPU search now runs every time the page opens instead of being remembered.

## 1.3.1 – 2026-12-18
- **One line-icon set instead of emoji (all looks).** The symbols the interface uses (✉ ☑ 🕘 🗑 📋 📅 📁 ⚠ ✓ ▶ … ~140 code points, see `scripts/icon-map.json`) now draw as Lucide line icons in the text colour,
  so they match the sidebar icons in both themes and in the Classic, Calm and Workbench looks. Done with one small font (`src/fonts/pm-icons.woff2`, 24 kB) in front of the emoji font – no text or layout changed; arrows, stickers and
  emoji you type into notes stay as they are. Rebuild: `python3 scripts/build-icon-font.py <lucide-static>/font`.
- **Local AI on the graphics card (Windows).** The runtime is now the llama.cpp **Vulkan** build (`llama-b13417-bin-win-vulkan-x64.zip`, SHA-256 pinned; one ZIP with the GPU backend and
  the CPU backends). Settings → AI → "Where the model runs": *Automatic* (default) puts the whole model on the GPU with the most memory that `llama-server --list-devices` reports
  (AMD, Intel, NVIDIA – Radeon 780M included), *Processor only* never does. No GPU, a GPU start that fails or hangs (120 s) or a request that dies on the GPU = the same question runs on
  the CPU, the reason is shown in Settings and the GPU is not retried until the setting changes. The "Compute" row shows the device and the speed (tok/s) of the last answer.
  **Not verified on a real GPU** (no GPU in the build container) – see ADR-0005.
- **NPU: not used.** AMD's LLM runtime does not support the NPU of Ryzen 7000/8000 (Phoenix, Hawk Point), only Ryzen AI 300; llama.cpp has no XDNA backend. Newer Qwen3.5-2B was measured against
  Qwen3-1.7B on the app's real prompts: no clear gain, worse Slovak error explanations, +0.17 GB – the model stays (ADR-0005, `node scripts/ai-bench.mjs`).
- **🤖 Show as blocks (AI)** in the code bar of a script that is not made of blocks: the local model reads it (first 1 800 characters) and the Builder opens with an unsaved draft in blocks
  (same prompt, schema and strict validator as "script from a sentence"; the original script is not changed).
- `ai-pins.json`: `args` split into common / `args_cpu` / `args_gpu`; `scripts/ai-pin.mjs` pins the Windows Vulkan ZIP.
- **Fix:** dropdown menus (…) in page headers (Scripts, …) were centered with overlapping hint texts – now left aligned with normal spacing, dark and light.

## 1.3.0 – 2026-12-18
- **Task from an e-mail (✨)** – select a mail in Thunderbird, then Ctrl+K → "Task from the selected e-mail" (or ✨ next to a mail deadline on Today). The add-on (6.2.0) sends the text of that one mail
  to the app (`/api/mail-text`, only on request, handled in memory, never written to disk); the app opens a task proposal: title, project, due date, note. Without the AI the rules make it; with the
  optional local AI the model only picks the project from the project list and the deadline from the dates found in the mail (0 = none) and writes a short title + summary (length-limited JSON schema,
  validated). Nothing is created until you click. `scripts/ai-mail-eval.mjs` + `tests/fixtures/ai-mail-cases.json` measure it.
- **Ctrl+K search by meaning (✨ / Tab)** – word by word, with word forms, SK ↔ EN synonyms and abbreviations, ranked by fit (works without the AI); the optional AI adds search terms and re-ranks the
  best 15 hits without ever hiding one. `scripts/ai-search-eval.mjs` measures it. Fixed: the `p:` / `t:` filters of Ctrl+K were never recognised (a lost backslash in the regular expression).
- **Change history as a timeline.** 🕘 on a project or a task now opens a simple list of what changed and when, grouped by day: field, old value → new value
  (status, priority, due date, project, milestones added / removed …). Quick successive edits are merged into one entry; long texts only show "edited".
  Stored locally in `changes.json` (1 year, max 200 entries per record). Restoring older versions works as before, just below the timeline.
- **Security / privacy pass** (`SECURITY.md` describes what is stored where):
  - The program keeps nothing outside the data folder except a small `config.json` (data-folder path, bridge pairing code and port, shortcuts).
    Automatic backups now live in `<data folder>/_backups` (older ones are moved there once; backups are never copied into backups or into a copy of the folder).
  - What the UI remembers (view modes, box layout, calculator state, last folder …) is stored in `<data folder>/ui-state.json`, not in the web view's localStorage; the web view runs in a private
    (in-memory) profile – no cookies, cache or history are written to the user profile (`PM_WEBVIEW_PROFILE=1` restores the normal profile for debugging).
  - Scratch files (script runs, converter jobs, update downloads) go to one private folder `<local app data>/tmp` and are swept on every start (instead of the shared system temp folder).
  - Updates: the SHA-256 checksum is mandatory (a release without `.sha256` is refused); the GitHub token is no longer passed to `curl` as a command-line argument; the bundled-Python download is checked against a hash pinned in the program.
  - Opening a program / script (`.exe .bat .ps1 .lnk .msi .js …`) from a link or the file manager is refused; Markdown links other than `http(s)` / `#` are shown as plain text.
  - CSP: `object-src 'none'; base-uri 'none'; form-action 'none'`. The old Electron `config.json` import was removed.
  - Dependencies: `serde_json` (3 advisories incl. a stack overflow on untrusted JSON) and yanked `serde` updated; `lodash-es`, `fflate` updated; unused `marked` and `dompurify` removed (`npm audit`: 13 → 5 findings, all in the optional diagram-import chain of Excalidraw, see SECURITY.md).

## 1.2.1 – 2026-12-17
- **Local AI: the download is enabled.** The llama.cpp runtime is pinned (b13417, SHA-256 of the Windows ZIP and the Linux tar.gz in `ai-pins.json`; `node scripts/ai-pin.mjs` also works
  where the GitHub API is blocked) and the whole path was run for real on Linux: download + SHA-256 + unpack + `llama-server` + Qwen3-1.7B. A wrong hash is refused and deleted.
- **Memory:** `llama-server` flags changed to `--no-repack -fa on -ctk q8_0 -ctv q8_0` – 1.35 GB instead of 2.6 GB (1.1 GB of it is the model file mapped from disk), same speed (~15 tok/s on 4 cores).
- "Script from a sentence": three short varied examples instead of one (the model copied a single example), at least 2 steps, a miscounted `inside` goes into the nearest container; "Explain the error"
  repeats the answer language in the user message (a small model otherwise answers in English). Measurements and honest limits (weak Slovak, drafts only): `adr/0002`.
- Not run yet: Windows (ZIP via System32 tar.exe, `llama-server.exe`).

## 1.2.0 – 2026-12-17
- **Optional local AI assistant (off by default; the download is still DISABLED in this release)** – Settings → AI. A small open-source model (Qwen3-1.7B Q4_K_M, Apache-2.0,
  about 1.1 GB) runs on this PC with llama.cpp (MIT); nothing is bundled in the installer, both are downloaded after a click from pinned URLs and verified by SHA-256
  (`src-tauri/resources/ai-pins.json`), stored in the local app data folder, loaded on the first question and released after idle time / when the app exits.
  **The model is pinned, the runtime is not yet** (its tag + SHA-256 are filled in with `node scripts/ai-pin.mjs` on a PC with internet), so Settings → AI says that and
  refuses to download until a later release carries the pin. Until then nothing changes for anyone.
  Two features: **🤖 Explain the error** in the run log of Scripts and the builder, and **🤖 AI** in the builder's "Describe what you want" (a sentence → blocks; the answer is
  validated strictly – no code, formulas or paths from the model). Other modules reach it through `services.aiReady / aiAsk / aiJson`. See ADR-0002.
- SHA-256 of the updater is now incremental (hashing a large file does not load it into memory).

## 1.1.1 – 2026-12-17
- **A fresh install is an empty app**: the browser-preview mock with sample data is no longer part of the build (only with `VITE_MOCK=1`), the sample data was made
  generic (no real client, grid-operator, vendor or personal names), the leftover labels and examples of the removed private scripts are gone.

## 1.1.0 – 2026-12-17
**Workbench design overhaul** (Settings → Look → Workbench; the other looks are unchanged).
- Workbench polish: sidebar items aligned to one grid (no more overflow, the active bar is visible again), slimmer top bar with the "+" next to the project tabs,
  quiet Back / window buttons, air above the page tabs (Plan, Notes …), flat Settings menu, brighter Quick-task button, calmer empty states
  (Projects and Scripts now show a message with the next step instead of a blank area).
- Workbench, second pass: bigger page titles and quieter section labels (emoji in panel titles are monochrome), task cards with a stripe in the project
  colour and softer chips, calmer task columns and filter chips, the open project's colour as a line over its header and on its section menu,
  press / hover / disabled states, a page outline while a page loads, a light fade-in of page blocks (with Animations on).
- **One icon set:** every emoji in the interface is drawn as a monochrome line icon in the text colour (bundled Noto Emoji font, SIL OFL 1.1); notes and
  other written content keep their full-colour emoji.
- **Premium finish:** three clear surface levels (frame / sheet / card), one elevation scale with a hairline highlight, a faint accent glow behind the sheet,
  glass menus, dialogs and search, calmer tables, fields with a clear focus ring, an error state that explains itself, dialogs and menus that fade in
  (with Animations on). The bottom of every page leaves room for the floating buttons.

## 1.0.3 – 2026-12-17
- **Changing the data folder no longer copies anything.** Settings → Data → *Change…* only switches the app to the chosen folder (it opens the data
  already there, or starts empty). Copying is a separate, explicit button **Copy data to…** that shows the number of files and size and asks first.

## 1.0.2 – 2026-12-17
- **Fix: the app crashed when the data folder was changed in Settings → Data.** Picking a folder inside the current data folder (or the data
  folder located on the Desktop / in a folder that contains the new one) made the copy run endlessly. Now such a choice is refused with a message and
  the old folder stays; the copy never follows links, stops at a sane depth, refuses an unusually large source folder and runs without blocking the window.

## 1.0.1 – 2026-12-17
- **Fix: the app froze at start when the data folder was the Desktop / Documents / home / a drive root** (e.g. picked by mistake): the daily backup
  copied the whole folder (100 000+ files) before the window showed. Now such a folder is never used as it is – the app uses its subfolder
  `Project Manager Data` instead (on start and when you change the folder in Settings → Data).
- Backups (automatic, manual, before restore) refuse a data folder with more than 20 000 files or 1 GB and say why instead of copying it;
  the automatic and manual backup no longer block the window while they run.

## 1.0.0 – 2026-12-17
First public release, licensed under the **Apache License 2.0** (`LICENSE`, `NOTICE`). It continues the private 0.x line (last: 0.27.0); the earlier history is not published.
- **License audit**: `THIRD-PARTY-NOTICES.md` (generated by `scripts/gen-third-party.mjs`) lists every npm package, Rust crate, font, sticker pack and Python package with its license text; no GPL/AGPL code in the Apache-2.0 part.
  `converter-engine/ocr.py` + `pm_engine.py` (import PyMuPDF) are **AGPL-3.0-or-later** (`LICENSES/`, `converter-engine/LICENSE-NOTE.md`).
- **Settings → Other → Licenses** shows the license and all notices offline; the installer copies them to `licenses/`.
- The public edition ships **no built-in input checklists (G99 / P28 / G5-5) and no built-in PowerFactory scripts**; they are distributed separately as a private pack. Load templates with Template manager → Import, scripts by dropping `.py` files into the script library.
- Sample data in the browser preview uses neutral example names.
