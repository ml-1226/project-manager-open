// Module registry – the base program knows no features; it renders what the modules declare.
// Every feature lives in src/modules/<id>/index.js (found automatically) and describes what it adds (menu item,
// project tab, panels, Today widgets, search, timeline items, reminders, settings …). See src/modules/README.md.
//
// Modules can be switched off in Settings → Modules (settings.modulesOff). A module with `core: true` is part of
// the base and always on; `requires: ["media"]` keeps a module off while a module it needs is off.
// Data of every module is always loaded (switching a module off never hides or loses data).
import { addStrings } from "./i18n.js";
import modules from "../modules/index.js";

export const allModules = modules.slice().sort((a, b) => (a.order ?? 50) - (b.order ?? 50));
for (const m of allModules) if (m.i18n) addStrings(m.i18n);
const byOrder = (a, b) => (a.order ?? 50) - (b.order ?? 50);

const by = k => (a, b) => (a[k] ?? 50) - (b[k] ?? 50);

/** modules that are on for the given list of switched-off ids (dependencies respected) */
export function enabledModules(off = []) {
  const offSet = new Set(off);
  const on = new Map(allModules.filter(m => m.core || !offSet.has(m.id)).map(m => [m.id, m]));
  let changed = true;
  while (changed) {
    changed = false;
    for (const m of [...on.values()]) if (!m.core && (m.requires || []).some(r => !on.has(r))) { on.delete(m.id); changed = true; }
  }
  return allModules.filter(m => on.has(m.id));
}

