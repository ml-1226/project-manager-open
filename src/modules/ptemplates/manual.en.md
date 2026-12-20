# Project templates

**+ New project** opens the template picker:
- **Empty project** – as before.
- **Built-in templates** – Grid compliance study (G99), RfG / Synergrid study, Small study. One click (**Create project**, or double-click a card) creates the **milestones, tasks, required inputs** (Inputs tab, status "missing") and the **folder structure** (01 Inputs, 02 Model, 03 Simulations …). Dates are counted from the chosen **project start**. The input list is a starting point – copy the template and edit it.
- **Folders**: bottom row of the dialog – tick "Create the project folder with its structure in:" + a path (remembered). It makes `path\Project name\…` with the sub-folders and sets it as the project folder. Existing folders are never changed; if creating them fails, the project is still created (with a warning).
- **My templates** – click **📋** in the header of any project → the project (info, milestones, tasks **and required inputs**) is saved as a template. Dates are stored relative to the first date.

## Template manager
**⚙ Template manager** (in the new project dialog, or Ctrl+K “templates”, or ✎ on a template card) – create, edit, rename, duplicate and delete your own templates:
- name, icon, framework (G99, RfG …), phase, description,
- **milestones** and **tasks** with a day number from the project start (a task also with priority); rows can be moved ↑ ↓ and deleted,
- **project folders** (one per line, sub-folders with `/`),
- **required inputs** (group, input, provided by, optional due date in days). When a project is created they appear in its **Inputs** tab with the status “missing”. You can also fill the rows from an **input template** (UK G99 …, your own from the Inputs tab) with “Add from an input template”.
- a built-in template cannot be changed – **⧉ Copy to my templates** makes your own copy that you can edit.

Changes are saved with **Save**. A template is used only when a new project is created; existing projects stay as they are. Command in Ctrl+K: “template”.

## Fill an existing project (✨)
The **✨** button in the project header: pick a template (the one matching the project's "Grid code" is suggested), check what will be added (milestones / tasks / inputs / folders) and confirm. It adds **only what the project is missing** – the same name = already there, nothing is overwritten or duplicated. Folders are created under the project folder (if set); existing ones stay.
