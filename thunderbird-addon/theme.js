"use strict";
// Project Manager – shared look for add-on pages: light/dark theme + accent colour
// (follows Thunderbird's accent by default). Vibecoded by Martin Lukacin
(() => {
  const api = globalThis.messenger || globalThis.browser;
  const root = document.documentElement;
  const apply = s => {
    root.dataset.theme = s.theme || "auto";
    const acc = s.accentColor;
    if (acc) {
      root.style.setProperty("--accent", acc);
      root.style.setProperty("--pc-accent-2", `color-mix(in oklab, ${acc} 70%, white)`);
    } else {
      root.style.removeProperty("--accent");
      root.style.removeProperty("--pc-accent-2");
    }
  };
  const keys = { theme: "auto", accentColor: "#6366f1" };
  api?.storage?.local.get(keys).then(apply).catch(() => {});
  api?.storage?.onChanged.addListener((changes, area) => {
    if (area === "local" && Object.keys(keys).some(k => k in changes)) api.storage.local.get(keys).then(apply);
  });
})();
