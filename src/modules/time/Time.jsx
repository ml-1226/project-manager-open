// Time tracking: hours per project – in scope or extra work (change requests: reported → approved / rejected),
// hour budget per project, a running timer (▶ in the side bar, also from a task), week / month views, Excel export.
import React, { useEffect, useMemo, useState } from "react";
import { t, loc } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { todayIso, isoDay, dtf, nf } from "../../core/util.js";
import { usePref, Empty } from "../../core/ui.jsx";
import { ask } from "../../core/dialog.jsx";
import { exportSheets } from "../../core/exporter.jsx";
import { ProjectMark } from "../../core/ProjectMark.jsx";

export const CR_ST = ["none", "reported", "approved", "rejected"];
export const parseHours = v => {
  const s = String(v ?? "").trim().replace(",", ".");
  const m = s.match(/^(\d+):(\d{1,2})$/);
  const n = m ? Number(m[1]) + Number(m[2]) / 60 : Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
};
const FH = { maximumFractionDigits: 2 }, FD = { weekday: "short", day: "numeric", month: "numeric" };
export const fh = h => nf(FH).format(Math.round((h || 0) * 100) / 100);
const fd = iso => dtf(FD).format(new Date(iso + "T12:00"));
const sum = list => list.reduce((a, x) => a + (Number(x.hours) || 0), 0);

/** hours of a project: scope, extra by state, budget */
export function projectHours(data, pid) {
  const list = (data.time || []).filter(x => x.projectId === pid);
  const scope = list.filter(x => x.kind !== "extra");
  const extra = list.filter(x => x.kind === "extra");
  const p = data.projects.find(x => x.id === pid) || {};
  const budget = Number(p.hoursBudget) || 0;
  return { list, scope: sum(scope), extra: sum(extra), budget, byState: Object.fromEntries(CR_ST.map(s => [s, sum(extra.filter(x => (x.crState || "none") === s))])), pct: budget ? sum(scope) / budget : 0 };
}

/** budget suggestion from finished / other projects with logged hours: median, similar framework first */
export function estimateHours(data, project) {
  const fw = String(project.framework || "").toLowerCase().split(/[\s/,]+/).filter(x => x.length > 2);
  const per = data.projects.filter(p => p.id !== project.id).map(p => ({ p, h: sum((data.time || []).filter(x => x.projectId === p.id && x.kind !== "extra")) })).filter(x => x.h >= 4);
  const sim = per.filter(x => fw.some(w => String(x.p.framework || "").toLowerCase().includes(w)));
  const use = (sim.length >= 1 ? sim : per).map(x => x.h).sort((a, b) => a - b);
  if (!use.length) return null;
  const med = use.length % 2 ? use[(use.length - 1) / 2] : (use[use.length / 2 - 1] + use[use.length / 2]) / 2;
  return { h: Math.round(med), n: use.length };
}

// ------------------------------------------------------------------------------------------- timer
const TIMER = "time-timer";
export const timerOf = data => data.docs?.[TIMER] || null;
export async function startTimer(actions, o = {}) {
  await api.writeDoc(TIMER, { start: Date.now(), projectId: o.projectId || "", taskId: o.taskId || "", note: o.note || "" });
  actions.toast("⏱ " + t("hrStarted"));
}
export async function stopTimer(actions, tm) {
  const h = Math.max(0.25, Math.round(((Date.now() - tm.start) / 36e5) * 4) / 4); // quarter hours, min. 15 min
  // saved right away: closing the editor (Esc, click outside) must not lose the tracked time
  const rec = await api.save("time", { date: isoDay(tm.start), projectId: tm.projectId, taskId: tm.taskId, note: tm.note, hours: h, kind: "scope", crState: "none", billable: true });
  await api.writeDoc(TIMER, null);
  await actions.refresh();
  actions.open("timeEdit", { entry: rec });
}
const clock = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };

