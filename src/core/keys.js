// One place for keyboard shortcuts: the core keys (table CORE_KEYS), matching, formatting, conflict check and the
// overview ("?"). Pure (no React) – tests/keys.test.js. Layer closing with Esc: core/useEsc.js.
//
// Conventions (keep them when adding a shortcut):
//   Ctrl+<letter>          app-wide basics (K search, B menu, N new, F find, , settings, 1…9 menu)
//   Ctrl+Shift+<letter>    a tool / module (timer, calculator, inbox, focus, dictation, AI panel …) – manifest `keys`
//   Alt+←/→                previous / next period or history (month, week, folder history)
//   Alt+↑/↓                previous / next item (task in the docked panel, parent folder)
//   Esc                    closes the top layer only (dialog, panel, menu)   Ctrl+Enter = confirm a dialog
//   ? / F1 / Ctrl+/        this overview
//   Page-only keys are registered by the module with the manifest key `hotkeys` (documentation only).

/** the keys of the app shell: id → combos (first is shown), label = i18n key */
export const CORE_KEYS = [
  { id: "palette", combos: ["Ctrl+K"], label: "kbSearch" },
  { id: "menu", combos: ["Ctrl+1"], label: "kbMenu", shown: "Ctrl+1 … 9" },
  { id: "rail", combos: ["Ctrl+B"], label: "kbRail" },
  { id: "settings", combos: ["Ctrl+,"], label: "kbSettings" },
  { id: "find", combos: ["Ctrl+F"], label: "kbFind" },
  { id: "density", combos: ["Ctrl+Shift+D"], label: "kbDens" },
  { id: "help", combos: ["?", "F1", "Ctrl+/"], label: "kbHelp" },
];
/** keys that are handled elsewhere in the shell / dialogs but must not be taken by a module */
export const RESERVED = ["Ctrl+Z", "Ctrl+Y", "Ctrl+A", "Ctrl+C", "Ctrl+V", "Ctrl+X", "Ctrl+S", "Ctrl+P", "Ctrl+W", "Ctrl+R", "Ctrl+Q", "Ctrl+1", "Ctrl+2", "Ctrl+3", "Ctrl+4", "Ctrl+5", "Ctrl+6", "Ctrl+7", "Ctrl+8", "Ctrl+9"];

const NAMES = { "←": "ArrowLeft", "→": "ArrowRight", "↑": "ArrowUp", "↓": "ArrowDown", esc: "Escape", return: "Enter", left: "ArrowLeft", right: "ArrowRight", up: "ArrowUp", down: "ArrowDown", del: "Delete", space: " " };
const SHOWN = { ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓", Escape: "Esc", " ": "Space" };

/** "Ctrl+Shift+K" → { key: "k", ctrl: true, shift: true, alt: false } (key lower case; Cmd counts as Ctrl) */
export function parseCombo(s) {
  const parts = String(s).split("+").map(x => x.trim()).filter(Boolean);
  if (String(s).endsWith("+")) parts.push("+");
  const spec = { key: "", ctrl: false, shift: false, alt: false };
  for (const p of parts) {
    const l = p.toLowerCase();
    if (l === "ctrl" || l === "cmd" || l === "control" || l === "commandorcontrol") spec.ctrl = true;
    else if (l === "shift") spec.shift = true;
    else if (l === "alt") spec.alt = true;
    else spec.key = NAMES[p] || NAMES[l] || (p.length === 1 ? l : p);
  }
  return spec;
}

/** the same shape from a key event */
export function specOf(e) {
  const k = e.key === " " ? " " : e.key.length === 1 ? e.key.toLowerCase() : e.key;
  return { key: k, ctrl: !!(e.ctrlKey || e.metaKey), shift: !!e.shiftKey, alt: !!e.altKey };
}

/** does the event fire the combo (string like "Ctrl+Shift+K", or a manifest spec { key, ctrl, shift, alt })?
 *  "?" and other characters that need Shift are matched without looking at Shift. */
export function matches(e, combo) {
  const want = typeof combo === "string" ? parseCombo(combo) : { key: String(combo.key || "").toLowerCase(), ctrl: !!combo.ctrl, shift: !!combo.shift, alt: !!combo.alt };
  const got = specOf(e);
  if (got.key !== want.key || got.ctrl !== want.ctrl || got.alt !== want.alt) return false;
  return want.key.length === 1 && !/[a-z0-9]/.test(want.key) ? true : got.shift === want.shift;
}

/** id of the core key the event fires, or "" */
export function coreKeyOf(e) {
  if (/^[1-9]$/.test(e.key) && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) return "menu";
  for (const c of CORE_KEYS) if (c.combos.some(x => matches(e, x))) return c.id;
  return "";
}

export const isTyping = e => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || "") || !!e.target?.isContentEditable || !!e.target?.closest?.(".cm-editor");

