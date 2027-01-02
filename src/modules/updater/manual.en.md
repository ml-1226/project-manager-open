## Updates

Settings → Application → **Updates (GitHub)**:

1. Repository as `owner/name` (e.g. `ml-1226/project-manager-open`).
2. For a private repository a **token** – GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens; Repository access: only this repository; Permissions → Contents: **Read-only**. The token is stored in the **Windows Credential Manager** (Linux: Secret Service – GNOME Keyring / KWallet) (not in the data folder in OneDrive).
3. Checked automatically at start and every 6 hours, or **↻ Check now**.

When GitHub has a newer **Release**, Settings show **⬆ Update to vX** and the left panel a small **⬆ Update x.y.z** (also Ctrl+K → “Update the app”). The window shows the release notes:

- **Update and restart** – downloads the `.exe` (or `.zip`), verifies SHA-256, swaps the files and starts the app again. The previous exe stays as `.bak`. On **Linux** it downloads `Project-Manager-x86_64.AppImage` and overwrites the running AppImage file.
- **Later**, **Skip this version**, **GitHub ↗**.
