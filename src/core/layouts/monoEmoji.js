// Line icons (font "PM Icons", see emoji.css / scripts/icon-map.json) in every look; Workbench additionally draws all other emoji monochrome (font "PM Emoji").
// A symbol written with the colour selector U+FE0F (☑️ ✉️ ⚙️ …) is always drawn in colour by the browser, so the selector is dropped from the text of the interface
// (after icon symbols in every look, after any symbol in Workbench). Notes / editors keep their text as it is.
import iconMap from "../../../scripts/icon-map.json";
const SKIP = "[contenteditable='true'], .md, .note-ed, .note-body, textarea";
const ICON_VS = new RegExp("(" + Object.keys(iconMap.map).map(h => "\\u{" + h + "}").join("|") + ")\uFE0F", "gu");
let mo = null, all = false;
const strip = n => {
  if (n.nodeType === 3) {
    if (n.nodeValue.includes("\uFE0F") && !n.parentElement?.closest(SKIP)) {
      const v = all ? n.nodeValue.replace(/\uFE0F/g, "") : n.nodeValue.replace(ICON_VS, "$1");
      if (v !== n.nodeValue) n.nodeValue = v; // only when it changed – an assignment of the same text would re-trigger the observer forever
    }
  } else if (n.nodeType === 1) {
    const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
    for (let x = w.nextNode(); x; x = w.nextNode()) strip(x);
  }
};
/** @param {boolean} everySymbol Workbench: drop the selector after every symbol, not only after icon symbols */
export function monoEmoji(everySymbol) {
  all = everySymbol;
  if (!mo) {
    mo = new MutationObserver(list => { for (const m of list) m.type === "characterData" ? strip(m.target) : m.addedNodes.forEach(strip); });
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  strip(document.body);
}
