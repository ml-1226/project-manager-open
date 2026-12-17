import React, { useEffect, useMemo, useState } from "react";
import { t } from "../../core/i18n.js";
import { todayIso, isoDay, DAY } from "../../core/util.js";
import { TaskCard, Kanban, TasksViewSwitch, FilterBar, PanelSwitch, useTaskFilter } from "./Tasks.jsx";

// Today: "My day" – the tasks you picked for today (drag a task here, or ☀ in the task); suggestions below
export function MyDay({ data, actions }) {
  const today = todayIso();
  const [over, setOver] = useState(false);
  const mine = data.tasks.filter(x => x.myDay === today).sort((a, b) => (a.status === "done") - (b.status === "done") || (b.priority ?? 1) - (a.priority ?? 1));
  const sugg = data.tasks.filter(x => x.status !== "done" && x.myDay !== today && ((x.due && x.due <= today) || x.status === "doing")).slice(0, 5);
  const done = mine.filter(x => x.status === "done").length;
  const set = (x, o) => actions.saveTask({ ...x, ...o });
  const drop = e => {
    e.preventDefault();
    setOver(false);
    const x = data.tasks.find(y => y.id === e.dataTransfer.getData("text/task"));
    if (x) set(x, { myDay: today });
  };
  return (
    <section className={"panel myday" + (over ? " over" : "")} onDragOver={e => (e.preventDefault(), setOver(true))} onDragLeave={() => setOver(false)} onDrop={drop}>
      <h2>☀ {t("myDay")} {mine.length > 0 && <em>{done}/{mine.length}</em>}</h2>
      {mine.length > 0 && <div className="prog"><i style={{ width: `${(100 * done) / mine.length}%` }} /></div>}
      <div className="md-list">
        {mine.map(x => {
          const p = data.projects.find(y => y.id === x.projectId);
          return (
            <div key={x.id} className={"md-row" + (x.status === "done" ? " done" : "")}>
              <input type="checkbox" checked={x.status === "done"} onChange={e => set(x, { status: e.target.checked ? "done" : "todo" })} />
              <span className="md-t" onClick={() => actions.editTask(x)}>{x.title}</span>
              {p && <i className="md-p" style={{ background: p.color }} title={p.name} />}
              <button className="ghost sm" title={t("myDayRemove")} onClick={() => set(x, { myDay: "" })}>✕</button>
            </div>
          );
        })}
        {!mine.length && <div className="empty md-empty">{t("myDayEmpty")}</div>}
      </div>
      {sugg.length > 0 && <>
        <h3>{t("myDaySugg")}</h3>
        {sugg.map(x => (
          <div key={x.id} className="md-row sugg">
            <button className="ghost sm" title={t("myDayAdd")} onClick={() => set(x, { myDay: today })}>☀＋</button>
            <span className="md-t" onClick={() => actions.editTask(x)}>{x.title}</span>
            {x.due && x.due < today && <small className="late">{t("overdue")}</small>}
          </div>
        ))}
      </>}
    </section>
  );
}

// Today: my tasks (due / doing) + next 7 days
export function TodayTasks({ data, actions }) {
  const today = todayIso();
  const week = isoDay(Date.now() + 7 * DAY);
  const open = data.tasks.filter(x => x.status !== "done");
  const now = open.filter(x => x.due && x.due <= today);
  const soon = open.filter(x => x.due && x.due > today && x.due <= week).sort((a, b) => a.due.localeCompare(b.due));
  const doing = open.filter(x => x.status === "doing" && !now.includes(x));
  const soonList = soon.filter(x => !doing.includes(x));
  // everything else that is still open – no due date or due later (so the panel never looks empty while work exists)
  const later = open.filter(x => !now.includes(x) && !doing.includes(x) && !soonList.includes(x))
    .sort((a, b) => (a.due || "9").localeCompare(b.due || "9") || (b.priority || 0) - (a.priority || 0));
  return (
    <section className="panel">
      <h2>☑️ {t("myTasks")} <em>{now.length + doing.length}</em></h2>
      <div className="stack">
        {[...now, ...doing].map(x => <TaskCard key={x.id} task={x} data={data} actions={actions} showProject />)}
        {!now.length && !doing.length && <div className="empty">{t("nothing")}</div>}
      </div>
      <h3>{t("upcoming")}</h3>
      <div className="stack">
        {soonList.map(x => <TaskCard key={x.id} task={x} data={data} actions={actions} showProject />)}
        {!soonList.length && <div className="empty">{t("nothing")}</div>}
      </div>
      {later.length > 0 && <>
        <h3>{t("tasksLater")} <em className="muted">{later.length}</em></h3>
        <div className="stack">
          {later.map(x => <TaskCard key={x.id} task={x} data={data} actions={actions} showProject />)}
        </div>
      </>}
    </section>
  );
}

// Project → Tasks tab
export function ProjectTasks({ data, actions, project, route }) {
  useEffect(() => {
    const task = route.taskId && data.tasks.find(x => x.id === route.taskId);
    if (task) actions.editTask(task);
  }, [route.taskId]); // eslint-disable-line
  const mine = useMemo(() => data.tasks.filter(x => x.projectId === project.id), [data.tasks, project.id]);
  const { f, setF, list, total } = useTaskFilter(mine, data);
  return (
    <>
      <div className="tab-bar"><TasksViewSwitch /><span className="hide-md" title={t("ixPanelTip")}><PanelSwitch /></span></div>
      <FilterBar f={f} setF={setF} data={data} actions={actions} total={total} shown={list.length} />
      <Kanban tasks={list} data={data} actions={actions} projectId={project.id} />
    </>
  );
}

// Project card: progress of tasks
export function TaskCardStats({ data, project }) {
  const ts = data.tasks.filter(x => x.projectId === project.id);
  const open = ts.filter(x => x.status !== "done");
  const late = open.filter(x => x.due && x.due < todayIso()).length;
  const done = ts.length - open.length;
  return (
    <>
      <div className="prog"><i style={{ width: `${ts.length ? (100 * done) / ts.length : 0}%`, background: project.color }} /></div>
      <div className="pcard-stats">
        <span>☑️ {open.length} {t("openTasks")}{late ? <b className="late"> · {late} {t("overdue")}</b> : ""}</span>
        <span>{done}/{ts.length} {t("progress")}</span>
      </div>
    </>
  );
}
