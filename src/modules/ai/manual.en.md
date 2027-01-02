## AI assistant (local)

An optional small open-source language model that runs **right on your PC** (on the graphics card when the PC has one, else on the processor; no internet). It is not part of the installer – it is downloaded only after a click in **Settings → AI**.

| | |
|---|---|
| Model | Qwen3-1.7B (Q4_K_M, Apache-2.0), about 1.1 GB |
| Quality model (optional) | Qwen3.5-4B (Q4_K_M, Apache-2.0), about 2.7 GB – better Slovak and more accurate script blocks, 2–4× slower on the processor (depending on the input length) and takes around 3 GB of memory. Downloaded separately with **Download the Quality model** (after the default one) and chosen in **Settings → AI → Model that answers**; the default model stays. When it is not downloaded, the default answers. Measured on the processor; the speed on a graphics card is not verified. |
| Runtime | llama.cpp `llama-server` (MIT), on Windows the Vulkan build (AMD, Intel and NVIDIA graphics cards) |
| Where it runs | **Settings → AI → Where the model runs**: *Automatic* = the first graphics card Vulkan finds, else the processor; *Processor only* = never the GPU. With integrated graphics (e.g. Radeon 780M) the model uses shared RAM. If the model does not start on the GPU or a request fails, the app starts it on the processor and says why in the settings. The speed of the last answer (tok/s) is in the **Compute** row. The NPU is not used (see ADR-0005). |
| Source | github.com and huggingface.co – fixed links and SHA-256 checksums are in `ai-pins.json`; a file with another checksum is deleted |
| Stored in | `%LOCALAPPDATA%\sk.lukacin.projectmanager\ai` (not in the data folder, so 1 GB is not synced to OneDrive) |
| Memory | the model is loaded at the first question and released after idle time (2 min by default) or when the app closes |
| Network | only the download itself; the model listens on `127.0.0.1` only, with a random key |

### What it can do

- **Explain a script error** – button **✨ Explain the error** in the run log (Scripts and the builder). It adds an answer about your concrete script to the built-in hints.
- **Script from a sentence** – in the builder the field **Describe what you want** → button **✨ AI**. The model picks from the existing blocks; you check the result and apply it with “Use the suggestion”.

### Marks in the app
**✨** = a button or proposal that uses the AI (or can use it; without it the rules work). **💡** = a proposal from rules only, no AI. All AI settings are in one place: **Settings → AI**. The AI cards on Today, in notes and in a project appear only while the AI is on and downloaded – otherwise they take no room.

### Limits

The model has 1.7 billion parameters – a helper, not an expert. It understands Slovak but answers more simply than large models; now and then it gets a column name wrong or skips a step. Therefore:

- The AI **never runs code by itself** – it suggests blocks; Python is generated from the blocks as usual. Formulas, custom code and file paths are not filled in by the AI.
- The text of scripts and logs goes only to the model on this PC.
- **Sorting** – folder scan (file → input), Compliance (requirement → library standard) and the Inbox on Today (note → task / note / question / finding + project). The model always **picks a number from a list** (or 0 = nothing fits), the answer is checked against the list and the result is only a suggestion with a ●●● / ●●○ / ●○○ confidence that you confirm with a click. The confidence comes from **agreement with the rules** (word match, standard designation), not from what the model claims about itself: the model alone gives at most ●●○, agreement with the rules ●●●, disagreement ●○○.

### Ctrl+K – search by meaning (✨)
The Ctrl+K search takes the typed text as a whole (“voltage measurement” does not find “measurement of voltage”). The **✨ By meaning** button (or **Tab**) searches word by word, also by word forms (“merania ~ meranie”), translations and synonyms (SK ↔ EN, abbreviations such as SCR, FRT, PPC) and ranks the results by how many words of the question they contain. That works **without the AI** too.
With the AI on, the model also proposes a few more search words and, from the best 15 hits, picks the ones that answer the question (the order). It **never hides anything** – what it does not pick stays lower in the list. New hits are marked ✨. The model loads only after you click ✨.

### PDF search and tags
- **Standards library → ✨ Ask your PDFs**: the model adds synonyms to the search words and picks which of the best 8 pages answer (only a bonus in the order).
- **✨ AI tags** on a task, standard or finding: the model picks from your tags (numbered list) and may add ≤ 3 new short ones. A suggestion is added only when you click it.


### More helpers
- **Reply draft for a mail**, **Key values from a PDF** and **What came out** after a script run – see the chapters Thunderbird and mail, Inputs and Scripts. The common rule: the numbers and facts come from the document / log / project, the AI only files or words them, and nothing is saved or sent without your click.

### Checking the answers
A small model sometimes loops, answers in the wrong language or invents something. So the app checks the answers: a looping text is cut off, the **morning summary** keeps only the sentences that your data support (numbers, names) and when nothing reliable is left the plain morning line is shown. A **summary** is written in the language of the text (an English e-mail → an English summary; **🌐 Translate** is one click away).
