// Script library helpers shared by the Scripts page and the module manifest (tool source for the menu).
import { parseScript } from "./spec.js";

const SRC_ORDER = { library: 0, builtin: 1, package: 2, folder: 3 };

// merge sources: own library file named like a built-in = edited built-in (override)
export function mergeLib(list) {
  const builtins = new Map(list.filter(s => s.source === "builtin").map(s => [s.file.toLowerCase(), s]));
  const out = [];
  for (const s of list) {
    if (s.source === "builtin" && list.some(x => x.source === "library" && x.file.toLowerCase() === s.file.toLowerCase())) continue;
    const base = s.source === "library" ? builtins.get(s.file.toLowerCase()) : null;
    out.push({ ...s, id: (base ? "builtin" : s.source) + ":" + (s.source === "folder" ? s.path : s.file), override: !!base, original: base?.content, parsed: parseScript(s.content, s.file) });
  }
  return out.sort((a, b) => (SRC_ORDER[a.override ? "builtin" : a.source] - SRC_ORDER[b.override ? "builtin" : b.source]) || a.parsed.meta.name.localeCompare(b.parsed.meta.name));
}

/** menu entry for a script added as a tool (settings.navTools) */
export const scriptTool = s => ({ id: "script:" + s.id, name: s.parsed.meta.name, icon: s.parsed.meta.icon, route: { view: "scripts", script: s.id, tool: true } });

const pref = (k, d) => { try { const v = localStorage.getItem("pm-pref-" + k); return v == null ? d : JSON.parse(v); } catch { return d; } };

/** all visible scripts as tool candidates (for the "Tools in the menu" dialog) */
export async function scriptTools() {
  const r = await window.pm.call("script_lib_list", { folders: pref("scripts-folders", []) });
  const hidden = pref("scripts-hidden", []);
  return mergeLib(r?.scripts || []).filter(s => !hidden.includes(s.id)).map(s => ({ ...scriptTool(s), desc: s.parsed.meta.desc || s.file }));
}
