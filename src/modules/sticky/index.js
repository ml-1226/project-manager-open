// Module "sticky": quick sticky notes with the cat (floating widget, project overview panel, separate always-on-top window)
import MANUAL from "./manual.md?raw";
import { api } from "../../core/api.js";
import { t } from "../../core/i18n.js";
import { StickyWidget, StickyPanel, StickySettings } from "./Sticky.jsx";

export default {
  id: "sticky",
  // Settings → Modules
  pkg: "basic", title: { sk: "Lístky", en: "Sticky notes" }, desc: { sk: "Rýchle lístky s mačkou, lístky na ploche", en: "Quick notes with the cat, desktop notes" }, requires: ["media"],
  manual: [{ order: 19, id: "sticky", title: "Lístky", md: MANUAL }],
  order: 45,
  collections: ["stickies"],
  i18n: {
    sk: { stTitle: "Lístky", stAll: "Všetky lístky", stNew: "Nový lístok", stPin: "Pripnúť navrch", stPopOut: "Otvoriť ako samostatné okno navrchu",
      stPlaceholder: "Napíš poznámku…", stOnTop: "Vždy navrchu", stDesktop: "Na plochu Windows – samostatný lístok", stDesktopSwitch: "Lístky ako samostatné okná na ploche Windows", stDesktopWarn: "Na lístku sa potom objaví 🖥 – lístok sa otvorí ako samostatné okno na ploche (navrchu, normálne alebo pod oknami, dá sa zamknúť). Vypnutím prepínača sa všetky okná lístkov zavrú, lístky zostanú v aplikácii.", stOpenApp: "Otvoriť aplikáciu", stClose: "Zavrieť lístok (zostane v aplikácii)", stMode_top: "Navrchu (pláva nad oknami)", stMode_normal: "Normálne okno", stMode_bottom: "Na ploche (pod oknami)", stLock: "Zamknúť polohu a veľkosť", stUnlock: "Odomknúť polohu a veľkosť" },
    en: { stTitle: "Sticky notes", stAll: "All notes", stNew: "New note", stPin: "Pin to top", stPopOut: "Open as a separate always-on-top window",
      stPlaceholder: "Take a note…", stOnTop: "Always on top", stDesktop: "On the Windows desktop – separate note", stDesktopSwitch: "Sticky notes as separate windows on the Windows desktop", stDesktopWarn: "Each note then gets a 🖥 button – the note opens as its own window on the desktop (on top, normal or under the windows, can be locked). Switching this off closes all note windows, the notes stay in the app.", stOpenApp: "Open the app", stClose: "Close the note (stays in the app)", stMode_top: "On top (floats over windows)", stMode_normal: "Normal window", stMode_bottom: "On the desktop (under windows)", stLock: "Lock position and size", stUnlock: "Unlock position and size" },
  },
  floating: [{ order: 10, view: StickyWidget }],
  settings: [{ order: 40, view: StickySettings }],
  overview: [{ order: 22, view: StickyPanel }],
  // tray → "Close desktop notes": the notes stay, just not on the desktop any more
  events: { "notes-closed": async (actions) => { const d = actions.data(); const ids = (d?.stickies || []).filter(n => n.desktop).map(n => ({ id: n.id, desktop: false })); if (ids.length) { await api.upsert("stickies", ids); actions.refresh(); } } },
  commands: a => [{ id: "st-new", icon: "🗒", label: t("stNew"), keys: "sticky lístok note poznámka", run: () => dispatchEvent(new Event("pm-sticky-toggle")) }],
  keys: [{ key: "l", ctrl: true, shift: true, label: "stTitle", run: () => dispatchEvent(new Event("pm-sticky-toggle")) }],
  search: (d, q) => (d.stickies || []).filter(n => (n.text || "").toLowerCase().includes(q.toLowerCase())).map(n => ({ key: "s" + n.id, icon: "🗒", title: (n.text || "").split("\n")[0].slice(0, 80),
    snippet: (n.text || "").split("\n").slice(1).join(" ").slice(0, 90), projectId: n.projectId, route: n.projectId ? { view: "project", projectId: n.projectId } : { view: "today" } })),
  onProjectDelete: pid => api.where("stickies", "projectId", pid, { projectId: "" }),
};
