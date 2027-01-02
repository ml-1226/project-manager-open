import { t, loc } from "./i18n.js";

export const DAY = 864e5;
export const isoDay = d => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};
export const todayIso = () => isoDay(Date.now());
// Intl formatters are expensive to create (~50 µs each; `date.toLocaleDateString(loc, opts)` builds a new one on every call) –
// lists with hundreds of rows spent 100+ ms on it. `dtf` / `nf` / `rtf` keep one per locale + options. With the same
// explicit fields as an options object of toLocale*String the result is identical.
const fmtCache = new Map();
// most callers pass a module-level constant: find it by object identity first (no JSON.stringify per call – it showed up
// at the top of the start-up profile); an inline literal falls back to the string key
const byObj = new WeakMap();
const cached = (kind, l, opts, make) => {
  const slot = kind + "|" + l;
  const mine = opts && typeof opts === "object" ? byObj.get(opts) : null;
  const hit = mine?.get(slot);
  if (hit) return hit;
  const k = slot + "|" + (opts ? JSON.stringify(opts) : "");
  let f = fmtCache.get(k);
  if (!f) fmtCache.set(k, (f = make()));
  if (opts && typeof opts === "object") {
    let m = mine;
    if (!m) byObj.set(opts, (m = new Map()));
    m.set(slot, f);
  }
  return f;
};
/** cached Intl.DateTimeFormat of the UI language: dtf({ day: "numeric", month: "short" }).format(date) */
export const dtf = (opts, l = loc()) => cached("d", l, opts, () => new Intl.DateTimeFormat(l, opts));
/** cached Intl.NumberFormat of the UI language */
export const nf = (opts, l = loc()) => cached("n", l, opts, () => new Intl.NumberFormat(l, opts));
/** cached Intl.Collator (default locale) – `a.localeCompare(b, undefined, opts)` creates a new one per comparison: coll(opts).compare(a, b) */
export const coll = opts => cached("c", "", opts, () => new Intl.Collator(undefined, opts));
const rtf = (opts, l = loc()) => cached("r", l, opts, () => new Intl.RelativeTimeFormat(l, opts));
const FMT_DATE = { day: "numeric", month: "short" }, FMT_TIME = { hour: "2-digit", minute: "2-digit" };
const FMT_DAYTIME = { weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" };
const NUM_DATE = { year: "numeric", month: "numeric", day: "numeric" };
/** same as date.toLocaleDateString(loc()) */
export const fmtDay = d => dtf(NUM_DATE).format(d instanceof Date ? d : new Date(d));
export const fmtDate = iso => (iso ? dtf(FMT_DATE).format(new Date(iso + "T12:00:00")) : "");
export const fmtTime = ms => dtf(FMT_TIME).format(new Date(ms));
export const fmtDayTime = ms => dtf(FMT_DAYTIME).format(new Date(ms));
export function dueLabel(iso) {
  if (!iso) return { text: "", cls: "" };
  const d = Math.round((new Date(iso + "T00:00:00") - new Date(todayIso() + "T00:00:00")) / DAY);
  if (d < 0) return { text: `${fmtDate(iso)} · ${t("overdue")}`, cls: "late" };
  if (d === 0) return { text: t("dueToday"), cls: "soon" };
  if (d === 1) return { text: t("tomorrow"), cls: "soon" };
  return { text: fmtDate(iso), cls: "" };
}
export const ago = ms => {
  if (!ms) return "—";
  const s = Math.round((Date.now() - ms) / 1000);
  const r = rtf({ numeric: "auto" });
  if (s < 60) return r.format(-s, "second");
  if (s < 3600) return r.format(-Math.round(s / 60), "minute");
  if (s < 86400) return r.format(-Math.round(s / 3600), "hour");
  return r.format(-Math.round(s / 86400), "day");
};
export const STATUSES = ["todo", "doing", "waiting", "done"];
export const PCOL = ["#94a3b8", "#3b82f6", "#f59e0b", "#ef4444"];
export const COLORS = ["#5b5fc7", "#e8590c", "#2f9e44", "#d6336c", "#1c7ed6", "#ae3ec9", "#f08c00", "#0ca678", "#7048e8", "#c92a2a"];
const idMaps = new WeakMap();
/** Map id → record of a list, built once per array (the app replaces the array when its data changes) – instead of list.find(x => x.id === id) inside every row */
export const byId = list => {
  if (!list) return new Map();
  let m = idMaps.get(list);
  if (!m) { m = new Map(); for (const x of list) m.set(x.id, x); idMaps.set(list, m); }
  return m;
};
export const byName = (projects, name) => projects.find(p => p.name.toLowerCase() === String(name || "").split(", ")[0].toLowerCase());
export const mirrorFor = (mirror, project) => {
  const has = s => String(s || "").split(", ").some(x => x.toLowerCase() === project.name.toLowerCase());
  const m = mirror || {};
  return {
    deadlines: (m.deadlines || []).filter(d => has(d.project)),
    meetings: (m.meetings || []).filter(x => has(x.project)),
    pending: (m.pending || []).filter(x => has(x.project)),
    docs: (m.docs || []).filter(x => has(x.project)),
    notes: (m.notes || []).filter(x => has(x.project)),
  };
};
export const toB64 = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };

// two letters for a project tile: word initials, else the first two characters
export const initials = n => { const w = String(n || "").trim().split(/\s+/).filter(Boolean); return (w.length > 1 ? w[0][0] + w[1][0] : (w[0] || "?").slice(0, 2)).toUpperCase(); };
