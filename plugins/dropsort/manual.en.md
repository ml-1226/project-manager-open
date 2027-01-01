# Sort dropped files

You can drop a file (or an e-mail saved as **.eml**) from Windows on a **project anywhere in the app**: on a card in **Projects**, on a project in the left menu or in the project bar, on the project page. You can also drop it **on nothing** (e.g. on the Today page) – the app then asks which project it belongs to.

The window **Where do the dropped files belong?** opens and proposes per file:

| Target | When |
|---|---|
| **An input the project is waiting for** | the file name (and folder) matches the input's name / description / group – the file is attached and the input is marked as received |
| **A document** (Document control) | the file is added to the files sent with the document's last revision |
| **Task from this e-mail** | an `.eml` file – opens “Task from e-mail” with the project filled in |
| **New received input** | nothing better was found (as before) |
| **leave out** | the file is not filed |

- **Project** of a file dropped on nothing: rules first (the file lies in the project's folder = certain, else words shared with the project name / client), then optionally the AI.
- **Confidence** is shown by dots ●●● (high) to ●○○ (low); 💡 = from the rules, ✨ = AI. Change anything with the list.
- **The AI** (Settings → AI) only picks from the short list of your inputs and documents, it does not invent new ones. When the model is already running it starts by itself; otherwise use **Suggest with AI**. Without the AI the rule-based proposals work.
- **Nothing is filed by itself** – only with **File them**. Files stay where they are; an input only keeps a link. Afterwards the usual input check (duplicates, jumps in values) runs – a warning only.
- Several e-mail files at once: the first one opens, drop the others on the project one by one.
- Dragging an e-mail straight from Thunderbird works only if Thunderbird hands it over as a file; the reliable way is to save the e-mail as `.eml` and drop that file.

**Settings → Files dropped on a project**: off = files dropped on a project are added straight to Inputs as received (as before this module). A file dropped on no project always asks for the project.