function build(list) {
  const flat = key => list.flatMap(m => [].concat(m[key] || []).map(x => ({ ...x, module: m.id }))).sort(by("order"));
  return {
    modules: list,
    nav: list.filter(m => m.nav).map(m => ({ id: m.id, ...m.nav })).sort(by("order")),
    // modules that offer their own items as tools for the menu (e.g. a script): { label, list: async data => [{ id, name, icon, desc, route }] }
    toolSources: list.filter(m => m.toolSource).map(m => ({ module: m.id, ...m.toolSource })),
    projectTabs: list.filter(m => m.projectTab).map(m => ({ id: m.id, ...m.projectTab })).sort(by("order")),
    overview: flat("overview"),
    projectCard: flat("projectCard"),
    /** Projects page: above the list { order, view({ data, projects }) }, columns of a project { order, view({ data, project }) },
     *  further sort orders { order, id, label (i18n key), cmp: data => (a, b) => number } */
    projectSummary: flat("projectSummary"),
    projectColumns: flat("projectColumns"),
    projectSorts: flat("projectSorts"),
    projectHeader: flat("projectHeader"),
    /** extra block in the task form (dialog and docked panel), under the fields: { order, view({ f, set, data, actions, panel }) } – f = the task being edited, set(key, value) changes it */
    taskFields: flat("taskFields"),
    /** items of the project's export menu: { order, icon, label (i18n key), hint, run(project, data, actions) } */
    projectExports: flat("projectExports"),
    /** gates before an important step (project → done, milestone → submitted): { order, run({ kind, project, milestone, data }) → [{ level: "warn" | "info", text, tab? }] }.
     *  The core shows the findings and lets the user go back or continue (core/gates.js) – a gate never blocks silently */
    gates: flat("gates"),
    today: flat("today"),
    /** tools under a text the user is reading: { order, slot: "note" | "mail", view({ kind, id, title, text, projectId, data, actions }) } (translate, summary …) */
    textTools: flat("textTools"),
    settings: flat("settings"),
    floating: flat("floating"),
    /** "What's new" after an update: { id, since: "1.7.0", icon, title, text ({ sk, en } or i18n key), try: { route | overlay, props | run }, order } – see plugins/whatsnew/entries.js */
    whatsNew: flat("whatsNew"),
    /** name of the overlay that guides the very first start (instead of the plain welcome tour); the first module that declares `firstRun` wins */
    firstRun: (list.find(m => m.firstRun) || {}).firstRun || "",
    sideFoot: flat("sideFoot"),
    manual: flat("manual"), // chapters of the in-app documentation ({ order, id, title, md })
    keys: list.flatMap(m => m.keys || []),
    /** keys that work only on a page / panel of the module, shown in the overview (?): [{ keys: "Alt+← / Alt+→", label (i18n key), group (i18n key, default "On pages") }] – documentation only, the page handles the key itself */
    hotkeys: list.flatMap(m => m.hotkeys || []),
    /** files dropped on a project (page, card, sidebar entry) or on nothing (project = null): [fn(paths, project | null, ctx) → true when handled];
     *  the first that answers true wins, modules with a lower `projectDropOrder` (default 50) are asked first */
    projectDrop: list.filter(m => m.projectDrop).sort(by("projectDropOrder")).map(m => m.projectDrop),
    overlays: Object.assign({}, ...list.map(m => m.overlays || {})),
    /** tools that can live in their own always-on-top window: { name: { title (i18n key), view } } */
    windows: Object.assign({}, ...list.map(m => m.windows || {})),
    /** results of a saved calculation as rows [label, value, unit] – kind → fn(value) (PF data sheet, reports) */
    presetRows: Object.assign({}, ...list.map(m => m.presetRows || {})),
    timelineKinds: Object.assign({}, ...list.map(m => m.timelineKinds || {})),
    events: list.flatMap(m => Object.entries(m.events || {})),
    actions: ctx => Object.assign({}, ...list.map(m => (m.actions ? m.actions(ctx) : {}))),
    /** functions modules offer to other modules (sdk.services.healthOf …) */
    services: Object.assign({}, ...list.map(m => m.services || {})),
    /** synchronous search over loaded data + async (file contents) */
    search: async (data, q, keep) => {
      // every result knows its module (Ctrl+K filters like "t:" = tasks only)
      const sync = list.flatMap(m => (m.search ? m.search(data, q).map(r => ({ mod: m.id, ...r })) : []));
      const more = await Promise.all(list.filter(m => m.searchAsync).map(m => m.searchAsync(data, q).then(l => l.map(r => ({ mod: m.id, ...r }))).catch(() => [])));
      const seen = new Set();
      // filters (Ctrl+K "p:" "t:") before the cut to 80, else matches of the project get lost among the others
      return [...sync, ...more.flat()].filter(r => (!keep || keep(r)) && !seen.has(r.key) && seen.add(r.key)).slice(0, 80);
    },
    timeline: data => list.flatMap(m => (m.timeline ? m.timeline(data) : [])),
    morning: data => list.flatMap(m => (m.morning ? m.morning(data) : [])),
    /** async part of the morning summary: data => Promise<string|null> – text (e.g. an AI summary) that replaces the plain morning lines in the notification; null = nothing */
    morningAsync: data => list.filter(m => m.morningAsync).map(m => Promise.resolve().then(() => m.morningAsync(data)).catch(() => null)),
    remind: (data, now) => list.flatMap(m => (m.remind ? m.remind(data, now) : [])),
    /** module start-up hooks in the main window: init(ctx) may return a cleanup function */
    init: ctx => list.filter(m => m.init).map(m => m.init(ctx)).filter(f => typeof f === "function"),
    // project deletion is passed to every module, also switched-off ones (their data must not be orphaned)
    onProjectDelete: (pid, ctx) => Promise.all(allModules.filter(m => m.onProjectDelete).map(m => m.onProjectDelete(pid, ctx))),
  };
}

export const registry = {
  // data of all modules (also switched-off ones) is loaded
  collections: [...new Set(allModules.flatMap(m => m.collections || []))],
  docs: [...new Set(allModules.flatMap(m => m.docs || []))],
  ...build(enabledModules()),
  /** apply Settings → Modules (called by the app shell before rendering) */
  configure(off = []) {
    const key = [...off].sort().join("|");
    if (key === this._key) return false;
    this._key = key;
    Object.assign(this, build(enabledModules(off)));
    return true;
  },
  _key: "",
  /** modules loaded at start from the modules folders (core/extmods.js) – a newer version replaces a built-in one */
  addModules(list) {
    for (const m of list) {
      const i = allModules.findIndex(x => x.id === m.id);
      if (i >= 0) allModules.splice(i, 1);
      allModules.push(m);
      if (m.i18n) addStrings(m.i18n);
    }
    allModules.sort(byOrder);
    this.collections = [...new Set(allModules.flatMap(m => m.collections || []))];
    this.docs = [...new Set(allModules.flatMap(m => m.docs || []))];
    const off = this._key ? this._key.split("|") : [];
    Object.assign(this, build(enabledModules(off)));
  },
};
