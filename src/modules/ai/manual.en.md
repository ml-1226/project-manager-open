## AI assistant (local)

An optional small open-source language model that runs **right on your PC** (CPU, no graphics card, no internet). It is not part of the installer – it is downloaded only after a click in **Settings → AI**.

| | |
|---|---|
| Model | Qwen3-1.7B (Q4_K_M, Apache-2.0), about 1.1 GB |
| Runtime | llama.cpp `llama-server` (MIT) |
| Source | github.com and huggingface.co – fixed links and SHA-256 checksums are in `ai-pins.json`; a file with another checksum is deleted |
| Stored in | `%LOCALAPPDATA%\sk.lukacin.projectmanager\ai` (not in the data folder, so 1 GB is not synced to OneDrive) |
| Memory | the model is loaded at the first question and released after idle time (2 min by default) or when the app closes |
| Network | only the download itself; the model listens on `127.0.0.1` only, with a random key |

### What it can do

- **Explain a script error** – button **🤖 Explain the error** in the run log (Scripts and the builder). It adds an answer about your concrete script to the built-in hints.
- **Script from a sentence** – in the builder the field **Describe what you want** → button **🤖 AI**. The model picks from the existing blocks; you check the result and apply it with “Use the suggestion”.

### Limits

The model has 1.7 billion parameters – a helper, not an expert. It understands Slovak but answers more simply than large models; now and then it gets a column name wrong or skips a step. Therefore:

- The AI **never runs code by itself** – it suggests blocks; Python is generated from the blocks as usual. Formulas, custom code and file paths are not filled in by the AI.
- The text of scripts and logs goes only to the model on this PC.
- **Sorting** – folder scan (file → input), Compliance (requirement → library standard) and the Inbox on Today (note → task / note / question / finding + project). The model always **picks a number from a list** (or 0 = nothing fits), the answer is checked against the list and the result is only a suggestion with a ●●● / ●●○ / ●○○ confidence that you confirm with a click. The confidence comes from **agreement with the rules** (word match, standard designation), not from what the model claims about itself: the model alone gives at most ●●○, agreement with the rules ●●●, disagreement ●○○.
