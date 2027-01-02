// Calendar page: the whole month with everything dated (deadlines, milestones, meetings, own events, inputs …),
// holidays, vacation. Click an item to open it, click a free spot in a day to add an event.
import React, { useEffect, useState } from "react";
import { t, loc } from "../../core/i18n.js";
import { registry } from "../../core/registry.js";
import { isoDay, todayIso } from "../../core/util.js";
import { usePref } from "../../core/ui.jsx";
import { undoable } from "../../core/undo.js";
import { ProjectMark } from "../../core/ProjectMark.jsx";
import { projectIcon } from "../../core/projectIcon.js";
import { useCalData, GROUPS } from "./MiniCal.jsx";

const MAX = 4; // items shown per day in the month, the rest as "+n"
const mondayOf = d => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };

export default function CalendarPage({ data, actions }) {
  const [ym, setYm] = useState(() => { const d = new Date(); return [d.getFullYear(), d.getMonth()]; });
  const [pf, setPf] = usePref("cal-page-project", "");
  const [open, setOpen] = useState(""); // day with all items shown
  const [mode, setMode] = usePref("cal-page-mode", "month");
  const [wk, setWk] = useState(() => mondayOf(new Date(new Date().setHours(12, 0, 0, 0))));
  const [dragOver, setDragOver] = useState("");
  const [y, m] = ym;
  const today = todayIso();
  const { items, hol, leave } = useCalData(data, y);
  const goM = d => setYm(([a, b]) => { const n = new Date(a, b + d, 1); return [n.getFullYear(), n.getMonth()]; });
  const go = d => (mode === "week" ? setWk(w => { const n = new Date(w); n.setDate(n.getDate() + 7 * d); return n; }) : goM(d));
  useEffect(() => {
    const k = e => {
      if (e.target.closest?.("input, textarea, select, [contenteditable]")) return;
      if (e.key === "ArrowLeft" && e.altKey) go(-1);
      if (e.key === "ArrowRight" && e.altKey) go(1);
    };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [mode]);
  const first = new Date(y, m, 1, 12);
  const lead = (first.getDay() + 6) % 7;
  const week = mode === "week";
  const weeks = week ? 1 : Math.ceil((lead + new Date(y, m + 1, 0).getDate()) / 7);
  const days = week ? Array.from({ length: 7 }, (_, i) => { const d = new Date(wk); d.setDate(d.getDate() + i); return d; }) : Array.from({ length: weeks * 7 }, (_, i) => new Date(y, m, 1 - lead + i, 12));
  const max = week ? 40 : MAX;
  const drop = async (e, iso) => {
    e.preventDefault();
    setDragOver("");
    try {
      const { iso: from, i } = JSON.parse(e.dataTransfer.getData("text/cal-item"));
      const it = dayItems(from)[i];
      if (it?.move && from !== iso) await undoable(it.title || t("calMoved", { d: iso }), () => it.move(iso, actions), { ctx: actions, msg: "📅 " + t("calMoved", { d: new Date(iso + "T12:00").toLocaleDateString(loc()) }) });
    } catch { /* not a calendar item */ }
  };
  const exportIcs = async () => {
    const esc = s => String(s || "").replace(/[\\;,]/g, m => "\\" + m).replace(/\n/g, "\\n");
    const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
    const ev = [];
    for (const [iso, list] of Object.entries(items)) for (const [i, it] of list.entries()) {
      if (iso < isoDay(Date.now() - 31 * 864e5) || !(it.k in { task: 1, ms: 1, event: 1, dl: 1, inp: 1 })) continue;
      const d = iso.replace(/-/g, ""), n = new Date(iso + "T12:00"); n.setDate(n.getDate() + 1);
      ev.push(["BEGIN:VEVENT", `UID:pm-${it.k}-${d}-${i}-${String(it.title).length}@projectmanager`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${isoDay(n).replace(/-/g, "")}`,
        `SUMMARY:${esc((kinds[it.k]?.sym || "") + " " + it.title + (it.projectId ? " – " + (data.projects.find(p => p.id === it.projectId)?.name || "") : ""))}`, "END:VEVENT"].join("\r\n"));
    }
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Project Manager//EN", "CALSCALE:GREGORIAN", ...ev, "END:VCALENDAR"].join("\r\n");
    const p = await window.pm.call("save_text", { name: "project-manager", ext: "ics", content: ics });
    if (p) actions.toast("✓ " + t("calIcsDone", { n: ev.length }), { label: t("open"), fn: () => window.pm.openPath(p) });
  };
  const wd = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(loc(), { weekday: "short" }));
  const kinds = registry.timelineKinds;
  const pof = id => data.projects.find(p => p.id === id);
  const pcol = id => pof(id)?.color;
  const dayItems = iso => (items[iso] || []).filter(x => !pf || x.projectId === pf).slice().sort((a, b) => (a.at || 0) - (b.at || 0) || String(a.title).localeCompare(String(b.title)));
  const openIt = (e, it) => { e.stopPropagation(); it.run ? it.run(actions) : it.route && actions.go(it.route); };
  return (
    <div className="page page-full cal-page">
      <div className="page-head">
        <h1>{week ? `${days[0].toLocaleDateString(loc(), { day: "numeric", month: "short" })} – ${days[6].toLocaleDateString(loc(), { day: "numeric", month: "short", year: "numeric" })}` : first.toLocaleDateString(loc(), { month: "long", year: "numeric" })}</h1>
        <div className="seg">{["month", "week"].map(x => <button key={x} className={mode === x ? "on" : ""} onClick={() => setMode(x)}>{t("calMode_" + x)}</button>)}</div>
        <button className="ghost" onClick={() => go(-1)} title="Alt+←">‹</button>
        <button className="ghost" onClick={() => { setYm([new Date().getFullYear(), new Date().getMonth()]); setWk(mondayOf(new Date(new Date().setHours(12, 0, 0, 0)))); }}>{t("calTodayBtn")}</button>
        <button className="ghost" onClick={() => go(1)} title="Alt+→">›</button>
        <span className="sp" />
        <div className="ph-end">
          <select value={pf} onChange={e => setPf(e.target.value)}>
            <option value="">{t("all_projects")}</option>
            {data.projects.filter(p => p.status !== "done").map(p => <option key={p.id} value={p.id}>{projectIcon(p) ? projectIcon(p) + " " : ""}{p.name}</option>)}
          </select>
          <button className="ghost" title={t("calIcsHint")} onClick={exportIcs}>⤓ .ics</button>
          <button className="primary" onClick={() => actions.open("event", { date: y === new Date().getFullYear() && m === new Date().getMonth() ? today : isoDay(first) })}>＋ {t("evAdd")}</button>
        </div>
      </div>
      <div className={"cm-grid" + (week ? " cm-week" : "")} style={{ gridTemplateRows: `auto repeat(${weeks}, minmax(96px, 1fr))` }}>
        {wd.map((w, i) => <div key={i} className={"cm-wd" + (i > 4 ? " we" : "")}>{w}</div>)}
        {days.map(d => {
          const iso = isoDay(d);
          const its = dayItems(iso);
          const h = hol[iso];
          const all = open === iso || week;
          const cls = ["cm-d", dragOver === iso && "drop", !week && d.getMonth() !== m && "out", iso === today && "today", d.getDay() % 6 === 0 && "we", h?.off && "hol", leave.has(iso) && "leave", all && "all"].filter(Boolean).join(" ");
          return (
            <div key={iso} className={cls} onClick={() => actions.open("event", { date: iso })} title={t("evAdd")}
              onDragOver={e => { e.preventDefault(); setDragOver(iso); }} onDragLeave={() => setDragOver("")} onDrop={e => drop(e, iso)}>
              <div className="cm-dh">
                <b>{d.getDate()}</b>
                {h && <small className="cm-hol" title={h.name}>{h.name}</small>}
                {leave.has(iso) && <small className="cm-leave">🏖</small>}
              </div>
              {(all ? its : its.slice(0, max)).map((it, i) => (
                <div key={i} className={"cm-it cm-" + (GROUPS[it.k] || "ev") + (it.done ? " done" : "") + (it.move ? " movable" : "")} style={{ "--pc": pcol(it.projectId) || "transparent" }}
                  title={it.title + (it.move ? "\n" + t("calDragHint") : "")} onClick={e => openIt(e, it)}
                  draggable={!!it.move} onDragStart={e => { e.stopPropagation(); e.dataTransfer.setData("text/cal-item", JSON.stringify({ iso, i })); }}>
                  {projectIcon(pof(it.projectId)) ? <ProjectMark p={pof(it.projectId)} size={16} /> : <span className="cm-sym">{kinds[it.k]?.sym || "•"}</span>}<span className="cm-t">{it.title}</span>
                </div>
              ))}
              {!week && its.length > MAX && <button className="cm-more" onClick={e => { e.stopPropagation(); setOpen(all ? "" : iso); }}>{all ? "▴" : t("calMore", { n: its.length - MAX })}</button>}
            </div>
          );
        })}
      </div>
      <div className="mcal-legend"><span><em className="g-dl" />{t("calLgDl")}</span><span><em className="g-meet" />{t("calLgMeet")}</span><span><em className="g-ev" />{t("calLgEv")}</span><span><em className="g-leave" />{t("calLeave")}</span><small className="muted">{t("calPageHint")}</small></div>
    </div>
  );
}
