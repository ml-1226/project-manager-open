# Dictation (offline)

Speak a task or a note and the app writes it down. **No internet**: the transcriber (Whisper, open source) runs right on this PC, the audio goes nowhere and is not kept after the transcription.

## First use
**Settings → Dictation** (or right in the dictation window) → **Download**. It is downloaded once from github.com and huggingface.co (pinned files, verified by SHA-256), then it works offline.

| Model | Size | For |
|---|---|---|
| **Accurate** (recommended) – Whisper large-v3-turbo | ≈ 574 MB | Slovak and English, technical words (DNO, G99, PowerFactory…) |
| **Fast** – Whisper small | ≈ 190 MB | English; **Slovak has many errors** (on real speech ≈ 36 % of words wrong, Accurate ≈ 11 %) |

The transcriber runs only while transcribing, nothing stays in memory (Accurate takes ≈ 1 GB RAM for a moment). **Windows** only for now.

## How to dictate
1. **Ctrl+Shift+M** (or Ctrl+K → *Dictate a task or a note*; in a note the **🎙 Dictate** button). Recording starts at once (can be turned off in Settings).
2. Speak. **Enter** or **Done** ends the recording and starts the transcription (a few seconds; a recording is at most 5 min). **Record more** adds another piece to the text.
3. The text is in the box – **edit it**. Then choose what it becomes:
   - **Tasks** – the app reads the project, the day and the priority from the sentence and shows a list of tasks you can rewrite and untick. They are created only with **Create tasks**.
   - **Note** – a new note (title from the first words, project as you choose).
   - **Text only** – copy to the clipboard. In a note you dictate straight to its end (**Insert into the note**).

### What the app reads from the sentence
| You say | Result |
|---|---|
| “… **project Plymouth** …” or just the project name | the project of the task (the name is taken out of the title) |
| “**by Friday**”, “on Tuesday”, “tomorrow”, “March 15”, “in two weeks”, “in 3 days” | the due day (a weekday = the next such day) |
| “**high priority**”, “urgent”, “low priority” | priority (normal = no word) |
| “**next task**”, “new task” (or a new line) | separates several tasks in one recording |
| “task:”, “remind me to” at the start | removed |

Slovak works the same way (“do piatku”, “vysoká priorita”, “ďalšia úloha”). 

**✨ Split into tasks (AI)** (only with the local AI on, Settings → AI): splits a longer running text into separate tasks. It takes only words you said – anything not in the text is dropped.

## Language
The default is the app language; switch it in the window (SK / EN / CS / Auto). **Auto** is about 2× slower (it guesses the language first) and sometimes mixes Slovak up with Czech – better set the language.

## Microphone
The first time, Windows / WebView2 asks for permission to use the microphone. If you refused it or nothing is captured: **Windows → Settings → Privacy & security → Microphone** (also turn on “Let desktop apps access your microphone”).

## Privacy and limits
- The audio is recorded in memory, transcribed and dropped; it is never stored except a short temporary copy during the transcription (private scratch folder, deleted at once).
- The transcript can contain errors (names, numbers, abbreviations) – that is why you see and edit it before saving.
- On silence Whisper may “invent” a sentence; the app drops such sentences and says that no speech was picked up.
