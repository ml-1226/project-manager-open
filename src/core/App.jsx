// Project Manager Desktop – application shell. Knows nothing about tasks, notes, inputs …:
// menu, project tabs, panels, search, overlays and shortcuts all come from the module registry.
// Vibecoded by Martin Lukacin
import ProjectBar from "./layouts/ProjectBar.jsx";
import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { t, setLang } from "./i18n.js";
import { api, setOnWrite, setOnFail } from "./api.js";
import { errText, explainError } from "./errors.js";
import { registry } from "./registry.js";
import { Icon, Loading, PageLoading, SafeArea, usePref } from "./ui.jsx";
import { checkReminders } from "./reminders.js";
import Today from "./pages/Today.jsx";
import Projects from "./pages/Projects.jsx";
import Project from "./pages/Project.jsx";
import Settings from "./pages/Settings.jsx";
import Palette from "./pages/Palette.jsx";
import TitleBar from "./TitleBar.jsx";
import { installBrand } from "./brand.js";
import { DialogHost } from "./dialog.jsx";
import { ExportHost } from "./exporter.jsx";
import ToolPicker, { builtinTools } from "./ToolPicker.jsx";
import { Shortcuts, Tour } from "./Help.jsx";
import { coreKeyOf, isTyping, matches, conflicts, CORE_KEYS } from "./keys.js";
import { installDrop } from "./drop.js";
import { warmPages } from "./warm.js";
import { monoEmoji } from "./layouts/monoEmoji.js";
import { normLayout, isBenchLike } from "./layouts/look.js";
import { applyDensity, nextDensity, normDensity } from "./density.js";
import { applyTheme, themeById } from "./themes.js";
import { COLORS, initials, coll, todayIso } from "./util.js";
import { ProjectMark } from "./ProjectMark.jsx";
import { projectIcon } from "./projectIcon.js";
import { undoToast } from "./undo.js";

const CORE_NAV = [
  { id: "today", order: 10, icon: "today", label: "today", view: Today },
  { id: "projects", order: 20, hub: "projects", icon: "projects", label: "projects", view: Projects },
];
// every page of the enabled modules (also tools that are not in the menu – reachable by route / Ctrl+K)
const allNav = () => [...CORE_NAV, ...registry.nav].sort((a, b) => (a.order ?? 50) - (b.order ?? 50));
// pages that belong together share one menu item; tabs on top of the page switch between them (module: nav.hub)
const HUBS = {
  projects: { icon: "projects", label: "projects" },
  plan: { icon: "calendar", label: "hubPlan" },
  hours: { icon: "M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", label: "hubHours" },
  notes: { icon: "notes", label: "hubNotes" }, // notes, boards, knowledge base + files, register, library
};
const lastTab = {}; // hub → the page opened there last
// menu badges (overdue tasks, open inputs …) scan the whole data: computed once per data load and day, not on every render
const badges = { data: null, day: "", m: new Map() };
const badgeOf = (n, data) => {
  if (!n.badge) return 0;
  const day = todayIso();
  if (badges.data !== data || badges.day !== day) { badges.data = data; badges.day = day; badges.m = new Map(); }
  if (!badges.m.has(n.key)) badges.m.set(n.key, n.badge(data));
  return badges.m.get(n.key);
};
const navItem = n => ({ key: n.id, section: n.section, icon: n.icon, label: t(n.label), route: { view: n.id }, badge: n.badge });

