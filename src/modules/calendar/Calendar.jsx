import React, { useEffect, useState } from "react";
import { t, loc } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { todayIso, fmtDate } from "../../core/util.js";
import { meniny, findNameDay, holidays, rangeDays } from "./days.js";
import { upcomingEvents } from "./events.js";
import { EventRow } from "./Events.jsx";
import { MiniCal } from "./MiniCal.jsx";
import { Cog, Pen, Empty } from "../../core/ui.jsx";
import { ask } from "../../core/dialog.jsx";

export const LEAVE_TYPES = ["vacation", "comp", "sick", "other"]; // only "vacation" counts against the allowance
const counts = l => l.type === "vacation" && !l.noDeduct;
/** working days of a leave (optionally only those in year y), without days the user clicked off (l.skip) */
export const daysOf = (l, y) => {
  if (l.half) return !y || l.from.startsWith(String(y)) ? 0.5 : 0;
  const skip = new Set(l.skip || []);
  return rangeDays(l.from, l.to).filter(x => x.work && !skip.has(x.iso) && (!y || x.iso.startsWith(String(y)))).length;
};

export function leaveYear(data, y) {
  const set = data.docs?.["leave-settings"] || {};
  const cfg = set[y] || { allowance: set.defaultAllowance ?? 25, carry: 0 };
  // a leave over New Year (20.12.–6.1.) counts its days into each year separately
  const list = (data.leave || []).filter(l => (l.from || "") <= `${y}-12-31` && (l.to || l.from || "") >= `${y}-01-01`);
  const before = Number(cfg.usedBefore || 0); // taken outside the app (entered manually)
  const used = before + list.filter(counts).reduce((a, l) => a + daysOf(l, y), 0);
  const total = Number(cfg.allowance || 0) + Number(cfg.carry || 0);
  const today = todayIso();
  const pastOf = l => (l.half ? (l.from < today ? daysOf(l, y) : 0) : rangeDays(l.from, l.to).filter(x => x.work && x.iso < today && x.iso.startsWith(String(y)) && !(l.skip || []).includes(x.iso)).length);
  const past = before + list.filter(counts).reduce((a, l) => a + pastOf(l), 0);
  return { cfg, list, used, total, left: total - used, taken: past, planned: used - past };
}

