// Slovak name days (data: sk-meniny, MIT) + public holidays and days off (zákon 241/1993 Z. z. as amended, state 2026)
import MENINY from "./meniny.json";
import { isoDay } from "../../core/util.js";
import { getLang } from "../../core/i18n.js";

const pad = n => String(n).padStart(2, "0");
export const meniny = date => MENINY[`${pad(date.getMonth() + 1)}-${pad(date.getDate())}`] || [];
export function findNameDay(q) {
  const s = q.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  if (s.length < 2) return [];
  const out = [];
  for (const [md, names] of Object.entries(MENINY))
    for (const n of names) if (n.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").startsWith(s)) out.push({ name: n, md });
  return out.slice(0, 8);
}

function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, month - 1, day);
}

/** [{date: "YYYY-MM-DD", name, off}] – off = day off (deň pracovného pokoja) */
export function holidays(y) {
  const e = easter(y);
  const add = (d, n) => isoDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
  const L = (sk, en) => (getLang() === "en" ? en : sk);
  const f = (md, sk, en, off = true) => ({ date: `${y}-${md}`, name: L(sk, en), off });
  const eas = (n, sk, en) => ({ date: add(e, n), name: L(sk, en), off: true });
  return [
    f("01-01", "Deň vzniku Slovenskej republiky", "Establishment of the Slovak Republic"),
    f("01-06", "Zjavenie Pána (Traja králi)", "Epiphany"),
    eas(-2, "Veľký piatok", "Good Friday"),
    eas(0, "Veľkonočná nedeľa", "Easter Sunday"),
    eas(1, "Veľkonočný pondelok", "Easter Monday"),
    f("05-01", "Sviatok práce", "Labour Day"),
    f("05-08", "Deň víťazstva nad fašizmom", "Victory over Fascism Day", y !== 2026),
    f("07-05", "Sviatok sv. Cyrila a Metoda", "St. Cyril and Methodius Day"),
    f("08-29", "Výročie SNP", "Slovak National Uprising Day"),
    f("09-01", "Deň Ústavy SR", "Constitution Day", y < 2024),
    f("09-15", "Sedembolestná Panna Mária", "Our Lady of Sorrows", y !== 2026),
    f("10-28", "Deň vzniku samostatného česko-slovenského štátu", "Independent Czecho-Slovak State Day", false),
    f("11-01", "Sviatok Všetkých svätých", "All Saints' Day"),
    f("11-17", "Deň boja za slobodu a demokraciu", "Freedom and Democracy Day", y < 2025),
    f("12-24", "Štedrý deň", "Christmas Eve"),
    f("12-25", "Prvý sviatok vianočný", "Christmas Day"),
    f("12-26", "Druhý sviatok vianočný", "St. Stephen's Day"),
  ].sort((a, b) => a.date.localeCompare(b.date));
}
const offCache = {};
export const isDayOff = iso => {
  const y = Number(iso.slice(0, 4));
  offCache[y] ||= new Set(holidays(y).filter(h => h.off).map(h => h.date));
  return offCache[y].has(iso);
};
/** working days (Mon–Fri, not a day off) between two ISO dates, inclusive */
export function workDays(from, to) {
  if (!from) return 0;
  let d = new Date(from + "T12:00:00");
  const end = new Date((to || from) + "T12:00:00");
  let n = 0;
  for (let i = 0; d <= end && i < 800; i++) {
    const iso = isoDay(d);
    if (d.getDay() % 6 !== 0 && !isDayOff(iso)) n++;
    d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 12);
  }
  return n;
}

/** every day of a range: [{iso, d, work, holiday}] (max ~2 years) */
export function rangeDays(from, to) {
  const out = [];
  if (!from) return out;
  let d = new Date(from + "T12:00:00");
  const end = new Date((to || from) + "T12:00:00");
  for (let i = 0; d <= end && i < 800; i++) {
    const iso = isoDay(d);
    const hol = d.getDay() % 6 !== 0 && isDayOff(iso);
    out.push({ iso, d: new Date(d), work: d.getDay() % 6 !== 0 && !hol, holiday: hol ? holidays(d.getFullYear()).find(h => h.date === iso)?.name : "" });
    d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 12);
  }
  return out;
}
