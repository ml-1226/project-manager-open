# Assumptions and decisions

Every study rests on inputs nobody supplied (so you had to **assume** them) and on things that were **agreed**. This project tab (**📌 Assumptions**, under “More”) keeps them in one place, so you do not have to collect them from e-mails when you write the report.

- **Add**: type in the field at the top and press **Enter** (Shift+Enter = new line). Ctrl+K → “New assumption” does the same from any page of the project.
- **State**: click the badge to move it *to be confirmed → confirmed → rejected → to be confirmed*. Confirming stamps today's date.
- **▾ Details**: who confirmed, when, source (mail, document, meeting), a note and the type (assumption / decision).
- **Filters**: all / to confirm / confirmed / rejected / decisions.
- **✉ Ask for confirmation**: prepares an e-mail with the list of unconfirmed assumptions. It opens as a draft in Thunderbird (or is copied) – **it is never sent by itself**.
- **⬇ Export**: a table to the clipboard (Markdown, paste it into the report), an `.md` file or Excel in the company colours. What is exported is what the current filter shows.
- The project overview shows a card when something waits for confirmation; the morning summary mentions the count in active projects.

Everything is stored locally (collection `assumptions`); deleting goes through the trash and Undo. Deleting a project deletes its assumptions too.

## ✨ Find assumptions in a text (AI)

Under a note and under an e-mail (the “Task from an e-mail” window) there is the button **✨ 📌 Find assumptions and decisions** (shown when the local AI is on and the text has a few sentences). The model reads the text and **proposes** a list: what the study has to take as given (numbers from the DNO / client, settings, what still has to be confirmed) and what was agreed (model, standard, scenario, scope).

- Each proposal is a text + type (assumption / decision) + a quote from the source. You can edit the text and the type; untick what you do not want.
- **What is not in the text is dropped:** a proposal with a number that is not in the text, or with a sentence whose words are not in the text, is not shown (the AI cannot invent a value). Still check the numbers – a small model can misread the meaning.
- Proposals already in the project's list are grey and are not added again.
- **Add to assumptions** saves the ticked ones as “to be confirmed” with the source (note / e-mail + title) and the quote in the note. Nothing is saved by itself.