/** side bar: ▶ start / running clock ■ stop */
export function TimerButton({ data, actions }) {
  const tm = timerOf(data);
  const [, tick] = useState(0);
  useEffect(() => { if (!tm) return; const i = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(i); }, [tm?.start]);
  if (!tm) {
    const r = actions.route();
    return <button className="tm-side" title={t("hrStartHint")} onClick={() => startTimer(actions, { projectId: r.view === "project" ? r.projectId : "" })}><b className="tm-ic">▶</b><span>{t("hrStart")}</span></button>;
  }
  const p = data.projects.find(x => x.id === tm.projectId);
  const task = (data.tasks || []).find(x => x.id === tm.taskId);
  return (
    <button className="tm-side on" title={[p?.name, task?.title, t("hrStopHint")].filter(Boolean).join("\n")} onClick={() => stopTimer(actions, tm)}>
      <b className="tm-ic">■</b><span className="tm-clock">{clock(Date.now() - tm.start)}</span>
      {p && <ProjectMark p={p} />}
    </button>
  );
}

// ------------------------------------------------------------------------------------------- entry editor
export function TimeEdit({ entry, data, actions, close }) {
  const [f, setF] = useState({ date: todayIso(), hours: "", kind: "scope", crState: "none", billable: true, ...entry, hours: entry?.hours != null ? String(entry.hours).replace(".", loc() === "sk-SK" ? "," : ".") : "" });
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  useEffect(() => { const k = e => e.key === "Escape" && close(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [close]);
  const tasks = (data.tasks || []).filter(x => x.projectId === f.projectId && (x.status !== "done" || x.id === f.taskId));
  const save = async () => {
    const hours = parseHours(f.hours);
    if (!hours) return actions.toast("⚠ " + t("hrNoHours"));
    await api.save("time", { ...f, hours });
    await actions.refresh();
    close();
  };
  const extra = f.kind === "extra";
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal tm-modal" onMouseDown={e => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}>⏱ {f.id ? t("hrEdit") : t("hrAdd")}</h2>
        <div className="seg tm-kind">
          <button className={!extra ? "on" : ""} onClick={() => set("kind", "scope")}>{t("hrScope")}</button>
          <button className={extra ? "on tm-x" : ""} onClick={() => set("kind", "extra")}>➕ {t("hrExtra")}</button>
        </div>
        <div className="form-grid">
          <label>{t("prDate")}<input type="date" value={f.date} onChange={e => set("date", e.target.value)} /></label>
          <label>{t("hrHours")}<input autoFocus inputMode="decimal" placeholder="1,5 / 1:30" value={f.hours} onChange={e => set("hours", e.target.value)} onKeyDown={e => e.key === "Enter" && save()} /></label>
          <label>{t("project")}<select value={f.projectId || ""} onChange={e => setF(x => ({ ...x, projectId: e.target.value, taskId: "" }))}>
            <option value="">{t("noProject")}</option>
            {data.projects.filter(p => p.status !== "done" || p.id === f.projectId).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></label>
          <label>{t("hrTask")}<select value={f.taskId || ""} onChange={e => set("taskId", e.target.value)}>
            <option value="">—</option>
            {tasks.map(x => <option key={x.id} value={x.id}>{x.title}</option>)}
          </select></label>
        </div>
        {extra && (
          <div className="tm-extra">
            <div className="form-grid">
              <label>{t("hrCr")}<input value={f.cr || ""} placeholder="CR-012 / VO 3" onChange={e => set("cr", e.target.value)} /></label>
              <label>{t("hrCrBy")}<input value={f.crBy || ""} onChange={e => set("crBy", e.target.value)} /></label>
              <label>{t("hrCrState")}<select value={f.crState || "none"} onChange={e => set("crState", e.target.value)}>
                {CR_ST.map(s => <option key={s} value={s}>{t("hrSt_" + s)}</option>)}
              </select></label>
              <label>{t("hrRate")}<input inputMode="decimal" value={f.rate ?? ""} placeholder={t("hrRatePh")} onChange={e => set("rate", e.target.value)} /></label>
            </div>
            <label className="check"><input type="checkbox" checked={f.billable !== false} onChange={e => set("billable", e.target.checked)} /> {t("hrBillable")}</label>
          </div>
        )}
        <textarea rows={3} placeholder={t("hrNotePh")} value={f.note || ""} onChange={e => set("note", e.target.value)} />
        <div className="modal-foot">
          {f.id && <button className="danger" onClick={async () => { if (await ask(t("deleteConfirm"))) { await api.remove("time", f.id); await actions.refresh(); close(); } }}>{t("delete")}</button>}
          <span className="sp" />
          <button onClick={close}>{t("cancel")}</button>
          <button className="primary" onClick={save}>{t("save")}</button>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------- rows
function Row({ x, data, actions, showProject }) {
  const p = data.projects.find(y => y.id === x.projectId);
  const task = (data.tasks || []).find(y => y.id === x.taskId);
  return (
    <div className={"tm-row" + (x.kind === "extra" ? " extra" : "")} onClick={() => actions.open("timeEdit", { entry: x })}>
      <span className="tm-d">{fd(x.date)}</span>
      <b className="tm-h">{fh(x.hours)} h</b>
      <span className="tm-tx">
        {showProject && p && <span className="chip"><ProjectMark p={p} />{p.name}</span>}
        {task && <span className="muted">☑ {task.title}</span>}
        <span>{x.note}</span>
      </span>
      {x.kind === "extra" && <span className={"badge cr-" + (x.crState || "none")} title={x.cr}>➕ {x.cr || t("hrExtra")} · {t("hrSt_" + (x.crState || "none"))}</span>}
    </div>
  );
}

// ------------------------------------------------------------------------------------------- project overview
export function ProjectTime({ data, actions, project, patch }) {
  const h = projectHours(data, project.id);
  const recent = h.list.slice().sort((a, b) => b.date.localeCompare(a.date) || (b.created || 0) - (a.created || 0)).slice(0, 6);
  const over = h.budget && h.pct >= 0.8;
  return (
    <section className="panel">
      <h2>⏱ {t("hrTitle")} <em>{fh(h.scope + h.extra)} h</em><span className="sp" />
        <button className="ghost sm" title={t("hrStartHint")} onClick={() => startTimer(actions, { projectId: project.id })}>▶</button>
        <button className="ghost sm" onClick={() => actions.open("timeEdit", { entry: { projectId: project.id } })}>＋</button>
      </h2>
      <div className="tm-budget">
        <span>{t("hrScope")}: <b>{fh(h.scope)} h</b>{h.budget ? ` / ${fh(h.budget)} h` : ""}</span>
        <label className="inl">{t("hrBudget")}<input className="tm-bin" inputMode="decimal" defaultValue={project.hoursBudget || ""} key={project.hoursBudget}
          onBlur={e => { const v = parseHours(e.target.value); if (v !== (Number(project.hoursBudget) || 0)) patch({ hoursBudget: v || "" }); }} /> h</label>
      </div>
      {!h.budget && (() => { const e = estimateHours(data, project); return e ? <div className="tm-est"><span>💡 {t("hrEst", { h: fh(e.h), n: e.n })}</span><button className="ghost sm" onClick={() => patch({ hoursBudget: e.h })}>{t("hrEstUse")}</button></div> : null; })()}
      {h.budget > 0 && <div className={"tm-bar" + (h.pct >= 1 ? " over" : over ? " warn" : "")}><i style={{ width: Math.min(100, h.pct * 100) + "%" }} /></div>}
      {over && <small className={h.pct >= 1 ? "late" : "soon"}>⚠ {t("hrBudgetWarn", { p: Math.round(h.pct * 100) })}</small>}
      {h.extra > 0 && (
        <div className="tm-xsum">
          <b>➕ {t("hrExtra")}: {fh(h.extra)} h</b>
          {CR_ST.filter(s => h.byState[s]).map(s => <span key={s} className={"badge cr-" + s}>{t("hrSt_" + s)} {fh(h.byState[s])} h</span>)}
        </div>
      )}
      <div className="tm-list">{recent.map(x => <Row key={x.id} x={x} data={data} actions={actions} />)}</div>
      {!h.list.length && <p className="muted">{t("hrEmpty")}</p>}
    </section>
  );
}

// ------------------------------------------------------------------------------------------- page
const monday = iso => { const d = new Date(iso + "T12:00"); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return isoDay(d); };
const addDays = (iso, n) => { const d = new Date(iso + "T12:00"); d.setDate(d.getDate() + n); return isoDay(d); };
const serial = iso => Math.round((Date.parse(iso + "T00:00:00Z") - Date.UTC(1899, 11, 30)) / 864e5);

export default function TimePage({ data, actions }) {
  const [mode, setMode] = usePref("time-mode", "week");
  const [pf, setPf] = usePref("time-project", "");
  const [kf, setKf] = useState("");
  const [anchor, setAnchor] = useState(todayIso());
  const from = mode === "week" ? monday(anchor) : anchor.slice(0, 8) + "01";
  const to = mode === "week" ? addDays(from, 6) : isoDay(new Date(Number(from.slice(0, 4)), Number(from.slice(5, 7)), 0, 12));
  const list = useMemo(() => (data.time || []).filter(x => x.date >= from && x.date <= to && (!pf || x.projectId === pf) && (!kf || (kf === "extra") === (x.kind === "extra")))
    .sort((a, b) => b.date.localeCompare(a.date) || (b.created || 0) - (a.created || 0)), [data.time, from, to, pf, kf]);
  const move = n => setAnchor(mode === "week" ? addDays(from, 7 * n) : isoDay(new Date(Number(from.slice(0, 4)), Number(from.slice(5, 7)) - 1 + n, 1, 12)));
  const title = mode === "week" ? `${fd(from)} – ${fd(to)}` : new Date(from + "T12:00").toLocaleDateString(loc(), { month: "long", year: "numeric" });
  const days = mode === "week" ? Array.from({ length: 7 }, (_, i) => addDays(from, i)) : [];
  const byProject = Object.entries(list.reduce((a, x) => { const k = x.projectId || ""; (a[k] ||= { scope: 0, extra: 0 }); a[k][x.kind === "extra" ? "extra" : "scope"] += Number(x.hours) || 0; return a; }, {}));
  const pname = id => data.projects.find(p => p.id === id)?.name || t("noProject");
  const exportXlsx = async () => {
    const H = { bold: true, border: true, bg: "1F3B73", color: "FFFFFF", align: "center" };
    const c = { border: true, wrap: true }, cc = { border: true, align: "center" }, num = { border: true, num: "0.00" }, dt = { border: true, align: "center", num: t("prDateFmt") };
    const sheet = (name, rows, extra) => {
      const heads = [t("prDate"), t("project"), t("hrTask"), t("hrHours"), t("prNote"), ...(extra ? [t("hrCr"), t("hrCrBy"), t("hrCrState"), t("hrBillable"), t("hrRate")] : [])];
      const cells = [{ r: 1, c: 1, v: `${name} · ${title}`, fmt: { bold: true, size: 14 } }, ...heads.map((h, i) => ({ r: 3, c: i + 1, v: h, fmt: H }))];
      rows.slice().reverse().forEach((x, i) => {
        const r = 4 + i;
        cells.push({ r, c: 1, v: serial(x.date), fmt: dt }, { r, c: 2, v: pname(x.projectId), fmt: c }, { r, c: 3, v: (data.tasks || []).find(y => y.id === x.taskId)?.title || "", fmt: c },
          { r, c: 4, v: Number(x.hours) || 0, fmt: num }, { r, c: 5, v: x.note || "", fmt: c });
        if (extra) cells.push({ r, c: 6, v: x.cr || "", fmt: cc }, { r, c: 7, v: x.crBy || "", fmt: c }, { r, c: 8, v: t("hrSt_" + (x.crState || "none")), fmt: cc }, { r, c: 9, v: x.billable !== false ? "✓" : "", fmt: cc }, { r, c: 10, v: x.rate ? Number(String(x.rate).replace(",", ".")) || x.rate : "", fmt: num });
      });
      const tr = 4 + rows.length;
      cells.push({ r: tr, c: 3, v: t("hrTotal"), fmt: { bold: true, border: true } }, { r: tr, c: 4, v: sum(rows), fmt: { ...num, bold: true } });
      return { name, cols: extra ? [12, 24, 28, 9, 44, 14, 18, 14, 9, 9] : [12, 24, 28, 9, 50], cells, freeze: [3, 0], autofilter: [3, 1, 3 + rows.length, heads.length] };
    };
    const scope = list.filter(x => x.kind !== "extra"), extra = list.filter(x => x.kind === "extra");
    const p = await exportSheets(`${t("hrFile")}_${from}${pf ? "_" + pname(pf) : ""}`.replace(/[\\/:*?"<>|]/g, "_"), { sheets: [sheet(t("hrScope"), scope, false), sheet(t("hrExtra"), extra, true)] });
    if (p) actions.toast("✓ " + p, { label: t("open"), fn: () => window.pm.openPath(p) });
  };
  return (
    <div className="page">
      <div className="page-head">
        <h1>{t("hrTitle")}</h1>
        <div className="seg">{["week", "month"].map(m => <button key={m} className={mode === m ? "on" : ""} onClick={() => setMode(m)}>{t("hrMode_" + m)}</button>)}</div>
        <button className="ghost" onClick={() => move(-1)}>‹</button><b className="tm-title">{title}</b><button className="ghost" onClick={() => move(1)}>›</button>
        <button className="ghost sm" onClick={() => setAnchor(todayIso())}>{t("calTodayBtn")}</button>
        <span className="sp" />
        <div className="ph-end">
          <select value={pf} onChange={e => setPf(e.target.value)}><option value="">{t("all_projects")}</option>{data.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          <select value={kf} onChange={e => setKf(e.target.value)}><option value="">{t("hrAllKinds")}</option><option value="scope">{t("hrScope")}</option><option value="extra">{t("hrExtra")}</option></select>
          <button onClick={exportXlsx}>⬇ Export</button>
          <button className="primary" onClick={() => actions.open("timeEdit", { entry: { projectId: pf, date: mode === "week" && todayIso() >= from && todayIso() <= to ? todayIso() : to < todayIso() ? to : from } })}>＋ {t("hrAdd")}</button>
        </div>
      </div>
      <div className="tm-sum">
        <div className="tm-card"><small>{t("hrTotal")}</small><b>{fh(sum(list))} h</b></div>
        <div className="tm-card"><small>{t("hrScope")}</small><b>{fh(sum(list.filter(x => x.kind !== "extra")))} h</b></div>
        <div className="tm-card x"><small>➕ {t("hrExtra")}</small><b>{fh(sum(list.filter(x => x.kind === "extra")))} h</b></div>
        {byProject.map(([id, v]) => <div key={id} className="tm-card p"><small>{pname(id)}</small><b>{fh(v.scope + v.extra)} h</b>{v.extra > 0 && <em>➕ {fh(v.extra)}</em>}</div>)}
      </div>
      {mode === "week" && !list.length && <Empty title={t("em_hours_t")} hint={t("em_hours_h")} />}
      {mode === "week" ? (
        <div className="tm-week">
          {days.map(d => {
            const its = list.filter(x => x.date === d);
            return (
              <div key={d} className={"tm-day" + (d === todayIso() ? " today" : "")}>
                <div className="tm-dh"><b>{fd(d)}</b><span className="muted">{its.length ? fh(sum(its)) + " h" : ""}</span><span className="sp" /><button className="ghost sm" onClick={() => actions.open("timeEdit", { entry: { date: d, projectId: pf } })}>＋</button></div>
                {its.map(x => <Row key={x.id} x={x} data={data} actions={actions} showProject={!pf} />)}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="tm-list">{list.map(x => <Row key={x.id} x={x} data={data} actions={actions} showProject={!pf} />)}{!list.length && <Empty title={t("em_hours_t")} hint={t("em_hours_h")} />}</div>
      )}
    </div>
  );
}

/** Today: hours this week + unreported extra work */
export function TodayTime({ data, actions }) {
  const from = monday(todayIso());
  const week = (data.time || []).filter(x => x.date >= from);
  const unrep = (data.time || []).filter(x => x.kind === "extra" && (x.crState || "none") === "none");
  const tm = timerOf(data);
  if (!week.length && !unrep.length && !tm) return null;
  return (
    <section className="panel">
      <h2>⏱ {t("hrThisWeek")} <em>{fh(sum(week))} h</em><span className="sp" /><button className="ghost sm" onClick={() => actions.go({ view: "time" })}>↗</button></h2>
      {unrep.length > 0 && <p className="late" style={{ margin: 0 }}>➕ {t("hrUnreported", { n: fh(sum(unrep)) })}</p>}
      <div className="tm-list">{week.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5).map(x => <Row key={x.id} x={x} data={data} actions={actions} showProject />)}</div>
    </section>
  );
}
