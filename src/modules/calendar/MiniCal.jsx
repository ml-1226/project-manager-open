// Month calendar on Today: dots for deadlines (tasks, mail, inputs, milestones), meetings and own events,
// holidays in colour, vacation days shaded. Items come from every module's timeline (registry.timeline).
import React, { useMemo, useState } from "react";
import { t, loc } from "../../core/i18n.js";
import { registry } from "../../core/registry.js";
import { isoDay, todayIso, fmtTime, dtf } from "../../core/util.js";
import { holidays, rangeDays } from "./days.js";

const WD = { weekday: "narrow" }, MY = { month: "long", year: "numeric" };
const GROUP = { task: "dl", dl: "dl", inp: "dl", ms: "dl", meet: "meet", event: "ev" };

export const GROUPS = GROUP;
/** everything dated, per day ({ "2026-12-04": [timeline items…] }) + holidays of y, y+1 + leave days – shared with the month page */
export function useCalData(data, y) {
  const items = useMemo(() => {
    const out = {};
    const add = (d, it) => (out[d] ||= []).push(it);
    for (const it of registry.timeline(data)) {
      if (it.k === "leave") continue;
      const d = it.date || (it.at ? isoDay(it.at) : "");
      if (d) add(d, it);
    }
    // meetings without a project are not on the timeline – the calendar shows them too
    for (const x of data.mirror?.meetings || []) if (!x.project) add(isoDay(x.start), { k: "meet", at: x.start, title: `${fmtTime(x.start)} ${x.summary}` });
    return out;
  }, [data]);
  const hol = useMemo(() => Object.fromEntries([...holidays(y), ...holidays(y + 1)].map(h => [h.date, h])), [y]);
  const leave = useMemo(() => {
    const s = new Set();
    for (const l of data.leave || []) {
      const skip = new Set(l.skip || []);
      for (const x of rangeDays(l.from, l.to || l.from)) if (!skip.has(x.iso)) s.add(x.iso);
    }
    return s;
  }, [data.leave]);
  return { items, hol, leave };
}

export function MiniCal({ data, actions }) {
  const [ym, setYm] = useState(() => { const d = new Date(); return [d.getFullYear(), d.getMonth()]; });
  const [sel, setSel] = useState(todayIso());
  const [y, m] = ym;
  const today = todayIso();
  const { items, hol, leave } = useCalData(data, y);
  const first = new Date(y, m, 1, 12);
  const lead = (first.getDay() + 6) % 7;
  const days = Array.from({ length: 42 }, (_, i) => new Date(y, m, 1 - lead + i, 12));
  const wd = Array.from({ length: 7 }, (_, i) => dtf(WD).format(new Date(2024, 0, 1 + i)));
  const go = d => setYm(([a, b]) => { const n = new Date(a, b + d, 1); return [n.getFullYear(), n.getMonth()]; });
  const selItems = (items[sel] || []).slice().sort((a, b) => (a.at || 0) - (b.at || 0));
  const kinds = registry.timelineKinds;
  return (
    <div className="mcal">
      <div className="mcal-head">
        <button className="ghost sm" onClick={() => go(-1)}>‹</button>
        <b onClick={() => { const d = new Date(); setYm([d.getFullYear(), d.getMonth()]); setSel(today); }} title={t("calToday")}>
          {dtf(MY).format(first)}
        </b>
        <button className="ghost sm" onClick={() => go(1)}>›</button>
      </div>
      <div className="mcal-grid">
        {wd.map((w, i) => <span key={i} className="mcal-wd">{w}</span>)}
        {days.map(d => {
          const iso = isoDay(d);
          const its = items[iso] || [];
          const groups = [...new Set(its.map(x => GROUP[x.k] || "ev"))];
          const h = hol[iso];
          const cls = ["mcal-d", d.getMonth() !== m && "out", iso === today && "today", iso === sel && "sel", d.getDay() % 6 === 0 && "we",
            h?.off && "hol", leave.has(iso) && "leave"].filter(Boolean).join(" ");
          return (
            <button key={iso} className={cls} title={[h?.name, leave.has(iso) && t("calLeave"), ...its.slice(0, 6).map(x => x.title)].filter(Boolean).join("\n")} onClick={() => setSel(iso)}>
              <span>{d.getDate()}</span>
              <i className="mcal-dots">{groups.slice(0, 3).map(g => <em key={g} className={"g-" + g} />)}</i>
            </button>
          );
        })}
      </div>
      <div className="mcal-legend"><span><em className="g-dl" />{t("calLgDl")}</span><span><em className="g-meet" />{t("calLgMeet")}</span><span><em className="g-ev" />{t("calLgEv")}</span><span><em className="g-leave" />{t("calLeave")}</span></div>
      <div className="mcal-day">
        <small className="muted">{new Date(sel + "T12:00").toLocaleDateString(loc(), { weekday: "long", day: "numeric", month: "long" })}{hol[sel] ? ` · ${hol[sel].name}` : ""}</small>
        {selItems.map((it, i) => (
          <div key={i} className={"mcal-it" + (it.route || it.run ? " click" : "")} onClick={() => (it.run ? it.run(actions) : it.route && actions.go(it.route))}>
            <span>{kinds[it.k]?.sym || "•"}</span><span className="mcal-it-t">{it.title}</span>
          </div>
        ))}
        {!selItems.length && <small className="muted">{t("calFree")}</small>}
        <button className="ghost sm" onClick={() => actions.open("event", { date: sel })}>＋ {t("evAdd")}</button>
      </div>
    </div>
  );
}
