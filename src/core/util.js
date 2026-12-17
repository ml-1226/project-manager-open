import { t, loc } from "./i18n.js";

export const DAY = 864e5;
export const isoDay = d => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};
export const todayIso = () => isoDay(Date.now());
export const fmtDate = iso => (iso ? new Date(iso + "T12:00:00").toLocaleDateString(loc(), { day: "numeric", month: "short" }) : "");
export const fmtTime = ms => new Date(ms).toLocaleTimeString(loc(), { hour: "2-digit", minute: "2-digit" });
export const fmtDayTime = ms => new Date(ms).toLocaleString(loc(), { weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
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
  const rtf = new Intl.RelativeTimeFormat(loc(), { numeric: "auto" });
  if (s < 60) return rtf.format(-s, "second");
  if (s < 3600) return rtf.format(-Math.round(s / 60), "minute");
  if (s < 86400) return rtf.format(-Math.round(s / 3600), "hour");
  return rtf.format(-Math.round(s / 86400), "day");
};
export const STATUSES = ["todo", "doing", "waiting", "done"];
export const PCOL = ["#94a3b8", "#3b82f6", "#f59e0b", "#ef4444"];
export const COLORS = ["#5b5fc7", "#e8590c", "#2f9e44", "#d6336c", "#1c7ed6", "#ae3ec9", "#f08c00", "#0ca678", "#7048e8", "#c92a2a"];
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
