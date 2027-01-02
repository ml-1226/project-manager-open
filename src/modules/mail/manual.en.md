## Thunderbird and mail

The **Project Manager** add-on in Thunderbird sorts mail into projects and sends the app (locally only, 127.0.0.1) deadlines, meetings and attachments.

### Connecting

1. Settings → Mail and calendar → Thunderbird – install the bundled add-on (🧩 Add to Thunderbird).
2. In Thunderbird: Project Manager → Settings → Desktop app → switch on, enter the **code** and **port** from the app.
3. The connection state is bottom left (green dot = connected); ⚙ next to it opens the add-on settings from the app.

The link listens on 127.0.0.1 only and refuses requests from web pages (`Origin` http/https) and from foreign host names (DNS-rebinding protection). Large request bodies (attachments) are accepted only with a valid code.

### What you get

| Function | Where |
|---|---|
| Mail deadlines | Today, project Overview, timeline; ☑ marks done, double-click = edit / hide |
| Meetings | Today (Join), project Overview, reminder before the start |
| Recent documents | attachments of the project – open the mail, open / download the attachment into the project folder |
| Waiting for a reply | sent mails without an answer (the add-on's estimate) **plus own items** (＋ Add): what, from whom, since when, remind, note; ✓ Answered |

### From a mail into the app (right-click a mail → Project Manager)

☑️ task · 📝 note · ❓ **question to the client** (waiting for an answer) · 💬 **DNO / TSO comment** · 📥 **to the Inbox**. The project is taken from the add-on's sorting rules.

### Sorting into folders (add-on 5.23)
- Only **received mail is moved** into a project folder, and only into the **first** matching project. Further projects get their tag only.
- **Sent mail is not copied** – it stays in Sent and gets the project tag.
- **Duplicate mails**: right-click a folder → *Project Manager: delete duplicate mails* – the folder with its subfolders or the whole account. It first shows how many and where, then moves them to the **Trash** (one stays, preferably in Sent / Inbox).

### Task from an e-mail (✨)
- Select an e-mail in Thunderbird and in the app use **Ctrl+K → “Task from the selected e-mail”**, or click **✨** next to a mail deadline on Today. Thunderbird sends the app the text of that one mail (subject, sender, the start of the text, the dates found in it and the project by the add-on's own rules).
- A **task proposal** opens: title, project, due date and a note (summary). Without the AI the rules make it (subject without “Re:”, project by the add-on's rules, the first date found). With the **AI** on (Settings → AI) the model **only picks from lists** – the project from your projects and the due date from the dates found in the mail (or “none”) – and writes a short title and summary. It cannot invent a project or a date. Every field shows where it comes from (rules / AI / AI = rules / edited); when the AI and the rules disagree on the project, the AI only offers its idea.
- **Nothing is created automatically** – the task appears only when you click “Create task”. The mail text is handled in memory only (not written to disk or to a log) and is sent nowhere; the task keeps only a link to the mail (id, subject, sender).

### Reply draft for an e-mail (✉)
**Ctrl+K → “Reply draft for the selected e-mail”** (or the **Draft a reply** button in the Task from e-mail dialog). Pick the project and the app writes a **short reply from the project state**: which inputs are still missing, which are requested and still unanswered. The language follows the mail (SK / EN).
- Without the AI it is a **template** (“thank you for your message, we are still missing …”). With the AI on, the local model writes it but may use **only** the facts about the project and the mail – it does not invent numbers, dates or promises. If the facts do not answer the question it says it will come back to it.
- The text is in a field you can **edit**; **Copy** puts it on the clipboard for your reply in Thunderbird. **Nothing is sent** and nothing is stored.

> With the local AI the **Task from an e-mail** window also has an **✨ AI** bar: **🌐 Translate** (SK ⇄ EN) and an automatic **summary** of a long mail (never stored) – see the chapter *AI at work*.
