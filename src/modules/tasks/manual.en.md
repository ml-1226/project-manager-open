## Tasks

- **Quick add** (`Ctrl+N`, the button in the left panel or the global shortcut from Settings, also outside the app) – one window for a **task, a note and hours**. Switch the kind with **Tab** (or `Alt+1/2/3`, or click on top); Enter saves, `Ctrl+Enter` saves and keeps the window open for the next entry. Also via Ctrl+K: “Quick note”, “Quick log hours”.
  - **Task:** `Send G99 forms #bess !2 tomorrow` – title, `#project`, `!` priority, due date (tomorrow, friday, `@mon`, 15.1., `+3d`).
  - **Note:** `DNO meeting: they want Q(U) curves by Friday #bess` – the text before the colon (or the first line) is the title, the rest the content; `Shift+Enter` = new line. The note lands in the project's Notes at once (the toast has “Open”).
  - **Hours:** `1.5h #bess model review yesterday` – hours (`1.5`, `1:30`, `90min`), `#project`, day (today, yesterday, `-2d`, `3.1.`), the rest is the description; the **➕ Extra work** button logs extra work (add the CR number later in Hours). The Note / Hours cards show only while the Notes / Time tracking modules are on.
- Page **Tasks** – kanban (To do / Doing / Waiting / Done) across all projects, project filter. Drag a card to another column.
- A task can have a **checklist** (sub-items with progress), due date, estimate (h), reminder, note and a link to a Thunderbird mail (✉).
- Tasks with a due date show on the **Timeline**, in the calendar and in the reminders (“tasks today”).

## My day
On **Today** the panel **☀ My day** – drag in the tasks you want to do today (or ☀ in a task). Tick them off right there; suggestions (overdue, in progress) are below. In the default layout the panel appears once it holds at least one task (☀ in a task, or **Accept the plan** in Day plan); if you arrange Today yourself (Grid → unlock) it stays visible.

## Repeating tasks
Field **Repeat** in a task (every day, working day, week, 2 weeks, month, quarter, year). When you mark the task done, the next one appears right away with the new due date.

## Reminders
**🔔 Remind me** – in 1 hour, in 3 hours, this afternoon, tomorrow morning, on Monday. When it is due you get a Windows notification and a card in the app: **Done**, snooze again or ✕.

## Follows (dependencies)
**⛓ Follows** – the task starts after another one. When the earlier task's due date moves (also by dragging on the timeline), the following tasks move by the same number of days.

## Bulk edit
A task card has a **checkbox** (it shows when you point at the card) that selects the task. **Shift+click** selects everything from the last selected card to this one, **Ctrl+click** adds / removes one, the checkbox in a column header selects the whole column. It works on the Tasks page, in a project's Tasks tab and on Today. A bar appears at the top:

| What | How |
|---|---|
| Status, priority, project | pick from the list (project also “No project”) |
| Due date | Today, Tomorrow, Next Monday, **Postpone by a day / week / month**, No due date, or an exact date |
| Tag | type in **＋ tag** and press Enter; **− Remove tag** lists the tags of the selected tasks |
| My day, delete | buttons |

“Postpone” counts from the later of the task's due date and today (an overdue task moves from today, a task without a date too). Tasks that would not change are skipped and the bar tells you how many. You can also **drag a selected card to another column** – all selected cards move. **Ctrl+Z** takes back the whole bulk change at once (also the **Undo** button in the notice). A repeating task marked done creates the next one and tasks that follow it move. Esc or ✕ clears the selection; a task that leaves the view (filter, other project) leaves the selection.

## Links and timer
In a task **🔗 Link** – standard, PDF bookmark, note, calculation, document, another task. The other side (e.g. the standard) shows “Linked from”. Buttons **▶ ⏱** (timer on the task), **＋ h** (log hours) and **🕘** (change history).

## Tasks from meeting minutes
In a note the button **☑→** turns unchecked items `- [ ] …` into tasks (each item once). `@12.12.` or `@2026-12-12` in the item = due date.

## Task panel
A click on a card opens the task in the **panel on the right** (window wider than 1240 px; a narrower window uses the dialog). Changes save by themselves – there is no Save button. In the panel: status and priority in one click, **⏱ Logged** against the estimate (the bar turns red when exceeded), **＋ Log hours**, ▶ timer, **✓ Done**, ☀ My day, 🕘 history, 🗑 delete and the list of tasks that follow this one.
- **Alt+↑ / Alt+↓** (or ↑ ↓ in the header) – previous / next task in the board's order, **Esc** – close.
- The Tasks header has a **◨ Panel / ▢ Window** switch if you prefer the dialog. A new task always opens in the dialog.
- A card with an estimate shows **⏱ logged/estimate h**.

## Filter and saved views
Above the board (Tasks and the Tasks tab of a project): search (title, description, mail subject, project name – diacritics ignored, all words must match), due date (**overdue · today · 7 days · no date**), priority (several at once), **☀ My day**, **✉️ From e-mail**, **Hide done**. “n of m” and **✕ Clear filter** appear while a filter is on. The filter is not remembered between visits (so nothing disappears on you); save frequent combinations with **📁 Saved** (save, rename, delete, history – like calculations).

## Tags
A task has **tags** (e.g. PPC, FRT) – in the dialog / panel under the fields, on the card as `#PPC`. The task search and Ctrl+K take them into account (`#frt`). Under the field **suggestions** appear (dashed tags) from the tags you already use and abbreviations in the title; in quick-add (Ctrl+N) while you type. Click = add, × = do not suggest, **Add all**. **✨ AI tags** (AI on) picks from your tags and may propose a few new ones. Nothing is added by itself.

Long lists show the first rows only (a board column 40 cards, on Today 30 + 30 + 15); **Show more (n)** adds the rest. The counts in the column headers are totals.