// Today: name days, holidays, vacation
export function TodayCalendar({ data, actions }) {
  const now = new Date();
  const tom = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const y = now.getFullYear();
  const [q, setQ] = useState("");
  const hits = findNameDay(q);
  const today = todayIso();
  const hol = [...holidays(y), ...holidays(y + 1)].filter(h => h.date >= today).slice(0, 4);
  const evs = upcomingEvents(data.events, today, 45).slice(0, 6);
  const next = [...hol.map(h => ({ h, date: h.date })), ...evs].sort((a, b) => (a.date + (a.ev?.time || "")).localeCompare(b.date + (b.ev?.time || ""))).filter((x, i) => x.ev || i < 8);
  const ly = leaveYear(data, y);
  const upcoming = (data.leave || []).filter(l => (l.to || l.from) >= today).sort((a, b) => a.from.localeCompare(b.from)).slice(0, 3);
  const onLeave = (data.leave || []).find(l => l.from <= today && (l.to || l.from) >= today);
  return (
    <section className="panel cal-panel">
      <h2>📅 {now.toLocaleDateString(loc(), { weekday: "long", day: "numeric", month: "long" })}</h2>
      <MiniCal data={data} actions={actions} />
      <div className="cal-meniny">
        <span className="cal-big">🎂 {meniny(now).join(", ") || "—"}</span>
        <small className="muted">{t("calTomorrow")}: {meniny(tom).join(", ") || "—"}</small>
      </div>
      <div className="cal-find">
        <input value={q} placeholder={t("calFind")} onChange={e => setQ(e.target.value)} />
        {hits.length > 0 && <div className="cal-hits">{hits.map(h => <span key={h.name + h.md} className="chip">{h.name} · {Number(h.md.slice(3))}. {Number(h.md.slice(0, 2))}.</span>)}</div>}
      </div>
      <h3 className="cal-h3">🎌 {t("calHolidaysEv")}<span className="sp" /><button className="ghost sm" onClick={() => actions.open("event", {})}>＋ {t("evAdd")}</button></h3>
      <div className="rows">
        {next.map(x => x.ev ? <EventRow key={x.ev.id + x.date} o={x} actions={actions} /> : (({ h }) => (
          <div className="row" key={h.date}>
            <div className="row-tx"><b>{h.name}</b><small>{new Date(h.date + "T12:00").toLocaleDateString(loc(), { weekday: "short", day: "numeric", month: "numeric", year: h.date.slice(0, 4) !== String(y) ? "numeric" : undefined })}</small></div>
            <span className={"badge " + (h.off ? "st-active" : "")}>{h.off ? t("calOff") : t("calWork")}</span>
          </div>
        ))(x))}
      </div>
      <h3 className="cal-h3">🏖 {t("calLeave")} {y}<span className="sp" /><button className="ghost sm" title={t("calSetup")} onClick={() => actions.open("leaveCfg", { year: y })}><Cog /> {t("calSetup")}</button></h3>
      {onLeave && <div className="cal-onleave">🌴 {t("calOnLeave")}</div>}
      <div className="cal-leave">
        <b>{fmtN(ly.left)}</b><span>/ {fmtN(ly.total)} {t("calDaysLeft")}</span>
        <div className="cal-bar"><i className="taken" style={{ width: pct(ly.taken, ly.total) }} /><i className="planned" style={{ width: pct(ly.planned, ly.total) }} /></div>
        <small className="muted">{t("calTaken")}: {fmtN(ly.taken)} · {t("calPlanned")}: {fmtN(ly.planned)}{ly.cfg.usedBefore ? ` (${t("calBeforeShort")}: ${fmtN(ly.cfg.usedBefore)})` : ""}</small>
      </div>
      {upcoming.map(l => (
        <div className="row cal-lrow" key={l.id} onClick={() => actions.open("leave", { item: l })}>
          <div className="row-tx"><b>{LEAVE_ICON[l.type]} {fmtDate(l.from)}{l.to && l.to !== l.from ? " – " + fmtDate(l.to) : ""}</b><small>{t("lv_" + l.type)} · {dayWord(daysOf(l))}{counts(l) ? "" : " · " + t("calNoDeduct")}{l.note ? " · " + l.note : ""}</small></div>
          <button className="sm" title={t("calEditLeave")} onClick={e => { e.stopPropagation(); actions.open("leave", { item: l }); }}><Pen /> {t("edit")}</button>
          <button className="ghost sm danger" title={t("calCancelLeave")} onClick={async e => { e.stopPropagation(); if (await ask(t("calCancelLeaveQ"))) { await api.remove("leave", l.id); actions.refresh(); } }}>✕</button>
        </div>
      ))}
      <button className="sm" onClick={() => actions.open("leave", {})}>＋ {t("calAddLeave")}</button>
    </section>
  );
}
export const LEAVE_ICON = { vacation: "🏖", comp: "🔁", sick: "🤒", other: "📌" };
// 1 deň · 2–4 dni · 5+ dní (sk); 1 day · n days (en)
const dayWord = n => `${fmtN(n)} ${t(n === 1 ? "calDay1" : n > 1 && n < 5 && Number.isInteger(n) ? "calDay2" : "calDays")}`;
const fmtN = n => (Math.round(n * 10) / 10).toLocaleString(loc());
const pct = (a, b) => (b ? Math.min(100, (100 * a) / b) : 0) + "%";

