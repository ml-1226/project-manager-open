// Module "boards": Excalidraw whiteboards (boards.json + boards/<id>.excalidraw)
import MANUAL from "./manual.md?raw";
import { lazy } from "react";
import { t } from "../../core/i18n.js";
import { api } from "../../core/api.js";

const BoardsView = lazy(() => import("./Board.jsx").then(m => ({ default: m.BoardsView })));
const ProjectBoards = lazy(() => import("./Board.jsx"));

export default {
  id: "boards",
  // Settings → Modules
  pkg: "basic", title: { sk: "Tabule", en: "Boards" }, desc: { sk: "Kreslenie (Excalidraw)", en: "Whiteboards (Excalidraw)" },
  manual: [{ order: 16, id: "boards", title: "Tabule", md: MANUAL }],
  order: 50,
  collections: ["boards"],
  i18n: {
    sk: { cpColors: "Farby", cpStroke: "Obrys", cpFill: "Výplň", cpSave: "Uložiť farbu do palety", cpEyedropper: "Kvapkadlo – vybrať farbu z obrazovky", copy: "Kopírovať",
      cpHelp: "Zmena sa použije na vybraté prvky a na ďalšie kreslenie. Pravý klik na farbu v palete ju odstráni." },
    en: { cpColors: "Colors", cpStroke: "Stroke", cpFill: "Fill", cpSave: "Save color to palette", cpEyedropper: "Eyedropper – pick a color from the screen", copy: "Copy",
      cpHelp: "Applies to the selected elements and to new shapes. Right-click a palette color to remove it." },
  },
  nav: { hub: "notes", order: 61, icon: "boards", label: "boards", view: BoardsView, full: true },
  projectTab: { order: 50, more: true, label: (d, p) => `${t("boards")} ${d.boards.filter(x => x.projectId === p.id).length || ""}`, view: ProjectBoards, full: true },
  search: (d, q) => d.boards.filter(b => (b.title || "").toLowerCase().includes(q.toLowerCase())).map(b => ({ key: "b" + b.id, icon: "🎨", title: b.title, projectId: b.projectId,
    route: b.projectId ? { view: "project", projectId: b.projectId, tab: "boards", boardId: b.id } : { view: "boards", boardId: b.id } })),
  onProjectDelete: pid => api.where("boards", "projectId", pid, { projectId: "" }),
};
