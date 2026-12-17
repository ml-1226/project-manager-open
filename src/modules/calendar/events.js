// Personal events: one-off or repeating (weekly / monthly / yearly). Expanded into occurrences on the fly.
import { isoDay } from "../../core/util.js";

export const REPEATS = ["none", "weekly", "monthly", "yearly"];
const d0 = iso => new Date(iso + "T12:00");

/** occurrences of one event in [from, to] (ISO days, inclusive) → [{ev, date}] */
export function occurrences(ev, from, to) {
  if (!ev.date) return [];
  const out = [];
  const start = d0(ev.date);
  const until = ev.until && ev.until < to ? ev.until : to;
  const rep = ev.repeat || "none";
  if (rep === "none") return ev.date >= from && ev.date <= to ? [{ ev, date: ev.date }] : [];
  for (let i = 0; i < 2000; i++) {
    let d;
    if (rep === "weekly") d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7 * i, 12);
    else if (rep === "monthly") {
      d = new Date(start.getFullYear(), start.getMonth() + i, 1, 12);
      const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      d.setDate(Math.min(start.getDate(), last));
    } else d = new Date(start.getFullYear() + i, start.getMonth(), Math.min(start.getDate(), new Date(start.getFullYear() + i, start.getMonth() + 1, 0).getDate()), 12);
    const iso = isoDay(d);
    if (iso > until) break;
    if (iso >= from) out.push({ ev, date: iso });
  }
  return out;
}

export function upcomingEvents(events, from, days) {
  const to = isoDay(new Date(d0(from).getTime() + days * 864e5));
  return (events || []).flatMap(e => occurrences(e, from, to)).sort((a, b) => (a.date + (a.ev.time || "")).localeCompare(b.date + (b.ev.time || "")));
}

/** start timestamp of an occurrence (local time); all-day → 00:00 */
export const occStart = o => new Date(`${o.date}T${o.ev.time || "00:00"}`).getTime();

/** years since the first date – for birthdays / anniversaries (yearly) */
export const yearsOf = o => (o.ev.repeat === "yearly" ? Number(o.date.slice(0, 4)) - Number(o.ev.date.slice(0, 4)) : 0);
