// Project Manager Desktop – platform layer on top of the Rust (Tauri) backend.
// Generic: collections, per-record files, JSON documents + a few system calls. Modules never need changes here –
// a module-specific Rust command is reached with pm.call("command_name", {args}). Vibecoded by Martin Lukacin
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

// The data commands run on worker threads of the backend (not on the window's main thread, which they used to block),
// so two calls could overtake each other. The UI always relied on the order of its calls (save, then read), so the
// calls that read or write the data folder go through one queue: still one after the other, but off the UI thread.
// data_stale / ui_state_* are independent of it and go straight through.
let queue = Promise.resolve();
const ordered = (cmd, args) => {
  const run = () => invoke(cmd, args);
  const p = queue.then(run, run);
  queue = p.catch(() => {});
  return p;
};
const ORDERED = new Set(["get_data", "col_list", "col_save", "col_upsert", "col_remove", "col_replace", "col_where", "file_read", "file_write", "file_remove", "file_search", "doc_read", "doc_write", "blob_import", "blob_write", "blob_read", "blob_remove", "save_settings"]);
const send = (cmd, args) => (ORDERED.has(cmd) ? ordered(cmd, args || {}) : invoke(cmd, args || {}));

window.pm = {
  native: true,
  label: window.__TAURI_INTERNALS__?.metadata?.currentWindow?.label || "main",
  call: (cmd, args) => send(cmd, args),
  // data
  getData: (collections, docs) => send("get_data", { collections, docs }),
  dataStale: (collections, docs) => invoke("data_stale", { collections, docs }),
  colSave: (col, item) => send("col_save", { col, item }),
  colUpsert: (col, items) => send("col_upsert", { col, items }),
  colRemove: (col, ids) => send("col_remove", { col, ids: [].concat(ids) }),
  colReplace: (col, items) => send("col_replace", { col, items }),
  colWhere: (col, field, value, set) => send("col_where", { col, field, value, set: set ?? null }),
  fileRead: (col, id, ext) => send("file_read", { col, id, ext }),
  fileWrite: (col, id, ext, text) => send("file_write", { col, id, ext, text: text ?? "" }),
  fileRemove: (col, id, ext) => send("file_remove", { col, id, ext }),
  fileSearch: (col, ext, q) => send("file_search", { col, ext, q }),
  docRead: name => send("doc_read", { name }),
  docWrite: (name, value) => send("doc_write", { name, value }),
  saveSettings: s => send("save_settings", { s }),
  // system
  bridgeStatus: () => invoke("bridge_status"),
  bridgeCommand: cmd => invoke("bridge_command", { cmd }),
  newToken: () => invoke("new_pairing_token"),
  setPort: port => invoke("set_port", { port: Number(port) || 0 }),
  openPath: p => invoke("open_path", { p: p || "" }),
  openUrl: url => invoke("open_url", { url }),
  pickFolder: def => invoke("pick_folder", { def: def || null }),
  pickFile: def => invoke("pick_file", { def: def || null }),
  moveDataDir: (dir, copy) => invoke("move_data_dir", { dir: dir || "", copy: !!copy }),
  dataDirStats: () => invoke("data_dir_stats"),
  backup: () => invoke("backup"),
  notify: (title, body) => invoke("notify", { title, body }),
  appOptions: () => invoke("app_options"),
  setAppOptions: o => invoke("set_app_options", { o }),
  setZoom: z => invoke("set_zoom", { z }),
  uiReady: () => invoke("ui_ready"),
  on: (ch, fn) => {
    let off = null;
    let dead = false;
    // files dragged from Windows belong to the window they were dropped on (a plain listener gets every window's)
    const opts = ch.startsWith("tauri://drag") ? { target: { kind: "WebviewWindow", label: window.pm.label } } : undefined;
    listen(ch, e => fn(e.payload), opts).then(u => (dead ? u() : (off = u)));
    return () => {
      dead = true;
      off && off();
    };
  },
};

// links never navigate the app window – they open in the default browser
document.addEventListener("click", e => {
  const a = e.target.closest && e.target.closest("a[href]");
  if (!a) return;
  const href = a.getAttribute("href");
  if (/^(https?:|mailto:|msteams:)/i.test(href)) {
    e.preventDefault();
    window.pm.openUrl(href);
  }
}, true);
window.open = url => {
  if (url && /^(https?:|mailto:|msteams:)/i.test(String(url))) window.pm.openUrl(String(url));
  return null;
};
