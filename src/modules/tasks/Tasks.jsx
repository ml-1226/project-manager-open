import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { api } from "../../core/api.js";
import { LinkChips } from "../../core/Links.jsx";
import { t, loc } from "../../core/i18n.js";
import { STATUSES, PCOL, dueLabel, todayIso, byId } from "../../core/util.js";
import { useLimit } from "../../core/more.jsx";
import { nextDue } from "../../core/dates.js";
import { usePref, ViewSort } from "../../core/ui.jsx";
import { ask } from "../../core/dialog.jsx";
import { undoable } from "../../core/undo.js";
import { applyFilter, activeCount, isActive, EMPTY, DUES, loggedHours, estHours } from "./filter.js";
import { openInspector, useInspected, setInspectorOrder, panelOn } from "./inspector.js";
import Presets from "../../core/Presets.jsx";
import { TagField } from "../../core/TagField.jsx";
import { tagsOf, vocabulary } from "../../core/tags.js";
import { getSel, subSel, setSel, clearSel, setOrder as setSelOrder, getOrder, toggleSel, rangeSel, toggleMany, DUE_KINDS, dueFor, tagsIn, tagPatch, planBulk } from "./bulk.js";
import { registry } from "../../core/registry.js";
import { ProjectMark } from "../../core/ProjectMark.jsx";

// description on the card: plain lines + "- [ ]" checklist items you can tick right on the card
function TaskNotes({ task, actions }) {
  const lines = String(task.notes || "").split("\n").filter(l => l.trim());
  if (!lines.length) return null;
  const checks = lines.filter(l => /^\s*[-*]\s\[( |x)\]/i.test(l));
  const toggle = (e, idx) => {
    e.stopPropagation();
    let n = -1;
    const notes = String(task.notes).replace(/^(\s*[-*]\s\[)( |x)(\])/gim, (m, a, x, b) => (++n === idx ? a + (x === " " ? "x" : " ") + b : m));
    actions.saveTask({ ...task, notes });
  };
  let ci = -1;
  return (
    <div className="task-notes">
      {checks.length > 0 && <div className="task-prog"><i style={{ width: `${(100 * checks.filter(l => /\[x\]/i.test(l)).length) / checks.length}%` }} /><span>{checks.filter(l => /\[x\]/i.test(l)).length}/{checks.length}</span></div>}
      {lines.slice(0, 8).map((l, i) => {
        const m = l.match(/^\s*[-*]\s\[( |x)\]\s?(.*)$/i);
        if (m) {
          const k = ++ci;
          return (
            <label key={i} className={"task-check" + (m[1] !== " " ? " done" : "")} onClick={e => e.stopPropagation()}>
              <input type="checkbox" checked={m[1] !== " "} onChange={e => toggle(e, k)} /> <span>{m[2]}</span>
            </label>
          );
        }
        return <div key={i} className="task-line">{l.replace(/^\s*[-*]\s/, "• ")}</div>;
      })}
      {lines.length > 8 && <div className="task-line muted">… +{lines.length - 8}</div>}
    </div>
  );
}

// multi-select of task cards (Ctrl / Shift + click) shared by every board on the page
const useSel = () => useSyncExternalStore(subSel, getSel);
export const REPEATS = ["", "day", "workday", "week", "2week", "month", "quarter", "year"];
// reminder / snooze: in 1 h, this afternoon, tomorrow morning, Monday morning
export const SNOOZE = ["1h", "3h", "pm", "tomorrow", "monday"];
export function snoozeAt(k, now = new Date()) {
  const d = new Date(now);
  if (k === "1h") return d.getTime() + 36e5;
  if (k === "3h") return d.getTime() + 3 * 36e5;
  if (k === "pm") { d.setHours(d.getHours() >= 15 ? d.getHours() + 1 : 15, d.getHours() >= 15 ? d.getMinutes() : 0, 0, 0); return d.getTime(); }
  if (k === "tomorrow") { d.setDate(d.getDate() + 1); d.setHours(8, 0, 0, 0); return d.getTime(); }
  if (k === "monday") { d.setDate(d.getDate() + (((8 - d.getDay()) % 7) || 7)); d.setHours(8, 0, 0, 0); return d.getTime(); }
  return null;
}

