# DNO / TSO comments

Project tab **Comments** – register of the comments on a study.

- In the DNO/TSO Excel select the columns **No · Clause · Author · Comment**, press **Ctrl+C** and click **📋 Paste from Excel**. With 2 columns: number + text, with one: just the text.
- Write a **response** to each comment (the state changes to *answered*), **＋☑** turns it into a task.
- States: open → in progress → answered → closed. **Rounds** (1, 2, …) separate the next round of comments.
- **⬇ Export** exports the filled sheet (number, clause, author, comment, response, state) in the company colours.
- A mail can become a comment directly in Thunderbird (right-click → Project Manager → 💬). Open comments are in the morning summary and Ctrl+K searches them.

## Their comment file

Under the round's header press **📎 Attach the comment file** (or drop it there).

- **⤓ Load comments** – adds the comments from the Excel (.xlsx / .xlsm) that are not in the app yet. It looks for a header
  with a “Comment” column, plus No., Clause, Author and Response if there are any.
- **💾 Responses into their file** – saves a **copy** of their Excel with the responses filled in. Only the response column
  changes, the formatting stays; their original is not touched.
- **✏ ONLYOFFICE** / **Open** – edit the whole document (Word and PDF too) in ONLYOFFICE or the default program.

## ✨ AI draft of a response

With the local AI on (Settings → AI) every comment has a **✨** button and the toolbar has **✨ Draft responses**.

- **✨ → Draft a response** – the AI writes 1–4 sentences for the “Response” cell (no greeting, no signature) in the language of the comment. It uses only the data of this project:
  **confirmed assumptions and decisions** (Assumptions module), inputs, tasks (also the task linked to the comment), milestones, notes and **your earlier responses** (same position, same wording).
- **✨ → Draft from my sentence…** – you write what you want to say in one sentence (“accepted, will be added in rev B”), the AI only puts it into words.
- **✨ Draft responses** (toolbar) – drafts a response to every open comment without one, one after another; **⏹ Stop** ends after the current one.
- The draft stays **under the comment**: nothing is saved as the response, sent or written into their Excel. Edit it, then **✓ Use as response**, **↻ Again** or **✕ Discard**. **What it is based on** shows the data the AI got.
- What the AI does not have in the data (a result, a value, a figure number, a document) it **does not guess**: it writes a gap in square brackets **[to add: …]**. A response with a gap is not marked answered after ✓ (it stays “in progress”), and **Export** and **Responses into their file** ask whether to continue.
- A sentence with a number that is neither in the comment nor in the project data is **left out** (a note under the draft says so). A small local model can be wrong – read every draft.
