# Data check

The **Data check** page (open it with **Ctrl+K → Data check**, or add it to the menu with **Tools → Add tool**) goes through your data and finds problems. Each one comes with a **fix offer** – **nothing changes until you click**. After a fix a message with **↶ Undo** appears.

## What it looks for

| Problem | Fix offered |
|---|---|
| **Duplicate tasks** – same title and due date in the same project | **Merge** – the task with most data stays, notes are appended, logged hours and dependencies move to it |
| **Duplicate inputs** – same name in a project | an empty copy (no file, note, status) can be **deleted**; copies with content stay and you merge them by hand |
| **Projects with the same name** | a notice and a button to open them – you merge projects |
| **Tasks without a project** | a project suggested from words in the title (✨), you choose and **Assign**; **Accept all suggestions** assigns at once |
| **Records of a deleted project** (tasks, inputs, notes, hours, register …) | **Assign** to another project, (tasks) keep **No project**, or **Delete** |
| **Links to a deleted project** (e.g. in the standards library) | **Clean the links** |
| **Hours or tasks that point to a deleted task** | **Unlink from the task** / **Remove the dependency** – the hours stay on the project |
| **Missing files and folders** – inputs, standards, document register files, project folder | **Use the found file** (when a file with the same name is in the project folder), **Locate…** (pick the new place), or **Remove the link** |

What is fine (e.g. two similar tasks on purpose), **Ignore** – it is not shown again; **Show again** is at the bottom.

## Safety
- The program **never deletes or moves files on disk** – it only fixes records and links inside it.
- Deleted records stay 30 days in the **Trash** (Settings → Trash) and a fix can be undone with **↶ Undo**.
- Files on disk are checked only when the page opens and on **Check again**. Web links (https://…) are not checked.
- On **Today** a card appears only for duplicates or records of a deleted project (can be switched off in Settings). Tasks without a project and missing files are not there – for many people that is a normal state.
