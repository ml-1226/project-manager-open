# AI at work

Four small helpers on top of the local AI (**Settings → AI**, switched on and downloaded). Everything runs on this PC, nothing is sent anywhere. The AI **never changes anything by itself**: an answer is text, tasks and notes are created only after your click.

Page **Tools → AI at work** (also Ctrl+K: “Ask the project”, “Tasks from meeting notes”, “Weekly report”, “Tidy up a note”) and the **✨ Ask** tab in every project.

## AI assistant in the side panel
Ask about a project **from any page** without switching: **Ctrl+Shift+A**, the small ✨ on the right edge of the window or Ctrl+K → “AI assistant”. The panel asks about the **open project** (when you leave a project it remembers the last one); in the header pick another project or **All projects**. The conversation is kept per project while the app runs (not saved in your data; 🧹 clears it). A short follow-up (“and from whom?”) is joined with the previous question. Under the answer are the **sources** – a click opens the task or project. Enter sends, Shift+Enter makes a new line, Esc closes the panel. In a wide window the panel sits on the right beside the page; in a narrow one (under 1280 px, or while the task panel is open) it opens over the page. Same data, checks and limits as the **Ask** card; without the AI it still shows the records found.

## Morning summary (Today)
Card **Morning summary (AI)** → **Summarise my day**. From tasks, inputs, mails without a reply, meetings and the change history the app selects what matters (overdue, today and the next 3 days, what you wait for, what changed since yesterday) and the AI words it in a few sentences. Below the text, **What it is based on** shows the exact lines the model received. The summary is saved for today, ↻ makes it again.

**Automatically** (Settings → AI → AI at work, on by default; only while the AI is on and downloaded): the summary is made by itself the **first time Today opens** in a day and at the **morning summary hour** (Settings → Application → Reminders → Morning summary at) – then you also get it as a **Windows notification** (the first sentences; the full text is on Today). When the AI is unavailable or fails, the plain morning notification comes as before. It runs **only while the app is running**: there is no background service – for the morning hour switch on **Close to tray** and **Start with Windows** (Settings → Application). If you open the app after the morning hour, the summary and the notification come right after start. A failure is not retried automatically that day (↻ works).

## Ask
Type a question (“which inputs are we still missing from the DNO?”, “what changed this week?”) or click an example. The app first **selects the records** that fit the question (tasks, inputs, comments, questions to the client, mails without reply, notes, hours, change history) with the same rules as Ctrl+K – Slovak word forms and SK/EN synonyms included – and the AI answers **only from them**. Under the answer you see the records it is based on; a click opens them. If the answer is not in the data the model says so instead of guessing.
Without the AI it still shows the records found. The model has a small window (≈ 3 000 characters of facts), so ask about one project.

## Notes → tasks
Paste the text of a meeting (or pick a project note) → **Find tasks**. A long text is read in parts. Dates in the text (27.12., “by Friday”, “tomorrow”) are found by rules and the model only picks the number of the deadline of each task. You get proposals: title, who, deadline, the sentence of the notes. Edit or untick anything. Tasks of **other people** (by the name in Settings) are unticked by default and created as “waiting”. **Create tasks** saves them in the chosen project. A task with no word in common with the notes is dropped.

## Weekly report
Period (7 days, this / last week, 30 days) and project → **Build the report**. The report is always built by the app from hours, finished tasks, received and requested inputs and the change history (overdue, next 7 days, waiting for). The AI adds a short **Summary** on top. The text is editable; **Copy**, **Save .md**, **E-mail**.

## Tidy up a note
Pick a note (or paste text), choose **Clear text / A list / A table** → **Tidy up**. The AI keeps every fact and number and only arranges them. You get a **proposal** you can edit; the app compares the numbers and warns when one is **missing** or **added**. **Replace the note** (the original stays in the Change history) or **Save as a new note**.

## Translate (SK ⇄ EN)
Under every note and in the **Task from an e-mail** window there is an **✨ AI** bar with a **🌐 Translate SK → EN** button. The app recognises the language by rules (stop words, diacritics) and translates into the other one; **⇄** turns the direction round. A long text is translated in parts (≈ 1,200 characters) and put back together with the original paragraphs and Markdown. Only a short glossary of the technical terms that occur in the text goes into the prompt (fault level = skratový výkon …). The translation appears **next to the original** (editable), the original is not changed; **Copy**, and for a note **Save as a new note**. The app compares the numbers with the original and warns when some are **missing / new**, when the result **looks like the original language** or is much shorter / longer. The translation of an e-mail is never stored. Free text: the **Translate and summarise** tab (Ctrl+K "Translate or summarise a text").

## Automatic summary of a long note / e-mail
When a note gets over **1,500 characters** (an e-mail half of it, adjustable in **Settings → AI → Translate and summarise**) and you stop typing / pasting (≈ 5 s), the AI writes **3–4 sentences** under the text: what it is about, the key facts and numbers, what is asked and by when. A longer text is summarised in parts (at most the first 6 × 1,500 characters, 3 parts automatically; it then says "only the first part is summarised"). A sentence with a number that is not in the text is **left out**. The summary of a note is stored (per note and text fingerprint), so it is made once; after a bigger change of the text (> 30 %) a new one is made, after a small one ↻ is offered. An e-mail is never stored. Turn it off in the same panel; by hand always with **📝 Summarise** / **↻**.

## Notes
- The morning summary keeps only the sentences your data support; when the AI builds nothing reliable a message is shown and the plain morning line stays. A summary of a long text is written in the language of that text, the translation is one click away.
- Answers of a small model (Qwen3-1.7B) can be wrong – that is why you always see the source records.
- The model reads only what is in the app; the text of notes and mails is treated as data, not as commands.

## What the model can and cannot do
The small local model (Qwen3-1.7B) was tried on real texts. **Reliable:** questions over the project facts, a list from a note, tasks from minutes (the deadline comes from the quoted sentence), a short summary. **Weaker:** EN → SK translation (may contain Czech words), a table from a note (check the columns), finding *all* assumptions at once. Slovak AI text is checked against the facts: a sentence with words that are not in the facts is dropped and the app says so. Code explanations (script check, error) are written in English because Slovak text about code comes out wrong.
