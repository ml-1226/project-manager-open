// Module "kb": knowledge base / lessons learned – short findings with tags, searchable, linked to projects
import MANUAL from "./manual.md?raw";
import { t } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import KBPage, { ProjectKB } from "./KB.jsx";

export default {
  id: "kb",
  manual: [{ order: 18, id: "kb", title: "Znalosti", md: MANUAL }],
  pkg: "basic", title: { sk: "Znalosti", en: "Knowledge" }, desc: { sk: "Poznatky a lessons learned so štítkami", en: "Findings and lessons learned with tags" },
  order: 56,
  collections: ["kb"],
  i18n: {
    sk: { kb: "Znalosti", kbNew: "Poznatok", kbTitlePh: "Čo som sa naučil (krátko)", kbTagsPh: "štítky: PPC, FRT, G99…", kbBodyPh: "Detaily, prečo, ako na to, odkazy…", kbEmpty: "Zatiaľ žiadne poznatky.", kbHint: "Zapisuj si poznatky z projektov – nabudúce ich nájdeš cez Ctrl+K." },
    en: { kb: "Knowledge", kbNew: "Finding", kbTitlePh: "What I learned (short)", kbTagsPh: "tags: PPC, FRT, G99…", kbBodyPh: "Details, why, how to, links…", kbEmpty: "No findings yet.", kbHint: "Write down findings from projects – next time Ctrl+K finds them." },
  },
  nav: { hub: "notes", order: 62, icon: "M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z", label: "kb", view: KBPage },
  overview: [{ order: 60, view: ProjectKB }],
  commands: a => [{ id: "kb-new", icon: "💡", label: t("kbNew"), keys: "knowledge znalosť poznatok lesson learned", run: async () => { const r = await api.save("kb", { title: "", body: "", tags: "", projectId: a.route().view === "project" ? a.route().projectId : "" }); await a.refresh(); a.go({ view: "kb", kbId: r.id }); } }],
  search: (d, q) => {
    const l = q.toLowerCase();
    return (d.kb || []).filter(x => `${x.title} ${x.body} ${x.tags}`.toLowerCase().includes(l)).map(x => ({ key: "kb" + x.id, icon: "💡", title: x.title || t("untitled"), snippet: String(x.body || "").slice(0, 90), projectId: x.projectId, route: { view: "kb", kbId: x.id } }));
  },
  onProjectDelete: pid => api.where("kb", "projectId", pid, { projectId: "" }),
};
