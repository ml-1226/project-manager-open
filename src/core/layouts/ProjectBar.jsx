import React from "react";
import { t } from "../i18n.js";
import { todayIso } from "../util.js";
import { ProjectMark } from "../ProjectMark.jsx";

// Layout "Pracovná plocha": open projects as tabs along the top (the sidebar keeps only the pages).
// A tab shows how many open tasks of the project are overdue.
export default function ProjectBar({ data, route, go, onNew }) {
  const open = data.projects.filter(p => p.status !== "done");
  const today = todayIso();
  return (
    <div className="pbar" role="tablist" aria-label={t("projects")}>
      <div className="pbar-tabs">
        {open.map(p => {
          const on = route.view === "project" && route.projectId === p.id;
          const late = (data.tasks || []).filter(x => x.projectId === p.id && x.status !== "done" && x.due && x.due < today).length;
          return (
            <button key={p.id} role="tab" aria-selected={on} title={p.name} data-drop data-drop-project={p.id} className={on ? "on" : ""} style={{ "--pc": p.color }} onClick={() => go({ view: "project", projectId: p.id })}>
              <ProjectMark p={p} /><span>{p.name}</span>
              {late > 0 && <em title={t("glLate")}>{late}</em>}
            </button>
          );
        })}
      </div>
      <button className="pbar-add" title={t("newProject")} aria-label={t("newProject")} onClick={() => (onNew ? onNew() : go({ view: "projects" }))}>＋</button>
    </div>
  );
}
