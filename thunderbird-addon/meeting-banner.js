"use strict";
// Project Manager – meeting overview shown above a Teams / calendar invitation.
// Vibecoded by Martin Lukacin

(async () => {
  const api = globalThis.messenger || globalThis.browser;
  if (document.getElementById("pm-meeting")) return;
  let m;
  try {
    m = await api.runtime.sendMessage({ cmd: "meetingForDisplayed" });
  } catch (e) {
    return;
  }
  if (!m) return;

  const sk = m.lang !== "en";
  const L = sk ? {
    teams: "Teams stretnutie", meeting: "Stretnutie", when: "Kedy (tvoj čas)", theirs: "Čas organizátora",
    project: "Projekt", organizer: "Organizátor", people: "Účastníci", where: "Miesto", id: "ID stretnutia",
    pass: "Heslo", join: "Pripojiť sa cez Teams", copyLink: "Kopírovať link", copyId: "Kopírovať ID + heslo",
    copied: "Skopírované ✓", conflict: "Prekrýva sa s:", cancelled: "ZRUŠENÉ", moved: "Pôvodne:",
    allDay: "celý deň", now: "práve prebieha", ended: "skončilo", approx: "časové pásmo neznáme – čas je približný",
    outdated: "Toto je staršia verzia pozvánky, aktuálny čas:", foot: "Project Manager",
  } : {
    teams: "Teams meeting", meeting: "Meeting", when: "When (your time)", theirs: "Organizer's time",
    project: "Project", organizer: "Organizer", people: "Attendees", where: "Location", id: "Meeting ID",
    pass: "Passcode", join: "Join Teams meeting", copyLink: "Copy link", copyId: "Copy ID + passcode",
    copied: "Copied ✓", conflict: "Overlaps with:", cancelled: "CANCELLED", moved: "Originally:",
    allDay: "all day", now: "happening now", ended: "ended", approx: "unknown time zone – time is approximate",
    outdated: "This is an older version of the invite, current time:", foot: "Project Manager",
  };

  const loc = sk ? "sk-SK" : "en-GB";
  const myTz = m.myTz || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const dayFmt = new Intl.DateTimeFormat(loc, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: myTz });
  const timeFmt = new Intl.DateTimeFormat(loc, { hour: "2-digit", minute: "2-digit", timeZone: myTz });
  const dayKey = (t, tz) => new Intl.DateTimeFormat("en-CA", { timeZone: tz || myTz }).format(t);
  const sameDay = (a, b) => dayKey(a) === dayKey(b);

  function range(start, end) {
    if (m.allDay) return `${dayFmt.format(start)} (${L.allDay})`;
    const tail = sameDay(start, end - 1) ? timeFmt.format(end) : `${dayFmt.format(end)} ${timeFmt.format(end)}`;
    return `${dayFmt.format(start)}, ${timeFmt.format(start)} – ${tail}`;
  }

  function offsetLabel(ms) {
    const sign = ms < 0 ? "−" : "+";
    const a = Math.abs(ms) / 60000;
    return `UTC${sign}${String(Math.floor(a / 60)).padStart(2, "0")}:${String(a % 60).padStart(2, "0")}`;
  }

  function relative(start, end) {
    const now = Date.now();
    if (now >= start && now < end) return L.now;
    if (now >= end) return L.ended;
    const mins = Math.round((start - now) / 60000);
    const rtf = new Intl.RelativeTimeFormat(loc, { numeric: "auto" });
    if (mins < 60) return rtf.format(mins, "minute");
    if (mins < 48 * 60) return rtf.format(Math.round(mins / 60), "hour");
    return rtf.format(Math.round(mins / 1440), "day");
  }

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  const box = el("div");
  box.id = "pm-meeting";

  const head = el("div", "pm-head");
  head.append(el("span", "pm-badge", m.isTeams ? `🟣 ${L.teams}` : `📅 ${L.meeting}`), el("span", "pm-title", m.summary));
  if (m.cancelled) head.append(el("span", "pm-cancel", `❌ ${L.cancelled}`));
  else head.append(el("span", "pm-rel", relative(m.start, m.end)));
  box.append(head);

  // Layout: left = time card (fixed width), right = details with a fixed label column.
  const grid = el("div", "pm-layout");
  const timeCol = el("div", "pm-time");
  const info = el("div", "pm-info");
  grid.append(timeCol, info);
  const pairTo = (target, k, v, cls) => {
    if (!v) return;
    const pair = el("div", "pm-pair");
    pair.append(el("div", "pm-k", k));
    const val = typeof v === "string" ? el("div", "pm-v " + (cls || ""), v) : v;
    if (typeof v !== "string") val.classList.add("pm-v");
    pair.append(val);
    target.append(pair);
  };
  const row = (k, v, cls) => pairTo(info, k, v, cls);
  const trow = (k, v, cls) => pairTo(timeCol, k, v, cls);

  const whenBox = el("div", "pm-when" + (m.cancelled ? " pm-old" : ""));
  whenBox.append(el("div", "pm-day", dayFmt.format(m.start)));
  if (m.allDay) whenBox.append(el("div", "pm-hours", L.allDay));
  else {
    const endTxt = sameDay(m.start, m.end - 1) ? timeFmt.format(m.end) : `${timeFmt.format(m.end)} (+${Math.round((m.end - m.start) / 86400000) || 1})`;
    whenBox.append(el("div", "pm-hours", `${timeFmt.format(m.start)} – ${endTxt}`));
  }
  whenBox.append(el("div", "pm-zone", `${L.when.replace(/^.*\(|\)$/g, "")} · ${myTz}`));
  timeCol.append(whenBox);
  if (m.approx) timeCol.append(el("div", "pm-warn", `⚠ ${L.approx}`));
  if (m.previousStart && !m.cancelled) trow(L.moved, range(m.previousStart, m.previousStart + (m.end - m.start)), "pm-old");
  if (m.currentStart && m.currentStart !== m.start && !m.latest) timeCol.append(el("div", "pm-warn", `⚠ ${L.outdated} ${range(m.currentStart, m.currentStart + (m.end - m.start))}`));

  for (const z of m.allDay ? [] : m.extraTzs || []) {
    const f = new Intl.DateTimeFormat(loc, { hour: "2-digit", minute: "2-digit", timeZone: z });
    const df = new Intl.DateTimeFormat(loc, { weekday: "short", day: "numeric", month: "numeric", timeZone: z });
    const shift = dayKey(m.start, z) !== dayKey(m.start) ? ` (${df.format(m.start)})` : "";
    trow(`🌐 ${z.split("/").pop().replace(/_/g, " ")}`, `${f.format(m.start)} – ${f.format(m.end)}${shift}`);
  }

  if (m.orgOffset != null && !m.allDay) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: myTz, hourCycle: "h23", year: "numeric",
      month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(m.start).map(p => [p.type, p.value]));
    const mine = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour % 24, +parts.minute, +parts.second) - Math.floor(m.start / 1000) * 1000;
    if (m.orgOffset !== mine) {
      const t = s => new Date(s + m.orgOffset).toISOString().slice(11, 16);
      trow(L.theirs, `${t(m.start)} – ${t(m.end)} (${m.zone}, ${offsetLabel(m.orgOffset)})`);
    }
  }
  row(L.project, m.project ? `📁 ${m.project}` : "");
  row(L.organizer, m.organizer + (m.organizerEmail && m.organizer !== m.organizerEmail ? ` <${m.organizerEmail}>` : ""));
  row(L.people, m.attendees ? String(m.attendees) : "");
  if (m.location && !/microsoft teams/i.test(m.location)) row(L.where, m.location);
  row(L.id, m.meetingId);
  row(L.pass, m.passcode);
  // recurrence (from the invitation or set by hand)
  const rt = (typeof RC_TXT !== "undefined" && RC_TXT[m.lang]) || null;
  let recurVal = null;
  if (rt && !m.allDay && !m.cancelled) {
    recurVal = el("div", "pm-recur");
    const txt = el("span", "", `🔁 ${m.recurText || rt.none}`);
    const btn = el("button", "pm-btn pm-recur-btn", m.recur ? rt.edit : rt.set);
    recurVal.append(txt, btn);
    row(rt.title, recurVal, "");
    btn.addEventListener("click", () => {
      if (box.querySelector(".pm-rf")) return;
      if (!document.getElementById("pm-rf-style")) {
        const st = document.createElement("style");
        st.id = "pm-rf-style";
        st.textContent = RECUR_FORM_CSS;
        document.head.append(st);
      }
      const form = buildRecurForm({
        doc: document, recur: m.recur, startMs: m.start, tz: m.recurTz || myTz, lang: m.lang,
        onCancel: () => form.remove(),
        onSave: async recur => {
          const meeting = { uid: m.uid, seq: m.seq, summary: m.summary, start: m.start, end: m.end, allDay: m.allDay, zone: m.zone,
            organizer: m.organizer, organizerEmail: m.organizerEmail, attendees: m.attendees, location: m.location, url: m.url,
            isTeams: m.isTeams, meetingId: m.meetingId, passcode: m.passcode, cancelled: false, hmid: m.hmid, project: m.project };
          await api.runtime.sendMessage({ cmd: "setRecurrence", uid: m.uid, recur, meeting });
          m.recur = recur;
          txt.textContent = `🔁 ${describeRecur(recur, m.lang)}`;
          btn.textContent = recur ? rt.edit : rt.set;
          form.remove();
        },
      });
      grid.after(form);
    });
  }
  box.append(grid);

  if (m.conflicts?.length && !m.cancelled) {
    const w = el("div", "pm-warn", `⚠ ${L.conflict} ` + m.conflicts.map(c => `„${c.summary}“ ${timeFmt.format(c.start)}–${timeFmt.format(c.end)}`).join(", "));
    box.append(w);
  }

  if (m.url && !m.cancelled) {
    const actions = el("div", "pm-actions");
    const join = el("a", "pm-join", `▶ ${L.join}`);
    join.href = m.url;
    join.addEventListener("click", e => {
      e.preventDefault();
      api.runtime.sendMessage({ cmd: "joinMeeting", url: m.url });
    });
    const copy = (btn, text, label) => {
      btn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(text);
          btn.textContent = L.copied;
          setTimeout(() => (btn.textContent = label), 1500);
        } catch (e) {
          window.prompt(label, text);
        }
      });
    };
    const b1 = el("button", "pm-btn", L.copyLink);
    copy(b1, m.url, L.copyLink);
    actions.append(join, b1);
    if (m.meetingId) {
      const b2 = el("button", "pm-btn", L.copyId);
      copy(b2, `${L.id}: ${m.meetingId}${m.passcode ? `\n${L.pass}: ${m.passcode}` : ""}`, L.copyId);
      actions.append(b2);
    }
    box.append(actions);
  }

  box.append(el("div", "pm-foot", L.foot));
  document.body.prepend(box);
})();
