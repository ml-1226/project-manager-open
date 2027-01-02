// Module "ai": optional local AI assistant (small open-source model on the GPU via Vulkan, CPU fallback, downloaded on a click, nothing leaves the PC).
// Other modules use it only through the services below (and only when it is on and downloaded – see ai.js).
import MANUAL from "./manual.md?raw";
import { AiSettings } from "./AiSettings.jsx";
import { aiReady, aiAsk, aiJson, aiStatus, aiEnabled } from "./ai.js";
import { explainErrorPrompt } from "./prompts.js";
import { sortOne, sortAll } from "./sort.js";
import { combine } from "../../core/suggest.js";
import { aiTerms, aiRerank } from "./smartsearch.js";
import { aiTags } from "./tags.js";
import { aiFolder } from "./folders.js";
import { aiPickPages } from "./pdfask.js";

export default {
  id: "ai",
  pkg: "basic", title: { sk: "AI asistent (lokálny)", en: "AI assistant (local)" }, desc: { sk: "Malý open-source model priamo v PC (grafická karta, inak procesor) – vysvetlí chybu skriptu, navrhne bloky", en: "A small open-source model on this PC (graphics card, else the processor) – explains script errors, suggests blocks" },
  manual: [{ order: 92, id: "ai", title: "AI asistent", md: MANUAL }],
  order: 98,
  settings: [{ order: 96, view: AiSettings }],
  services: { aiReady, aiAsk, aiJson, aiStatus, aiEnabled, aiExplainError: async o => aiAsk({ ...explainErrorPrompt(o), maxTokens: 300 }),
    // AI-assisted sorting (constrained choice from a short list, see sort.js): other modules never see prompts, only suggestions
    sugCombine: combine, aiSortOne: spec => sortOne(aiAsk, spec), aiSortAll: (items, build, o) => sortAll(aiAsk, items, build, o),
    // Ctrl+K "search by meaning": more search terms / the best hits in order of relevance (core/smartsearch.js)
    aiSearchTerms: q => aiTerms(aiAsk, q), aiSearchRerank: (q, items) => aiRerank(aiAsk, q, items),
    // tag suggestions (core/TagField.jsx): picks from the tags in use + a few new ones, a proposal only
    aiSuggestTags: spec => aiTags(aiAsk, spec),
    // library folders for standards: picks a folder or proposes ONE new folder (modules/library/FolderSort.jsx), a proposal only
    aiFolder: spec => aiFolder(aiAsk, spec),
    // "where in my PDFs is …?" (modules/library/PdfAsk.jsx): which of the best pages really answer the question
    aiPickPages: (q, hits) => aiPickPages(aiAsk, q, hits) },
  i18n: {
    sk: {
      aiTitle: "AI asistent (lokálny, voliteľný)", aiDesktopOnly: "Dostupné iba v desktopovej appke.",
      aiHelp: "Malý open-source model beží priamo na tomto PC, bez internetu: na grafickej karte (Vulkan – AMD, Intel, NVIDIA), a ak ju PC nemá alebo sa na nej nespustí, na procesore. Stiahne sa až po tvojom kliknutí, nič sa nikam neodosiela. Model sa načíta pri prvej otázke a po pár minútach nečinnosti sa uvoľní z pamäte.",
      aiOn: "Zapnúť AI funkcie (ranný súhrn, otázky na projekt, preklad a zhrnutie, triedenie, skripty z vety …)", aiModel: "Model", aiRuntime: "Spúšťač", aiWhere: "Uložené v", aiState: "Stav", aiLoaded: "načítaný v pamäti", aiUnloaded: "nahraný na disku, v pamäti nie je",
      aiPinsEmpty: "Sťahovanie je zatiaľ vypnuté: model je pripnutý, ale spúšťač (llama.cpp) ešte nemá overený odkaz a SHA-256 v ai-pins.json. Doplní sa príkazom „node scripts/ai-pin.mjs“ a vydaním ďalšej verzie – dovtedy AI funkcie nefungujú.",
      aiDownload: "Stiahnuť model a spúšťač ({size})", aiInstallQ: "Stiahnuť model a spúšťač ({size})? Sťahuje sa z github.com a huggingface.co, súbory sa overia kontrolným súčtom SHA-256. Potom už AI beží offline.",
      aiStep_runtime: "Sťahujem spúšťač…", aiStep_unpack: "Rozbaľujem…", aiStep_model: "Sťahujem model…", aiStep_verify: "Overujem SHA-256…",
      aiTry: "Vyskúšať", aiUnload: "Uvoľniť z pamäte", aiRemove: "Odstrániť model", aiRemoveQ: "Zmazať stiahnutý model a spúšťač z disku? Môžeš ich znova stiahnuť.", aiLoading: "Načítavam model (pri prvom použití pár sekúnd)…",
      aiIdle: "Uvoľniť z pamäte po nečinnosti (min)", aiNote: "Odpovede malého modelu môžu byť nepresné – ber ich ako nápovedu a skontroluj. Z AI sa nikdy nespúšťa kód sám: bloky vidíš a kontroluješ ty.",
      aiExplain: "Vysvetli chybu (AI)", aiExplaining: "AI číta chybu…", aiExplainTitle: "AI vysvetlenie", aiExplainNote: "Odpoveď malého lokálneho modelu – môže sa mýliť.", aiErr: "AI neodpovedala: {msg}",
      aiOff: "AI je vypnutá alebo nestiahnutá – Nastavenia → AI.",
      sgSrcRules: "z pravidiel (zhoda slov / označenia normy)", sgSrcAi: "navrhla AI", sgSrcBoth: "AI aj pravidlá sa zhodujú", sgDisagree: "pravidlá tipujú: {x}",
      sgConf_high: "istota: vysoká", sgConf_medium: "istota: stredná", sgConf_low: "istota: nízka – skontroluj", sgRun: "AI triedi {i}/{n}…",
      aiQualityModel: "Model Kvalita", aiQualityOptional: "voliteľný, nestiahnutý", aiQualityDownload: "Stiahnuť model Kvalita ({size})",
      aiQualityQ: "Stiahnuť väčší model {name} ({size})? Sťahuje sa z huggingface.co a súbor sa overí kontrolným súčtom SHA-256. Terajší model ostane; prepínaš medzi nimi v nastaveniach.",
      aiQualityRemove: "Odstrániť model Kvalita", aiQualityRemoveQ: "Zmazať stiahnutý model Kvalita z disku? Štandardný model a spúšťač ostanú.",
      aiModelPick: "Model, ktorý odpovedá", aiModelDefault: "Štandardný – {name} (rýchly)", aiModelQuality: "Kvalita – {name}",
      aiQualityHint: "Väčší model: lepšia slovenčina a presnejšie bloky skriptov. Na procesore je 2–4× pomalší (e-mail na úlohu ~22 s namiesto ~5 s) a berie okolo 3 GB pamäte (štandardný ~1,4 GB), preto sa viac oplatí s grafickou kartou. Po nečinnosti sa uvoľní z pamäte rovnako ako štandardný.",
      aiCompute: "Výpočet", aiDevice: "Kde sa model počíta", aiDevAuto: "Automaticky (grafická karta, inak procesor)", aiDevCpu: "Iba procesor",
      aiOnGpu: "grafická karta", aiOnCpu: "procesor", aiWillGpu: "použije sa grafická karta", aiWillCpu: "iba procesor (nastavené)", aiNoGpu: "grafická karta s Vulkanom sa nenašla – použije sa procesor", aiTokS: "tok/s", aiDiag: "Diagnostika grafickej karty (výstup llama-server --list-devices)", aiDiagAgain: "Skúsiť znova", aiDiagCopy: "Kopírovať", aiUpdate: "Aktualizovať spúšťač ({size})", aiUpdateHint: "Nainštalovaný spúšťač je starší (iba procesor). Nová verzia vie používať grafickú kartu; model sa nesťahuje znova.",
      aiFallback: "Grafická karta sa nepodarila, model beží na procesore: {msg} (zmena nastavenia vyššie to skúsi znova).",
    },
    en: {
      aiTitle: "AI assistant (local, optional)", aiDesktopOnly: "Available in the desktop app only.",
      aiHelp: "A small open-source model runs right on this PC, no internet: on the graphics card (Vulkan – AMD, Intel, NVIDIA), or on the processor when the PC has none or it does not start there. It is downloaded only after you click, nothing is sent anywhere. The model is loaded at the first question and released from memory after a few idle minutes.",
      aiOn: "Turn on the AI features (morning summary, questions to the project, translate and summarise, sorting, script from a sentence …)", aiModel: "Model", aiRuntime: "Runtime", aiWhere: "Stored in", aiState: "State", aiLoaded: "loaded in memory", aiUnloaded: "on disk, not in memory",
      aiPinsEmpty: "Downloading is off for now: the model is pinned, but the runtime (llama.cpp) has no verified link and SHA-256 in ai-pins.json yet. It is filled in with “node scripts/ai-pin.mjs” and the next release – until then the AI features do not work.",
      aiDownload: "Download model and runtime ({size})", aiInstallQ: "Download the model and runtime ({size})? They come from github.com and huggingface.co and are verified by SHA-256. After that the AI runs offline.",
      aiStep_runtime: "Downloading the runtime…", aiStep_unpack: "Unpacking…", aiStep_model: "Downloading the model…", aiStep_verify: "Verifying SHA-256…",
      aiTry: "Try it", aiUnload: "Release from memory", aiRemove: "Remove the model", aiRemoveQ: "Delete the downloaded model and runtime from the disk? You can download them again.", aiLoading: "Loading the model (a few seconds on first use)…",
      aiIdle: "Release from memory after idle (min)", aiNote: "A small model can be wrong – treat answers as a hint and check them. The AI never runs code by itself: you see and check the blocks.",
      aiExplain: "Explain the error (AI)", aiExplaining: "AI is reading the error…", aiExplainTitle: "AI explanation", aiExplainNote: "Answer of a small local model – it can be wrong.", aiErr: "The AI did not answer: {msg}",
      aiOff: "AI is off or not downloaded – Settings → AI.",
      sgSrcRules: "from the rules (word match / standard designation)", sgSrcAi: "suggested by the AI", sgSrcBoth: "AI and rules agree", sgDisagree: "rules guess: {x}",
      sgConf_high: "confidence: high", sgConf_medium: "confidence: medium", sgConf_low: "confidence: low – check it", sgRun: "AI is sorting {i}/{n}…",
      aiQualityModel: "Quality model", aiQualityOptional: "optional, not downloaded", aiQualityDownload: "Download the Quality model ({size})",
      aiQualityQ: "Download the larger model {name} ({size})? It comes from huggingface.co and is verified by SHA-256. The current model stays; you switch between them in Settings.",
      aiQualityRemove: "Remove the Quality model", aiQualityRemoveQ: "Delete the downloaded Quality model from the disk? The default model and the runtime stay.",
      aiModelPick: "Model that answers", aiModelDefault: "Default – {name} (fast)", aiModelQuality: "Quality – {name}",
      aiQualityHint: "A larger model: better Slovak and more accurate script blocks. On the processor it is 2–4× slower (task from an e-mail ~22 s instead of ~5 s) and takes around 3 GB of memory (the default ~1.4 GB), so it pays off more with a graphics card. It is released from memory after idle like the default one.",
      aiCompute: "Compute", aiDevice: "Where the model runs", aiDevAuto: "Automatic (graphics card, else processor)", aiDevCpu: "Processor only",
      aiOnGpu: "graphics card", aiOnCpu: "processor", aiWillGpu: "the graphics card will be used", aiWillCpu: "processor only (setting)", aiNoGpu: "no graphics card with Vulkan found – the processor is used", aiTokS: "tok/s", aiDiag: "Graphics card diagnostics (output of llama-server --list-devices)", aiDiagAgain: "Check again", aiDiagCopy: "Copy", aiUpdate: "Update the runtime ({size})", aiUpdateHint: "The installed runtime is older (processor only). The new one can use the graphics card; the model is not downloaded again.",
      aiFallback: "The graphics card failed, the model runs on the processor: {msg} (changing the setting above tries again).",
    },
  },
};
