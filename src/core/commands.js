// Ctrl+K commands: type what you want to do ("new task", "company colours", "backup" …) and run it.
// Core commands here, modules add their own with `commands: ctx => [{ id, icon, label, keys, run }]`.
import { t } from "./i18n.js";
import { registry } from "./registry.js";

/** open Settings in a category (the category is a shared pref of the settings page) */
export function openSettings(actions, cat) {
  try { localStorage.setItem("pm-pref-settings-cat", JSON.stringify(cat)); } catch { /* ignore */ }
  dispatchEvent(new CustomEvent("pm-pref", { detail: { key: "settings-cat", x: cat } }));
  actions.go({ view: "settings" });
}

export function allCommands(actions, ui) {
  const has = n => registry.nav.some(x => x.id === n);
  const core = [
    actions.quickAdd && { id: "c-task", icon: "☑️", label: t("cmdNewTask"), keys: "task úloha new nová", run: () => actions.quickAdd() },
    { id: "c-proj", icon: "📁", label: t("cmdNewProject"), keys: "project projekt new nový", run: () => ui.newProject() },
    { id: "c-set", icon: "⚙", label: t("settings"), keys: "settings nastavenia options", run: () => actions.go({ view: "settings" }) },
    { id: "c-brand", icon: "🎨", label: t("cmdBrand"), keys: "colours colors farby firemné company brand excel export", run: () => openSettings(actions, "exports") },
    { id: "c-look", icon: "🌓", label: t("cmdLook"), keys: "theme dark light vzhľad tmavý svetlý accent", run: () => openSettings(actions, "look") },
    actions.cycleDensity && { id: "c-dens", icon: "↕", label: t("cmdDensity"), keys: "density hustota compact kompaktný airy vzdušný priestor spacing rows riadky", run: () => actions.cycleDensity().then(d => actions.toast(t("dens_" + d))) },
    { id: "c-mods", icon: "🧩", label: t("cmdModules"), keys: "modules moduly enable disable", run: () => openSettings(actions, "modules") },
    { id: "c-data", icon: "🛟", label: t("cmdBackup"), keys: "backup záloha trash kôš restore obnoviť data dáta", run: () => openSettings(actions, "data") },
    { id: "c-tools", icon: "🧰", label: t("toolPkAdd"), keys: "tools nástroje add pridať", run: () => actions.openTools() },
    { id: "c-keys", icon: "⌨", label: t("kbTitle"), keys: "shortcuts skratky keyboard klávesy help", run: () => ui.shortcuts() },
    { id: "c-tour", icon: "👋", label: t("tourAgain"), keys: "tour sprievodca welcome help", run: () => ui.tour() },
    has("manual") && { id: "c-man", icon: "📖", label: t("manual"), keys: "docs dokumentácia help manual", run: () => actions.go({ view: "manual" }) },
  ];
  const mods = registry.modules.flatMap(m => (m.commands ? m.commands(actions) : []));
  return [...core, ...mods].filter(Boolean);
}

/** commands matching the query (every word must be in the label or keywords) */
export function matchCommands(list, q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const norm = s => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  return list.filter(c => { const hay = norm(c.label + " " + (c.keys || "")); return words.every(w => hay.includes(norm(w))); });
}
