# Trash and backups

## Trash
Everything you delete (tasks, notes, sticky notes, projects, events, documents …) goes first to the **app's trash**.

- Right after deleting, the message **“Deleted: … ↶ Undo”** brings it back.
- Later you find it in **Settings → Data → Trash** – restore it or delete it for good.
- Deleting a project is one entry – restoring it brings back the project with its tasks and links.
- The trash keeps records for **30 days** (7 – 90 days can be set); older ones are deleted at start.

## Automatic backups
Once a day at start the desktop app copies the whole data folder into a **local backup folder** (`%APPDATA%\sk.lukacin.projectmanager\backups`, i.e. outside OneDrive). The newest 14 backups are kept (adjustable).

- **Back up now** – immediate backup.
- **Restore** – the data are overwritten with the backup. The current state is saved first as a “before restore” backup, so a restore can be undone.
- **Second place** – the newest backup is also copied to an external or network drive when it is connected.
- **Copy next to the data folder** – the original manual backup.
