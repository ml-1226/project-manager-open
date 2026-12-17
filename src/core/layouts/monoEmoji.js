// Workbench: emoji drawn as one monochrome icon set (font "PM Emoji", see emoji.css). A symbol written with the colour selector U+FE0F (☑️ ✉️ ⚙️ …) is always
// drawn in colour by the browser, so while the layout is on the selector is dropped from the text of the interface. Notes / editors keep their text as it is.
const SKIP = "[contenteditable='true'], .md, .note-ed, .note-body, textarea";
let mo = null;
const strip = n => {
  if (n.nodeType === 3) {
    if (n.nodeValue.includes("\uFE0F") && !n.parentElement?.closest(SKIP)) n.nodeValue = n.nodeValue.replace(/\uFE0F/g, "");
  } else if (n.nodeType === 1) {
    const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
    for (let x = w.nextNode(); x; x = w.nextNode()) strip(x);
  }
};
export function monoEmoji(on) {
  if (on && !mo) {
    strip(document.body);
    mo = new MutationObserver(list => { for (const m of list) m.type === "characterData" ? strip(m.target) : m.addedNodes.forEach(strip); });
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
  } else if (!on && mo) { mo.disconnect(); mo = null; }
}
