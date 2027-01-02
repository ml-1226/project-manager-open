// Module "tasks": Kanban, task editor, quick add (Ctrl+N / global shortcut), Today widget, timeline items
import MANUAL from "./manual.md?raw";
import { lazy } from "react";
import { t } from "../../core/i18n.js";
import { todayIso, PCOL } from "../../core/util.js";
import { api } from "../../core/api.js";
import i18n from "./i18n.js";
import { TasksView, TaskModal, nextDue, TaskReminders } from "./Tasks.jsx";
import { parseQuick } from "./quick.js";
import { panelOn, openInspector } from "./inspector.js";
import TaskInspector from "./Inspector.jsx";
import { TodayTasks, ProjectTasks, TaskCardStats, MyDay } from "./widgets.jsx";

const QuickAdd = lazy(() => import("./QuickAdd.jsx"));

export default {
  id: "tasks",
  // Settings → Modules
  pkg: "basic", title: { sk: "Úlohy", en: "Tasks" }, desc: { sk: "Kanban, rýchla úloha (Ctrl+N), úlohy na Dnes", en: "Kanban, quick task (Ctrl+N), tasks on Today" },
  manual: [{ order: 11, id: "tasks", title: "Úlohy", md: MANUAL }],
  order: 20,
  collections: ["tasks"],
  i18n: {
    sk: { ...i18n.sk, remTasks: "úlohy na dnes: {due}, po termíne: {late}" },
    en: { ...i18n.en, remTasks: "tasks today: {due}, overdue: {late}" },
  },
  nav: { order: 30, icon: "tasks", label: "tasks", view: TasksView, badge: d => d.tasks.filter(x => x.status !== "done").length },
  projectTab: { order: 20, label: (d, p) => `${t("tasks")} ${d.tasks.filter(x => x.projectId === p.id && x.status !== "done").length || ""}`, view: ProjectTasks },
  today: [{ order: 8, view: MyDay }, { order: 10, view: TodayTasks }],
  floating: [{ order: 20, view: TaskReminders }, { order: 21, view: TaskInspector }],
  // desktop notification when a task reminder is due (snooze changes remindAt → a new key → notified again)
  remind: (d, now) => (d.tasks || []).filter(x => x.remindAt && x.remindAt <= now && x.remindAt > now - 864e5 && x.status !== "done").map(x => ({ key: "tr" + x.id + x.remindAt, title: "🔔 " + x.title, body: d.projects.find(p => p.id === x.projectId)?.name || "" })),
  projectCard: [{ order: 10, view: TaskCardStats }],
  overlays: { taskEdit: TaskModal, quickAdd: QuickAdd },
  services: { nextDue, parseQuick }, // parseQuick: the quick-add line → title / project / priority / day (the dictation module uses it)
  actions: ctx => ({
    saveTask: async task => {
      const before = task.id && (ctx.data()?.tasks || []).find(x => x.id === task.id);
      const saved = await api.save("tasks", task);
      // the tasks that follow this one (field "after") move by the same number of days
      if (before?.due && task.due && before.due !== task.due) {
        const shift = Math.round((new Date(task.due + "T12:00") - new Date(before.due + "T12:00")) / 864e5);
        const all = ctx.data()?.tasks || [], moved = [], seen = new Set([task.id]);
        const walk = id => {
          for (const x of all.filter(y => y.after === id && y.status !== "done" && y.due && !seen.has(y.id))) {
            seen.add(x.id);
            const d = new Date(x.due + "T12:00");
            d.setDate(d.getDate() + shift);
            moved.push({ id: x.id, due: d.toISOString().slice(0, 10) });
            walk(x.id);
          }
        };
        walk(task.id);
        if (moved.length) { await api.upsert("tasks", moved); ctx.toast("⛓ " + t("depMoved", { n: moved.length, d: (shift > 0 ? "+" : "") + shift })); }
      }
      // a repeating task that gets done → the next one appears with the next due date
      if (task.repeat && task.status === "done" && before && before.status !== "done") {
        // the next occurrence starts clean: no old reminder (it would ring right away), not in "My day"
        const { id, created, updated, myDay, remindAt, ...rest } = { ...before, ...task };
        await api.save("tasks", { ...rest, status: "todo", due: nextDue(task.due || before.due, task.repeat), notes: String(rest.notes || "").replace(/^(\s*[-*]\s\[)x(\])/gim, "$1 $2"), order: Date.now() });
        ctx.toast("🔁 " + t("rpNext", { d: nextDue(task.due || before.due, task.repeat) }));
      }
      await ctx.refresh();
      return saved;
    },
    deleteTask: async id => {
      await api.remove("tasks", id);
      await ctx.refresh();
    },
    // an existing task opens in the docked panel (wide windows, Tasks → ◨ Panel), a new one in the modal window
    editTask: task => (task?.id && panelOn() ? openInspector(task.id) : ctx.open("taskEdit", { task })),
    // one window for a task, a note and hours; mode = "task" | "note" | "hours" (onClick passes an event → ignored)
    quickAdd: mode => {
      const r = ctx.route();
      ctx.open("quickAdd", { defaultProject: r.view === "project" ? r.projectId : "", mode: typeof mode === "string" ? mode : "task" });
    },
  }),
  commands: a => [
    !(a.data().settings?.modulesOff || []).includes("notes") && { id: "qa-note", icon: "📝", label: t("cmdQuickNote"), keys: "note poznámka quick rýchla zapísať", run: () => a.quickAdd("note") },
    a.logTime && { id: "qa-hours", icon: "⏱", label: t("cmdQuickHours"), keys: "hours hodiny quick rýchlo zapísať log", run: () => a.quickAdd("hours") },
  ].filter(Boolean),
  keys: [{ key: "n", ctrl: true, label: "cmdNewTask", run: a => a.quickAdd() }],
  hotkeys: [{ keys: "Alt+↑ / Alt+↓", label: "kbTaskNeighbour", group: "kbgTasks" }, { keys: "Ctrl+click", label: "kbTaskMulti", group: "kbgTasks" }],
  events: { "quick-add": a => a.quickAdd() },
  search: (d, q) => {
    const l = q.toLowerCase();
    return d.tasks
      .filter(x => `${x.title} ${x.notes || ""} ${x.mail?.subject || ""} ${x.tags || ""}`.toLowerCase().includes(l))
      .map(x => ({ key: "t" + x.id, icon: "☑️", title: x.title, projectId: x.projectId, route: { view: "project", projectId: x.projectId, tab: "tasks", taskId: x.id } }));
  },
  timelineKinds: { task: { sym: "●", label: "tasks", order: 20 } },
  timeline: d =>
    d.tasks.filter(x => x.due && x.status !== "done").map(x => ({ k: "task", date: x.due, title: x.title, projectId: x.projectId, color: PCOL[x.priority ?? 1], id: x.id, after: x.after, run: a => a.editTask(x), move: (date, a) => a.saveTask({ ...x, due: date }) })),
  morning: d => {
    const open = d.tasks.filter(x => x.status !== "done" && x.due);
    const due = open.filter(x => x.due === todayIso()).length;
    const late = open.filter(x => x.due < todayIso()).length;
    return due + late ? [t("remTasks", { due, late })] : [];
  },
  onProjectDelete: pid => api.where("tasks", "projectId", pid, { projectId: "" }),
};
