// Docked task panel: click a card and the task opens on the right of the board, edits save by themselves,
// Alt+↑ / Alt+↓ step through the tasks of the board. Narrow windows keep using the modal (see inspector.js).
import React, { useEffect, useState } from "react";
import { t } from "../../core/i18n.js";
import { ask } from "../../core/dialog.jsx";
import { STATUSES, PCOL, todayIso } from "../../core/util.js";
import { useRecord } from "../../core/useRecord.js";
import { TaskFields } from "./Tasks.jsx";
import { useInspected, openInspector, closeInspector, neighbour, panelFits } from "./inspector.js";
import { loggedHours, estHours } from "./filter.js";
import { escDepth } from "../../core/useEsc.js";

const fmtH = h => String(Math.round(h * 100) / 100).replace(".", ",");

function Panel({ task, data, actions }) {
  const save = async v => {
    if (!v.title?.trim()) return; // an empty title is not saved
    await actions.saveTask({ ...v, title: v.title.trim() });
    setSavedAt(Date.now());
  };
  const [savedAt, setSavedAt] = useState(0);
  const [f, patch, flush] = useRecord(task, save, 600);
  const set = (k, v) => patch({ [k]: v });
  const est = estHours(f.est), logged = loggedHours(data.time, f.id);
  const pct = est ? Math.min(100, (100 * logged) / est) : 0;
  const followers = data.tasks.filter(x => x.after === f.id && x.status !== "done");
  const go = async step => { const id = neighbour(f.id, step); if (id) { await flush(); openInspector(id); } };
  const checks = String(f.notes || "").split("\n").filter(l => /^\s*[-*]\s\[( |x)\]/i.test(l));
  const checked = checks.filter(l => /\[x\]/i.test(l)).length;
  useEffect(() => {
    const k = e => {
      if (e.altKey && (e.key === "ArrowDown" || e.key === "ArrowUp")) { e.preventDefault(); go(e.key === "ArrowDown" ? 1 : -1); }
      // Esc closes the panel, but not a dialog / menu that is open above it
      else if (e.key === "Escape" && !e.defaultPrevented && !escDepth() && !document.querySelector(".overlay, .menu-pop, .dlg")) { flush().finally(closeInspector); }
    };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }); // eslint-disable-line
  const del = async () => { if (await ask(t("deleteConfirm"))) { closeInspector(); await actions.deleteTask(f.id); } };
  return (
    <aside className="inspector" aria-label={f.title}>
      <header className="ix-head">
        <button className="ghost sm" title={t("ixPrev")} disabled={!neighbour(f.id, -1)} onClick={() => go(-1)}>↑</button>
        <button className="ghost sm" title={t("ixNext")} disabled={!neighbour(f.id, 1)} onClick={() => go(1)}>↓</button>
        <span className="muted ix-saved">{savedAt ? "✓ " + t("ixSaved") : ""}</span>
        <span className="sp" />
        <button className="ghost sm" title={t("ixClose")} onClick={() => flush().finally(closeInspector)}>✕</button>
      </header>
      <div className="ix-body">
        <textarea className="ix-title" rows={1} value={f.title || ""} placeholder={t("title")} onChange={e => set("title", e.target.value.replace(/\n/g, " "))} onKeyDown={e => e.key === "Enter" && e.preventDefault()} />
        <div className="ix-status" role="group" aria-label={t("status")}>
          {STATUSES.map(s => <button key={s} className={"s-" + s + (f.status === s ? " on" : "")} onClick={() => patch({ status: s }, true)}>{t("s_" + s)}</button>)}
        </div>
        <div className="ix-prio" role="group" aria-label={t("priority")}>
          {[3, 2, 1, 0].map(p => <button key={p} className={(f.priority ?? 1) === p ? "on" : ""} title={t("p" + p)} onClick={() => patch({ priority: p }, true)}><i style={{ background: PCOL[p] }} />{t("p" + p)}</button>)}
        </div>
        {checks.length > 0 && <div className="task-prog"><i style={{ width: `${(100 * checked) / checks.length}%` }} /><span>{checked}/{checks.length}</span></div>}
        <section className="ix-time">
          <div className="ix-time-h"><b>⏱ {t("ixLogged")}</b><span className={logged > est && est ? "late" : ""}>{fmtH(logged)} h {est ? t("ixOf", { e: fmtH(est) }) : <em className="muted">· {t("ixNoEst")}</em>}</span></div>
          {est > 0 && <div className={"prog" + (logged > est ? " over" : "")}><i style={{ width: pct + "%" }} /></div>}
          <div className="inline">
            {actions.logTime && <button className="sm" onClick={() => actions.logTime({ projectId: f.projectId, taskId: f.id, note: f.title })}>＋ {t("ixAddLog")}</button>}
            {actions.startTimer && <button className="sm ghost" title={t("hrTimerTask")} onClick={() => actions.startTimer({ projectId: f.projectId, taskId: f.id, note: f.title })}>▶ ⏱</button>}
            {est > 0 && logged > est && <span className="late">{t("ixOver")} +{fmtH(logged - est)} h</span>}
          </div>
        </section>
        <TaskFields f={f} set={set} data={data} actions={actions} panel />
        {followers.length > 0 && (
          <section className="ix-follow">
            <b>⛓ {t("ixFollow")}</b>
            {followers.map(x => <button key={x.id} className="ghost sm" onClick={() => openInspector(x.id)}>{x.title}{x.due ? " · " + x.due : ""}</button>)}
          </section>
        )}
      </div>
      <footer className="ix-foot">
        {f.status !== "done"
          ? <button className="primary sm" onClick={() => patch({ status: "done" }, true)}>✓ {t("ixDone")}</button>
          : <button className="sm" onClick={() => patch({ status: "todo" }, true)}>↺ {t("ixReopen")}</button>}
        <button className={"ghost sm" + (f.myDay === todayIso() ? " on" : "")} title={t("myDayAdd")} onClick={() => patch({ myDay: f.myDay === todayIso() ? "" : todayIso() }, true)}>☀</button>
        {actions.history && <button className="ghost sm" title={t("hiBtn")} onClick={() => actions.history("tasks", f.id)}>🕘</button>}
        <span className="sp" />
        <button className="ghost danger sm" title={t("delete")} onClick={del}>🗑</button>
      </footer>
    </aside>
  );
}

/** floating view of the tasks module: renders the panel as a column of the app (right of the page) */
export default function TaskInspector({ data, actions }) {
  const id = useInspected();
  const [wide, setWide] = useState(panelFits());
  useEffect(() => { const r = () => setWide(panelFits()); addEventListener("resize", r); return () => removeEventListener("resize", r); }, []);
  const task = id && (data.tasks || []).find(x => x.id === id);
  // the task was deleted elsewhere → close
  useEffect(() => { if (id && !task) closeInspector(); }, [id, !!task]); // eslint-disable-line
  const shown = !!task && wide;
  // other floating widgets (calculator, cat, reminders) make room for the panel
  useEffect(() => { document.documentElement.classList.toggle("has-ix", shown); return () => document.documentElement.classList.remove("has-ix"); }, [shown]);
  if (!shown) return null;
  return <Panel key={task.id} task={task} data={data} actions={actions} />;
}
