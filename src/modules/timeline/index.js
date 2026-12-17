// Module "timeline": collects dated items from all modules (module.timeline) and shows them per project
import MANUAL from "./manual.md?raw";
import { lazy } from "react";
import i18n from "./i18n.js";

export default {
  id: "timeline",
  // Settings → Modules
  pkg: "basic", title: { sk: "Časová os", en: "Timeline" }, desc: { sk: "Termíny, úlohy a udalosti v čase", en: "Deadlines, tasks and events over time" },
  manual: [{ order: 13, id: "timeline", title: "Časová os", md: MANUAL }],
  order: 60,
  i18n,
  nav: { hub: "plan", order: 41, icon: "timeline", label: "timeline", view: lazy(() => import("./Timeline.jsx")) },
};