const SORT = ["Ctrl", "Alt", "Shift"];
/** canonical text of a combo: "ctrl+shift+k" → "Ctrl+Shift+K" */
export function fmtCombo(c) {
  const s = typeof c === "string" ? parseCombo(c) : { key: String(c.key || ""), ctrl: !!c.ctrl, shift: !!c.shift, alt: !!c.alt };
  const k = SHOWN[s.key] || (s.key.length === 1 ? s.key.toUpperCase() : s.key);
  return [s.ctrl && SORT[0], s.alt && SORT[1], s.shift && SORT[2], k].filter(Boolean).join("+");
}

/** every combo used twice: [{ combo, owners: [name, …] }] – `list` = [{ name, combo }] */
export function conflicts(list) {
  const by = new Map();
  for (const { name, combo } of list) {
    const c = fmtCombo(combo);
    by.set(c, [...(by.get(c) || []), name]);
  }
  return [...by].filter(([, o]) => o.length > 1).map(([combo, owners]) => ({ combo, owners }));
}

/** the overview: groups of [combo text, label] – `reg` = { keys, hotkeys } from the registry, `g` = app options (global OS shortcuts), `tr` = t */
export function overview(reg, g, tr) {
  const core = CORE_KEYS.map(c => [c.shown || c.combos.map(fmtCombo).join(" / "), tr(c.label)]);
  const tools = (reg.keys || []).filter(k => k.label).map(k => [fmtCombo(k), tr(k.label)]);
  const fixed = [[fmtCombo("Esc"), tr("kbEsc")], [fmtCombo("Ctrl+Enter"), tr("kbConfirm")]];
  const groups = [[tr("kbApp"), [...core, ...fixed]]];
  if (tools.length) groups.push([tr("kbTools"), tools]);
  groups.push([tr("kbgSearch"), [["↑ / ↓", tr("kbPalNav")], ["Enter", tr("kbPalOpen")], ["Tab", tr("kbPalSmart")]]]);
  const pages = new Map([[tr("kbPages"), [["Enter", tr("kbEnter")], ["Ctrl+V", tr("kbPaste")]]]]);
  for (const h of reg.hotkeys || []) {
    const gk = h.group ? tr(h.group) : tr("kbPages");
    pages.set(gk, [...(pages.get(gk) || []), [h.keys, tr(h.label)]]);
  }
  for (const [name, rows] of pages) groups.push([name, rows]);
  if (g) {
    const rows = [[g.shortcut || "—", tr("kbGQuick")], [g.stickyShortcut || "—", tr("kbGSticky")]];
    for (const [name, v] of Object.entries(g.extraShortcuts || {})) if (v) rows.push([v, GLOBAL_NAMES[name] ? tr(GLOBAL_NAMES[name]) : name]);
    groups.push([tr("kbGlobal"), rows]);
  }
  return groups;
}
const GLOBAL_NAMES = { inbox: "ibTitle", "tool-calc": "clcTitle" };

/** filter the overview by a typed text (combo or label) – empty groups vanish */
export function filterOverview(groups, q) {
  const s = String(q || "").trim().toLowerCase();
  if (!s) return groups;
  return groups.map(([h, rows]) => [h, rows.filter(([k, l]) => k.toLowerCase().includes(s) || l.toLowerCase().includes(s) || h.toLowerCase().includes(s))]).filter(([, rows]) => rows.length);
}
