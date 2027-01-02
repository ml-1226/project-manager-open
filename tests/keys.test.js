import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { parseCombo, matches, fmtCombo, coreKeyOf, conflicts, overview, filterOverview, CORE_KEYS, RESERVED, isTyping } from "../src/core/keys.js";

const ev = (key, o = {}) => ({ key, ctrlKey: false, shiftKey: false, altKey: false, metaKey: false, target: {}, ...o });

test("parseCombo / fmtCombo", () => {
  assert.deepEqual(parseCombo("Ctrl+Shift+K"), { key: "k", ctrl: true, shift: true, alt: false });
  assert.equal(fmtCombo("ctrl+shift+k"), "Ctrl+Shift+K");
  assert.equal(fmtCombo({ key: "d", ctrl: true, shift: true }), "Ctrl+Shift+D");
  assert.equal(fmtCombo("alt+left"), "Alt+←");
  assert.equal(fmtCombo("Ctrl+,"), "Ctrl+,");
  assert.equal(parseCombo("Cmd+K").ctrl, true);
});

test("matches: letters need the exact modifiers", () => {
  assert.ok(matches(ev("k", { ctrlKey: true }), "Ctrl+K"));
  assert.ok(matches(ev("K", { ctrlKey: true }), "Ctrl+K"));
  assert.ok(matches(ev("k", { metaKey: true }), "Ctrl+K"));
  assert.ok(!matches(ev("k", { ctrlKey: true, shiftKey: true }), "Ctrl+K"));
  assert.ok(matches(ev("D", { ctrlKey: true, shiftKey: true }), "Ctrl+Shift+D"));
  assert.ok(!matches(ev("d", { ctrlKey: true }), "Ctrl+Shift+D"));
  assert.ok(!matches(ev("k", { ctrlKey: true, altKey: true }), "Ctrl+K"));
  assert.ok(matches(ev("t", { ctrlKey: true, shiftKey: true }), { key: "t", ctrl: true, shift: true }));
});

test("matches: characters that need Shift (?) ignore Shift, but not Ctrl", () => {
  assert.ok(matches(ev("?", { shiftKey: true }), "?"));
  assert.ok(matches(ev("?"), "?"));
  assert.ok(!matches(ev("?", { ctrlKey: true }), "?"));
  assert.ok(matches(ev("/", { ctrlKey: true }), "Ctrl+/"));
  assert.ok(matches(ev(",", { ctrlKey: true }), "Ctrl+,"));
  assert.ok(matches(ev("F1"), "F1"));
  assert.ok(matches(ev("ArrowLeft", { altKey: true }), "Alt+←"));
});

test("coreKeyOf", () => {
  assert.equal(coreKeyOf(ev("k", { ctrlKey: true })), "palette");
  assert.equal(coreKeyOf(ev("3", { ctrlKey: true })), "menu");
  assert.equal(coreKeyOf(ev("3", { ctrlKey: true, shiftKey: true })), "");
  assert.equal(coreKeyOf(ev("b", { ctrlKey: true })), "rail");
  assert.equal(coreKeyOf(ev("F1")), "help");
  assert.equal(coreKeyOf(ev("?", { shiftKey: true })), "help");
  assert.equal(coreKeyOf(ev("/", { ctrlKey: true })), "help");
  assert.equal(coreKeyOf(ev("f", { ctrlKey: true })), "find");
  assert.equal(coreKeyOf(ev(",", { ctrlKey: true })), "settings");
  assert.equal(coreKeyOf(ev("d", { ctrlKey: true, shiftKey: true })), "density");
  assert.equal(coreKeyOf(ev("a")), "");
});

test("isTyping", () => {
  assert.ok(isTyping({ target: { tagName: "INPUT" } }));
  assert.ok(isTyping({ target: { tagName: "DIV", isContentEditable: true } }));
  assert.ok(!isTyping({ target: { tagName: "DIV" } }));
  assert.ok(!isTyping({}));
});

test("conflicts finds the same combo written differently", () => {
  const c = conflicts([{ name: "a", combo: "ctrl+shift+k" }, { name: "b", combo: { key: "K", ctrl: true, shift: true } }, { name: "c", combo: "Ctrl+K" }]);
  assert.equal(c.length, 1);
  assert.deepEqual(c[0].owners, ["a", "b"]);
});

