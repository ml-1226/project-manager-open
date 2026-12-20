# Input reminders

When DNO, TSO or a client owes you an **input that is overdue**, **Today** shows a card **✉ Inputs to chase** with a **ready draft e-mail** – one per project and provider. You only check and send it. **The app never sends anything by itself.**

## When an input shows up
An input (Project → Inputs) is due for a reminder when:
- its status is missing / requested / partial and it has a **due date** (no date = never chased),
- it is **overdue by at least N days** (default 3),
- the project is not finished,
- the provider matches the filter (empty filter = everyone),
- it was not reminded recently: after a reminder it rests for **N days** (default 7), after 💤 for three days.

The morning summary (and its native notification) mentions how many inputs are to be chased.

## The draft
**✉ Prepare e-mail** opens a window with to / subject / text – everything is editable. The list of inputs (name, description, due date, days overdue, when it was requested) is written by the app, not by the AI.
- **The tone gets firmer**: the 1st reminder friendly, the 2nd more matter-of-fact, the 3rd and later firm (the subject carries “reminder no. 2”…).
- **To**: pre-filled when the Provider field is an e-mail address; otherwise you add it.
- **✨ Reword the opening (AI)** (only with the local AI on): the model rewrites just the opening sentences from the facts (project, to whom, count, days overdue) and invents nothing; the list stays. If you edited the text, you are asked first.
- **Open in Thunderbird / copy**: with Thunderbird connected a new message opens (a draft), otherwise the text goes to the clipboard. The inputs are marked **reminded** (date + count; “missing” → “requested”) and the message offers **↶ Undo**.

## Settings
**Settings → Input reminders**: overdue by at least (days), remind again after (days), only from providers (e.g. `DNO, TSO`).
The module needs the **Inputs** module and can be switched off in Settings → Modules.
