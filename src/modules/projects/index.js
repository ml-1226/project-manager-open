// Module "projects": project info + milestones in the overview, milestones on the timeline, project search
import MANUAL from "./manual.md?raw";
import { ProjectCalcs } from "../../core/Presets.jsx";
import { ReportButton } from "./Report.jsx";
import { sendStatusMail } from "./StatusMail.js";
import { HealthCard, HealthHeader, healthOf } from "./Health.jsx";
import { api } from "../../core/api.js";
import { InfoPanel, MilestonesPanel, TodayProjects, TodayMilestones } from "./panels.jsx";

export default {
  id: "projects",
  // Settings → Modules
  pkg: "basic", title: { sk: "Projekty", en: "Projects" }, desc: { sk: "Projekty, prehľad projektu, míľniky", en: "Projects, project overview, milestones" }, core: true,
  manual: [{ order: 10, id: "projects", title: "Projekty a Dnes", md: MANUAL }],
  order: 10,
  collections: ["projects"],
  i18n: {
    sk: { prReport: "Stav projektu", prReportHint: "Export stavu projektu do Excelu (info, míľniky, otvorené úlohy, výpočty)", prReportSheet: "Stav projektu", prReportFile: "stav", prInfo: "Prehľad", prOpenTasks: "Otvorené úlohy", prLate: "Po termíne", prDoneTasks: "Hotové úlohy", prNextMs: "Najbližší míľnik", prMsState: "Stav", prSubmitted: "odovzdané", prLateMs: "po termíne", prNote: "Poznámka", prDate: "Dátum", prDateFmt: "dd.mm.yyyy" },
    en: { prReport: "Status report", prReportHint: "Export the project status to Excel (info, milestones, open tasks, calculations)", prReportSheet: "Status", prReportFile: "status", prInfo: "Overview", prOpenTasks: "Open tasks", prLate: "Overdue", prDoneTasks: "Done tasks", prNextMs: "Next milestone", prMsState: "State", prSubmitted: "submitted", prLateMs: "overdue", prNote: "Note", prDate: "Date", prDateFmt: "dd/mm/yyyy" },
  },
  services: { healthOf, sendStatusMail },
  projectHeader: [{ order: 1, view: HealthHeader }, { order: 10, view: ReportButton }],
  projectCard: [{ order: 5, view: HealthCard }],
  overview: [{ order: 10, view: InfoPanel }, { order: 20, view: MilestonesPanel }, { order: 26, view: ProjectCalcs }],
  today: [{ order: 15, view: TodayMilestones }, { order: 90, view: TodayProjects }],
  search: (d, q) => {
    const l = q.toLowerCase();
    return d.projects
      .filter(p => `${p.name} ${p.client} ${p.description} ${p.grid} ${p.phase} ${p.framework}`.toLowerCase().includes(l))
      .map(p => ({ key: "p" + p.id, icon: "📁", title: p.name, route: { view: "project", projectId: p.id } }));
  },
  timelineKinds: { ms: { sym: "◆", label: "milestones", order: 10, label_always: true } },
  timeline: d =>
    d.projects.flatMap(p => (p.milestones || []).filter(m => m.date).map(m => ({ k: "ms", date: m.date, title: m.title + (m.submitted ? ` ✓ ${m.submitted.slice(8)}.${m.submitted.slice(5, 7)}.` : ""), projectId: p.id, done: m.done || !!m.submitted, label: true,
      route: { view: "project", projectId: p.id },
      // calendar drag & drop: move the milestone to another day
      move: async (date, a) => { await api.save("projects", { ...p, milestones: p.milestones.map(x => (x === m ? { ...x, date } : x)) }); a.refresh(); } }))),
};
