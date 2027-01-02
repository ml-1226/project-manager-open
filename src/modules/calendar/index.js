// Module "calendar": Slovak name days, holidays / days off, vacation allowance and leave
import MANUAL from "./manual.md?raw";
import { lazy } from "react";
import { t } from "../../core/i18n.js";
import { todayIso, isoDay } from "../../core/util.js";
import { api } from "../../core/api.js";
import { TodayCalendar, LeaveModal, LeaveCfgModal, LeaveSettings, LEAVE_ICON } from "./Calendar.jsx";
import { EventModal, EventSettings, evTitle, fmtOcc } from "./Events.jsx";
import { upcomingEvents, occStart } from "./events.js";
import { meniny, holidays, workDays, rangeDays } from "./days.js";

export default {
  id: "calendar",
  hotkeys: [{ keys: "Alt+← / Alt+→", label: "kbCalMonth", group: "kbgCal" }],
  // Settings → Modules
  pkg: "basic", title: { sk: "Kalendár a dovolenka", en: "Calendar and leave" }, desc: { sk: "Sviatky, meniny, udalosti, dovolenka", en: "Holidays, name days, events, leave" },
  manual: [{ order: 17, id: "calendar", title: "Kalendár a dovolenka", md: MANUAL }],
  order: 70,
  collections: ["leave", "events"],
  docs: ["leave-settings"],
  i18n: {
    sk: { calTomorrow: "zajtra", calFind: "Kedy má meniny…", calHolidays: "Najbližšie sviatky", calOff: "voľno", calWork: "pracovný deň", calLeave: "Dovolenka",
      calDaysLeft: "dní zostáva", calTaken: "čerpané", calPlanned: "naplánované", calDays: "dní", calNoDeduct: "neodpočítava sa", calAddLeave: "Dovolenka / voľno",
      calEditLeave: "Upraviť voľno", calFrom: "Od", calTo: "Do", calType: "Druh", calHalf: "Pol dňa", calNoDeductLong: "Neodpočítať z nároku na dovolenku",
      calNote: "Poznámka (napr. Chorvátsko 🏝)", calWorkDays: "Pracovné dni (bez víkendov a sviatkov)", calDeducts: "odpočíta sa z dovolenky", calAllowance: "Nárok (dni)",
      calCarry: "Prenos z min. roka", calLeft: "Zostáva", calOnLeave: "Dnes máš voľno – choď preč od počítača 😺", calMeniny: "Meniny: {n}",
      calHolidaysEv: "Sviatky a udalosti", calToday: "Späť na dnes", calendarPage: "Kalendár", calTodayBtn: "Dnes", calMore: "+{n} ďalšie", calPageHint: "Klik na deň = nová udalosť · Alt+← / Alt+→ = mesiac", calLgDl: "termíny", calLgMeet: "stretnutia", calLgEv: "udalosti", calFree: "Nič naplánované.", calDay1: "deň", calDay2: "dni", calCancelLeave: "Zrušiť dovolenku", calCancelLeaveQ: "Zrušiť (vymazať) túto dovolenku?", calPickHint: "Klikni na dni, ktoré sa nemajú rátať do dovolenky (napr. v ten deň pracuješ). Víkendy a sviatky sa nerátajú nikdy.", calSkipped: "nepočíta sa – klikni pre započítanie", calCounted: "počíta sa – klikni pre vynechanie", calWeekend: "víkend", calSkippedN: "vynechané: {n}", calSetup: "Nastaviť", calSetupTitle: "Nárok na dovolenku", calAllowanceHint: "ročný nárok podľa zmluvy",
      calBefore: "Už vyčerpané (mimo appky)", calBeforeHint: "dni, ktoré si si tento rok vybral pred zapisovaním do appky", calBeforeShort: "z toho mimo appky", calInApp: "Zapísané v appke",
      evAdd: "Udalosť", evEdit: "Upraviť udalosť", evTitle: "Názov (napr. Narodeniny – mama)", evDate: "Dátum", evTime: "Čas (prázdne = celý deň)", evEnd: "Do (čas)",
      evRepeat: "Opakovanie", evRep_none: "Neopakuje sa", evRep_weekly: "Každý týždeň", evRep_monthly: "Každý mesiac", evRep_yearly: "Každý rok", evUntil: "Opakovať do",
      evRemind: "Pripomenúť", evNoRemind: "Nepripomínať", evAtStart: "V čase začiatku", evAllDay: "Celodenná udalosť – pripomenie sa v rannom súhrne (a deň vopred, ak nastavíš 1 deň a viac).",
      evYears: "Zobrazovať počet rokov (narodeniny, výročie)", evPlace: "Miesto", evDesc: "Popis, poznámky…", evAll: "Moje udalosti", evToday: "Dnes: {n}", evTl: "Udalosti",
      lv_vacation: "Dovolenka", lv_comp: "Náhradné voľno", lv_sick: "PN / sick day", lv_other: "Iné voľno", leaveTl: "Dovolenka" },
    en: { calTomorrow: "tomorrow", calFind: "When is the name day of…", calHolidays: "Next public holidays", calOff: "day off", calWork: "working day", calLeave: "Vacation",
      calDaysLeft: "days left", calTaken: "taken", calPlanned: "planned", calDays: "days", calNoDeduct: "not deducted", calAddLeave: "Vacation / time off",
      calEditLeave: "Edit time off", calFrom: "From", calTo: "To", calType: "Type", calHalf: "Half day", calNoDeductLong: "Do not deduct from the vacation allowance",
      calNote: "Note (e.g. Croatia 🏝)", calWorkDays: "Working days (no weekends and holidays)", calDeducts: "deducted from vacation", calAllowance: "Allowance (days)",
      calCarry: "Carried over", calLeft: "Left", calOnLeave: "You are off today – step away from the computer 😺", calMeniny: "Name day: {n}",
      calHolidaysEv: "Holidays & events", calToday: "Back to today", calendarPage: "Calendar", calTodayBtn: "Today", calMore: "+{n} more", calPageHint: "Click a day = new event · Alt+← / Alt+→ = month", calLgDl: "deadlines", calLgMeet: "meetings", calLgEv: "events", calFree: "Nothing planned.", calDay1: "day", calDay2: "days", calCancelLeave: "Cancel this leave", calCancelLeaveQ: "Cancel (delete) this leave?", calPickHint: "Click the days that should not count as vacation (e.g. you work that day). Weekends and holidays never count.", calSkipped: "not counted – click to count", calCounted: "counted – click to skip", calWeekend: "weekend", calSkippedN: "skipped: {n}", calSetup: "Set up", calSetupTitle: "Vacation allowance", calAllowanceHint: "yearly allowance per contract",
      calBefore: "Already taken (outside the app)", calBeforeHint: "days you took this year before tracking them in the app", calBeforeShort: "of which outside the app", calInApp: "Recorded in the app",
      evAdd: "Event", evEdit: "Edit event", evTitle: "Title (e.g. Mum's birthday)", evDate: "Date", evTime: "Time (empty = all day)", evEnd: "Until (time)",
      evRepeat: "Repeat", evRep_none: "Does not repeat", evRep_weekly: "Every week", evRep_monthly: "Every month", evRep_yearly: "Every year", evUntil: "Repeat until",
      evRemind: "Remind", evNoRemind: "No reminder", evAtStart: "At start time", evAllDay: "All-day event – shown in the morning summary (and the day before with 1 day or more).",
      evYears: "Show number of years (birthday, anniversary)", evPlace: "Place", evDesc: "Description, notes…", evAll: "My events", evToday: "Today: {n}", evTl: "Events",
      lv_vacation: "Vacation", lv_comp: "Compensatory time off", lv_sick: "Sick day", lv_other: "Other time off", leaveTl: "Vacation" },
  },
  nav: { hub: "plan", order: 40, icon: "calendar", label: "calendarPage", view: lazy(() => import("./MonthView.jsx")), full: true },
  today: [{ order: 5, view: TodayCalendar }],
  services: { holidays, workDays, rangeDays },
  commands: a => [
    { id: "cal-ev", icon: "📅", label: t("evAdd"), keys: "event udalosť calendar kalendár meeting", run: () => a.open("event", {}) },
    { id: "cal-leave", icon: "🏖", label: t("calAddLeave"), keys: "vacation dovolenka leave", run: () => a.open("leave", {}) },
  ],
  overlays: { leave: LeaveModal, leaveCfg: LeaveCfgModal, event: EventModal },
  settings: [{ order: 30, view: LeaveSettings }, { order: 31, view: EventSettings }],
  timelineKinds: { leave: { sym: "🏖", label: "leaveTl", order: 60 }, event: { sym: "📌", label: "evTl", order: 61 } },
  timeline: d => [
    ...(d.leave || []).map(l => ({ k: "leave", date: l.from, title: `${LEAVE_ICON[l.type]} ${l.note || t("lv_" + l.type)}`, projectId: "", label: true, run: a => a.open("leave", { item: l }) })),
    ...upcomingEvents(d.events, new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10), 455).map(o => ({ k: "event", date: o.date, title: evTitle(o), projectId: "", label: true, run: a => a.open("event", { item: o.ev }),
      // calendar drag & drop: a one-off event moves, a repeating one shifts its whole series by the same days
      move: async (date, a) => { const dd = Math.round((new Date(date + "T12:00") - new Date(o.date + "T12:00")) / 864e5); const base = new Date(o.ev.date + "T12:00"); base.setDate(base.getDate() + dd); await api.save("events", { ...o.ev, date: o.ev.repeat && o.ev.repeat !== "none" ? isoDay(base) : date }); a.refresh(); } })),
  ],
  // timed events: notify `remind` minutes before; all-day events with remind ≥ 1 day: the day(s) before at morning
  remind: (d, now) => upcomingEvents(d.events, todayIso(), 8)
    .filter(o => (o.ev.remind ?? 30) >= 0)
    .filter(o => {
      const lead = (o.ev.remind ?? 30) * 60000;
      const st = o.ev.time ? occStart(o) : occStart(o) + 8 * 3600e3; // all-day → 08:00
      return now >= st - lead && now < st + 3600e3;
    })
    .map(o => ({ key: `ev|${o.ev.id}|${o.date}`, title: evTitle(o), body: fmtOcc(o) + (o.ev.place ? " · " + o.ev.place : "") })),
  morning: d => {
    const n = meniny(new Date());
    const ev = upcomingEvents(d.events, todayIso(), 0).map(o => evTitle(o) + (o.ev.time ? " " + o.ev.time : ""));
    return [...(n.length ? [t("calMeniny", { n: n.join(", ") })] : []), ...(ev.length ? [t("evToday", { n: ev.join(", ") })] : [])];
  },
};
