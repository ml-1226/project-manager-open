// Personal events: add / edit modal, list for Settings
import React, { useEffect, useState } from "react";
import { t, loc } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { todayIso, dtf } from "../../core/util.js";
import { REPEATS, upcomingEvents, yearsOf } from "./events.js";
import { ask } from "../../core/dialog.jsx";
import { Empty } from "../../core/ui.jsx";

export const EV_COLORS = ["#6366f1", "#ec4899", "#f59e0b", "#10b981", "#0ea5e9", "#ef4444", "#8b5cf6", "#64748b"];
const EMOJI = ["📌", "🎂", "💍", "🎉", "✈️", "🏥", "🚗", "🏠", "🎓", "💼", "🍽", "🎮", "⚽", "🐱"];
export const REMIND = [-1, 0, 10, 30, 60, 120, 1440, 2880, 10080];

export function fmtOcc(o) {
  const d = new Date(o.date + "T12:00");
  const s = dtf({ weekday: "short", day: "numeric", month: "numeric", year: o.date.slice(0, 4) !== String(new Date().getFullYear()) ? "numeric" : undefined }).format(d);
  return s + (o.ev.time ? " · " + o.ev.time + (o.ev.endTime ? "–" + o.ev.endTime : "") : "");
}
export const evTitle = o => `${o.ev.emoji || "📌"} ${o.ev.title}${yearsOf(o) > 0 && o.ev.showYears ? ` (${yearsOf(o)})` : ""}`;

export function EventModal({ item, date, data, actions, close }) {
  const [v, setV] = useState({ title: "", date: date || todayIso(), time: "", endTime: "", desc: "", place: "", emoji: "📌", color: EV_COLORS[0], repeat: "none", until: "", remind: 30, ...(item || {}) });
  const set = o => setV(x => ({ ...x, ...o }));
  useEffect(() => {
    const k = e => e.key === "Escape" && close();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [close]);
  const save = async () => {
    if (!v.title.trim()) return;
    await api.save("events", { ...v, title: v.title.trim(), endTime: v.time ? v.endTime : "", until: v.repeat === "none" ? "" : v.until });
    await actions.refresh();
    close();
  };
  const remLabel = m => (m < 0 ? t("evNoRemind") : m === 0 ? t("evAtStart") : m < 60 ? `${m} min` : m < 1440 ? `${m / 60} h` : `${m / 1440} ${t("calDays")}`);
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal ev-modal" onMouseDown={e => e.stopPropagation()} onKeyDown={e => e.key === "Enter" && e.ctrlKey && save()}>
        <h2 style={{ margin: 0 }}>{v.emoji} {item?.id ? t("evEdit") : t("evAdd")}</h2>
        <div className="inline">
          <select className="ev-emoji" value={v.emoji} onChange={e => set({ emoji: e.target.value })}>{EMOJI.map(x => <option key={x}>{x}</option>)}</select>
          <input autoFocus className="grow" value={v.title} placeholder={t("evTitle")} onChange={e => set({ title: e.target.value })} />
        </div>
        <div className="form-grid">
          <label>{t("evDate")}<input type="date" value={v.date} onChange={e => set({ date: e.target.value })} /></label>
          <label>{t("evTime")}<input type="time" value={v.time} onChange={e => set({ time: e.target.value })} /></label>
          <label>{t("evEnd")}<input type="time" value={v.endTime} disabled={!v.time} onChange={e => set({ endTime: e.target.value })} /></label>
          <label>{t("evRepeat")}<select value={v.repeat} onChange={e => set({ repeat: e.target.value })}>{REPEATS.map(r => <option key={r} value={r}>{t("evRep_" + r)}</option>)}</select></label>
          {v.repeat !== "none" && <label>{t("evUntil")}<input type="date" value={v.until} onChange={e => set({ until: e.target.value })} /></label>}
          <label>{t("evRemind")}<select value={v.remind} onChange={e => set({ remind: Number(e.target.value) })}>{REMIND.map(m => <option key={m} value={m}>{remLabel(m)}</option>)}</select></label>
        </div>
        {!v.time && <small className="muted">{t("evAllDay")}</small>}
        {v.repeat === "yearly" && <label className="check"><input type="checkbox" checked={!!v.showYears} onChange={e => set({ showYears: e.target.checked })} /> {t("evYears")}</label>}
        <input value={v.place || ""} placeholder={"📍 " + t("evPlace")} onChange={e => set({ place: e.target.value })} />
        <textarea rows={4} value={v.desc || ""} placeholder={t("evDesc")} onChange={e => set({ desc: e.target.value })} />
        <div className="ev-colors">{EV_COLORS.map(c => <button key={c} className={v.color === c ? "on" : ""} style={{ background: c }} onClick={() => set({ color: c })} />)}</div>
        <div className="modal-foot">
          {item?.id && <button className="danger" onClick={async () => { if (await ask(t("deleteConfirm"))) { await api.remove("events", item.id); await actions.refresh(); close(); } }}>{t("delete")}</button>}
          <span className="sp" />
          <button onClick={close}>{t("cancel")}</button>
          <button className="primary" disabled={!v.title.trim()} onClick={save}>{t("save")}</button>
        </div>
      </div>
    </div>
  );
}

export function EventRow({ o, actions }) {
  return (
    <div className="row click ev-row" style={{ "--ev": o.ev.color || EV_COLORS[0] }} onClick={() => actions.open("event", { item: o.ev })} title={o.ev.desc || ""}>
      <div className="row-tx"><b>{evTitle(o)}</b><small>{fmtOcc(o)}{o.ev.place ? " · 📍 " + o.ev.place : ""}{o.ev.desc ? " · " + o.ev.desc.split("\n")[0] : ""}</small></div>
      {o.ev.repeat !== "none" && <span className="muted" title={t("evRep_" + o.ev.repeat)}>🔁</span>}
    </div>
  );
}

// Settings: all events
export function EventSettings({ data, actions }) {
  const list = (data.events || []).slice().sort((a, b) => a.date.localeCompare(b.date));
  const next = upcomingEvents(data.events, todayIso(), 400);
  const nextOf = id => next.find(o => o.ev.id === id);
  return (
    <section className="panel">
      <h2>📌 {t("evAll")}</h2>
      <div className="rows">
        {list.map(e => {
          const o = nextOf(e.id) || { ev: e, date: e.date };
          return <EventRow key={e.id} o={o} actions={actions} />;
        })}
        {!list.length && <Empty title={t("em_ev_t")} hint={t("em_ev_h")} />}
      </div>
      <button onClick={() => actions.open("event", {})}>＋ {t("evAdd")}</button>
    </section>
  );
}
