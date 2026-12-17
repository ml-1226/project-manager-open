// Module "ai": optional local AI assistant (small open-source model on the CPU, downloaded on a click, nothing leaves the PC).
// Other modules use it only through the services below (and only when it is on and downloaded – see ai.js).
import MANUAL from "./manual.md?raw";
import { AiSettings } from "./AiSettings.jsx";
import { aiReady, aiAsk, aiJson, aiStatus, aiEnabled } from "./ai.js";
import { explainErrorPrompt } from "./prompts.js";
import { sortOne, sortAll } from "./sort.js";
import { combine } from "../../core/suggest.js";

export default {
  id: "ai",
  pkg: "basic", title: { sk: "AI asistent (lokálny)", en: "AI assistant (local)" }, desc: { sk: "Malý open-source model priamo v PC – vysvetlí chybu skriptu, navrhne bloky", en: "A small open-source model on this PC – explains script errors, suggests blocks" },
  manual: [{ order: 92, id: "ai", title: "AI asistent", md: MANUAL }],
  order: 98,
  settings: [{ order: 96, view: AiSettings }],
  services: { aiReady, aiAsk, aiJson, aiStatus, aiEnabled, aiExplainError: async o => aiAsk({ ...explainErrorPrompt(o), maxTokens: 300 }),
    // AI-assisted sorting (constrained choice from a short list, see sort.js): other modules never see prompts, only suggestions
    sugCombine: combine, aiSortOne: spec => sortOne(aiAsk, spec), aiSortAll: (items, build, o) => sortAll(aiAsk, items, build, o) },
  i18n: {
    sk: {
      aiTitle: "AI asistent (lokálny, voliteľný)", aiDesktopOnly: "Dostupné iba v desktopovej appke.",
      aiHelp: "Malý open-source model beží priamo na tomto PC (procesor, bez grafiky, bez internetu). Stiahne sa až po tvojom kliknutí, nič sa nikam neodosiela. Model sa načíta pri prvej otázke a po pár minútach nečinnosti sa uvoľní z pamäte.",
      aiOn: "Zapnúť AI funkcie (vysvetliť chybu skriptu, skript z vety)", aiModel: "Model", aiRuntime: "Spúšťač", aiWhere: "Uložené v", aiState: "Stav", aiLoaded: "načítaný v pamäti", aiUnloaded: "nahraný na disku, v pamäti nie je",
      aiPinsEmpty: "Sťahovanie je zatiaľ vypnuté: model je pripnutý, ale spúšťač (llama.cpp) ešte nemá overený odkaz a SHA-256 v ai-pins.json. Doplní sa príkazom „node scripts/ai-pin.mjs“ a vydaním ďalšej verzie – dovtedy AI funkcie nefungujú.",
      aiDownload: "Stiahnuť model a spúšťač ({size})", aiInstallQ: "Stiahnuť model a spúšťač ({size})? Sťahuje sa z github.com a huggingface.co, súbory sa overia kontrolným súčtom SHA-256. Potom už AI beží offline.",
      aiStep_runtime: "Sťahujem spúšťač…", aiStep_unpack: "Rozbaľujem…", aiStep_model: "Sťahujem model…", aiStep_verify: "Overujem SHA-256…",
      aiTry: "Vyskúšať", aiUnload: "Uvoľniť z pamäte", aiRemove: "Odstrániť model", aiRemoveQ: "Zmazať stiahnutý model a spúšťač z disku? Môžeš ich znova stiahnuť.", aiLoading: "Načítavam model (pri prvom použití pár sekúnd)…",
      aiIdle: "Uvoľniť z pamäte po nečinnosti (min)", aiNote: "Odpovede malého modelu môžu byť nepresné – ber ich ako nápovedu a skontroluj. Z AI sa nikdy nespúšťa kód sám: bloky vidíš a kontroluješ ty.",
      aiExplain: "Vysvetli chybu (AI)", aiExplaining: "AI číta chybu…", aiExplainTitle: "AI vysvetlenie", aiExplainNote: "Odpoveď malého lokálneho modelu – môže sa mýliť.", aiErr: "AI neodpovedala: {msg}",
      aiOff: "AI je vypnutá alebo nestiahnutá – Nastavenia → AI.",
      sgSrcRules: "z pravidiel (zhoda slov / označenia normy)", sgSrcAi: "navrhla AI", sgSrcBoth: "AI aj pravidlá sa zhodujú", sgDisagree: "pravidlá tipujú: {x}",
      sgConf_high: "istota: vysoká", sgConf_medium: "istota: stredná", sgConf_low: "istota: nízka – skontroluj", sgRun: "AI triedi {i}/{n}…",
    },
    en: {
      aiTitle: "AI assistant (local, optional)", aiDesktopOnly: "Available in the desktop app only.",
      aiHelp: "A small open-source model runs right on this PC (CPU, no graphics card, no internet). It is downloaded only after you click, nothing is sent anywhere. The model is loaded at the first question and released from memory after a few idle minutes.",
      aiOn: "Turn on the AI features (explain a script error, script from a sentence)", aiModel: "Model", aiRuntime: "Runtime", aiWhere: "Stored in", aiState: "State", aiLoaded: "loaded in memory", aiUnloaded: "on disk, not in memory",
      aiPinsEmpty: "Downloading is off for now: the model is pinned, but the runtime (llama.cpp) has no verified link and SHA-256 in ai-pins.json yet. It is filled in with “node scripts/ai-pin.mjs” and the next release – until then the AI features do not work.",
      aiDownload: "Download model and runtime ({size})", aiInstallQ: "Download the model and runtime ({size})? They come from github.com and huggingface.co and are verified by SHA-256. After that the AI runs offline.",
      aiStep_runtime: "Downloading the runtime…", aiStep_unpack: "Unpacking…", aiStep_model: "Downloading the model…", aiStep_verify: "Verifying SHA-256…",
      aiTry: "Try it", aiUnload: "Release from memory", aiRemove: "Remove the model", aiRemoveQ: "Delete the downloaded model and runtime from the disk? You can download them again.", aiLoading: "Loading the model (a few seconds on first use)…",
      aiIdle: "Release from memory after idle (min)", aiNote: "A small model can be wrong – treat answers as a hint and check them. The AI never runs code by itself: you see and check the blocks.",
      aiExplain: "Explain the error (AI)", aiExplaining: "AI is reading the error…", aiExplainTitle: "AI explanation", aiExplainNote: "Answer of a small local model – it can be wrong.", aiErr: "The AI did not answer: {msg}",
      aiOff: "AI is off or not downloaded – Settings → AI.",
      sgSrcRules: "from the rules (word match / standard designation)", sgSrcAi: "suggested by the AI", sgSrcBoth: "AI and rules agree", sgDisagree: "rules guess: {x}",
      sgConf_high: "confidence: high", sgConf_medium: "confidence: medium", sgConf_low: "confidence: low – check it", sgRun: "AI is sorting {i}/{n}…",
    },
  },
};
