"use strict";
// Project Manager – diagnostics: keeps the last warnings/errors of the add-on (loaded first).
// Vibecoded by Martin Lukacin

const DIAG_MAX = 300;
const diagBuf = [];
let diagSaveT = null;

function diagText(a) {
  if (a instanceof Error) return `${a.name}: ${a.message}${a.stack ? "\n" + a.stack.split("\n").slice(0, 4).join("\n") : ""}`;
  if (a && typeof a === "object") {
    try {
      return JSON.stringify(a).slice(0, 600);
    } catch (e) {
      return String(a);
    }
  }
  return String(a);
}

function diagPush(level, args) {
  diagBuf.push({ t: Date.now(), level, text: args.map(diagText).join(" ").slice(0, 2000) });
  if (diagBuf.length > DIAG_MAX) diagBuf.splice(0, diagBuf.length - DIAG_MAX);
  clearTimeout(diagSaveT);
  diagSaveT = setTimeout(() => {
    try {
      messenger.storage.local.set({ diagLog: diagBuf.slice(-DIAG_MAX) });
    } catch (e) {
      /* ignore */
    }
  }, 4000);
}

(() => {
  const w = console.warn.bind(console);
  const e = console.error.bind(console);
  console.warn = (...a) => {
    diagPush("warn", a);
    w(...a);
  };
  console.error = (...a) => {
    diagPush("error", a);
    e(...a);
  };
  self.addEventListener("error", ev => diagPush("error", [ev.message, `${ev.filename || ""}:${ev.lineno || ""}`]));
  self.addEventListener("unhandledrejection", ev => diagPush("error", ["Unhandled promise rejection:", ev.reason]));
  // keep the log of the previous session
  messenger.storage.local.get({ diagLog: [] }).then(({ diagLog }) => {
    if (Array.isArray(diagLog) && diagLog.length) diagBuf.unshift(...diagLog.filter(x => !diagBuf.includes(x)).slice(-DIAG_MAX));
    diagBuf.push({ t: Date.now(), level: "info", text: `Add-on started (v${messenger.runtime.getManifest().version})` });
  }).catch(() => {});
})();