/** the left menu: the pages (a hub = one item), tools only those the user added (settings.navTools), help last */
function buildMenu(settings) {
  const NAV = allNav();
  const items = NAV.filter(n => n.section !== "tools" && n.section !== "help");
  const main = items.flatMap(n => {
    const hub = HUBS[n.hub];
    const same = hub ? items.filter(x => x.hub === n.hub) : [n];
    if (same.length < 2) return [navItem(n)];
    if (same[0] !== n) return [];
    const views = same.map(x => x.id);
    return [{ key: "hub-" + n.hub, icon: hub.icon, label: t(hub.label), views, route: { view: views.includes(lastTab[n.hub]) ? lastTab[n.hub] : n.id },
      badge: d => same.reduce((sum, x) => sum + (x.badge?.(d) || 0), 0) }];
  });
  const tools = (settings.navTools || []).map(x => {
    // a tool of a switched-off module (or its script) is not shown
    if (x.route) return registry.nav.some(n => n.id === x.route.view) && { key: x.id, section: "tools", emoji: x.icon || "🧪", label: x.name || x.id, route: x.route, entry: x };
    const n = builtinTools().find(b => b.id === x.id);
    return n && { ...navItem(n), entry: x };
  }).filter(Boolean);
  const help = NAV.filter(n => n.section === "help").map(navItem);
  // every page is in the list (no "More" fold); the tools the user added form their own group below
  return { main, tools, help, flat: [...main, ...tools] };
}
// an item is active when every key of its route matches; a tool route ({ tool: true }) only marks its own item
const isActive = (item, route) => {
  const r = route.view === "project" ? { view: "projects" } : route;
  if (item.views) return item.views.includes(r.view) && !r.tool;
  return Object.entries(item.route).every(([k, v]) => r[k] === v) && (!!item.route.tool || !r.tool);
};

