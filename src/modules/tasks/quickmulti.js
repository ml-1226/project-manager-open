// Quick-add window, modes note + hours: pure parsers (tested in tests/quickadd.test.js).
//   note:   "Meeting with DNO: they want Q(U) curves by Friday #bess"  → title, body, project
//   hours:  "1,5h #bess model review"  /  "90min #bess včera review"  /  "2:30 #bess 3.1. review"
import { isoDay, DAY } from "../../core/util.js";

const norm = s => String(s || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function findProject(word, projects) {
  const q = norm(word.slice(1));
  if (!q) return null;
  return projects.find(x => norm(x.name) === q) || projects.find(x => norm(x.name).startsWith(q)) ||
    projects.find(x => norm(x.name).replace(/\s+/g, "").includes(q)) || null;
}

/** hours from one word: "1,5" "1.5h" "2:30" "90m" "45min" "2hod"; 0 = not an hours word */
export function hoursWord(w) {
  const s = norm(w).replace(",", ".");
  let m = s.match(/^(\d+):(\d{1,2})$/);
  if (m && Number(m[2]) < 60) return round(Number(m[1]) + Number(m[2]) / 60);
  m = s.match(/^(\d+(?:\.\d+)?)(m|min)$/);
  if (m) return round(Number(m[1]) / 60);
  m = s.match(/^(\d+(?:\.\d+)?)(h|hod|hodin|hodiny|hr)?$/);
  if (m) return round(Number(m[1]));
  return 0;
}
const round = n => Math.round(n * 100) / 100;

/** a day in the past or today ("dnes", "včera", "predvčerom", "-2d", "3.1.", "3.1.2027") – "" = not a date word */
export function pastDayWord(w, now = new Date()) {
  const n = norm(w);
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (n === "dnes" || n === "today") return isoDay(base);
  if (n === "vcera" || n === "yesterday") return isoDay(+base - DAY);
  if (n === "predvcerom") return isoDay(+base - 2 * DAY);
  let m = n.match(/^-(\d{1,3})d?$/);
  if (m) return isoDay(+base - Number(m[1]) * DAY);
  m = n.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})?$/);
  if (m) {
    const y = m[3] ? Number(m[3].length === 2 ? "20" + m[3] : m[3]) : base.getFullYear();
    let d = new Date(y, Number(m[2]) - 1, Number(m[1]));
    if (isNaN(d) || d.getMonth() !== Number(m[2]) - 1) return "";
    if (!m[3] && d > base) d = new Date(y - 1, Number(m[2]) - 1, Number(m[1]));
    return isoDay(d);
  }
  return "";
}

export function parseQuickHours(text, projects, now = new Date()) {
  const out = { hours: 0, projectId: "", project: null, date: isoDay(now), note: "" };
  const words = [];
  let gotDate = false;
  for (const w of String(text || "").split(/\s+/).filter(Boolean)) {
    if (w.length > 1 && w[0] === "#") {
      const p = findProject(w, projects);
      if (p) { out.projectId = p.id; out.project = p; continue; }
    }
    if (!out.hours) { const h = hoursWord(w); if (h) { out.hours = h; continue; } }
    if (!gotDate) { const d = pastDayWord(w, now); if (d) { out.date = d; gotDate = true; continue; } }
    words.push(w);
  }
  out.note = words.join(" ");
  return out;
}

export function parseQuickNote(text, projects) {
  const out = { title: "", body: "", projectId: "", project: null };
  const rest = [];
  for (const line of String(text || "").split("\n")) {
    const ws = [];
    for (const w of line.split(/(\s+)/)) {
      if (w.length > 1 && w[0] === "#" && !out.project) {
        const p = findProject(w, projects);
        if (p) { out.projectId = p.id; out.project = p; continue; }
      }
      ws.push(w);
    }
    rest.push(ws.join("").replace(/[ \t]+$/, "").replace(/^[ \t]{2,}/, ""));
  }
  const clean = rest.join("\n").trim();
  if (!clean) return out;
  const nl = clean.indexOf("\n");
  const first = nl < 0 ? clean : clean.slice(0, nl);
  const m = first.match(/^(.{2,70}?):\s+(.*)$/);
  if (m) {
    out.title = m[1];
    out.body = [m[2], nl < 0 ? "" : clean.slice(nl + 1)].filter(Boolean).join("\n").trim();
  } else if (nl >= 0 && first.length <= 80) {
    out.title = first.replace(/:\s*$/, "");
    out.body = clean.slice(nl + 1).trim();
  } else {
    out.title = first.length > 60 ? first.slice(0, 57).replace(/\s+\S*$/, "") + "…" : first;
    out.body = first.length > 60 || nl >= 0 ? clean : "";
  }
  return out;
}
