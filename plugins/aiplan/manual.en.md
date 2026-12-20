# Hours estimate and next step

Two quiet helpers that learn from **your own history**. They never act by themselves: they show a suggestion, you click (or ignore it). Everything runs on this PC. The rules work **without AI**; the local AI (**Settings → AI**), when on, only judges a short numbered list – it **never makes up** a number of hours or a step.

## Hours estimate in a task
When you type a title in the task window or panel and **Estimate (h)** is empty, a box appears under the form, e.g. **About 8 h (7.5–9 h) · from 3 similar finished tasks** with a **Use 8 h** button.

- **Similar tasks** = your *finished* tasks with a similar title (the same rules as Ctrl+K: Slovak forms, SK/EN synonyms – "FRT simulácie" finds "FRT simulations"). A task of the same project or with the same tag gets a small bonus.
- **Hours of a task** = the hours logged on it (Hours → task); with none, its estimate. Open **What it is based on** to see every task with its hours.
- **The number** is the median (one odd task does not move it), the range is the 25th–75th percentile, rounded like a person would write it (¼ h under 2 h, ½ h under 10 h). With 1–2 tasks "little data" is added and the box is grey.
- **✨ AI check** (only with AI on): the model gets the titles of the similar tasks (without hours) and picks the ones that are really the same kind of work. The hours are then recomputed from those only. If it picks none the number stays, with a warning.
- If you already entered an estimate that is more than twice off from similar tasks, only a note is shown: "Similar tasks took ≈ 8 h, you entered 2 h". **✕** hides the suggestion.

Nothing is shown until you have at least one similar finished task with hours or an estimate.

## Next step (project overview)
The **🧭 Next step** card on the project overview tells what typically comes next.

- **Based on**: other projects with the same **Framework** (field in the overview – e.g. G99, NC RfG) with at least 3 tasks, and **study templates** (built-in and yours) with the same framework. Tasks are ordered by due date; the same step in different projects is merged ("FRT simulácie" = "FRT study").
- **→ Typically next**: a step that at least 40 % of the similar projects have, this project does not have yet and which belongs after the point it has reached. Under it: in how many similar ones it was and what it follows.
- **↩ Usually earlier**: a step similar projects did *before* the point you are at, but missing here – maybe forgotten.
- **⏳ Waiting**: an input you have waited for 10+ days or that is overdue.
- A step shows `≈ 8 h` when similar finished tasks exist (the same calculation as above).
- **＋ Task** creates the task (with the hours estimate when ≥ 2 similar tasks), **✕** hides the step (**↺ n hidden** brings them back). **More (n)** shows further candidates.
- **✨ What fits now** (AI): the model gets the state of the project (done, open tasks, undelivered inputs, open comments) and a numbered list of candidates and picks at most 2 with a short reason. The picked ones move to the top marked ✨. A reason with a number that is not in the data is dropped. The model runs only on your click.

Empty card: without a Framework it asks you to fill it in; with no other project / template of that framework it says it has nothing to compare with. The card is hidden for finished projects.

## Notes
- The more finished tasks with logged hours, the better the estimate. The key is **logging hours on tasks** (▶ ⏱ in the task).
- The order of steps in a project is guessed from the due dates of tasks (then from the column order) – without due dates the order is less reliable.
- The module can be switched off in Settings → Modules.
