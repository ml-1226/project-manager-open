// Module "notes": markdown notes (notes.json + notes/<id>.md), full-text search in the files
import MANUAL from "./manual.md?raw";
import { lazy } from "react";
import { t } from "../../core/i18n.js";
import { api } from "../../core/api.js";

const NotesView = lazy(() => import("./Notes.jsx").then(m => ({ default: m.NotesView })));
const ProjectNotes = lazy(() => import("./Notes.jsx"));
const route = n => (n.projectId ? { view: "project", projectId: n.projectId, tab: "notes", noteId: n.id } : { view: "notes", noteId: n.id });

export default {
  id: "notes",
  // Settings → Modules
  pkg: "basic", title: { sk: "Poznámky", en: "Notes" }, desc: { sk: "Poznámky k projektom a šablóny", en: "Project notes and templates" }, requires: ["media"],
  manual: [{ order: 14, id: "notes", title: "Poznámky", md: MANUAL }],
  order: 40,
  collections: ["notes"],
  docs: ["note-templates"],
  nav: { hub: "notes", order: 60, icon: "notes", label: "notes", view: NotesView },
  projectTab: { order: 40, label: (d, p) => `${t("notes")} ${d.notes.filter(x => x.projectId === p.id).length || ""}`, view: ProjectNotes, full: true },
  search: (d, q) => d.notes.filter(n => (n.title || "").toLowerCase().includes(q.toLowerCase()))
    .map(n => ({ key: "n" + n.id, icon: "📝", title: n.title, projectId: n.projectId, route: route(n) })),
  searchAsync: async (d, q) => (await api.searchFiles("notes", "md", q)).map(h => d.notes.find(n => n.id === h.id)).filter(Boolean)
    .map(n => ({ key: "n" + n.id, icon: "📝", title: n.title, projectId: n.projectId, route: route(n) })),
  onProjectDelete: pid => api.where("notes", "projectId", pid, { projectId: "" }),
};
