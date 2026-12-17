// Pure date helpers (no UI imports, so they can be unit-tested in node).
const pad = n => String(n).padStart(2, "0");
const local = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** next due date of a repeating task; monthly steps keep the day or fall back to the month's last day (31.1. + 1 month = 28./29.2.) */
export function nextDue(iso, rep, today = local(new Date())) {
  const d = new Date((iso || today) + "T12:00");
  const add = { day: [0, 1], week: [0, 7], "2week": [0, 14], month: [1, 0], quarter: [3, 0], year: [12, 0] }[rep];
  if (rep === "workday") { do d.setDate(d.getDate() + 1); while (d.getDay() % 6 === 0); }
  else if (add) {
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + add[0]);
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    d.setDate(d.getDate() + add[1]);
  }
  return local(d);
}
