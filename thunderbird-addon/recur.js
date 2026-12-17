"use strict";
// Project Manager – recurring meetings (expansion, description, edit form). Vibecoded by Martin Lukacin
/* exported expandMeeting, occurrencesBetween, describeRecur, buildRecurForm, recurFromRRule */

const RC_DAY = 86400000;

// Offset (ms) of an IANA zone at a UTC instant.
function rcOffset(utc, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(new Date(utc)).map(x => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - Math.floor(utc / 1000) * 1000;
}

// Wall-clock parts of an instant in a zone.
function rcParts(utc, tz) {
  const d = new Date(utc + rcOffset(utc, tz));
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), wd: d.getUTCDay() };
}

// UTC instant of a wall-clock time in a zone.
function rcZoned(y, m, d, h, mi, tz) {
  const naive = Date.UTC(y, m, d, h, mi);
  let utc = naive - rcOffset(naive, tz);
  utc = naive - rcOffset(utc, tz);
  return utc;
}

const dayNum = (y, m, d) => Math.floor(Date.UTC(y, m, d) / RC_DAY);

/**
 * recur = { freq: "daily" | "weekly" | "monthly", interval: 1, days: [0..6] (weekly, Sunday = 0),
 *           until: "YYYY-MM-DD" | null, count: number | null, tz: IANA zone the rule is anchored in }
 * Returns occurrences [{ start, end, index }] whose time range overlaps [from, to).
 */