/** floating cards for due task reminders: done / snooze / dismiss (the desktop notification comes from remind) */
export function TaskReminders({ data, actions }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(i); }, []);
  const due = (data.tasks || []).filter(x => x.remindAt && x.remindAt <= now && x.status !== "done").slice(0, 3);
  if (!due.length) return null;
  const save = (x, o) => actions.saveTask({ ...x, ...o });
  return (
    <div className="rem-stack">
      {due.map(x => (
        <div key={x.id} className="rem-card">
          <b onClick={() => actions.editTask(x)}>🔔 {x.title}</b>
          <div className="inline">
            <button className="sm primary" onClick={() => save(x, { status: "done", remindAt: null })}>✓ {t("remDone")}</button>
            {SNOOZE.slice(0, 4).map(k => <button key={k} className="sm ghost" onClick={() => save(x, { remindAt: snoozeAt(k) })}>{t("sn_" + k)}</button>)}
            <button className="sm ghost" title={t("remClear")} onClick={() => save(x, { remindAt: null })}>✕</button>
          </div>
        </div>
      ))}
    </div>
  );
}
export { nextDue };

export function TaskCard({ task, data, actions, showProject }) {
  const p = byId(data.projects).get(task.projectId);
  const due = dueLabel(task.status === "done" ? "" : task.due);
  const sel = useSel();
  const on = sel.has(task.id);
  const open = useInspected() === task.id;
  const est = estHours(task.est), logged = est ? loggedHours(data.time, task.id) : 0;
  return (
    <div className={"card task" + (task.status === "done" ? " done" : "") + (on ? " picked" : "") + (sel.size ? " selecting" : "") + (open ? " inspected" : "")} style={{ "--pc": p?.color }} draggable
      onDragStart={e => {
        e.dataTransfer.setData("text/task", task.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      onClick={e => {
        if (e.shiftKey && sel.size) return rangeSel(task.id);
        if (e.ctrlKey || e.metaKey || e.shiftKey || sel.size) return toggleSel(task.id);
        actions.editTask(task);
      }}>
      <input type="checkbox" className="pick-cb" checked={on} title={t("bkPick")} aria-label={t("bkPick")}
        onClick={e => { e.stopPropagation(); e.shiftKey && sel.size ? rangeSel(task.id) : toggleSel(task.id); }} onChange={() => {}} />
      <div className="task-top">
        <span className="prio" style={{ background: PCOL[task.priority ?? 1] }} title={t("p" + (task.priority ?? 1))} />
        <b>{task.title}</b>
      </div>
      <div className="task-meta">
        {showProject && p && <span className="chip"><ProjectMark p={p} />{p.name}</span>}
        {due.text && <span className={"due " + due.cls}>📅 {due.text}</span>}
        {task.mail && <span className="chip" title={task.mail.subject}>✉️</span>}
        {tagsOf(task.tags).slice(0, 3).map(g => <span key={g} className="tag mini">#{g}</span>)}
        {task.repeat && <span className="chip" title={t("rp_" + task.repeat)}>🔁</span>}
        {(task.links || []).length > 0 && <span className="chip" title={t("lkTitle")}>🔗 {task.links.length}</span>}
        {est > 0 && task.status !== "done" && <span className={"chip" + (logged > est ? " over" : "")} title={t("ixLogged")}>⏱ {logged}/{est} h</span>}
      </div>
      {task.status !== "done" && <TaskNotes task={task} actions={actions} />}
    </div>
  );
}

// List (default): the statuses under each other. Grid: columns side by side – as many as fit, so a narrow
// window falls back to fewer columns / one column instead of scrolling sideways. Shared by all task boards.
export const useTasksView = () => usePref("tasks-view", "list");
/**
 * Change the tasks in `list` at once. `patchOf(task)` gives the change for one task (so "postpone by a week" can depend on
 * the task's own date). Tasks that would not change are skipped; one Ctrl+Z takes the whole change back.
 */
export async function applyBulk(list, data, actions, patchOf) {
  // repeating tasks that get done and tasks that others follow go through saveTask (next occurrence, shifting);
  // they first, so that a date set here wins over a shifted one
  const { special, rest, skipped } = planBulk(list, data.tasks, patchOf);
  const n = special.length + rest.length;
  if (!n) return actions.toast(t("bkNone"));
  const msg = "✓ " + t("bkDone", { n }) + (skipped ? " · " + t("bkSame", { n: skipped }) : "");
  await undoable(t("bkDone", { n }), async () => {
    for (const x of special) await actions.saveTask(x);
    if (rest.length) await api.upsert("tasks", rest);
    await actions.refresh();
  }, { ctx: actions, msg });
}

/** bar over the boards while tasks are selected: status, priority, due date, project, tags, My day, delete */
export function BulkBar({ data, actions }) {
  const sel = useSel();
  const [tag, setTag] = useState("");
  useEffect(() => { const k = e => e.key === "Escape" && clearSel(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  useEffect(() => () => clearSel(), []);
  const list = useMemo(() => data.tasks.filter(x => sel.has(x.id)), [data.tasks, sel]);
  const have = useMemo(() => tagsIn(list), [list]);
  const vocab = useMemo(() => vocabulary(data).slice(0, 40), [data]);
  if (!list.length) return null;
  const set = o => applyBulk(list, data, actions, () => o);
  const today = todayIso();
  const addTag = async () => {
    const v = tag.trim().replace(/^#/, "");
    if (!v) return;
    setTag("");
    await applyBulk(list, data, actions, tagPatch("add", v));
  };
  return (
    <div className="bulk-bar" role="toolbar" aria-label={t("bkSel", { n: list.length })}>
      <b>{t("bkSel", { n: list.length })}</b>
      <select value="" aria-label={t("status")} onChange={e => e.target.value && set({ status: e.target.value })}><option value="">{t("status")}…</option>{STATUSES.map(s => <option key={s} value={s}>{t("s_" + s)}</option>)}</select>
      <select value="" aria-label={t("priority")} onChange={e => e.target.value !== "" && set({ priority: Number(e.target.value) })}><option value="">{t("priority")}…</option>{[3, 2, 1, 0].map(p => <option key={p} value={p}>{t("p" + p)}</option>)}</select>
      <select value="" aria-label={t("bkDue")} onChange={e => e.target.value && applyBulk(list, data, actions, x => ({ due: dueFor(e.target.value, x.due, today) }))}>
        <option value="">📅 {t("bkDue")}…</option>
        {DUE_KINDS.map(k => <option key={k} value={k}>{t("bkd_" + k)}</option>)}
      </select>
      <label className="bk-due" title={t("bkDate")}><input type="date" aria-label={t("bkDate")} onChange={e => e.target.value && set({ due: e.target.value })} /></label>
      <select value="" aria-label={t("project")} onChange={e => e.target.value && set({ projectId: e.target.value === "-" ? "" : e.target.value })}><option value="">{t("project")}…</option><option value="-">{t("noProject")}</option>{data.projects.filter(p => p.status !== "done").map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
      <input className="bk-tag" list="bk-tags" value={tag} placeholder={"＋ " + t("bkTagAdd")} aria-label={t("bkTagAdd")} onChange={e => setTag(e.target.value)} onKeyDown={e => e.key === "Enter" && (e.preventDefault(), addTag())} />
      <datalist id="bk-tags">{vocab.map(v => <option key={v.tag} value={v.tag} />)}</datalist>
      {have.length > 0 && <select value="" aria-label={t("bkTagDel")} onChange={e => e.target.value && applyBulk(list, data, actions, tagPatch("del", e.target.value))}><option value="">− {t("bkTagDel")}…</option>{have.map(g => <option key={g} value={g}>#{g}</option>)}</select>}
      <button className="ghost" onClick={() => set({ myDay: today })}>☀ {t("myDay")}</button>
      <button className="ghost danger" title={t("delete")} onClick={async () => { if (await ask(t("bkDelQ", { n: list.length }))) { await api.remove("tasks", list.map(x => x.id)); clearSel(); await actions.refresh(); } }}>🗑</button>
      <span className="sp" />
      <button className="ghost" onClick={() => setSel(new Set(getOrder().filter(id => data.tasks.some(x => x.id === id && x.status !== "done"))))}>{t("bkAll")}</button>
      <button className="ghost" title={t("bkClear")} aria-label={t("bkClear")} onClick={clearSel}>✕</button>
    </div>
  );
}

export function TasksViewSwitch() {
  const [view, setView] = useTasksView();
  return <ViewSort views={[{ id: "list", icon: "☰", label: t("vList") }, { id: "grid", icon: "▦", label: t("vGrid") }]} view={view} setView={setView} />;
}

// Kanban: To do / Doing / Waiting / Done, drag & drop between the status sections
export function Kanban({ tasks, data, actions, projectId, showProject }) {
  const [view] = useTasksView();
  const [over, setOver] = useState("");
  const [adding, setAdding] = useState("");
  const cmp = (a, b) => (b.priority ?? 1) - (a.priority ?? 1) || (a.due || "9").localeCompare(b.due || "9") || (a.order || 0) - (b.order || 0);
  // one pass over the tasks, then one sort per column (every column used to filter + sort the whole list again)
  const cols = useMemo(() => {
    const m = Object.fromEntries(STATUSES.map(s => [s, []]));
    for (const x of tasks) (m[x.status] || (m[x.status] = [])).push(x);
    for (const s of STATUSES) m[s].sort(cmp);
    return m;
  }, [tasks]);
  // the task panel steps through the tasks in the order of this board
  useEffect(() => { setInspectorOrder(STATUSES.flatMap(s => cols[s].map(x => x.id))); }, [cols]);
  // the selection knows the cards of this board (Shift+click range, "select all", and no selected task hides behind a filter)
  useEffect(() => { setSelOrder(STATUSES.flatMap(s => cols[s].map(x => x.id))); }, [cols]);
  const drop = async (status, e) => {
    e.preventDefault();
    setOver("");
    const id = e.dataTransfer.getData("text/task");
    const task = byId(data.tasks).get(id);
    // a picked card dragged = all picked cards move with it
    const picked = getSel();
    if (task && picked.has(id) && picked.size > 1) return applyBulk(data.tasks.filter(x => picked.has(x.id)), data, actions, () => ({ status, order: Date.now() }));
    if (task && task.status !== status) await undoable(task.title, () => actions.saveTask({ ...task, status, order: Date.now() }), { ctx: actions, msg: "✓ " + t("s_" + status) + ": " + task.title });
  };
  return (
    <>
    <BulkBar data={data} actions={actions} />
    <div className={"kanban " + (view === "grid" ? "k-grid" : "k-list")}>
      {STATUSES.map(s => (
        <KanbanCol key={s} s={s} all={cols[s]} reset={projectId || ""} over={over} setOver={setOver} drop={drop} adding={adding} setAdding={setAdding} actions={actions} data={data} projectId={projectId} showProject={showProject} />
      ))}
    </div>
    </>
  );
}

// a column shows its first 40 cards (the Done column grows for years); "Show more" adds the next ones
function KanbanCol({ s, all, reset, over, setOver, drop, adding, setAdding, data, actions, projectId, showProject }) {
  const [list, more] = useLimit(all, 40, reset);
  const picked = useSel();
  return (
    <section className={"col col-" + s + (over === s ? " over" : "")} onDragOver={e => (e.preventDefault(), setOver(s))} onDragLeave={() => setOver("")} onDrop={e => drop(s, e)}>
      <header>
        <span className={"dot s-" + s} />{t("s_" + s)}<em>{all.length}</em>
        {all.length > 0 && <input type="checkbox" className="col-pick" title={t("bkColumn")} aria-label={t("bkColumn")} checked={all.every(x => picked.has(x.id))} onChange={() => toggleMany(all.map(x => x.id))} />}
      </header>
      <div className="col-list">
        {list.map(task => <TaskCard key={task.id} task={task} data={data} actions={actions} showProject={showProject} />)}
        {more}
        {s !== "done" && (adding === s ? (
          <input className="add-inline" autoFocus placeholder={t("quickAdd")}
            onBlur={() => setAdding("")}
            onKeyDown={async e => {
              if (e.key === "Escape") setAdding("");
              if (e.key === "Enter" && e.target.value.trim()) {
                await actions.saveTask({ title: e.target.value.trim(), status: s, priority: 1, projectId: projectId || "", order: Date.now() });
                e.target.value = "";
              }
            }} />
        ) : <button className="add-btn" onClick={() => setAdding(s)}>+ {t("newTask")}</button>)}
      </div>
    </section>
  );
}

/** search + chips over the board; combines with the project filter; views can be saved (Presets) */
export function FilterBar({ f, setF, data, actions, total, shown }) {
  const set = o => setF({ ...f, ...o });
  const tog = (k, v) => set({ [k]: f[k] === v ? "" : v });
  const prio = p => set({ prios: f.prios.includes(p) ? f.prios.filter(x => x !== p) : [...f.prios, p] });
  const on = isActive(f);
  return (
    <div className={"tf-bar" + (on ? " on" : "")}>
      <input className="tf-q" type="search" value={f.q} placeholder={"🔍 " + t("tfSearch")} onChange={e => set({ q: e.target.value })} onKeyDown={e => e.key === "Escape" && set({ q: "" })} />
      <div className="tf-chips" role="group" aria-label={t("tfDue")}>
        {DUES.map(d => <button key={d} className={"tf-chip" + (f.due === d ? " on" : "") + (d === "late" ? " late" : "")} onClick={() => tog("due", d)}>{t(d === "late" ? "tfLate" : d === "today" ? "tfToday" : d === "week" ? "tfWeek" : "tfNoDate")}</button>)}
      </div>
      <div className="tf-chips" role="group" aria-label={t("tfPrio")}>
        {[3, 2, 1, 0].map(p => <button key={p} className={"tf-chip" + (f.prios.includes(p) ? " on" : "")} title={t("p" + p)} onClick={() => prio(p)}><i style={{ background: PCOL[p] }} />{t("p" + p)}</button>)}
      </div>
      <div className="tf-chips">
        <button className={"tf-chip" + (f.myDay ? " on" : "")} onClick={() => set({ myDay: !f.myDay })}>☀ {t("tfMyDay")}</button>
        <button className={"tf-chip" + (f.mail ? " on" : "")} onClick={() => set({ mail: !f.mail })}>✉️ {t("tfMail")}</button>
        <button className={"tf-chip" + (f.hideDone ? " on" : "")} onClick={() => set({ hideDone: !f.hideDone })}>{t("tfHideDone")}</button>
      </div>
      <span className="sp" />
      {on && <span className="muted tf-count">{t("tfShown", { n: shown, m: total })}</span>}
      {on && <button className="ghost sm" title={t("tfClear")} onClick={() => setF({ ...EMPTY })}>✕ {t("tfClear")}</button>}
      <Presets kind="tasks-filter" value={f} onLoad={v => setF({ ...EMPTY, ...v })} data={data} actions={actions} />
    </div>
  );
}

/** filter state for one board (not remembered between visits: a forgotten filter would hide tasks) */
export function useTaskFilter(tasks, data) {
  const [f, setF] = useState({ ...EMPTY });
  const list = useMemo(() => applyFilter(tasks, f, { projects: data.projects }), [tasks, f, data.projects]);
  return { f, setF, list, total: tasks.length };
}

/** where task details open: docked panel on the right (wide windows) or the modal window */
export function PanelSwitch() {
  const [mode, setMode] = usePref("task-panel", "side");
  return <ViewSort views={[{ id: "side", icon: "◨", label: t("ixPanel") }, { id: "window", icon: "▢", label: t("ixWindow") }]} view={mode} setView={setMode} />;
}

export function TasksView({ data, actions }) {
  const [pf, setPf] = useState("");
  const base = useMemo(() => data.tasks.filter(x => !pf || x.projectId === pf), [data.tasks, pf]);
  const { f, setF, list, total } = useTaskFilter(base, data);
  return (
    <div className="page">
      <div className="page-head">
        <h1>{t("tasks")}</h1>
        <select value={pf} onChange={e => setPf(e.target.value)}>
          <option value="">{t("all_projects")}</option>
          {data.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <TasksViewSwitch />
        <span className="hide-md" title={t("ixPanelTip")}><PanelSwitch /></span>
        <span className="sp" />
        <button className="primary" onClick={() => actions.editTask({ title: "", status: "todo", priority: 1, projectId: pf })}>+ {t("newTask")}</button>
      </div>
      <FilterBar f={f} setF={setF} data={data} actions={actions} total={total} shown={list.length} />
      <Kanban tasks={list} data={data} actions={actions} projectId={pf} showProject={!pf} />
    </div>
  );
}

/** the editable fields of a task – shared by the modal window and the docked panel */
export function TaskFields({ f, set, data, actions, panel }) {
  return (
    <>
      <div className="form-grid">
        <label>{t("project")}<select value={f.projectId || ""} onChange={e => set("projectId", e.target.value)}>
          <option value="">{t("noProject")}</option>
          {data.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select></label>
        {!panel && <label>{t("status")}<select value={f.status} onChange={e => set("status", e.target.value)}>
          {STATUSES.map(s => <option key={s} value={s}>{t("s_" + s)}</option>)}
        </select></label>}
        {!panel && <label>{t("priority")}<select value={f.priority ?? 1} onChange={e => set("priority", Number(e.target.value))}>
          {[0, 1, 2, 3].map(p => <option key={p} value={p}>{t("p" + p)}</option>)}
        </select></label>}
        <label>{t("due")}<input type="date" value={f.due || ""} onChange={e => set("due", e.target.value)} /></label>
        <label title={t("estHint")}>{t("est")}<input inputMode="decimal" placeholder="h" value={f.est ?? ""} onChange={e => set("est", e.target.value.replace(",", "."))} /></label>
        <label>🔔 {t("remindAt")}<div className="inline nowrap">
          <select value="" onChange={e => e.target.value && set("remindAt", snoozeAt(e.target.value))}>
            <option value="">{f.remindAt ? new Date(f.remindAt).toLocaleString(loc(), { weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }) : t("remNone")}</option>
            {SNOOZE.map(k => <option key={k} value={k}>{t("sn_" + k)}</option>)}
          </select>
          {f.remindAt && <button className="ghost sm" title={t("remClear")} onClick={() => set("remindAt", null)}>✕</button>}
        </div></label>
        <label title={t("depHint")}>⛓ {t("depAfter")}<select value={f.after || ""} onChange={e => set("after", e.target.value)}>
          <option value="">—</option>
          {data.tasks.filter(x => x.id !== f.id && x.projectId === f.projectId && x.status !== "done" && x.after !== f.id).map(x => <option key={x.id} value={x.id}>{x.title}</option>)}
        </select></label>
        <label>{t("rpRepeat")}<select value={f.repeat || ""} onChange={e => set("repeat", e.target.value)}>
          {REPEATS.map(r => <option key={r} value={r}>{t("rp_" + (r || "none"))}</option>)}
        </select></label>
      </div>
      {registry.taskFields.map(c => <c.view key={c.module + c.order} f={f} set={set} data={data} actions={actions} panel={panel} />)}
      <TagField value={f.tags} onChange={v => set("tags", v)} data={data} kind="task" text={`${f.title || ""}\n${f.notes || ""}`} />
      <textarea placeholder={t("taskNotesHint")} rows={6} value={f.notes || ""} onChange={e => set("notes", e.target.value)} />
      <LinkChips value={f.links || []} onChange={v => set("links", v)} data={data} actions={actions} self={{ type: "tasks", id: f.id }} />
      {f.mail && (
        <div className="mail-link">
          ✉️ <span><b>{f.mail.subject}</b><small>{f.mail.from}</small></span>
          <button onClick={() => actions.tb({ type: "openMail", hmid: f.mail.hmid })}>{t("openInTb")}</button>
        </div>
      )}
    </>
  );
}

export function TaskModal({ task, data, actions, close }) {
  const [f, setF] = useState({ status: "todo", priority: 1, ...task });
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  useEffect(() => {
    const k = e => e.key === "Escape" && close();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [close]);
  const save = async () => {
    if (!f.title?.trim()) return;
    await actions.saveTask({ ...f, title: f.title.trim(), order: f.order || Date.now() });
    close();
  };
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal" onMouseDown={e => e.stopPropagation()}>
        <input className="modal-title" autoFocus placeholder={t("title")} value={f.title || ""} onChange={e => set("title", e.target.value)}
          onKeyDown={e => e.key === "Enter" && save()} />
        <TaskFields f={f} set={set} data={data} actions={actions} />
        <div className="modal-foot">
          {f.id && <button className="danger" onClick={async () => { if (await ask(t("deleteConfirm"))) { await actions.deleteTask(f.id); close(); } }}>{t("delete")}</button>}
          {f.id && actions.history && <button className="ghost" title={t("hiBtn")} onClick={() => actions.history("tasks", f.id)}>🕘</button>}
          {f.id && f.status !== "done" && <button className={"ghost" + (f.myDay === todayIso() ? " on" : "")} title={t("myDayAdd")} onClick={() => set("myDay", f.myDay === todayIso() ? "" : todayIso())}>☀</button>}
          {f.id && actions.startTimer && <button className="ghost" title={t("hrTimerTask")} onClick={() => { actions.startTimer({ projectId: f.projectId, taskId: f.id, note: f.title }); close(); }}>▶ ⏱</button>}
          {f.id && actions.logTime && <button className="ghost" title={t("hrAdd")} onClick={() => actions.logTime({ projectId: f.projectId, taskId: f.id, note: f.title })}>＋ h</button>}
          <span className="sp" />
          <button onClick={close}>{t("cancel")}</button>
          <button className="primary" onClick={save}>{t("save")}</button>
        </div>
      </div>
    </div>
  );
}
