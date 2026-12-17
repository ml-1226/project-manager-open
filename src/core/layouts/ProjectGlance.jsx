import React from "react";
import { t } from "../i18n.js";
import { todayIso, dueLabel } from "../util.js";

// Layout "Pracovná plocha": a read-only side panel on wide windows – where the project stands and what is next.
// Everything is derived from data the modules already own; clicking an item jumps to the right tab.
export const glanceOf = (p, data, today = todayIso()) => {
  const tasks = (data.tasks || []).filter(x => x.projectId === p.id && x.status !== "done");
  const inputs = (data.inputs || []).filter(x => x.projectId === p.id && x.status !== "received" && x.status !== "na");
  const comments = (data.comments || []).filter(x => x.projectId === p.id && x.status === "open");
  const next = [
    ...tasks.filter(x => x.due).map(x => ({ key: "t" + x.id, kind: "task", id: x.id, title: x.title, due: x.due })),
    ...(p.milestones || []).filter(m => m.date && !m.done && !m.submitted).map(m => ({ key: "m" + m.id, kind: "ms", title: m.title, due: m.date })),
  ].sort((a, b) => a.due.localeCompare(b.due)).slice(0, 5);
  const all = (data.tasks || []).filter(x => x.projectId === p.id);
  const ms = p.milestones || [];
  const budget = Number(p.hoursBudget) || 0;
  const used = budget ? (data.time || []).filter(x => x.projectId === p.id && x.kind !== "extra").reduce((a, x) => a + (Number(x.hours) || 0), 0) : 0;
  return {
    total: all.length, done: all.length - tasks.length,
    pct: all.length ? Math.round((100 * (all.length - tasks.length)) / all.length) : 0,
    ms: ms.length, msDone: ms.filter(m => m.done || m.submitted).length,
    budget, used: Math.round(used * 10) / 10,
    open: tasks.length,
    doing: tasks.filter(x => x.status === "doing").length,
    late: tasks.filter(x => x.due && x.due < today).length,
    inputs: inputs.length,
    inputsLate: inputs.filter(x => x.due && x.due < today).length,
    comments: comments.length,
    next,
  };
};

export default function ProjectGlance({ project: p, data, go }) {
  const g = glanceOf(p, data);
  const open = (tab, extra) => go({ view: "project", projectId: p.id, tab, ...extra });
  const stat = (n, label, tab, cls = "") => (
    <button className={"gl-stat " + (n && cls)} onClick={() => open(tab)} disabled={!tab}>
      <b>{n}</b><span>{label}</span>
    </button>
  );
  return (
    <aside className="glance" aria-label={t("glanceTitle")}>
      <div className="gl-top">
        <div className="gl-ring" style={{ "--p": g.pct, "--pc": p.color }} role="img" aria-label={g.pct + " %"}><b>{g.pct}<small>%</small></b></div>
        <div className="gl-top-tx">
          <b>{t("glanceTitle")}</b>
          <span>{t("glDone", { d: g.done, n: g.total })}</span>
          {g.ms > 0 && <span>{t("glMs", { d: g.msDone, n: g.ms })}</span>}
        </div>
      </div>
      {g.budget > 0 && (
        <div className="gl-hours" title={t("glHours")}>
          <div><span>{t("glHours")}</span><b>{g.used} / {g.budget} h</b></div>
          <i style={{ "--u": Math.min(100, Math.round((100 * g.used) / g.budget)), "--hot": g.used >= g.budget ? 1 : 0 }} />
        </div>
      )}
      <div className="gl-stats">
        {stat(g.open, t("glOpen"), "tasks")}
        {stat(g.late, t("glLate"), "tasks", "late")}
        {stat(g.inputs, t("glInputs"), "inputs", g.inputsLate ? "late" : "soon")}
        {stat(g.comments, t("glComments"), "overview", "soon")}
      </div>
      <h3>{t("glNext")}</h3>
      {g.next.length === 0 && <p className="muted gl-empty">{t("glNone")}</p>}
      <ul className="gl-next">
        {g.next.map(x => {
          const d = dueLabel(x.due);
          return (
            <li key={x.key}>
              <button onClick={() => (x.kind === "task" ? open("tasks", { taskId: x.id }) : open("overview"))} title={x.title}>
                <span className="gl-kind" aria-hidden="true">{x.kind === "ms" ? "◆" : "●"}</span>
                <span className="gl-title">{x.title}</span>
                <span className={"gl-due " + d.cls}>{d.text}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