function applyLook(settings) {
  const root = document.documentElement;
  const dark = settings.theme === "dark" || (settings.theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  // a theme switch (not the first paint) cross-fades the colours for a moment – see motion.css
  const next = dark ? "dark" : "light";
  if (root.dataset.theme && root.dataset.theme !== next && root.dataset.anim !== "off") {
    root.classList.add("theme-fade");
    clearTimeout(applyLook.t);
    applyLook.t = setTimeout(() => root.classList.remove("theme-fade"), 450);
  }
  root.dataset.theme = next;
  // charts are drawn white (as in PowerFactory / reports); in the dark theme they can be shown inverted
  const ct = settings.chartTheme || "light";
  root.dataset.charts = ct === "dark" || (ct === "auto" && dark) ? "dark" : "light";
  applyTheme(root, settings.palette);
  root.style.setProperty("--accent", settings.accent || themeById(settings.palette).accent);
  root.dataset.anim = settings.anim === false ? "off" : "on";
  applyDensity(root, settings.density);
  const look = normLayout(settings.layout);
  root.dataset.layout = look === "studio" ? "bench" : look; // Studio = Workbench structure + its own skin
  if (look === "studio") root.dataset.skin = "studio"; else delete root.dataset.skin;
  monoEmoji(root.dataset.layout === "bench");
  root.dataset.glass = settings.glass && settings.glass !== "off" ? "on" : "off";
  root.style.setProperty("--glass-a", String(settings.glassLevel ?? 0.62));
}

export default function App({ initialRoute }) {
  const [data, setData] = useState(null);
  const [route, setRouteState] = useState(initialRoute || { view: "today" });
  const [palette, setPalette] = useState(false);
  const [overlay, setOverlay] = useState(null); // { name, props }
  const [toast, setToast] = useState(null);
  const [rail, setRail] = useState(!!initialRoute); // a project window starts with the narrow menu
  const [toolPick, setToolPick] = useState(false);
  const [hubMore, setHubMore] = usePref("hub-more", {}); // hub → rarely used tabs (nav.rare) shown
  const [toolsOpen, setToolsOpen] = usePref("nav-tools", true); // the group "Tools" of the menu (the tools the user added)
  const [help, setHelp] = useState(""); // "keys" | "tour"
  const [bootErr, setBootErr] = useState("");
  const menuRef = useRef([]);
  const toastT = useRef(null);
  const dataRef = useRef(null);
  const routeRef = useRef(route);
  const mainWindow = !window.pm.label || window.pm.label === "main";
  const backRef = useRef([]); // pages visited before this one (‹ in the title bar, mouse "back" button)
  const show = r => {
    routeRef.current = r;
    setRouteState(r);
  };
  const setRoute = r => {
    const { rename, ...cur } = routeRef.current;
    if (cur.view !== r.view || cur.projectId !== r.projectId || cur.script !== r.script) backRef.current = [...backRef.current.slice(-29), cur];
    show(r);
  };
  const goBack = () => {
    let prev = backRef.current.pop();
    // a project deleted in the meantime is skipped
    while (prev?.view === "project" && !dataRef.current?.projects.some(p => p.id === prev.projectId)) prev = backRef.current.pop();
    if (prev) show(prev);
  };
  useEffect(() => {
    const side = e => { if (e.button === 3) { e.preventDefault(); goBack(); } };
    addEventListener("mouseup", side);
    return () => removeEventListener("mouseup", side);
  }, []); // eslint-disable-line

  const refresh = useCallback(async () => {
    const d = await window.pm.getData(registry.collections, registry.docs);
    for (const c of registry.collections) d[c] ||= [];
    // Settings → Modules: switching a module on / off reloads the window (its start-up hooks must run / stop)
    const changed = registry.configure(d.settings.modulesOff || []);
    if (changed && dataRef.current) return location.reload();
    setLang(d.settings.lang || "sk");
    applyLook(d.settings);
    setData(d);
    dataRef.current = d;
    return d;
  }, []);

  // core actions + whatever the modules add (editTask, quickAdd, …)
  const actions = useMemo(() => {
    const ctx = {
      api,
      refresh,
      route: () => routeRef.current,
      // compact → normal → airy (title bar button, Ctrl+Shift+D, Ctrl+K "density"); applied at once, saved after
      cycleDensity: async () => {
        const next = nextDensity(dataRef.current?.settings?.density);
        applyDensity(document.documentElement, next);
        await window.pm.saveSettings({ density: next });
        await refresh();
        return next;
      },
      go: r => setRoute(r),
      open: (name, props) => setOverlay({ name, props: props || {} }),
      close: () => setOverlay(null),
      tb: cmd => window.pm.bridgeCommand(cmd),
      toast: (msg, action) => {
        setToast({ msg, action });
        clearTimeout(toastT.current);
        toastT.current = setTimeout(() => { setToast(x => (x ? { ...x, leaving: true } : x)); toastT.current = setTimeout(() => setToast(null), 220); }, action ? 7000 : 2600);
      },
      saveProject: async p => {
        const saved = await api.save("projects", p);
        await refresh();
        return saved;
      },
      deleteProject: async id => {
        await registry.onProjectDelete(id, ctx);
        await api.remove("projects", id);
        await refresh();
      },
      settings: () => dataRef.current?.settings || {},
      data: () => dataRef.current,
      /** files dropped on a project (id) or on nothing (""): the modules' projectDrop decides (registry.js); true when someone took them */
      dropFiles: async (paths, projectId) => {
        const p = projectId ? dataRef.current?.projects.find(x => x.id === projectId) : null;
        for (const fn of registry.projectDrop) if (await fn(paths, p || null, ctx)) return true;
        ctx.toast("📎 " + t(p ? "dropNoTarget" : "dropWhere"));
        return false;
      },
      // tools in the left menu (settings.navTools: [{ id } | { id, name, icon, route }])
      tools: () => dataRef.current?.settings.navTools || [],
      hasTool: id => ctx.tools().some(x => x.id === id),
      setTools: async list => {
        await window.pm.saveSettings({ navTools: list });
        await refresh();
      },
      /** add / remove; returns true when the tool is now in the menu */
      toggleTool: async entry => {
        const cur = ctx.tools();
        const on = cur.some(x => x.id === entry.id);
        await ctx.setTools(on ? cur.filter(x => x.id !== entry.id) : [...cur, entry]);
        return !on;
      },
      /** remove with an Undo toast */
      removeTool: async (id, label) => {
        const cur = ctx.tools();
        const i = cur.findIndex(x => x.id === id);
        if (i < 0) return;
        await ctx.setTools(cur.filter(x => x.id !== id));
        undoToast(ctx, t("toolPkRemoved", { n: label || id }), t("toolPkUndo"), label || id, async () => { const now = ctx.tools(); await ctx.setTools([...now.slice(0, i), cur[i], ...now.slice(i)]); });
      },
      openTools: () => setToolPick(true),
      shortcuts: () => setHelp("keys"),
      tour: () => setHelp("tour"),
      /** new empty project (the project templates module replaces this with a template picker) */
      newProject: async (o = {}) => {
        const n = (dataRef.current?.projects || []).length;
        const p = await ctx.saveProject({ name: t("newProject"), color: COLORS[n % COLORS.length], status: "active", phase: "", client: "", grid: "", framework: "", description: "", folderPath: "", milestones: [], ...o });
        setRoute({ view: "project", projectId: p.id, tab: "overview", rename: true });
        return p;
      },
    };
    return Object.assign(ctx, registry.actions(ctx));
  }, [refresh, registry._key]); // eslint-disable-line

  // every write through api.* and every saved setting reloads the data shortly after (several quick writes → one
  // reload), so whatever is typed anywhere is saved and every other place showing the same record follows
  useEffect(() => {
    let tm = null;
    const cols = new Set(), docs = new Set();
    let full = false;
    // several quick writes → one reload of just the collections / documents that changed (all data only for settings)
    const flush = async () => {
      const [c, d, all] = [[...cols], [...docs], full];
      cols.clear(); docs.clear(); full = false;
      if (all || !dataRef.current) return refresh().catch(() => {});
      const known = c.filter(x => registry.collections.includes(x)), kd = d.filter(x => registry.docs.includes(x));
      if (!known.length && !kd.length) return;
      const r = await window.pm.getData(known, kd).catch(() => null);
      if (!r) return;
      const next = { ...dataRef.current, docs: { ...dataRef.current.docs, ...r.docs } };
      for (const x of known) next[x] = r[x];
      dataRef.current = next;
      setData(next);
    };
    const bump = h => {
      if (!h) return;
      if (h.col) cols.add(h.col); else if (h.doc) docs.add(h.doc); else full = true;
      clearTimeout(tm);
      tm = setTimeout(flush, 350);
    };
    setOnWrite(bump);
    let failAt = 0;
    setOnFail(e => { if (Date.now() - failAt > 4000) { failAt = Date.now(); actions.toast(t("saveFailed", { e: errText(e) })); } });
    const pm = window.pm, origSave = pm.saveSettings;
    pm.saveSettings = async s => {
      let r;
      try { r = await origSave(s); } catch (e) { actions.toast(t("saveFailed", { e: errText(e) })); throw e; }
      bump({ full: true });
      return r;
    };
    return () => { clearTimeout(tm); setOnWrite(null); setOnFail(null); pm.saveSettings = origSave; };
  }, [refresh]);

  // module events and start-up hooks: once the enabled modules are known (after the first load)
  useEffect(() => {
    if (!data) return;
    // company colours for every Excel export first, then the modules' hooks (they may wrap pm.call too)
    // global events (quick task, global shortcuts …) are for the main window only – else a project window opens them too
    const events = mainWindow ? registry.events : [];
    const dup = conflicts([...CORE_KEYS.flatMap(c => c.combos.map(x => ({ name: "core:" + c.id, combo: x }))), ...registry.keys.map(k => ({ name: k.label || k.key, combo: k }))]);
    if (dup.length) console.warn("[keys] the same shortcut is used twice:", dup.map(d => d.combo + " → " + d.owners.join(", ")).join("; "));
    const offs = [installBrand(() => dataRef.current?.settings), installDrop(actions.toast, actions.dropFiles), mainWindow && warmPages(), ...events.map(([ev, fn]) => window.pm.on(ev, payload => fn(actions, payload))), ...registry.init(actions)];
    return () => offs.forEach(f => f && f());
  }, [!!data, actions]); // eslint-disable-line

  useEffect(() => {
    // a failed start (e.g. a module asking for an invalid collection name) shows the error instead of the loading cat
    refresh().then(d => {
      if (d?.settings?.uiScale) window.pm.setZoom?.(d.settings.uiScale);
      // first start (once): the guide of a module (manifest key `firstRun`), else the short welcome tour
      if (d && !d.settings.toured) { if (registry.firstRun && registry.overlays[registry.firstRun]) actions.open(registry.firstRun, {}); else setHelp("tour"); window.pm.saveSettings({ toured: true }); }
    }).catch(e => { setBootErr(String(e?.message || e)); window.pm.uiReady?.(); });
    // the data folder may change from outside (OneDrive from another PC, a restored backup): check when the window
    // comes back and once a minute while it is visible – a cheap file-date check in Rust, a reload only when needed
    let staleBusy = false;
    const checkStale = async () => {
      if (staleBusy || document.hidden || !dataRef.current || !window.pm.dataStale) return;
      staleBusy = true;
      try { if ((await window.pm.dataStale(registry.collections, registry.docs)).length) await refresh(); } catch { /* next time */ } finally { staleBusy = false; }
    };
    const onVis = () => { if (!document.hidden) checkStale(); };
    addEventListener("focus", checkStale);
    document.addEventListener("visibilitychange", onVis);
    const staleT = setInterval(checkStale, 60000);
    const offs = [
      () => { removeEventListener("focus", checkStale); document.removeEventListener("visibilitychange", onVis); clearInterval(staleT); },
      window.pm.on("data-changed", p => (!p?.from || p.from !== window.pm.label) && refresh()),
      window.pm.on("bridge", b => setData(d => (d ? { ...d, bridge: b } : d))),
      window.pm.on("navigate", r => mainWindow && setRoute(r)),
    ];
    const key = e => {
      const id = coreKeyOf(e);
      if (id === "palette") {
        e.preventDefault();
        setPalette(p => !p);
      } else if (id === "help") {
        // "?" is a letter of the text while typing – F1 and Ctrl+/ work everywhere
        if (e.key === "?" && isTyping(e)) return;
        e.preventDefault();
        setHelp(h => (h === "keys" ? "" : "keys"));
      } else if (id === "density") {
        e.preventDefault();
        actions.cycleDensity().then(d => actions.toast(t("dens_" + d)));
      } else if (id === "rail") {
        e.preventDefault();
        setRail(r => !r);
      } else if (id === "menu" && menuRef.current[Number(e.key) - 1]) {
        e.preventDefault();
        setRoute(menuRef.current[Number(e.key) - 1].route);
      } else if (id === "settings") {
        e.preventDefault();
        setRoute({ view: "settings" });
      } else if (id === "find") {
        // the page's own search box (marked data-search or type=search); no box / a dialog is open → the key does nothing special
        if (document.querySelector(".overlay")) return;
        const box = [...document.querySelectorAll("input[data-search], input[type=search]")].find(x => x.offsetParent && !x.disabled);
        if (box) { e.preventDefault(); box.focus(); box.select?.(); }
      } else if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !e.defaultPrevented) {
        // Ctrl+Enter confirms the open dialog (its main button, never a destructive one)
        const dlg = e.target.closest?.(".modal");
        const btn = dlg?.querySelector("button.primary:not(:disabled):not(.danger-bg)");
        if (btn) { e.preventDefault(); btn.click(); }
      } else {
        const hit = registry.keys.find(x => matches(e, x));
        if (hit) {
          e.preventDefault();
          hit.run(actions);
        }
      }
    };
    // reminders only from the main window (a project window would notify twice)
    const rem = setInterval(() => mainWindow && dataRef.current && checkReminders(dataRef.current), 60000);
    const rem0 = setTimeout(() => mainWindow && dataRef.current && checkReminders(dataRef.current), 5000);
    addEventListener("keydown", key);
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onMq = () => dataRef.current && applyLook(dataRef.current.settings);
    mq.addEventListener("change", onMq);
    return () => {
      offs.forEach(f => f && f());
      clearInterval(rem);
      clearTimeout(rem0);
      removeEventListener("keydown", key);
      mq.removeEventListener("change", onMq);
    };
  }, [refresh, actions]);

  // tell the native shell the UI is painted → show the window without a white flash
  useEffect(() => {
    if (data && window.pm.uiReady) requestAnimationFrame(() => window.pm.uiReady());
  }, [!!data]); // eslint-disable-line

  if (!data && bootErr) return (
    <div className="boot boot-err">
      <img src="./cat.svg" alt="" />
      <b>{t("bootErr")}</b>
      <p>{explainError(bootErr).what} {explainError(bootErr).next}</p>
      <code>{bootErr}</code>
      <button onClick={() => { setBootErr(""); refresh().catch(e => setBootErr(String(e?.message || e))); }}>↻ {t("safeRetry")}</button>
    </div>
  );
  if (!data) return <Loading />;
  const active = route.view === "project" ? "projects" : route.view;
  const NAV = allNav();
  const page = NAV.find(n => n.id === route.view);
  if (page?.hub) lastTab[page.hub] = page.id;
  const hubTabs = page?.hub && !route.tool ? NAV.filter(n => n.hub === page.hub) : [];
  const menu = buildMenu(data.settings || {});
  menuRef.current = menu.flat;
  const navBtn = (n, extra = {}) => {
    const badge = badgeOf(n, data);
    const i = menu.flat.indexOf(n);
    return (
      <button key={n.key} className={isActive(n, route) ? "on" : ""} title={n.label + (i >= 0 && i < 9 ? ` (Ctrl+${i + 1})` : "")} onClick={() => setRoute(n.route)} {...extra}>
        {n.emoji ? <span className="nav-emoji">{n.emoji}</span> : <Icon name={n.icon} />}<span>{n.label}</span>
        {badge > 0 && <em>{badge}</em>}
      </button>
    );
  };
  const Overlay = overlay && registry.overlays[overlay.name];

  const crumb = route.view === "project" ? data.projects.find(p => p.id === route.projectId)?.name : route.view === "settings" ? t("settings") : page ? t(page.label) : "";
  const layout = data.settings?.layout;
    const framed = !window.pm.native; // in the desktop app the window has our own title bar
  return (
    <div className={"shell" + (framed ? " framed" : "")}>
    {!framed && <TitleBar crumb={crumb} density={normDensity(data.settings.density)} onDensity={() => actions.cycleDensity()} onSearch={() => setPalette(true)} onBack={backRef.current.length ? goBack : null} />}
    {isBenchLike(layout) && <ProjectBar data={data} route={route} go={setRoute} onNew={actions.newProject} />}
    <div className={"app" + (rail || layout === "calm" ? " rail" : "")}>
      <aside className="side">
        <div className="brand">
          <img src="./cat.svg" alt="" />
          <div className="brand-tx"><b>Project Manager</b><small>v{data.version}</small></div>
          <button className="ghost rail-btn" title="Ctrl+B" onClick={() => setRail(r => !r)}><Icon name={rail ? "expand" : "collapse"} size={16} /></button>
        </div>
        <button className="search-btn" title={`${t("search")} (Ctrl+K)`} onClick={() => setPalette(true)}><Icon name="search" size={16} /><span>{t("search")}</span><kbd>Ctrl K</kbd></button>
        {actions.quickAdd && (
          <button className="quick-btn" title={`${t("quickTask")} (Ctrl+N)`} onClick={actions.quickAdd}><Icon name="plus" size={16} /><span>{t("quickTask")}</span><kbd>Ctrl N</kbd></button>
        )}
        <div className="side-scroll">
        <nav>
          {menu.main.map(n => navBtn(n))}
          {/* tools: only the ones the user added; collapsed it shows where you are (e.g. "Tools · Cable"); right-click removes (with Undo) */}
          {(() => {
            const here = menu.tools.find(n => isActive(n, route));
            return (
              <button className={"nav-more" + (here && !toolsOpen ? " on" : "")} aria-expanded={toolsOpen} title={t("navSec_tools")} onClick={() => setToolsOpen(!toolsOpen)}>
                <Icon name="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.4 2.4-2.6-.6-.6-2.6z" /><span>{t("navSec_tools")}{here && !toolsOpen ? " · " + here.label : ""}</span>
                <Icon name={toolsOpen ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} size={14} />
              </button>
            );
          })()}
          {toolsOpen && (
            <div className="nav-more-list">
              {menu.tools.map(n => navBtn(n, { onContextMenu: e => { e.preventDefault(); actions.removeTool(n.key, n.label); } }))}
              <button className={"nav-add" + (menu.tools.length ? "" : " empty")} title={t("toolPkAdd")} onClick={() => setToolPick(true)}>
                <Icon name="plus" size={15} /><span>{menu.tools.length ? t("toolPkAdd") : t("toolPkEmpty")}</span>
              </button>
            </div>
          )}
        </nav>
        <div className="side-sec">{t("projects")}</div>
        <div className="side-projects">
          {(() => {
            // grouped by client (subtle headers); projects without a client go last
            const open = data.projects.filter(p => p.status !== "done");
            const groups = {};
            for (const p of open) (groups[/^[-–—\s]*$/.test(p.client || "") ? "" : p.client.trim()] ||= []).push(p);
            const keys = Object.keys(groups).sort((a, b) => (!a ? 1 : !b ? -1 : coll({ sensitivity: "base" }).compare(a, b)));
            const many = keys.length > 1 || (keys.length === 1 && keys[0]);
            return keys.map(k => (
              <div className="sp-group" key={k || "-"}>
                {many && <div className="sp-client" title={k || t("noClient")}>{k || t("noClient")}</div>}
                {groups[k].map(p => (
                  <button key={p.id} title={p.name} data-drop data-drop-project={p.id} className={route.view === "project" && route.projectId === p.id ? "on" : ""} style={{ "--pc": p.color }} onClick={() => setRoute({ view: "project", projectId: p.id })}>
                    <ProjectMark p={p} />{!projectIcon(p) && <b className="sp-ini" aria-hidden="true">{initials(p.name)}</b>}<span>{p.name}</span>
                  </button>
                ))}
              </div>
            ));
          })()}
        </div>
        </div>
        <div className="side-foot">
          {/* help (documentation) sits with the settings at the bottom */}
          {menu.help.map(n => navBtn(n))}
          <button className={active === "settings" ? "on" : ""} title={t("settings")} onClick={() => setRoute({ view: "settings" })}><Icon name="settings" /><span>{t("settings")}</span></button>
          {registry.sideFoot.map(x => <x.view key={x.module + x.order} data={data} actions={actions} />)}
          <div className="vibe">Vibecoded by Martin Lukacin</div>
        </div>
      </aside>
      <main className="main">
        {hubTabs.length > 1 && (
          <div className="tabs hub-tabs" role="tablist">
            {hubTabs.filter(n => !n.rare || n.id === page.id || hubMore[page.hub]).map(n => <button key={n.id} role="tab" className={n.id === page.id ? "on" : ""} onClick={() => setRoute({ view: n.id })}>{t(n.label)}</button>)}
            {hubTabs.some(n => n.rare) && <button className="tab-more" aria-expanded={!!hubMore[page.hub]} title={t(hubMore[page.hub] ? "tabsLess" : "tabsMore")} onClick={() => setHubMore({ ...hubMore, [page.hub]: !hubMore[page.hub] })}>{hubMore[page.hub] ? "‹" : "⋯"}</button>}
          </div>
        )}
        <Suspense fallback={<PageLoading />}>
          <div className={"page-anim" + (page?.section === "tools" ? " tool-page" : "")} key={route.view === "project" ? "p" + route.projectId : route.view + (route.tool ? ":" + route.script : "")}>
            <SafeArea>
              {route.view === "project" && <Project key={route.projectId} data={data} actions={actions} route={route} />}
              {route.view === "settings" && <Settings data={data} actions={actions} />}
              {page && <page.view data={data} actions={actions} route={route} />}
            </SafeArea>
          </div>
        </Suspense>
      </main>
      {registry.floating.map(f => <f.view key={f.module + f.order} data={data} actions={actions} />)}
      {palette && <Palette data={data} go={setRoute} close={() => setPalette(false)} pages={NAV} actions={actions} />}
      {help === "keys" && <Shortcuts close={() => setHelp("")} onTour={() => setHelp("tour")} />}
      {help === "tour" && <Tour close={() => setHelp("")} actions={actions} />}
      <ExportHost settings={data.settings} toast={actions.toast} />
      <DialogHost />
      {toolPick && <ToolPicker data={data} actions={actions} close={() => setToolPick(false)} />}
      {Overlay && (
        <Suspense fallback={null}>
          <Overlay data={data} actions={actions} close={() => setOverlay(null)} {...overlay.props} />
        </Suspense>
      )}
      {toast && (
        <div className={"toast" + (toast.leaving ? " leaving" : "")}>{toast.msg}{toast.action && <button onClick={() => { toast.action.fn(); setToast(null); }}>{toast.action.label}</button>}</div>
      )}
    </div>
    </div>
  );
}
