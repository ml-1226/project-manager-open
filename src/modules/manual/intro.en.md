## Introduction and controls

Project Manager is a local app for study projects (grid code compliance, PowerFactory). Everything runs on your computer – the data are plain files in the data folder and nothing is sent to the internet (except the update check, if you switch it on).

### Main parts

| Part | What for |
|---|---|
| Left panel | menu, search (Ctrl+K), quick task, projects (grouped by client); at the bottom Documentation, Settings, timer ▶, Thunderbird status, update button |
| Today | morning summary, Inbox, My day, tasks, milestones, meetings, mail deadlines, calendar, hours this week |
| Projects | project cards; a project has Overview / Tasks / Inputs / Document control / Notes / Compliance / Simulations / Comments / Files / Boards |
| Tasks | kanban of all tasks |
| Planning | tabs Calendar, Timeline, Workload |
| Hours & reports | tabs Hours, Weekly review, Invoice basis, Statistics |
| Notes | tabs Notes, Boards, Knowledge |
| Documents | tabs Files, Submitted documents, Standards library |
| Contacts | people and companies |
| Tools | only the ones you add (see below) |
| Documentation | this manual (bottom left next to Settings) |

### Menu and tabs

The menu has seven items. Related pages share one item with tabs on top: **Projects** (Projects, Contacts), **Planning** (Calendar, Week, Timeline …), **Hours & reports**, **Notes & documents** (Notes, Boards, Knowledge, Files …). Rarely used tabs (Workload, Project map, Trackers, Invoice basis, Handed-over documents, Standards library) are tucked behind **⋯** to the right of the tabs; the open tab always stays visible. Everything is also found with `Ctrl+K`.

Settings has seven categories: Application, Appearance, Files and data, Mail and calendar, AI, Exports and colours, Modules and scripts. Rarely used appearance options (scale, glass, charts, columns, animations) are in the folded panel **Appearance – advanced**.

### Tools in the menu

Tools are hidden by default so the menu stays clear. Under **Tools** click **＋ Add a tool** and switch on what you use:

- **Built-in** – Diagrams, Cable calculation, External Grid, Droop / LFSM, Grid calculator, Converter, Scripts.
- **Scripts** – any script as its own tool (own icon and name). You can also add it in Scripts via **⋯ → 📌 Add as tool**.

Remove: **right-click** the tool in the menu (with **Undo**). Hidden tools are still found with `Ctrl+K`.

### Ctrl+K – search and commands

`Ctrl+K` searches everything (projects, tasks, notes and their text, standards and the text of the PDFs, contacts, hours …) and runs **commands** – type e.g. “new task”, “company colours”, “backup”, “log hours”. Filters: `p:name` = one project only, `t:` tasks, `n:` notes, `s:` standards, `k:` knowledge, `c:` contacts and questions, `h:` hours, `m:` comments, `i:` inputs, `d:` documents (e.g. `p:hill t: FRT`).

### Keyboard shortcuts

The **?** key (or **F1**, or **Ctrl+/** – these also work while you type in a field) shows **all shortcuts in one place**, grouped by page and tool; type part of a name or a key in the box at the top to narrow the list. The list is built from the modules that are switched on, so it never shows a shortcut that does not work.

The rules that keep shortcuts the same across the whole app:

- `Ctrl+letter` = the basics of the app (search, menu, new task, settings).
- `Ctrl+Shift+letter` = a tool or module (timer, calculator, Inbox, Focus, dictation, AI assistant …).
- `Alt+←` / `Alt+→` = previous / next period or step in a history (month, week, folders); `Alt+↑` / `Alt+↓` = previous / next item (task in the panel, parent folder).
- `Esc` always closes **only the top window** – with a help or picker window open above a dialog, the first Esc closes just that one.
- `Ctrl+Enter` confirms the open dialog (its main button), also from a multi-line field.

The most important ones:

| Shortcut | Action |
|---|---|
| `Ctrl+K` | search and commands |
| `Ctrl+N` | quick task |
| `Ctrl+F` | jump to the search box of the page |
| `Ctrl+,` | Settings |
| `?` / `F1` / `Ctrl+/` | all shortcuts |
| `Ctrl+Shift+I` | Inbox – quick capture (anywhere in Windows `Ctrl+Alt+I`) |
| `Ctrl+Shift+T` | start / stop the timer |
| `Ctrl+Shift+L` | sticky notes (anywhere `Ctrl+Alt+L`) |
| `Ctrl+B` | collapse / expand the left panel |
| `Ctrl+Shift+D` | density: compact / normal / airy |
| `Ctrl+1 … 9` | switch to a menu item |
| `Esc` | close the top window / menu |
| `Ctrl+Enter` | confirm a dialog |

### Box layout – List / Grid

Pages with boxes (Today, project Overview, Settings, tools) have a switch at the top right:

- **☰ List** (default) – boxes below each other.
- **▦ Grid** – boxes in columns by the window width; **Columns**: default / Auto / max. 1–6 (the default is set in Settings → Appearance).
- **🔒 / 🔓 Edit** – unlocked, drag **⠿** to reorder; in the Grid **1 · 2 · 3** sets the width of a box.
- **↺** restores the original order, widths, heights and hidden tiles.

**Today as a dashboard.** Today opens as a grid of tiles (use the switch at the top right to go back to a list). Unlocked (**🔓 Edit**) every tile has **⠿** move, **1 · 2 · 3** width, **↕** height (auto → S → M → L, the content scrolls inside the tile) and **✕** hide. Bring a hidden tile back with **＋ Add tile** in the bar. The layout is remembered.

### Common controls

- **⋯** next to an item opens its menu (rename, duplicate, delete …).
- Deleted things go to the **trash** – right after deleting the message offers **↶ Undo**. **🕘** shows previous versions of a record.
- **📁 Saved ▾** in tools stores named sets of inputs (also for a project).
- Most fields save themselves while you type. Number tables accept a decimal comma; paste a block of Excel cells with `Ctrl+V`.
- Drag files from Windows onto a project, into the Standards library or into Files.