function expandMeeting(m, from, to, fallbackTz) {
  const r = m.recur;
  const dur = Math.max(0, (m.end || m.start) - m.start);
  if (!r || !r.freq) return m.end > from && m.start < to ? [{ start: m.start, end: m.end, index: 0 }] : [];
  const tz = r.tz || fallbackTz || "UTC";
  const b = rcParts(m.start, tz);
  const baseDay = dayNum(b.y, b.m, b.d);
  const interval = Math.max(1, Number(r.interval) || 1);
  const days = (r.days && r.days.length ? r.days : [b.wd]).map(Number);
  const untilDay = r.until ? dayNum(+r.until.slice(0, 4), +r.until.slice(5, 7) - 1, +r.until.slice(8, 10)) : Infinity;
  const exdates = new Set(r.exdates || []);
  const out = [];
  let count = 0;
  const maxCount = Number(r.count) || Infinity;
  const fromP = rcParts(from - dur - RC_DAY, tz);
  let day = Math.max(baseDay, dayNum(fromP.y, fromP.m, fromP.d) - 1);
  // For a count limit we must start counting from the first occurrence.
  if (maxCount !== Infinity) day = baseDay;
  const toP = rcParts(to + RC_DAY, tz);
  const lastDay = Math.min(untilDay, dayNum(toP.y, toP.m, toP.d));
  const baseWeek = Math.floor((baseDay + 3) / 7); // weeks starting Monday (1970-01-01 was a Thursday)
  for (; day <= lastDay; day++) {
    const dt = new Date(day * RC_DAY);
    const y = dt.getUTCFullYear(), mo = dt.getUTCMonth(), d = dt.getUTCDate(), wd = dt.getUTCDay();
    let hit = false;
    if (r.freq === "daily") hit = (day - baseDay) % interval === 0;
    else if (r.freq === "weekly") hit = days.includes(wd) && (Math.floor((day + 3) / 7) - baseWeek) % interval === 0;
    else if (r.freq === "monthly") {
      const months = (y - b.y) * 12 + (mo - b.m);
      hit = d === b.d && months % interval === 0;
    }
    if (!hit) continue;
    count++;
    if (count > maxCount) break;
    const iso = `${y}-${String(mo + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (exdates.has(iso)) continue;
    const start = rcZoned(y, mo, d, b.h, b.mi, tz);
    const end = start + dur;
    if (end > from && start < to) out.push({ start, end, index: count - 1 });
  }
  return out;
}

// All occurrences of all meetings in [from, to), as meeting copies with start/end of the occurrence.
function occurrencesBetween(meetings, from, to, tz) {
  const out = [];
  for (const m of meetings || []) {
    for (const o of expandMeeting(m, from, to, tz)) {
      out.push({ ...m, start: o.start, end: o.end, occurrence: o.index, seriesStart: m.start, occKey: `${m.uid}@${o.start}` });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

// Is the series still running after `now`?
function recurAlive(m, now) {
  if (!m.recur) return m.end > now;
  if (m.recur.until) return Date.parse(m.recur.until + "T23:59:59Z") > now;
  if (m.recur.count) return expandMeeting(m, now, now + 400 * RC_DAY).length > 0;
  return true;
}

const RC_TXT = {
  en: { daily: "Every day", everyNDays: "Every {n} days", weekly: "Every week", everyNWeeks: "Every {n} weeks",
    monthly: "Every month", everyNMonths: "Every {n} months", on: "on", until: "until", times: "{n}×",
    days: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], fromInvite: "from the invitation",
    title: "Repeat this meeting", freq: "Repeats", fDaily: "daily", fWeekly: "weekly", fMonthly: "monthly",
    every: "every", unitD: "day(s)", unitW: "week(s)", unitM: "month(s)", onDays: "On", untilLbl: "Until (optional)",
    save: "Save", remove: "Not recurring", cancel: "Cancel", set: "🔁 Set as recurring…", edit: "Edit", none: "Does not repeat" },
  sk: { daily: "Každý deň", everyNDays: "Každých {n} dní", weekly: "Každý týždeň", everyNWeeks: "Každé {n} týždne",
    monthly: "Každý mesiac", everyNMonths: "Každé {n} mesiace", on: "v", until: "do", times: "{n}×",
    days: ["ne", "po", "ut", "st", "št", "pi", "so"], fromInvite: "z pozvánky",
    title: "Opakovanie stretnutia", freq: "Opakuje sa", fDaily: "denne", fWeekly: "týždenne", fMonthly: "mesačne",
    every: "každý/ch", unitD: "deň/dní", unitW: "týždeň/týždne", unitM: "mesiac/mesiace", onDays: "V dňoch", untilLbl: "Do (nepovinné)",
    save: "Uložiť", remove: "Neopakuje sa", cancel: "Zrušiť", set: "🔁 Nastaviť opakovanie…", edit: "Upraviť", none: "Neopakuje sa" },
};

function describeRecur(r, lang) {
  const t = RC_TXT[lang] || RC_TXT.en;
  if (!r || !r.freq) return t.none;
  const n = Math.max(1, Number(r.interval) || 1);
  let s = r.freq === "daily" ? (n === 1 ? t.daily : t.everyNDays.replace("{n}", n))
    : r.freq === "monthly" ? (n === 1 ? t.monthly : t.everyNMonths.replace("{n}", n))
      : (n === 1 ? t.weekly : t.everyNWeeks.replace("{n}", n));
  if (lang === "sk" && n >= 5) s = s.replace("Každé", "Každých").replace("týždne", "týždňov").replace("mesiace", "mesiacov");
  if (lang === "sk" && n >= 2 && n <= 4 && r.freq === "daily") s = s.replace("Každých", "Každé").replace("dní", "dni");
  if (r.freq === "weekly" && r.days?.length) {
    const order = [1, 2, 3, 4, 5, 6, 0];
    s += ` ${t.on} ${order.filter(d => r.days.includes(d)).map(d => t.days[d]).join(", ")}`;
  }
  if (r.until) s += ` · ${t.until} ${new Date(r.until + "T12:00:00Z").toLocaleDateString(lang === "en" ? "en-GB" : "sk-SK")}`;
  if (r.count) s += ` · ${t.times.replace("{n}", r.count)}`;
  if (r.source === "invite") s += ` (${t.fromInvite})`;
  return s;
}

// RRULE from an invitation → recur object.
function recurFromRRule(rrule, tz) {
  if (!rrule) return null;
  const p = Object.fromEntries(rrule.split(";").map(x => x.split("=")).filter(x => x.length === 2).map(([k, v]) => [k.toUpperCase(), v]));
  const freq = { DAILY: "daily", WEEKLY: "weekly", MONTHLY: "monthly" }[(p.FREQ || "").toUpperCase()];
  if (!freq) return null;
  const map = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
  const days = (p.BYDAY || "").split(",").map(x => map[x.replace(/^[+-]?\d+/, "")]).filter(x => x !== undefined);
  let until = null;
  if (p.UNTIL) until = `${p.UNTIL.slice(0, 4)}-${p.UNTIL.slice(4, 6)}-${p.UNTIL.slice(6, 8)}`;
  return { freq, interval: Number(p.INTERVAL) || 1, days, until, count: p.COUNT ? Number(p.COUNT) : null, tz, source: "invite" };
}

/**
 * Builds the edit form. opts = { doc, recur, startMs, tz, lang, onSave(recur|null), onCancel() }
 */
function buildRecurForm(opts) {
  const { doc, lang } = opts;
  const t = RC_TXT[lang] || RC_TXT.en;
  const r = opts.recur || {};
  const base = rcParts(opts.startMs, opts.tz);
  const el = (tag, cls, text) => {
    const e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const form = el("div", "pm-rf");
  form.append(el("div", "pm-rf-title", t.title));

  const row1 = el("div", "pm-rf-row");
  const freq = el("select", "pm-rf-in");
  for (const [v, l] of [["weekly", t.fWeekly], ["daily", t.fDaily], ["monthly", t.fMonthly]]) {
    const o = el("option", "", l);
    o.value = v;
    freq.append(o);
  }
  freq.value = r.freq || "weekly";
  const interval = el("input", "pm-rf-in pm-rf-num");
  interval.type = "number";
  interval.min = "1";
  interval.max = "12";
  interval.value = String(r.interval || 1);
  const unit = el("span", "pm-rf-unit");
  const every = el("span", "pm-rf-unit", t.every);
  row1.append(el("label", "pm-rf-lbl", t.freq), freq, every, interval, unit);
  form.append(row1);

  const row2 = el("div", "pm-rf-row pm-rf-days");
  row2.append(el("label", "pm-rf-lbl", t.onDays));
  const chosen = new Set(r.days?.length ? r.days : [base.wd]);
  const dayBtns = [];
  for (const d of [1, 2, 3, 4, 5, 6, 0]) {
    const b = el("button", "pm-rf-day" + (chosen.has(d) ? " on" : ""), t.days[d]);
    b.type = "button";
    b.addEventListener("click", () => {
      if (chosen.has(d) && chosen.size > 1) chosen.delete(d);
      else chosen.add(d);
      b.classList.toggle("on", chosen.has(d));
    });
    dayBtns.push(b);
    row2.append(b);
  }
  form.append(row2);

  const row3 = el("div", "pm-rf-row");
  const until = el("input", "pm-rf-in");
  until.type = "date";
  until.value = r.until || "";
  row3.append(el("label", "pm-rf-lbl", t.untilLbl), until);
  form.append(row3);

  const sync = () => {
    const n = Math.max(1, Number(interval.value) || 1);
    if (lang === "sk") {
      const f = (a, b, c) => (n === 1 ? a : n < 5 ? b : c);
      every.textContent = f("každý", "každé", "každých");
      unit.textContent = freq.value === "daily" ? f("deň", "dni", "dní") : freq.value === "monthly" ? f("mesiac", "mesiace", "mesiacov") : f("týždeň", "týždne", "týždňov");
    } else {
      every.textContent = "every";
      unit.textContent = (freq.value === "daily" ? "day" : freq.value === "monthly" ? "month" : "week") + (n === 1 ? "" : "s");
    }
    row2.style.display = freq.value === "weekly" ? "" : "none";
  };
  freq.addEventListener("change", sync);
  interval.addEventListener("input", sync);
  sync();

  const actions = el("div", "pm-rf-actions");
  const save = el("button", "pm-rf-save", t.save);
  save.type = "button";
  save.addEventListener("click", () => opts.onSave({
    freq: freq.value, interval: Math.max(1, Math.min(12, Number(interval.value) || 1)),
    days: freq.value === "weekly" ? [...chosen].sort() : [], until: until.value || null, count: null,
    tz: opts.tz, source: "manual", exdates: r.exdates || [],
  }));
  const remove = el("button", "pm-rf-btn", t.remove);
  remove.type = "button";
  remove.addEventListener("click", () => opts.onSave(null));
  const cancel = el("button", "pm-rf-btn", t.cancel);
  cancel.type = "button";
  cancel.addEventListener("click", () => opts.onCancel?.());
  actions.append(save, remove, cancel);
  form.append(actions);
  return form;
}

// Minimal CSS for the form (used in the message banner and the dashboard).
const RECUR_FORM_CSS = `
.pm-rf { margin-top: 10px; padding: 12px 14px; border-radius: 12px; border: 1px solid var(--pm-border, rgba(127,127,127,.25));
  background: var(--pm-card, rgba(127,127,127,.08)); display: grid; gap: 8px; }
.pm-rf-title { font-weight: 700; }
.pm-rf-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; }
.pm-rf-lbl { min-width: 110px; color: var(--pm-muted, #6b7280); font-size: 12px; }
.pm-rf-in { font: inherit; color: inherit; background: var(--pm-bg, transparent); border: 1px solid var(--pm-border, rgba(127,127,127,.35));
  border-radius: 8px; padding: 5px 8px; }
.pm-rf-num { width: 64px; }
.pm-rf-unit { color: var(--pm-muted, #6b7280); font-size: 12px; }
.pm-rf-day, .pm-rf-btn, .pm-rf-save { font: inherit; cursor: pointer; border-radius: 8px; padding: 5px 10px; border: 1px solid var(--pm-border, rgba(127,127,127,.35));
  background: var(--pm-bg, transparent); color: inherit; }
.pm-rf-day { min-width: 40px; }
.pm-rf-day.on, .pm-rf-save { background: var(--pm-accent, #6366f1); border-color: var(--pm-accent, #6366f1); color: #fff; font-weight: 700; }
.pm-rf-actions { display: flex; flex-wrap: wrap; gap: 8px; }
@media (max-width: 520px) { .pm-rf-lbl { min-width: 100%; } .pm-rf-actions > * { flex: 1 1 100%; } }
`;
