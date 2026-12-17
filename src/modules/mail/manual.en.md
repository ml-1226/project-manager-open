## Thunderbird and mail

The **Project Manager** add-on in Thunderbird sorts mail into projects and sends the app (locally only, 127.0.0.1) deadlines, meetings and attachments.

### Connecting

1. Settings → Thunderbird – install the bundled add-on (🧩 Add to Thunderbird).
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
