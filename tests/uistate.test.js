import { test } from "node:test";
import assert from "node:assert/strict";
import { installUiState } from "../src/core/uistate.js";

// localStorage of the web view is replaced by a store that lives in the data folder (ui_state_get / ui_state_set)
test("ui-state: localStorage is backed by the data folder, old web-view storage is moved once and cleared", async () => {
  const calls = [];
  const disk = { "pm-pref-a": '"x"' };
  const native = new Map([["pm-old", "1"], ["foreign", "2"]]);
  const real = { get length() { return native.size; }, key: i => [...native.keys()][i] ?? null, getItem: k => native.get(k) ?? null, clear: () => native.clear() };
  globalThis.window = globalThis;
  Object.defineProperty(globalThis, "localStorage", { value: real, configurable: true, writable: true });
  globalThis.__TAURI_INTERNALS__ = {};
  globalThis.document = { addEventListener() {}, visibilityState: "visible" };
  globalThis.addEventListener = () => {};
  globalThis.pm = { call: async (c, a) => { calls.push([c, a]); if (c === "ui_state_get") return { ...disk }; return null; } };
  await installUiState();
  const ls = globalThis.localStorage;
  assert.equal(ls.getItem("pm-pref-a"), '"x"');
  assert.equal(ls.getItem("pm-old"), "1", "old key moved");
  assert.equal(ls.getItem("foreign"), null, "only pm-* keys are moved");
  assert.equal(native.size, 0, "web-view storage emptied");
  ls.setItem("pm-new", "v");
  ls.removeItem("pm-pref-a");
  assert.equal(ls.getItem("pm-new"), "v");
  assert.equal(ls.getItem("pm-pref-a"), null);
  assert.equal(ls.length, 2);
  await new Promise(r => setTimeout(r, 500));
  const last = calls.filter(c => c[0] === "ui_state_set").pop();
  assert.deepEqual(last[1].patch, { "pm-new": "v", "pm-pref-a": null });
});
