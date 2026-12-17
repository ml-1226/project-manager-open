// Quick-add parser: "Poslať G99 formuláre #bess !2 zajtra" → title, project, priority, due date.
import { isoDay, DAY } from "../../core/util.js";

const norm = s => String(s || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const DAYS = [
  ["ne", "nedela", "sun", "sunday"],
  ["po", "pondelok", "mon", "monday"],
  ["ut", "utorok", "tue", "tuesday"],
  ["st", "streda", "wed", "wednesday"],
  ["stv", "stvrtok", "thu", "thursday"],
  ["pi", "piatok", "fri", "friday"],
  ["so", "sobota", "sat", "saturday"],
];

function dateWord(w, now = new Date()) {
  const at = w[0] === "@";
  const n = norm(at ? w.slice(1) : w);
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (n === "dnes" || n === "today") return isoDay(base);
  if (n === "zajtra" || n === "tomorrow") return isoDay(+base + DAY);
  if (n === "pozajtra") return isoDay(+base + 2 * DAY);
  let m = n.match(/^\+(\d{1,3})([dtw]?)$/);
  if (m) return isoDay(+base + Number(m[1]) * (m[2] === "t" || m[2] === "w" ? 7 : 1) * DAY);
  m = n.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})?$/);
  if (m) {
    let y = m[3] ? Number(m[3].length === 2 ? "20" + m[3] : m[3]) : base.getFullYear();
    let d = new Date(y, Number(m[2]) - 1, Number(m[1]));
    if (!m[3] && d < base) d = new Date(y + 1, Number(m[2]) - 1, Number(m[1]));
    return isNaN(d) ? "" : isoDay(d);
  }
  // short weekday names ("po", "so"…) are ordinary Slovak words, so they need "@": "@po"
  const wd = DAYS.findIndex(a => (at ? a.includes(n) : a.slice(1).includes(n) && n.length > 3));
  if (wd >= 0) {
    let diff = (wd - base.getDay() + 7) % 7;
    if (diff === 0) diff = 7;
    return isoDay(+base + diff * DAY);
  }
  return "";
}

export function parseQuick(text, projects, now) {
  const out = { title: "", projectId: "", project: null, priority: 1, due: "" };
  const words = [];
  for (const w of String(text || "").split(/\s+/).filter(Boolean)) {
    if (w.length > 1 && w[0] === "#") {
      const q = norm(w.slice(1));
      const p = projects.find(x => norm(x.name) === q) || projects.find(x => norm(x.name).startsWith(q)) ||
        projects.find(x => norm(x.name).replace(/\s+/g, "").includes(q));
      if (p) {
        out.projectId = p.id;
        out.project = p;
        continue;
      }
    }
    if (/^!{1,3}$/.test(w)) {
      out.priority = w.length === 1 ? 2 : 3;
      continue;
    }
    if (/^![0-3]$/.test(w)) {
      out.priority = Number(w[1]);
      continue;
    }
    const d = dateWord(w, now);
    if (d && !out.due) {
      out.due = d;
      continue;
    }
    words.push(w);
  }
  out.title = words.join(" ");
  return out;
}
