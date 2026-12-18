// The desktop app keeps NOTHING in the web view's own storage (WebView2 profile): everything the UI remembers
// (view modes, sort orders, layout of boxes, calculator state, last folders …) goes into <data folder>/ui-state.json,
// so a deleted / moved data folder gives a clean start and nothing is left in the user profile.
// localStorage is replaced by a small in-memory store that is loaded at start and written back (debounced).
// Not used in the browser preview (mock data) – there the browser's own storage is fine.
export async function installUiState() {
  if (!window.__TAURI_INTERNALS__ || !window.pm?.call) return;
  const real = (() => { try { return window.localStorage; } catch { return null; } })();
  let mem = {};
  try { mem = (await window.pm.call("ui_state_get")) || {}; } catch (e) { console.warn("ui-state", e); }
  // one-time move of what older versions left in the web view's storage
  try {
    if (real && real.length) {
      let moved = false;
      for (let i = 0; i < real.length; i++) {
        const k = real.key(i);
        if (k && k.startsWith("pm-") && !(k in mem)) { mem[k] = real.getItem(k); moved = true; }
      }
      if (moved) await window.pm.call("ui_state_set", { patch: mem });
      real.clear();
    }
  } catch { /* ignore */ }

  let pending = {};
  let timer = 0;
  const flush = () => {
    clearTimeout(timer); timer = 0;
    const patch = pending; pending = {};
    if (Object.keys(patch).length) window.pm.call("ui_state_set", { patch }).catch(e => console.warn("ui-state", e));
  };
  const put = (k, v) => { pending[k] = v; if (!timer) timer = setTimeout(flush, 400); };
  const keys = () => Object.keys(mem);
  const store = {
    getItem: k => (Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null),
    setItem: (k, v) => { k = String(k); v = String(v); if (mem[k] !== v) { mem[k] = v; put(k, v); } },
    removeItem: k => { k = String(k); if (k in mem) { delete mem[k]; put(k, null); } },
    clear: () => { for (const k of keys()) put(k, null); mem = {}; },
    key: i => keys()[i] ?? null,
    get length() { return keys().length; },
  };
  try { Object.defineProperty(window, "localStorage", { value: store, configurable: true }); } catch (e) { console.warn("ui-state: localStorage stays native", e); return; }
  addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && flush());
}
