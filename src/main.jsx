import "./assetpath.js";
import React from "react";
import { createRoot } from "react-dom/client";
import App from "./core/App.jsx";
import StickyWindow from "./modules/sticky/StickyWindow.jsx";
import NoteWindow from "./modules/sticky/NoteWindow.jsx";
import ToolWindow from "./core/ToolWindow.jsx";
import "./styles.css";
import "./motion.css";
import "./design.css";
import "./layouts.css";
import "./emoji.css";
import "./bench.css";
import "./bench-premium.css";
import "./studio.css";
import "./density.css";
import "./clarity.css";

async function boot() {
  if (window.__TAURI_INTERNALS__) await import("./tauri-bridge.js");
  // the browser-preview mock (sample data) is only built with VITE_MOCK=1 – a normal build contains no sample data at all
  else if (!window.pm && import.meta.env.VITE_MOCK) await import("./mock.js");
  // what the UI remembers lives in the data folder, not in the web view's storage
  try { await (await import("./core/uistate.js")).installUiState(); } catch (e) { console.warn("ui-state", e); }
  // dragging inside the app: the desktop webview needs it replayed from pointer events (core/htmlDnd.js)
  let testDnd = false;
  try { testDnd = localStorage.getItem("pm-test-dnd") === "1"; } catch { /* ignore */ }
  if (window.__TAURI_INTERNALS__ || testDnd) (await import("./core/htmlDnd.js")).installHtmlDnd();
  // modules from the modules folders (and the bundled SDK modules) join the registry before the first render
  try { await (await import("./core/extmods.js")).loadExternal(); } catch (e) { console.error("modules", e); }
  // the separate always-on-top sticky-notes window loads the same page with #sticky
  const h = location.hash;
  if (h.startsWith("#note=")) document.documentElement.classList.add("note-window");
  // "#project=<id>": a project in its own window (Project → ⧉)
  const proj = h.startsWith("#project=") ? decodeURIComponent(h.slice(9)) : "";
  // "#tool=<name>": a module's tool in its own small window (registry `windows`)
  createRoot(document.getElementById("root")).render(h === "#sticky" ? <StickyWindow /> : h.startsWith("#note=") ? <NoteWindow id={h.slice(6)} /> : h.startsWith("#tool=") ? <ToolWindow name={h.slice(6)} />
    : <App initialRoute={proj ? { view: "project", projectId: proj } : undefined} />);
}
boot();

// fallback for WebViews without CSS field-sizing: grow text fields with their content
if (!CSS.supports?.("field-sizing", "content")) {
  document.addEventListener("input", e => {
    const el = e.target;
    if (el.tagName !== "TEXTAREA" || !el.closest(".in-detail, .modal")) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight + 2, innerHeight * 0.6) + "px";
  });
}
