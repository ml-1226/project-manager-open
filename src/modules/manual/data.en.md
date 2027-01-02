## Data, backups and settings

### Where the data are

The data folder (by default `Documents\Project Manager Data`, often in OneDrive) is shown in **Settings → Data and backups**. It holds the JSON files of the collections (projects, tasks, inputs, …), notes as `.md`, boards as `.excalidraw`, the script library `scripts\library` and your own modules `modules`.

| Button | What it does |
|---|---|
| Open | opens the folder |
| Change… | moves the data elsewhere (e.g. OneDrive / a network drive) |

Backups, the trash and the change history are described in the chapter **Trash and backups**.

### Settings

Settings have categories on the left and a search at the top:
- **General** – close to tray, start with Windows, global shortcuts (quick task, sticky notes, Inbox), reminders.
- **Appearance** – theme, colour, transparency (Mica / Acrylic), scale, charts (light / dark), grid, animations, name and emoji.
- **Modules** – switch modules on / off, own modules (SDK).
- **Exports and colours** – company colours of the Excel exports, the Word report template.
- **Data and backups**, **Files**, **Thunderbird**, **Calendar**, **Sticky notes**, **Python**, **Updates** – see their chapters.

### Program and source code

The source code, the Thunderbird add-on and the change log (`CHANGELOG.md`) are in the GitHub repository. The bundled Python (folder `python` next to the exe) is not in the repository – it is in the full zip and does not change with normal updates.

### When something does not work

An empty page and an error always tell you **what happened and what to click next** – the button under the text (e.g. *New project*, *Clear the filter*, *Try again*). For an error the original message is under **Details**.

| Message | Most common cause | What to do |
|---|---|---|
| The file is in use by another program | Excel, Word, OneDrive or antivirus holds the file | close it there or wait a moment and try again – nothing was overwritten |
| Windows did not allow writing | a folder without write permission | choose a folder in Documents |
| The file or folder was not found | moved, renamed, drive disconnected | choose it again |
| Thunderbird is not connected | Thunderbird is not running or has no add-on | start it (Settings → Thunderbird) |
| No internet | only the update check needs it | the app works offline, try later |
| This part of the app ran into an error | an error in one page | your data is fine – *Try again* or *Reload the window* |