// add / edit a leave
export function LeaveModal({ item, data, actions, close }) {
  const [v, setV] = useState({ from: todayIso(), to: todayIso(), type: "vacation", half: false, note: "", ...(item || {}) });
  const set = o => setV(x => ({ ...x, ...o }));
  const days = daysOf(v);
  useEffect(() => {
    const k = e => e.key === "Escape" && close();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [close]);
  const save = async () => {
    const to = v.half ? v.from : v.to < v.from ? v.from : v.to;
    await api.save("leave", { ...v, to, skip: (v.skip || []).filter(d => d >= v.from && d <= to) });
    await actions.refresh();
    close();
  };
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal" onMouseDown={e => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}>🏖 {item?.id ? t("calEditLeave") : t("calAddLeave")}</h2>
        <div className="form-grid">
          <label>{t("calFrom")}<input type="date" value={v.from} onChange={e => set({ from: e.target.value, to: v.to < e.target.value ? e.target.value : v.to })} /></label>
          <label>{t("calTo")}<input type="date" value={v.half ? v.from : v.to} disabled={v.half} onChange={e => set({ to: e.target.value })} /></label>
          <label>{t("calType")}<select value={v.type} onChange={e => set({ type: e.target.value })}>
            {LEAVE_TYPES.map(x => <option key={x} value={x}>{LEAVE_ICON[x]} {t("lv_" + x)}</option>)}
          </select></label>
        </div>
        <label className="check"><input type="checkbox" checked={!!v.half} onChange={e => set({ half: e.target.checked })} /> {t("calHalf")}</label>
        {v.type === "vacation" && <label className="check"><input type="checkbox" checked={!!v.noDeduct} onChange={e => set({ noDeduct: e.target.checked })} /> {t("calNoDeductLong")}</label>}
        {!v.half && <DayPicker v={v} set={set} />}
        <input value={v.note || ""} placeholder={t("calNote")} onChange={e => set({ note: e.target.value })} />
        <div className="cal-sum">{t("calWorkDays")}: <b>{days}</b>{(v.skip || []).length ? ` (${t("calSkippedN", { n: (v.skip || []).length })})` : ""}{counts(v) ? ` · ${t("calDeducts")}` : ` · ${t("calNoDeduct")}`}</div>
        <div className="modal-foot">
          {item?.id && <button className="danger" onClick={async () => { await api.remove("leave", item.id); await actions.refresh(); close(); }}>{t("delete")}</button>}
          <span className="sp" />
          <button onClick={close}>{t("cancel")}</button>
          <button className="primary" onClick={save}>{t("save")}</button>
        </div>
      </div>
    </div>
  );
}

