import React, { useEffect, useMemo, useState } from "react";
import { t } from "../../core/i18n.js";
import { Empty } from "../../core/ui.jsx";
import { todayIso, isoDay, DAY } from "../../core/util.js";
import { useLimit } from "../../core/more.jsx";
import { undoable } from "../../core/undo.js";
import { useBoxes, isArranged } from "../../core/Boxes.jsx";
import { ProjectMark } from "../../core/ProjectMark.jsx";
import { setOrder as setSelOrder } from "./bulk.js";
import { TaskCard, Kanban, BulkBar, TasksViewSwitch, FilterBar, PanelSwitch, useTaskFilter } from "./Tasks.jsx";

// Today: "My day" – the tasks you picked for today (drag a task here, or ☀ in the task); suggestions below
export function MyDay({ data, actions }) {
  const today = todayIso();
  const [over, setOver] = useState(false);
  const mine = data.tasks.filter(x => x.myDay === today).sort((a, b) => (a.status === "done") - (b.status === "done") || (b.priority ?? 1) - (a.priority ?? 1));
  const sugg = data.tasks.filter(x => x.status !== "done" && x.myDay !== today && ((x.due && x.due <= today) || x.status === "doing")).slice(0, 5);
  const done = mine.filter(x => x.status === "done").length;
  const set = (x, o) => actions.saveTask({ ...x, ...o });
  // default layout: the tile shows up once a task is in it (☀ in a task, or "Accept the plan"); an arranged or unlocked layout keeps it always
  const bx = useBoxes("today");
  if (!mine.length && bx.locked && !isArranged(bx)) return null;
  const drop = e => {
    e.preventDefault();
    setOver(false);
    const x = data.tasks.find(y => y.id === e.dataTransfer.getData("text/task"));
    if (x) undoable(x.title, () => set(x, { myDay: today }), { ctx: actions, msg: "☀ " + t("myDay") + ": " + x.title });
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
              {p && <span className="md-p" title={p.name}><ProjectMark p={p} /></span>}
              <button className="ghost sm" title={t("myDayRemove")} onClick={() => undoable(x.title, () => set(x, { myDay: "" }), { ctx: actions, msg: "☀ " + t("myDayRemove") + ": " + x.title })}>✕</button>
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
  // one pass; Sets instead of list.includes (was quadratic in the number of open tasks)
  const { now, doing, soonList, later } = useMemo(() => {
    const now = [], doing = [], soonList = [], later = [];
    for (const x of data.tasks) {
      if (x.status === "done") continue;
      if (x.due && x.due <= today) now.push(x);
      else if (x.status === "doing") doing.push(x);
      else if (x.due && x.due <= week) soonList.push(x);
      else later.push(x);
    }
    soonList.sort((a, b) => a.due.localeCompare(b.due));
    // everything else that is still open – no due date or due later (so the panel never looks empty while work exists)
    later.sort((a, b) => (a.due || "9").localeCompare(b.due || "9") || (b.priority || 0) - (a.priority || 0));
    return { now, doing, soonList, later };
  }, [data.tasks, today, week]);
  const [nowShown, nowMore] = useLimit(useMemo(() => [...now, ...doing], [now, doing]), 30);
  const [soonShown, soonMore] = useLimit(soonList, 30);
  const [laterShown, laterMore] = useLimit(later, 15);
  const orderKey = [...nowShown, ...soonShown, ...laterShown].map(x => x.id).join(",");
  useEffect(() => { setSelOrder(orderKey ? orderKey.split(",") : []); }, [orderKey]);
  return (
    <section className="panel">
      <BulkBar data={data} actions={actions} />
      <h2>☑️ {t("myTasks")} <em>{now.length + doing.length}</em></h2>
      <div className="stack">
        {nowShown.map(x => <TaskCard key={x.id} task={x} data={data} actions={actions} showProject />)}
        {nowMore}
        {!now.length && !doing.length && <Empty title={t("em_tasks_t")} hint={t("em_tasks_h")} actions={actions.quickAdd ? [{ label: "＋ " + t("em_newTask"), primary: true, onClick: () => actions.quickAdd() }] : []} />}
      </div>
      <h3>{t("upcoming")}</h3>
      <div className="stack">
        {soonShown.map(x => <TaskCard key={x.id} task={x} data={data} actions={actions} showProject />)}
        {soonMore}
        {!soonList.length && <Empty title={t("em_soon_t")} hint={t("em_soon_h")} />}
      </div>
      {later.length > 0 && <>
        <h3>{t("tasksLater")} <em className="muted">{later.length}</em></h3>
        <div className="stack">
          {laterShown.map(x => <TaskCard key={x.id} task={x} data={data} actions={actions} showProject />)}
          {laterMore}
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
