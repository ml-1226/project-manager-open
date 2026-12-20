## Standards library

Register of standards and grid-code documents (EREC G99, IEC 61000-3-6, Synergrid C10/11 …).

| Function | How |
|---|---|
| Standard | ＋ Standard – designation, title, edition / revision, year, state (current / superseded), PDF file, tags |
| Folders (flags) | own folders with a colour (✎ edit); drag a card onto a folder to assign it; ✨ sorts automatically |
| Untagged | standards without a folder |
| Scan folder… | reads PDF standards from a folder; fix designation and title before the import, same designation = one standard |
| Overview | table view, sorting, filter by state and project |
| Project standards | in the project Overview assign standards from the library |

## Full text and bookmarks
- **🔤 Index PDF text** – reads the text of all standard PDFs once; the search (also Ctrl+K) then looks inside the standards.
- **📖** next to a PDF opens it in the app; **🔖** in the viewer saves a bookmark on the current page (“IEC 60909 p. 32 – Z0”). Bookmarks are in the standard, in the list “Bookmarks in standards” and can be linked to a task or calculation.
- Files or a folder can be **dragged** into the library from Windows.
- A standard marked **superseded** shows on Today with the projects still using it (chapter Standards watch).

## Ask your PDFs (✨)
The field above the list of standards: type a question ("where is the voltage limit in G99?") and the library finds the **pages** where it is – with a short excerpt (found words highlighted). A click opens the PDF at that page.
- It searches the PDF text you indexed with **Index PDF text** (pages are remembered; the app offers to index older indexes once more).
- Works **without AI**: the question is split into words (word forms and SK ↔ EN synonyms – "napätie" finds "voltage"), a word with a digit from a standard's name ("G99") limits the search to that standard, pages are ranked by how many words they contain and how close together they stand.
- With the **AI** on (Settings → AI) the model adds a few search words and picks which of the best 8 pages really answer. It is only a bonus in the order – a clear hit is never hidden. It is a small model: for an important value always check the page in the PDF.
- Nothing is sent anywhere, the PDF text stays in the memory of the window only.

## Tags
A standard has **tags** (separate with commas). Under the field **suggestions** appear (dashed tags): your tags already in use that fit the text, and abbreviations from the title (PPC, FRT, G99). Click a suggestion to accept it; × dismisses it; **Add all** adds them all. **✨ AI tags** (AI on) also proposes tags from the beginning of the indexed PDF text.

## Explain a clause of a standard (📜)
Below “Ask your PDFs” there is a folding box **Explain a clause of a standard**. Type a reference such as `RfG Art. 20`, `Art. 13(2)` or `G99 clause 10.4` (the designation of the standard picks the library entry; the clause number is required). The program finds the clause in the PDF text (skips the table of contents, ends at the next article, cuts out paragraph `(2)`) and shows it with a link to the page – this works without AI too. With the **AI** (Settings → AI) a short explanation **of that text** follows: what the clause requires, who it applies to and what the study has to show. Sentences with a number that is not in the clause are dropped.
When the clause is not in the library (the standard is not indexed or the number is not found) the AI gives only a **general explanation**, marked “not from your copy of the standard” and without numbers; if it does not know, it says so. In Compliance each requirement has a ❔ button that explains the clause from its “Clause / reference” column.
