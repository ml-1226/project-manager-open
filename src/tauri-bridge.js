// Project Manager Desktop – platform layer on top of the Rust (Tauri) backend.
// Generic: collections, per-record files, JSON documents + a few system calls. Modules never need changes here –
// a module-specific Rust command is reached with pm.call("command_name", {args}). Vibecoded by Martin Lukacin
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

window.pm = {
  native: true,
  label: window.__TAURI_INTERNALS__?.metadata?.currentWindow?.label || "main",
  call: (cmd, args) => invoke(cmd, args || {}),
  // data
  getData: (collections, docs) => invoke("get_data", { collections, docs }),
  dataStale: (collections, docs) => invoke("data_stale", { collections, docs }),
  colSave: (col, item) => invoke("col_save", { col, item }),
  colUpsert: (col, items) => invoke("col_upsert", { col, items }),
  colRemove: (col, ids) => invoke("col_remove", { col, ids: [].concat(ids) }),
  colReplace: (col, items) => invoke("col_replace", { col, items }),
  colWhere: (col, field, value, set) => invoke("col_where", { col, field, value, set: set ?? null }),
  fileRead: (col, id, ext) => invoke("file_read", { col, id, ext }),
  fileWrite: (col, id, ext, text) => invoke("file_write", { col, id, ext, text: text ?? "" }),
  fileRemove: (col, id, ext) => invoke("file_remove", { col, id, ext }),
  fileSearch: (col, ext, q) => invoke("file_search", { col, ext, q }),
  docRead: name => invoke("doc_read", { name }),
  docWrite: (name, value) => invoke("doc_write", { name, value }),
  saveSettings: s => invoke("save_settings", { s }),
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
