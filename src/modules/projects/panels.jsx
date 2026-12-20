import React, { Suspense, lazy } from "react";
const RichText = lazy(() => import("../media/RichText.jsx"));
import { t } from "../../core/i18n.js";
import { COLORS, isoDay, todayIso, fmtDate } from "../../core/util.js";
import { passGates } from "../../core/gates.js";

export function InfoPanel({ project: p, patch, data, actions }) {
  return (
    <section className="panel">
      <h2>ℹ️ {t("overview")}</h2>
      <div className="form-grid">
        <label>{t("phase")}<input value={p.phase || ""} onChange={e => patch({ phase: e.target.value })} /></label>
        <label>{t("client")}<input value={p.client || ""} onChange={e => patch({ client: e.target.value })} /></label>
        <label>{t("grid")}<input value={p.grid || ""} onChange={e => patch({ grid: e.target.value })} /></label>
        <label>{t("framework")}<input value={p.framework || ""} onChange={e => patch({ framework: e.target.value })} /></label>
      </div>
      <label className="full">{t("folder")}
        <div className="inline wrap">
          <input className="grow" value={p.folderPath || ""} onChange={e => patch({ folderPath: e.target.value })} placeholder="D:\\Projects\\…" />
          <button onClick={async () => { const d = await window.pm.pickFolder(p.folderPath); if (d) patch({ folderPath: d }); }}>{t("pick")}</button>
          <button disabled={!p.folderPath} onClick={() => window.pm.openPath(p.folderPath)}>{t("open")}</button>
        </div>
      </label>
      <div className="full fld">
        <span className="fld-l">{t("description")}</span>
        <Suspense fallback={null}>
          <RichText key={p.id} compact value={p.description || ""} data={data} actions={actions} onChange={md => patch({ description: md })} placeholder={t("rtPlaceholder")}
            floats={p.descFloats || []} onFloats={f => patch({ descFloats: f })} />
        </Suspense>
      </div>
      <div className="colors">
        {COLORS.map(c => <button key={c} className={p.color === c ? "on" : ""} style={{ background: c }} onClick={() => patch({ color: c })} />)}
      </div>
    </section>
  );
}

// milestones: deadline (date) + when it was really submitted (submitted) → early / late in days
const dayDiff = (a, b) => Math.round((new Date(a + "T12:00") - new Date(b + "T12:00")) / 864e5);
export function MsDelta({ m }) {
  if (!m.date) return null;
  if (m.submitted) {
    const d = dayDiff(m.submitted, m.date);
    return <span className={"badge " + (d > 0 ? "late" : "ok")} title={t("msSubmitted") + " " + fmtDate(m.submitted)}>{d > 0 ? `+${d} ${t("msDays")}` : d < 0 ? `${d} ${t("msDays")}` : t("msOnTime")}</span>;
  }
  if (m.done) return <span className="badge ok">✓</span>;
  const left = dayDiff(m.date, todayIso());
  return <span className={"badge" + (left < 0 ? " late" : left <= 7 ? " soon" : "")}>{left < 0 ? t("msOverdue", { n: -left }) : left === 0 ? t("today") : t("msLeft", { n: left })}</span>;
}

export function MilestonesPanel({ project: p, patch, data, actions }) {
  const ms = (p.milestones || []).slice().sort((a, b) => (a.date || "9").localeCompare(b.date || "9"));
  const setMs = list => patch({ milestones: list });
  const upd = (id, o) => setMs(ms.map(x => (x.id === id ? { ...x, ...o } : x)));
  // submitting a milestone: the modules' gates (e.g. the completeness check) may warn first
  const submitting = (m, o) => !(m.done || m.submitted) && !!(o.done || o.submitted);
  const updGated = async (m, o) => { if (submitting(m, o) && !(await passGates("milestone", { project: p, milestone: m, data }, actions))) return; upd(m.id, o); };
  return (
    <section className="panel">
      <h2>🏁 {t("milestones")}</h2>
      <div className="ms">
        {ms.map(m => (
          <div key={m.id} className={"ms-row" + (m.done || m.submitted ? " done" : "")}>
            <input type="checkbox" title={t("msDone")} checked={!!(m.done || m.submitted)} onChange={e => updGated(m, e.target.checked ? { done: true, submitted: m.submitted || todayIso() } : { done: false, submitted: "" })} />
            <input className="ms-title" value={m.title} onChange={e => upd(m.id, { title: e.target.value })} />
            <MsDelta m={m} />
            <button className="ghost ms-del" onClick={() => setMs(ms.filter(x => x.id !== m.id))}>✕</button>
            <label className="ms-dl"><small>{t("msDeadline")}</small><input type="date" value={m.date || ""} onChange={e => upd(m.id, { date: e.target.value })} /></label>
            <label className="ms-sub"><small>{t("msSubmitted")}</small><input type="date" value={m.submitted || ""} onChange={e => updGated(m, { submitted: e.target.value, done: !!e.target.value })} /></label>
          </div>
        ))}
      </div>
      <button onClick={() => setMs([...ms, { id: "m" + Date.now(), title: "", date: isoDay(Date.now() + 14 * 864e5), submitted: "", done: false }])}>{t("addMilestone")}</button>
    </section>
  );
}

// Today: active projects with task progress
export function TodayProjects({ data, actions }) {
  return (
    <section className="panel">
      <h2>📁 {t("projects")}</h2>
      <div className="rows">
        {data.projects.filter(p => p.status === "active").map(p => {
          const ts = (data.tasks || []).filter(x => x.projectId === p.id);
          const done = ts.filter(x => x.status === "done").length;
          return (
            <div className="row click" key={p.id} onClick={() => actions.go({ view: "project", projectId: p.id })}>
              <span className="bar" style={{ background: p.color }} />
              <div className="row-tx"><b>{p.name}</b><small>{p.phase || "—"}</small></div>
              <div className="mini-prog"><i style={{ width: `${ts.length ? (100 * done) / ts.length : 0}%`, background: p.color }} /></div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// Today: open milestones of active / in-preparation projects (overdue first), tick them off right here
export function TodayMilestones({ data, actions }) {
  const today = todayIso();
  const list = data.projects
    .filter(p => p.status === "active" || p.status === "idea")
    .flatMap(p => (p.milestones || []).filter(m => !m.done && !m.submitted).map(m => ({ p, m })))
    .sort((a, b) => (a.m.date || "9").localeCompare(b.m.date || "9"));
  const tick = async (p, m) => {
    if (!(await passGates("milestone", { project: p, milestone: m, data }, actions))) return;
    await actions.saveProject({ ...p, milestones: (p.milestones || []).map(x => (x.id === m.id ? { ...x, done: true, submitted: x.submitted || todayIso() } : x)) });
  };
  return (
    <section className="panel">
      <h2>🏁 {t("milestones")} <em>{list.length}</em></h2>
      <div className="rows">
        {list.map(({ p, m }) => {
          return (
            <div className="row click" key={p.id + m.id} onClick={() => actions.go({ view: "project", projectId: p.id })}>
              <span className="bar" style={{ background: p.color }} />
              <input type="checkbox" title={t("msSubmitToday")} onClick={e => e.stopPropagation()} onChange={() => tick(p, m)} />
              <div className="row-tx"><b>{m.title || "—"}</b><small>{p.name}{p.status === "idea" ? " · " + t("st_idea") : ""}</small></div>
              <span className="muted ms-date">{m.date ? fmtDate(m.date) : "—"}</span>
              <MsDelta m={m} />
            </div>
          );
        })}
        {!list.length && <div className="empty">{t("nothing")}</div>}
      </div>
    </section>
  );
}
