"use strict";
// Project Manager – meeting preparation + notes. Vibecoded by Martin Lukacin

(async () => {
  const $ = id => document.getElementById(id);
  const q = new URLSearchParams(location.search);
  const send = (cmd, x = {}) => messenger.runtime.sendMessage({ cmd, ...x });
  const d = await send("prepData", { uid: q.get("uid"), start: q.get("start") });
  if (!d) {
    document.body.textContent = "Meeting not found.";
    return;
  }
  const sk = d.lang !== "en";
  document.documentElement.lang = sk ? "sk" : "en";
  const loc = sk ? "sk-SK" : "en-GB";
  const L = sk ? { mails: "Posledné maily", docs: "Dokumenty projektu (posledné verzie)", notes: "Poznámky zo stretnutia", dl: "Termíny projektu",
    join: "▶ Pripojiť sa", late: "⏱ Meškám 5 min", project: "📁 Projekt", none: "Nič tu nie je", saved: "Uložené", older: "Staršie poznámky k tejto sérii",
    ph: "Čo sa dohodlo, kto čo robí, do kedy…", in: "o", ago: "pred", now: "práve prebieha" }
    : { mails: "Recent mails", docs: "Project documents (latest versions)", notes: "Meeting notes", dl: "Project deadlines",
      join: "▶ Join", late: "⏱ Running 5 min late", project: "📁 Project", none: "Nothing here", saved: "Saved", older: "Earlier notes for this series",
      ph: "What was agreed, who does what, by when…", in: "in", ago: "ago", now: "happening now" };
  const m = d.meeting;
  document.title = `${m.summary} – Project Manager`;
  $("title").textContent = (m.recur ? "🔁 " : "") + m.summary;
  const fmt = new Intl.DateTimeFormat(loc, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: d.tz });
  const tf = new Intl.DateTimeFormat(loc, { hour: "2-digit", minute: "2-digit", timeZone: d.tz });
  const rel = () => {
    const mins = Math.round((m.start - Date.now()) / 60000);
    if (Date.now() >= m.start && Date.now() < m.end) return L.now;
    const rtf = new Intl.RelativeTimeFormat(loc, { numeric: "auto" });
    return Math.abs(mins) < 120 ? rtf.format(mins, "minute") : rtf.format(Math.round(mins / 60), "hour");
  };
  const showWhen = () => ($("when").textContent = `${fmt.format(m.start)} – ${tf.format(m.end)} · ${rel()}${d.project ? " · 📁 " + d.project : ""}${m.organizer ? " · " + m.organizer : ""}`);
  showWhen();
  setInterval(showWhen, 30000);

  const btn = (text, cls, fn) => {
    const b = document.createElement("button");
    b.textContent = text;
    if (cls) b.className = cls;
    b.onclick = fn;
    $("btns").append(b);
  };
  if (m.url) btn(L.join, "primary", () => send("joinMeeting", { url: m.url }));
  if (m.organizerEmail) btn(L.late, "", () => send("runningLate", { uid: m.uid }));

  const row = (ic, t, s, dt, onClick) => {
    const r = document.createElement("div");
    r.className = "pm-row" + (onClick ? " click" : "");
    const a = Object.assign(document.createElement("span"), { className: "ic", textContent: ic });
    const b = Object.assign(document.createElement("span"), { className: "t", textContent: t, title: t });
    const c = Object.assign(document.createElement("span"), { className: "d", textContent: dt || "" });
    const e = Object.assign(document.createElement("span"), { className: "s", textContent: s || "" });
    r.append(a, b, c, e);
    if (onClick) r.onclick = onClick;
    return r;
  };
  const day = t => new Date(t).toLocaleDateString(loc, { day: "numeric", month: "short" });
  const empty = () => Object.assign(document.createElement("div"), { className: "pm-empty", textContent: L.none });

  $("hMails").textContent = `✉️ ${L.mails}`;
  $("mails").replaceChildren(...(d.mails.length ? d.mails.map(x => row(x.read ? "✉️" : "🔵", x.subject, `${x.author} · ${x.folder}`, day(x.date),
    () => send("openMessage", { id: x.id }))) : [empty()]));
  $("hDocs").textContent = `📎 ${L.docs}`;
  $("docs").replaceChildren(...(d.docs.length ? d.docs.map(x => row("📄", x.name, `${(x.from || "").replace(/\s*<.*$/, "")}${x.versions > 1 ? ` · ${x.versions}×` : ""}`,
    `${x.rev ? "rev " + x.rev + " · " : ""}${day(x.date)}`, () => send("openMailByHmid", { hmid: x.hmid }))) : [empty()]));
  $("hDl").textContent = `⏰ ${L.dl}`;
  $("dls").replaceChildren(...(d.deadlines.length ? d.deadlines.map(x => row("⏰", x.snippet, x.subject, new Date(x.date + "T12:00:00").toLocaleDateString(loc),
    () => send("openDeadline", { key: x.key }))) : [empty()]));

  // notes: one note per occurrence, autosaved
  $("hNotes").textContent = `📝 ${L.notes}`;
  $("note").placeholder = L.ph;
  const mine = d.notes.find(n => n.occKey === m.occKey);
  let noteId = mine?.id || null;
  $("note").value = mine?.text || "";
  let t;
  $("note").addEventListener("input", () => {
    clearTimeout(t);
    t = setTimeout(async () => {
      noteId = await send("saveNote", { note: { id: noteId, uid: m.uid, occKey: m.occKey, project: d.project, title: m.summary, date: m.start, text: $("note").value } });
      $("saved").textContent = `✓ ${L.saved} ${new Date().toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" })}`;
    }, 700);
  });
  const older = d.notes.filter(n => n.occKey !== m.occKey);
  if (older.length) {
    const h = Object.assign(document.createElement("div"), { className: "pm-day", textContent: L.older });
    $("older").append(h, ...older.map(n => {
      const det = document.createElement("details");
      det.className = "pm-doc";
      const sum = document.createElement("summary");
      sum.style.gridTemplateColumns = "minmax(0,1fr) auto";
      sum.append(Object.assign(document.createElement("span"), { textContent: n.text.split("\n")[0].slice(0, 80) }),
        Object.assign(document.createElement("span"), { className: "pm-hint", textContent: day(n.date) }));
      const body = Object.assign(document.createElement("div"), { className: "pm-hint", textContent: n.text });
      body.style.whiteSpace = "pre-wrap";
      body.style.padding = "6px 0";
      det.append(sum, body);
      return det;
    }));
  }
  if (q.get("notes")) $("note").focus();
})();