// every shortcut a module registers: unique, not a core key, not a reserved one (copy / paste / undo …)
function manifestKeys() {
  const files = [];
  for (const d of fs.readdirSync("src/modules")) { const f = path.join("src/modules", d, "index.js"); if (fs.existsSync(f)) files.push(f); }
  for (const d of fs.readdirSync("plugins")) { const f = path.join("plugins", d, "module.js"); if (fs.existsSync(f)) files.push(f); }
  const out = [];
  for (const f of files) {
    const src = fs.readFileSync(f, "utf8");
    for (const m of src.matchAll(/^\s*keys: \[(\{ key: "[^\]]*)\],?$/gm)) {
      for (const k of m[1].matchAll(/\{ key: "(.)"((?:, (?:ctrl|shift|alt): true)*)/g)) {
        out.push({ name: f, combo: { key: k[1], ctrl: /ctrl: true/.test(k[2]), shift: /shift: true/.test(k[2]), alt: /alt: true/.test(k[2]) } });
      }
    }
  }
  return out;
}

test("module shortcuts do not collide with each other or with core keys", () => {
  const mk = manifestKeys();
  assert.ok(mk.length >= 8, "found the manifests' keys: " + mk.length);
  const core = CORE_KEYS.flatMap(c => c.combos.map(x => ({ name: "core:" + c.id, combo: x })));
  const dup = conflicts([...core, ...mk]);
  assert.deepEqual(dup, []);
  const reserved = new Set(RESERVED.map(fmtCombo));
  for (const k of mk) assert.ok(!reserved.has(fmtCombo(k.combo)), k.name + " uses a reserved shortcut " + fmtCombo(k.combo));
  // tools live on Ctrl+Shift (+ Ctrl+N for the new task): one convention
  for (const k of mk) assert.ok(k.combo.ctrl && (k.combo.shift || k.combo.key === "n"), k.name + " " + fmtCombo(k.combo));
});

test("overview: groups, filter", () => {
  const tr = k => k;
  const reg = { keys: [{ key: "t", ctrl: true, shift: true, label: "timer" }, { key: "x", ctrl: true, shift: true }], hotkeys: [{ keys: "Alt+← / Alt+→", label: "month", group: "cal" }, { keys: "F2", label: "rename" }] };
  const g = overview(reg, { shortcut: "Ctrl+Alt+Q", stickyShortcut: "", extraShortcuts: { inbox: "Ctrl+Alt+I" } }, tr);
  const names = g.map(x => x[0]);
  assert.ok(names.includes("kbApp") && names.includes("kbTools") && names.includes("cal") && names.includes("kbPages") && names.includes("kbGlobal"));
  const tools = g.find(x => x[0] === "kbTools")[1];
  assert.deepEqual(tools, [["Ctrl+Shift+T", "timer"]]); // a key without a label is not listed
  assert.deepEqual(g.find(x => x[0] === "kbGlobal")[1].map(r => r[0]), ["Ctrl+Alt+Q", "—", "Ctrl+Alt+I"]);
  assert.deepEqual(filterOverview(g, "f2").map(x => x[0]), ["kbPages"]);
  assert.equal(filterOverview(g, "").length, g.length);
  assert.deepEqual(filterOverview(g, "zzzz"), []);
});

test("every i18n label of the overview exists in sk and en", () => {
  const src = fs.readFileSync("src/core/i18n.js", "utf8");
  const [sk, en] = src.split(/\n\s*en: \{|\n\s*en:\{/).length > 1 ? src.split(/\n\s*en: \{|\n\s*en:\{/) : [src, src];
  const labels = new Set();
  for (const c of CORE_KEYS) labels.add(c.label);
  const files = [...fs.readdirSync("src/modules").map(d => path.join("src/modules", d, "index.js")), ...fs.readdirSync("plugins").map(d => path.join("plugins", d, "module.js"))].filter(f => fs.existsSync(f));
  for (const f of files) for (const m of fs.readFileSync(f, "utf8").matchAll(/label: "(kb\w+)"(?:, group: "(kbg\w+)")?/g)) { labels.add(m[1]); if (m[2]) labels.add(m[2]); }
  for (const k of ["kbTools", "kbFilter", "kbNone", "kbTip", "kbConfirm", "kbEsc", "kbApp", "kbPages", "kbGlobal", "kbgSearch", "kbPalNav", "kbPalOpen", "kbPalSmart", "kbEnter", "kbPaste"]) labels.add(k);
  for (const k of labels) {
    assert.ok(new RegExp("\\b" + k + ":").test(sk), "sk " + k);
    assert.ok(new RegExp("\\b" + k + ":").test(en), "en " + k);
  }
});
