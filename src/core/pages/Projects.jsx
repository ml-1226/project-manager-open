import React, { useState } from "react";
import { t } from "../i18n.js";

import { registry } from "../registry.js";
import { ProjectMark } from "../ProjectMark.jsx";
import { ViewSort, usePref, cmpText, Empty } from "../ui.jsx";

export const PSTAT = ["idea", "active", "hold", "done"];

// Project cards; modules add the sums on top, the columns and the parts of a card, and further sort orders
export default function Projects({ data, actions }) {
  const [f, setF] = useState("open");
  const [view, setView] = usePref("projects-view", "list");
  const [sort, setSort] = usePref("projects-sort", "name");
  const [dir, setDir] = usePref("projects-dir", "asc");
  const next = p => [...(p.milestones || []).filter(m => !m.done && m.date).map(m => m.date), ...data.tasks.filter(x => x.projectId === p.id && x.status !== "done" && x.due).map(x => x.due)].sort()[0] || "";
  const cmp = { name: (a, b) => cmpText(a.name, b.name), status: (a, b) => PSTAT.indexOf(a.status) - PSTAT.indexOf(b.status) || cmpText(a.name, b.name),
    updated: (a, b) => (b.updated || b.created || 0) - (a.updated || a.created || 0), deadline: (a, b) => cmpText(next(a), next(b)) }[sort] || registry.projectSorts.find(s => s.id === sort)?.cmp(data) || (() => 0);
  const list = data.projects.filter(p => (f === "open" ? p.status !== "done" : f === "all" ? true : p.status === f)).sort((a, b) => (dir === "desc" ? -1 : 1) * cmp(a, b));
  const create = () => actions.newProject();
  const mode = view === "grid" ? "grid" : "list";
  const parts = (key, p) => registry[key].map(c => <c.view key={c.module + c.order} data={data} actions={actions} project={p} />);
  return (
    <div className="page">
      <div className="page-head">
        <h1>{t("projects")}</h1>
        <select className="sm" value={f} onChange={e => setF(e.target.value)}>
          {["open", ...PSTAT, "all"].map(s => <option key={s} value={s}>{s === "open" ? t("prOpen") : s === "all" ? t("all") : t("st_" + s)}</option>)}
        </select>
        <ViewSort views={[{ id: "list", icon: "☰", label: t("vList") }, { id: "grid", icon: "▦", label: t("vGrid") }]} view={mode} setView={setView}
          sorts={[{ id: "name", label: t("sName") }, { id: "status", label: t("sStatus") }, { id: "deadline", label: t("sDeadline") }, { id: "updated", label: t("sUpdated") }, ...registry.projectSorts.map(s => ({ id: s.id, label: t(s.label) }))]} sort={sort} setSort={setSort} dir={dir} setDir={setDir} />
        <span className="sp" />
        <button className="primary" onClick={create}>+ {t("newProject")}</button>
      </div>
      {registry.projectSummary.map(c => <c.view key={c.module + c.order} data={data} actions={actions} projects={list} />)}
      {!list.length && (data.projects.length
        ? <Empty big cat title={t("em_pfilter_t")} hint={t("em_pfilter_h")} actions={[{ label: t("em_pfilter_all"), primary: true, onClick: () => setF("all") }, { label: "+ " + t("newProject"), onClick: create }]} />
        : <Empty big cat title={t("em_pnone_t")} hint={t("em_pnone_h")} actions={[{ label: "+ " + t("newProject"), primary: true, onClick: create }]} />)}
      <div className={"pgrid" + (mode === "grid" ? "" : " plist")}>
        {list.map(p => (
          <div key={p.id} className="pcard" data-drop data-drop-project={p.id} onClick={() => actions.go({ view: "project", projectId: p.id })}>
            <div className="pcard-band" style={{ background: p.color }} />
            <div className="pcard-head">
              <span className="pcard-t"><ProjectMark p={p} tile /><b>{p.name}</b></span>
              <span className={"badge st-" + p.status}>{t("st_" + p.status)}</span>
            </div>
            <div className="pcard-sub">{[p.phase, p.grid, p.framework].filter(Boolean).join(" · ") || "—"}</div>
            {parts("projectColumns", p)}
            <div className="pcard-parts">{parts("projectCard", p)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
