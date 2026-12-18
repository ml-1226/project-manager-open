# Change history and OneDrive conflicts

## What changed
**🕘** on a task or in a project header opens a simple timeline: when something changed (**field, old → new value**), grouped by day. Quick successive edits are merged into one entry, long texts only show "edited". Stored locally only (one year, at most 200 changes per record).

## History
Before a change is saved, the app keeps the previous version of the record (at most once every 10 minutes per record, 30 versions, 90 days).
**🕘** in a task, in the project header, in a note (text) and in the menu of saved calculations shows the versions with the changed fields – **Restore this version** brings it back (the current state is saved too).

## OneDrive conflicts
When OneDrive makes copies of data files after the same file was changed on two computers (e.g. `tasks-PC2.json`), **Today** shows a warning with the list. The app uses the original files – check the copies and delete the ones you do not need.
