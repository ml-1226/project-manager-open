import React from "react";
import { t } from "../i18n.js";
import { todayIso, dueLabel } from "../util.js";
import { ProjectMark } from "../ProjectMark.jsx";

// Layout "Pokoj": one calm card on the Today page – the task to work on now.
// Priority: today's "My day" (not done) → doing → overdue. Nothing to show = nothing rendered.
export const pickFocus = (tasks, today = todayIso()) => {
  const open = tasks.filter(x => x.status !== "done");
  const byPrio = (a, b) => (b.priority ?? 1) - (a.priority ?? 1) || String(a.due || "9").localeCompare(String(b.due || "9"));
  return open.filter(x => x.myDay === today).sort(byPrio)[0]
    || open.filter(x => x.status === "doing").sort(byPrio)[0]
    || open.filter(x => x.due && x.due < today).sort(byPrio)[0]
    || null;
};
const steps = notes => {
  const all = String(notes || "").match(/^\s*- \[[ xX]\]/gm) || [];
  return { n: all.length, done: all.filter(s => /[xX]/.test(s)).length };
};

export default function FocusCard({ data, actions }) {
  const task = pickFocus(data.tasks);
  if (!task) return null;
  const p = data.projects.find(x => x.id === task.projectId);
  const due = dueLabel(task.due);
  const s = steps(task.notes);
  const open = () => actions.go({ view: "project", projectId: task.projectId, tab: "tasks", taskId: task.id });
  return (
    <section className="focus-card" aria-label={t("focusTitle")}>
      <div className="focus-eyebrow">{t("focusTitle")}</div>
      <div className="focus-title">{task.title}</div>
      <div className="focus-meta">
        {p && <span className="focus-chip"><ProjectMark p={p} />{p.name}</span>}
        {due.text && <span className={"focus-chip " + due.cls}>{due.text}</span>}
        {s.n > 0 && <span className="focus-steps">{s.done} / {s.n}</span>}
      </div>
      {s.n > 0 && <div className="focus-bar"><i style={{ width: Math.round((100 * s.done) / s.n) + "%" }} /></div>}
      <div className="focus-act">
        {actions.startTimer && <button className="primary" onClick={() => actions.startTimer({ projectId: task.projectId, taskId: task.id })}>▶ {t("hrStart")}</button>}
        <button onClick={open}>{t("focusOpen")}</button>
      </div>
    </section>
  );
}
