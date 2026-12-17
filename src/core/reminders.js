// Native reminders: one morning summary (parts from modules: module.morning) + timed reminders (module.remind)
import { t } from "./i18n.js";
import { todayIso } from "./util.js";
import { registry } from "./registry.js";

const LS = "pm-reminders";
const load = () => {
  try {
    return JSON.parse(localStorage.getItem(LS)) || {};
  } catch (e) {
    return {};
  }
};
const store = s => {
  try {
    localStorage.setItem(LS, JSON.stringify(s));
  } catch (e) {
    /* storage unavailable */
  }
};

export function checkReminders(data, now = Date.now()) {
  const s = data.settings || {};
  if (s.reminders === false || !window.pm?.notify) return [];
  const st = load();
  st.seen = st.seen || st.meet || [];
  const out = [];
  const today = todayIso();
  if (st.day !== today && new Date(now).getHours() >= (s.remHour ?? 8)) {
    st.day = today;
    const parts = registry.morning(data);
    if (parts.length) out.push([`☀️ ${t("remMorning")}`, parts.join(" · ")]);
  }
  for (const r of registry.remind(data, now)) {
    if (st.seen.includes(r.key)) continue;
    st.seen.push(r.key);
    out.push([r.title, r.body || ""]);
  }
  st.seen = st.seen.slice(-300);
  delete st.meet;
  store(st);
  out.forEach(([a, b]) => window.pm.notify(a, b));
  return out;
}
