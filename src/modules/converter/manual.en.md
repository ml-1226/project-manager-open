## Converter

File conversions – run locally in the bundled Python.

| Tool | What it does |
|---|---|
| Drawing from PDF | extracts the vector drawing from a PDF to SVG (or JPG / PNG), optionally selected pages only, minimum line width, text as curves |
| Word → PDF | via the installed Microsoft Word |
| PDF → Word | editable .docx |
| OCR | scanned PDF → searchable PDF (Windows OCR); languages (Slovak, English, German …), a missing language is installed (needs admin), page selection and pages forced to OCR |

Add files with the button or by dragging; output next to the original or into a folder (also the project folder). Progress and errors are in the Log box.

### Smart adding of files

After a PDF is added, the engine only looks at the file (changes nothing): which pages are a **drawing**, a **scan** or **text**, and the sheet size. The app then suggests a tool under the list (“2× drawing A1 → suggested: Drawing from PDF”, button **Use**). If you drop files the current tool does not take (e.g. a PDF on “Word → PDF”), the app switches to a tool that does. The suggestion is made by rules and works without AI.

### Names from content (✨)

The **Names from content** button reads the title block of the drawing (bottom-right corner) or the header of a document and suggests the output name, e.g. `HWF-E-102 Single line diagram`. For a PDF with several drawings (Drawing from PDF) each page gets its own name instead of `_page3`.

- Rules go first (lines “Drawing No / Číslo výkresu”, “Title / Názov”). When the local AI is on (Settings → AI) it fills what the rules did not find. The drawing number must be in the title-block text letter for letter, otherwise it is dropped – the AI cannot invent anything.
- You see the suggestion in the list, can edit it or go back to the original name (↺). Nothing is renamed by itself. If two outputs would have the same name the app does not start.
- Scanned pages have no text, so they are not named (run OCR on them first).

### A failed conversion

On an error the app adds what it means and what to try (password in the PDF, missing OCR language, output file open, low memory, sheet too large for Word …). For an unknown error and with the AI on there is an **Explain (AI)** button – the answer of a small model can be wrong.
