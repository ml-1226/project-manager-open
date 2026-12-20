# Trash and backups

## Trash
Everything you delete (tasks, notes, sticky notes, projects, events, documents …) goes first to the **app's trash**.

- Right after deleting, the message **“Deleted: … ↶ Undo”** brings it back.
- Later you find it in **Settings → Data → Trash** – restore it or delete it for good.
- Deleting a project is one entry – restoring it brings back the project with its tasks and links.
- The trash keeps records for **30 days** (7 – 90 days can be set); older ones are deleted at start.

## Automatic backups
On the schedule you choose the desktop app copies the whole data folder into its subfolder **`_backups`** (the app keeps nothing outside the data folder; backups are never copied into backups or into a copy of the folder). Backups of versions up to 1.0.3 (`%APPDATA%\sk.lukacin.projectmanager\backups`) are moved here once. The newest 14 backups are kept (adjustable).

**Settings → Data → Automatic backups**

| What | How |
|---|---|
| **Back up** | every hour / 6 / 12 hours / **once a day** (default) / every 3 days / once a week. Checked at start and then every hour while the app runs |
| **Last backup** | when, and how long ago; ⚠ when it is older than two intervals + a day or the last attempt failed (with the reason) |
| **Second place** | a USB / external / network drive **or a folder that OneDrive syncs** – the newest backup is copied there (through a temporary `.partial` folder, so an unfinished copy never counts). The app uploads nothing to a cloud, it only copies into the folder; OneDrive syncs it by itself. When the place is not connected the status shows ⚠ and the copy is made once it is. The place must not lie inside the data folder |
| **Back up now** | immediate backup |
| **Restore** | the data are overwritten with the backup – also with a **backup on the second place** (list “On the second place”). The current state is saved first as a “before restore” backup, so a restore can be undone |
| **Copy next to the data folder** | the original manual backup (folder “… backup date” next to the data folder) |

Only one backup runs at a time (the hourly check, the button and a restore never overlap). On the second place only old folders named `yyyy-mm-dd-hh-mm` are deleted; other files and folders are never touched.
