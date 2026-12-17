// Module "manual": in-app documentation. Chapters come from every module (module.manual), this module adds
// the general ones and the page. A new module documents itself by adding its own manual.md.
import { lazy } from "react";
import INTRO from "./intro.md?raw";
import DATA from "./data.md?raw";
import SDK from "../../../plugins/README.md?raw";
import INTRO_EN from "./intro.en.md?raw";
import DATA_EN from "./data.en.md?raw";
import SDK_EN from "../../../plugins/README.en.md?raw";

export default {
  id: "manual",
  // Settings → Modules
  pkg: "basic", title: { sk: "Dokumentácia", en: "Documentation" }, desc: { sk: "Návod v appke", en: "In-app manual" }, core: true,
  order: 200,
  nav: { section: "help", order: 300, icon: "manual", label: "manual", view: lazy(() => import("./Manual.jsx")) },
  manual: [
    { order: 1, id: "intro", title: "Úvod a ovládanie", titleEn: "Introduction and controls", md: INTRO, mdEn: INTRO_EN },
    { order: 99, id: "data", title: "Dáta, zálohy, nastavenia", titleEn: "Data, backups, settings", md: DATA, mdEn: DATA_EN },
    { order: 120, id: "sdk", title: "Vlastné moduly (SDK)", titleEn: "Own modules (SDK)", md: SDK, mdEn: SDK_EN },
  ],
  i18n: {
    sk: { manual: "Dokumentácia", manSearch: "Hľadať v dokumentácii…", manResults: "Výsledky ({n})", manNone: "Nič sa nenašlo." },
    en: { manual: "Documentation", manSearch: "Search the documentation…", manResults: "Results ({n})", manNone: "Nothing found." },
  },
};
