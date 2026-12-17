# Security and privacy

Project Manager is a **local** desktop app. It has no server, no account, no telemetry and no analytics.
The only network use is the optional update check against GitHub Releases (and, only when you press the button, the download of
the bundled-Python / ONLYOFFICE web editors from GitHub).

## Reporting a vulnerability

Please do **not** open a public issue. Use GitHub → this repository → **Security → Report a vulnerability** (private advisory).
Include the version (shown in the app), what you did and what happened. You get an answer as soon as the maintainer can read it;
a fix is released as a normal version and credited in `CHANGELOG.md` unless you prefer otherwise.

## Principle: the program remembers nothing

All user data lives in **one data folder** (default `Documents\Project Manager Data`, changeable in Settings → Data). The program only loads from it.
Deleting or moving that folder gives a clean, empty start.

| What | Where | Content |
|---|---|---|
| Projects, tasks, notes, boards, mail mirror, settings, UI memory (`ui-state.json`), trash, automatic backups (`_backups/`), own modules (`modules/`), scripts | **data folder** | your data |
| `config.json` | `%APPDATA%\sk.lukacin.projectmanager\` (Linux: `~/.config/…`) | path of the data folder, Thunderbird pairing code + port, global shortcuts, close-to-tray flag. No user content. |
| `.window-state.json` | same folder | window size / position per window label (labels of note / project windows contain record ids, no names) |
| Python, ONLYOFFICE web editors (only if installed from Settings) | `%LOCALAPPDATA%\sk.lukacin.projectmanager\` | program files, no user data |
| Scratch files of a running script / conversion / update | `%LOCALAPPDATA%\sk.lukacin.projectmanager\tmp\` | removed when the job ends and swept on every start |
| GitHub token for private update repositories (optional) | Windows Credential Manager / Linux Secret Service (`sk.lukacin.projectmanager`) | never in a file |
| Web view (WebView2) | private in-memory profile (`incognito`) | no cookies, cache, localStorage, IndexedDB or history is written; the UI memory goes to `ui-state.json`. `PM_WEBVIEW_PROFILE=1` restores the normal profile (debugging only). |
| Autostart (optional) | Windows `Run` registry key | path of the exe |

Not in logs: the app writes no log files; errors go to the UI. Crash dumps are those of Windows (WER), not of the app.

## Network

| Call | When | Notes |
|---|---|---|
| `api.github.com`, `github.com`, `objects.githubusercontent.com` | update check (at start and every 6 h) and download | only these hosts are allowed by the code; the update is installed **only** when its SHA-256 matches the release's `.sha256` file (a release without it is refused) |
| `github.com/astral-sh/python-build-standalone` | Settings → Python → download | archive checked against a SHA-256 pinned in the program; libraries are then installed with `pip` from PyPI (versions pinned, no hashes) |
| `github.com/storytold/*` | Settings → editors | archive checked against a SHA-256 |
| `127.0.0.1:<port>` | Thunderbird bridge | loopback only; see below |

The web view's Content-Security-Policy allows no remote script, style, image, font or connection.

## Thunderbird bridge

HTTP server on `127.0.0.1` only. A new add-on must be **approved in the app** (pairing request); afterwards every request needs the pairing code (`X-PM-Token`,
constant-time comparison). Requests with a web-page `Origin` or a non-loopback `Host` are refused (no access from websites, no DNS rebinding); unpaired requests
may not send bodies over 64 KiB and at most 3 pairing requests wait at a time. Mail data the add-on sends (`mail-mirror.json`) is stored in the data folder only.

## Code that runs

* **Scripts** (Python) run with your user rights, like any program you start yourself – only code you wrote or imported is run. Nothing is run automatically except the optional scheduler you set up.
* **Modules** in `<app>\modules` and `<data>\modules` are JavaScript that gets the full app API. They are loaded from the data folder, which may be synced (OneDrive) – treat that folder as trusted, like your programs folder.
* The UI renders no raw HTML (rich text with `html: false`, own Markdown renderer without links to anything but `http(s)` and `#`).
* Programs / scripts (`.exe .bat .ps1 .lnk .msi .js …`) cannot be launched through "open file" in the app.
* File names, collection names and ids coming from the UI are validated (no path separators, `..`, fixed extension list); the data folder cannot be a drive root, home, Desktop, Documents or Downloads itself.

## Known limits / accepted risks

* The Windows build is not Authenticode-signed yet (code signing is being arranged); the updater's SHA-256 comes from the same release, so it protects against a damaged download, not against a compromised GitHub account.
* `npm audit` still reports 5 findings, all in `@excalidraw/mermaid-to-excalidraw` → `nanoid` 4.0.2 (exact pin), `mermaid`, `katex` (low) – reachable only through Excalidraw's *Mermaid-to-diagram* import of text you paste yourself.
* `cargo audit`: no vulnerabilities; warnings only for unmaintained crates (`chrono`, `zbus` family via the Linux keyring).
* The bridge pairing code is stored in `config.json` (user-readable only), not in the credential store.
* `freezePrototype` is off because some bundled libraries need to extend built-ins.

Run the checks yourself: `npm audit`, `cargo audit` (in `src-tauri/`), `npm test`, `cargo test`.
