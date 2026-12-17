# Licensing of the converter engine

Most of Project Manager is licensed under **Apache-2.0** (see `../LICENSE`). Two files here are different:

| File | License |
|---|---|
| `ocr.py`, `pm_engine.py` (and the `pm-converter-engine.exe` built from them) | **AGPL-3.0-or-later** (`../LICENSES/AGPL-3.0-or-later.txt`) |
| everything else in this folder (`pf_export_plots_svg.py`, `build_engine.bat`, `requirements.txt`) | Apache-2.0 |

**Why.** `ocr.py` and `pm_engine.py` import [PyMuPDF](https://pymupdf.readthedocs.io/), which is dual-licensed by Artifex under
the GNU AGPL-3.0 or a commercial license. A program that imports PyMuPDF and is distributed is a combined work covered by the AGPL,
so these two files are AGPL-3.0-or-later. Apache-2.0 code may be combined with AGPL-3.0 code, so the rest of the project is not affected.

**How it fits together.** The Rust application (`src-tauri/`, Apache-2.0) starts the engine as a **separate process** and talks to it
through a JSON job file and stdout lines (`src-tauri/src/converter.rs`); it does not link PyMuPDF. PyMuPDF and `pdf2docx` (MIT,
depends on PyMuPDF) are installed by the user into the Python used by the app (Settings → Python); they are not part of the Apache-2.0 exe.

**What you must do when redistributing the engine** (e.g. a built `pm-converter-engine.exe` or a bundle containing PyMuPDF): keep these
two files under the AGPL, provide their source (this repository) and the PyMuPDF source / license, and apply AGPL section 13 if you
offer it as a network service. Alternatively obtain a commercial PyMuPDF license from Artifex – that changes only the PyMuPDF part,
not this project's license.

This note is not legal advice.