// click days of the range that should not count (e.g. you work on 2.1.)
function DayPicker({ v, set }) {
  const days = rangeDays(v.from, v.to < v.from ? v.from : v.to);
  if (days.length < 2 || days.length > 120) return null;
  const skip = new Set(v.skip || []);
  const tog = iso => set({ skip: skip.has(iso) ? [...skip].filter(x => x !== iso) : [...skip, iso] });
  const months = [];
  for (const x of days) {
    const k = x.iso.slice(0, 7);
    if (!months.length || months[months.length - 1].k !== k) months.push({ k, list: [] });
    months[months.length - 1].list.push(x);
  }
  return (
    <div className="daypick">
      <small className="muted">{t("calPickHint")}</small>
      {months.map(m => (
        <div key={m.k} className="dp-month">
          <b>{new Date(m.k + "-15").toLocaleDateString(loc(), { month: "long", year: "numeric" })}</b>
          <div className="dp-days">
            {Array.from({ length: (m.list[0].d.getDay() + 6) % 7 }, (_, i) => <span key={"b" + i} />)}
            {m.list.map(x => (
              <button key={x.iso} type="button" disabled={!x.work} title={x.holiday || (x.work ? (skip.has(x.iso) ? t("calSkipped") : t("calCounted")) : t("calWeekend"))}
                className={"dp-d" + (!x.work ? " off" : skip.has(x.iso) ? " skip" : " on") + (x.holiday ? " hol" : "")} onClick={() => tog(x.iso)}>
                <small>{x.d.toLocaleDateString(loc(), { weekday: "narrow" })}</small>{x.d.getDate()}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// allowance / carry-over / already taken (outside the app) for one year
export function LeaveCfgModal({ year, data, actions, close }) {
  const [y, setY] = useState(year || new Date().getFullYear());
  const all = data.docs?.["leave-settings"] || {};
  const base = leaveYear(data, y).cfg;
  const [v, setV] = useState(null);
  const cur = v && v.y === y ? v : { y, allowance: base.allowance ?? 25, carry: base.carry ?? 0, usedBefore: base.usedBefore ?? 0 };
  const set = o => setV({ ...cur, ...o });
  useEffect(() => {
    const k = e => e.key === "Escape" && close();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [close]);
  const inApp = leaveYear({ ...data, docs: { ...data.docs, "leave-settings": { ...all, [y]: { ...cur, usedBefore: 0 } } } }, y).used;
  const total = Number(cur.allowance) + Number(cur.carry);
  const left = total - inApp - Number(cur.usedBefore);
  const save = async () => {
    const { y: _, ...cfg } = cur;
    await api.writeDoc("leave-settings", { ...all, [y]: cfg, defaultAllowance: all.defaultAllowance ?? cfg.allowance });
    await actions.refresh();
    close();
  };
  const num = (k, lbl, hint) => (
    <label>{lbl}<input type="number" min="0" step="0.5" value={cur[k]} onChange={e => set({ [k]: e.target.value === "" ? 0 : Number(e.target.value) })} />{hint && <small className="muted">{hint}</small>}</label>
  );
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal" onMouseDown={e => e.stopPropagation()}>
        <div className="inline"><h2 style={{ margin: 0 }}>🏖 {t("calSetupTitle")}</h2><span className="sp" /><button className="sm" onClick={() => setY(y - 1)}>‹</button><b>{y}</b><button className="sm" onClick={() => setY(y + 1)}>›</button></div>
        <div className="form-grid">
          {num("allowance", t("calAllowance"), t("calAllowanceHint"))}
          {num("carry", t("calCarry"))}
          {num("usedBefore", t("calBefore"), t("calBeforeHint"))}
        </div>
        <table className="cal-tab"><tbody>
          <tr><td>{t("calAllowance")} + {t("calCarry").toLowerCase()}</td><td>{fmtN(total)}</td></tr>
          <tr><td>{t("calBefore")}</td><td>− {fmtN(Number(cur.usedBefore))}</td></tr>
          <tr><td>{t("calInApp")}</td><td>− {fmtN(inApp)}</td></tr>
          <tr className="sum"><td>{t("calLeft")}</td><td>{fmtN(left)} {t("calDays")}</td></tr>
        </tbody></table>
        <div className="modal-foot"><span className="sp" /><button onClick={close}>{t("cancel")}</button><button className="primary" onClick={save}>{t("save")}</button></div>
      </div>
    </div>
  );
}

// Settings: allowance per year + list of leaves
export function LeaveSettings({ data, actions }) {
  const [y, setY] = useState(new Date().getFullYear());
  const ly = leaveYear(data, y);
  const all = data.docs?.["leave-settings"] || {};
  const setCfg = async o => {
    await api.writeDoc("leave-settings", { ...all, [y]: { ...ly.cfg, ...o } });
    actions.refresh();
  };
  return (
    <section className="panel">
      <h2>🏖 {t("calLeave")}</h2>
      <div className="inline">
        <button className="sm" onClick={() => setY(y - 1)}>‹</button><b>{y}</b><button className="sm" onClick={() => setY(y + 1)}>›</button>
        <label className="inl">{t("calAllowance")}<input type="number" min="0" step="0.5" value={ly.cfg.allowance ?? 25} onChange={e => setCfg({ allowance: Number(e.target.value) })} /></label>
        <label className="inl">{t("calCarry")}<input type="number" min="0" step="0.5" value={ly.cfg.carry ?? 0} onChange={e => setCfg({ carry: Number(e.target.value) })} /></label>
        <label className="inl" title={t("calBeforeHint")}>{t("calBefore")}<input type="number" min="0" step="0.5" value={ly.cfg.usedBefore ?? 0} onChange={e => setCfg({ usedBefore: Number(e.target.value) })} /></label>
      </div>
      <p className="muted">{t("calLeft")}: <b>{fmtN(ly.left)}</b> / {fmtN(ly.total)} · {t("calTaken")}: {fmtN(ly.taken)} · {t("calPlanned")}: {fmtN(ly.planned)}</p>
      <div className="rows">
        {ly.list.sort((a, b) => a.from.localeCompare(b.from)).map(l => (
          <div className="row click" key={l.id} onClick={() => actions.open("leave", { item: l })}>
            <div className="row-tx"><b>{LEAVE_ICON[l.type]} {fmtDate(l.from)}{l.to && l.to !== l.from ? " – " + fmtDate(l.to) : ""}</b><small>{t("lv_" + l.type)} · {dayWord(daysOf(l))}{counts(l) ? "" : " · " + t("calNoDeduct")}{l.note ? " · " + l.note : ""}</small></div>
          </div>
        ))}
        {!ly.list.length && <Empty title={t("em_leave_t")} hint={t("em_leave_h")} />}
      </div>
      <button onClick={() => actions.open("leave", {})}>＋ {t("calAddLeave")}</button>
    </section>
  );
}
