// Module "time": time tracking per project – in scope / extra work (change requests), budget, timer, Excel export
import MANUAL from "./manual.md?raw";
import { t } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import TimePage, { TimeEdit, TimerButton, ProjectTime, TodayTime, startTimer, stopTimer, timerOf, projectHours, fh } from "./Time.jsx";

export default {
  id: "time",
  pkg: "basic", title: { sk: "Evidencia hodín", en: "Time tracking" }, desc: { sk: "Hodiny na projektoch, extra práca, rozpočet, stopky", en: "Hours on projects, extra work, budget, timer" },
  manual: [{ order: 14, id: "time", title: "Evidencia hodín", md: MANUAL }],
  order: 25,
  collections: ["time"],
  docs: ["time-timer"],
  i18n: {
    sk: { time: "Hodiny", hrTitle: "Evidencia hodín", hrAdd: "Zapísať hodiny", hrEdit: "Upraviť záznam", hrHours: "Hodiny", hrTask: "Úloha", hrScope: "V rozsahu", hrExtra: "Extra práca", hrCr: "Číslo CR / VO", hrCrBy: "Zadal (kto)", hrCrState: "Stav",
      hrSt_none: "nenahlásené", hrSt_reported: "nahlásené", hrSt_approved: "schválené", hrSt_rejected: "zamietnuté", hrBillable: "Fakturovať", hrRate: "Sadzba", hrRatePh: "€/h (voliteľné)", hrNotePh: "Čo som robil…",
      hrNoHours: "Zadaj počet hodín", hrBudget: "Rozpočet", hrBudgetWarn: "Odpracované {p} % rozpočtu hodín", hrEmpty: "Zatiaľ žiadne hodiny.", hrMode_week: "Týždeň", hrMode_month: "Mesiac", hrAllKinds: "Všetko",
      hrTotal: "Spolu", hrFile: "vykaz_hodin", hrStart: "Spustiť stopky", hrStartHint: "Spustiť stopky (na aktuálnom projekte)", hrStopHint: "Zastaviť a zapísať hodiny", hrStarted: "Stopky bežia – zastavíš ich vľavo dole",
      hrThisWeek: "Hodiny tento týždeň", hrUnreported: "{n} h extra práce ešte nie je nahlásených klientovi", hrMorningExtra: "extra práca nenahlásená klientovi: {n} h", hrMorningBudget: "{p}: {n} % rozpočtu hodín",
      hrTimerTask: "Stopky na túto úlohu", hrAddExtra: "Zapísať extra prácu", hrTimerKey: "Spustiť / zastaviť stopky", hrSheet: "Výkaz hodín" },
    en: { time: "Hours", hrTitle: "Time tracking", hrAdd: "Log hours", hrEdit: "Edit entry", hrHours: "Hours", hrTask: "Task", hrScope: "In scope", hrExtra: "Extra work", hrCr: "CR / VO number", hrCrBy: "Requested by", hrCrState: "State",
      hrSt_none: "not reported", hrSt_reported: "reported", hrSt_approved: "approved", hrSt_rejected: "rejected", hrBillable: "Billable", hrRate: "Rate", hrRatePh: "€/h (optional)", hrNotePh: "What I did…",
      hrNoHours: "Enter the hours", hrBudget: "Budget", hrBudgetWarn: "{p} % of the hour budget used", hrEmpty: "No hours yet.", hrMode_week: "Week", hrMode_month: "Month", hrAllKinds: "All",
      hrTotal: "Total", hrFile: "timesheet", hrStart: "Start timer", hrStartHint: "Start the timer (on the current project)", hrStopHint: "Stop and log the hours", hrStarted: "Timer running – stop it bottom-left",
      hrThisWeek: "Hours this week", hrUnreported: "{n} h of extra work not reported to the client yet", hrMorningExtra: "extra work not reported to the client: {n} h", hrMorningBudget: "{p}: {n} % of the hour budget",
      hrTimerTask: "Timer on this task", hrAddExtra: "Log extra work", hrTimerKey: "Start / stop the timer", hrSheet: "Timesheet" },
  },
  nav: { hub: "hours", order: 50, icon: "M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", label: "time", view: TimePage },
  overlays: { timeEdit: TimeEdit },
  services: { projectHours, fh, timerOf },
  overview: [{ order: 24, view: ProjectTime }],
  today: [{ order: 30, view: TodayTime }],
  sideFoot: [{ order: 5, view: TimerButton }],
  actions: ctx => ({
    startTimer: o => startTimer(ctx, o),
    stopTimer: () => { const tm = timerOf(ctx.data()); if (tm) stopTimer(ctx, tm); },
    logTime: entry => ctx.open("timeEdit", { entry }),
  }),
  commands: a => [
    { id: "hr-log", icon: "⏱", label: t("hrAdd"), keys: "hours hodiny time čas log zapísať timesheet", run: () => a.logTime({ projectId: a.route().view === "project" ? a.route().projectId : "" }) },
    { id: "hr-extra", icon: "➕", label: t("hrAddExtra"), keys: "extra work práca CR change request variation", run: () => a.logTime({ kind: "extra", projectId: a.route().view === "project" ? a.route().projectId : "" }) },
    { id: "hr-timer", icon: "▶", label: t("hrTimerKey"), keys: "timer stopky start stop", run: () => (timerOf(a.data()) ? a.stopTimer() : a.startTimer({ projectId: a.route().view === "project" ? a.route().projectId : "" })) },
    { id: "hr-page", icon: "📊", label: t("hrSheet"), keys: "timesheet výkaz hodiny export excel", run: () => a.go({ view: "time" }) },
  ],
  keys: [{ key: "t", ctrl: true, shift: true, label: "hrTimerKey", run: a => { const tm = timerOf(a.data()); tm ? a.stopTimer() : a.startTimer({ projectId: a.route().view === "project" ? a.route().projectId : "" }); } }],
  morning: d => {
    const out = [];
    const un = (d.time || []).filter(x => x.kind === "extra" && (x.crState || "none") === "none").reduce((a, x) => a + (Number(x.hours) || 0), 0);
    if (un) out.push(t("hrMorningExtra", { n: fh(un) }));
    for (const p of d.projects.filter(p => p.status !== "done" && Number(p.hoursBudget))) {
      const h = projectHours(d, p.id);
      if (h.pct >= 0.8) out.push(t("hrMorningBudget", { p: p.name, n: Math.round(h.pct * 100) }));
    }
    return out;
  },
  search: (d, q) => {
    const l = q.toLowerCase();
    return (d.time || []).filter(x => `${x.note || ""} ${x.cr || ""}`.toLowerCase().includes(l)).slice(0, 20)
      .map(x => ({ key: "tm" + x.id, icon: "⏱", title: `${fh(x.hours)} h · ${x.note || x.cr || ""}`, snippet: x.date, projectId: x.projectId, route: { view: "time" } }));
  },
  onProjectDelete: pid => api.where("time", "projectId", pid, { projectId: "" }),
};
