## Inputs

The project tab **Inputs** tracks the documents you need (SLD, inverter parameters, transformers, network data …).

| Function | How |
|---|---|
| State | missing / requested / partial / received, with date and note |
| Delete | 🗑 in the input row, in the group header (whole group) or 📋 Template ▾ → Delete all inputs; goes to the trash (↶ Undo), files on disk stay |
| Groups | inputs are in groups (e.g. Plant, Equipment and models); rename a group in its header |
| Files | add files to an input (drag or via the menu), open them with one click |
| View | Files / List / Grid, filter by state, “only received and partially received” |
| Templates | 📋 Template ▾ – built-in (UK, general) and your own; template manager (edit, import / export .json, .csv) |
| Request missing | prepares an e-mail with the list of missing inputs |
| Excel | export of the input list |

Files dragged from Windows onto a project become received inputs (group “Dropped files”).

### Scan inputs

**🔎 Scan inputs** searches the `.inputs` folder in the project folder (or another one you set in the scan window). Assign the files found (PDF, Excel, …) to existing inputs or create new inputs in a group; the app suggests the assignment by name and subfolder. Optionally mark them as received right away.

**Standard tags** – when a file name contains a standard designation (G99, P28, G5/5, RfG, IEC 61000-3-6 …) the file gets a 📚 tag, stored with the input after assigning. Works without the AI (only the designation in the name is recognised; no text of a standard is read).

**🤖 AI suggestions for unsorted** (only when the local AI assistant is on, Settings → AI) – for files without a clear word match it sends the model the name, sub-folder and the first ~600 characters of the text (text/CSV/e-mail and the first page of a PDF with a text layer; scans without text go through Converter → OCR first), and the model **picks from the list of your inputs** (or says "nothing fits"). Each file shows a suggestion with a confidence of ●●● / ●●○ / ●○○:
- **●●●** the AI and the rules (word match) chose the same,
- **●●○** only one of them chose,
- **●○○** the AI and the rules disagree or the model itself is unsure – check it.
A suggestion is **never applied by itself**: click the chip (or "Accept the surer suggestions" for all ●●●) and then **Assign**. The model only sees the names of your inputs; nothing leaves this PC.
