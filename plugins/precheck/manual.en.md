# Pre-submission completeness check

When you set a project to **done** or **submit a milestone** (tick in the project overview or on Today), the app first checks what is still missing and shows the list. Nothing is blocked silently:
**Back and fix** leaves everything as it was (click a line to open the tab), **Continue anyway** finishes the step. Enter does not confirm – "Back" is the default. The check is rule-based, no AI, so it is always the same.

## What is checked
| Area | Warning (red) | Note (grey) |
|---|---|---|
| Inputs | input neither received nor not applicable | received input with neither a file nor a note; a template input that is no longer in the project |
| Tasks | open tasks (for a milestone only those due until its date), how many are overdue | |
| Milestones | milestones not submitted (for a milestone only the earlier ones) | |
| DNO/TSO comments | status "open" or "in progress" | |
| Questions to the client | unanswered | |
| Compliance | requirement neither met nor not applicable | |
| Simulation cases | result other than "pass" | |
| Document control | document without a revision; last revision not checked or approved | last revision without attached files |
| Expected outputs | output from the template is not in Document control (title or number contains the text); when closing the project also not submitted | |

The dialog only appears when there is at least one red warning; grey notes are listed below them. Tabs whose module is off (or has no data) are skipped.

## The "Completeness check" panel in the project overview
The same list any time (number = warnings, ✓ = nothing missing); a line opens the tab. You can edit the **expected outputs** here: add a document (e.g. "Compliance report") or remove it. They are pre-filled from the
project's template (Project templates → Template manager → Expected outputs). Projects created before this feature have an empty list until you fill it in.

Switch the module off in Settings → Modules to close projects and submit milestones without the check.
