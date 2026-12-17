"use strict";

async function go(fmt) {
  const [tab] = await messenger.tabs.query({ active: true, currentWindow: true });
  let ids = [];
  try {
    const list = await messenger.messageDisplay.getDisplayedMessages(tab.id);
    ids = (list?.messages || list || []).map(m => m.id);
  } catch (e) {
    const m = await messenger.messageDisplay.getDisplayedMessage(tab.id);
    if (m) ids = [m.id];
  }
  if (ids.length) await messenger.runtime.sendMessage({ cmd: "openExport", ids, fmt });
  window.close();
}

(async () => {
  const { theme = "auto" } = await messenger.storage.local.get({ theme: "auto" });
  document.documentElement.dataset.theme = theme;
  if ((await getLang()) !== "en") {
    document.getElementById("pdf").textContent = "📄 Exportovať do PDF";
    document.getElementById("png").textContent = "🖼 Exportovať do PNG";
  }
  document.getElementById("pdf").onclick = () => go("pdf");
  document.getElementById("png").onclick = () => go("png");
})();
