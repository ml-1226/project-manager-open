"use strict";
// Project Manager – v5.16 features (loaded after background.js, shares its globals).
//  documents & revisions · send guard · project page data · templates · hours report · per-mail reminders ·
//  snooze · deadlines → .ics · meeting prep & notes · rule learning & suggestions · focus mode ·
//  notification digest · morning briefing / end of day · quick search index · diagnostics report
// Vibecoded by Martin Lukacin

const FX_DAY = 86400000;
const LX = (cfg, sk, en) => (cfg.catLang === "en" ? en : sk);

Object.assign(DEFAULTS, {
  sendGuard: true, meetingPrepMin: 15, meetingNotesAsk: true, notifyMode: "each", digestMinutes: 30,
  learnRules: true,
});
Object.keys(DEFAULTS).forEach(k => SETTING_KEYS.add(k));
SETTING_KEYS.add("templates");

// ---------------------------------------------------------------------
// Documents & revisions
// ---------------------------------------------------------------------

const DOCS_MAX = 4000;
const REV_PATTERNS = [
  /[\s_.(-]+rev(?:ision)?[\s_.-]*([a-z]?\d{1,3}[a-z]?|[a-z])(?![a-z0-9])/i,
  /[\s_.(-]+(?:issue|iss)[\s_.-]*(\d{1,3}|[a-z])(?![a-z0-9])/i,
  /[\s_.(-]+v(\d{1,3}(?:\.\d{1,2})?)(?![\d.])/i,
  /[\s_.(-]+r(\d{1,3})(?!\d)/i,
  /[\s_.(-]+([p]\d{2})(?!\d)/i,
];

function revRank(rev) {
  if (!rev) return 0;
  const r = String(rev).toUpperCase();
  if (/^\d+(\.\d+)?$/.test(r)) return Number(r) * 10;
  const m = /^([A-Z]?)(\d*)([A-Z]?)$/.exec(r);
  if (!m) return 0;
  const letter = m[1] ? m[1].charCodeAt(0) - 64 : 0;
  const num = m[2] ? Number(m[2]) : 0;
  const tail = m[3] ? m[3].charCodeAt(0) - 64 : 0;
  return letter * 1000 + num * 10 + tail;
}

function parseDocName(name) {
  const ext = ((/\.([a-z0-9]{1,6})$/i.exec(name) || [])[1] || "").toLowerCase();
  let stem = name.replace(/\.[a-z0-9]{1,6}$/i, "");
  let rev = "";
  for (const re of REV_PATTERNS) {
    const m = re.exec(stem);
    if (m) {
      rev = m[1].toUpperCase();
      stem = stem.slice(0, m.index) + " " + stem.slice(m.index + m[0].length);
      break;
    }
  }
  const base = stem.replace(/_+/g, " ")
    .replace(/\b(19|20)\d{2}[-_.]?\d{2}[-_.]?\d{2}\b/g, " ")
    .replace(/\b\d{1,2}[._-]\d{1,2}[._-](19|20)?\d{2}\b/g, " ")
    .replace(/\((\d+)\)|\b(final|draft|copy|kopie|kópia|clean|tracked|signed|comments?)\b/gi, " ")
    .toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim();
  return { ext, rev, rank: revRank(rev), base };
}

async function recordDocs(msg, projects, src) {
  if (!projects.length) return;
  let list;
  try {
    list = await messenger.messages.listAttachments(msg.id);
  } catch (e) {
    return;
  }
  if (!list?.length) return;
  const { docs = [] } = await getState({ docs: [] });
  const keys = new Set(docs.map(d => d.key));
  const hmid = cleanId(msg.headerMessageId);
  const date = msg.date ? new Date(msg.date).getTime() : Date.now();
  let added = 0;
  for (const a of list) {
    if (/^image\//i.test(a.contentType || "") && a.contentId && (a.size || 0) < 40 * 1024) continue;
    if (/\.(ics|vcf|p7s|asc)$/i.test(a.name || "")) continue;
    const key = `${hmid}|${a.partName}`;
    if (keys.has(key)) continue;
    const p = parseDocName(a.name || "attachment");
    if (p.base.length < 3) continue;
    docs.push({ key, hmid, name: a.name, size: a.size || 0, ...p, date, from: msg.author || "", dir: src === "sent" ? "out" : "in",
      project: projects.join(", "), subject: msg.subject || "" });
    keys.add(key);
    added++;
  }
  if (added) await setState({ docs: docs.sort((x, y) => x.date - y.date).slice(-DOCS_MAX) });
}

// Latest version per document of a project (+ history)
function groupDocs(docs, project) {
  const groups = new Map();
  for (const d of docs) {
    if (project && !(d.project || "").split(", ").includes(project)) continue;
    const k = `${d.base}|${d.ext}`;
    const g = groups.get(k) || { base: d.base, ext: d.ext, items: [] };
    g.items.push(d);
    groups.set(k, g);
  }
  const newer = (a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.date - b.date);
  return [...groups.values()].map(g => {
    g.items.sort(newer);
    g.latest = g.items[g.items.length - 1];
    return g;
  }).sort((a, b) => b.latest.date - a.latest.date);
}

// ---------------------------------------------------------------------
// Send guard: older revision attached / [Project] tag does not match the recipients
// ---------------------------------------------------------------------

const guardWaits = new Map();
const guardData = new Map();

async function guardIssues(tab, details, cfg) {
  const issues = [];
  // 1) revisions
  try {
    const atts = await messenger.compose.listAttachments(tab.id);
    if (atts?.length) {
      const { docs = [] } = await getState({ docs: [] });
      for (const a of atts) {
        const p = parseDocName(a.name || "");
        if (!p.rank || p.base.length < 3) continue;
        const same = docs.filter(d => d.base === p.base && d.ext === p.ext && d.rank > p.rank);
        if (!same.length) continue;
        const best = same.sort((x, y) => y.rank - x.rank || y.date - x.date)[0];
        issues.push({ type: "rev", name: a.name, rev: p.rev, newest: best.name, newestRev: best.rev, from: best.from, date: best.date, project: best.project });
      }
    }
  } catch (e) {
    console.warn("Project Manager: guard attachments", e);
  }
  // 2) project tag vs recipients
  const names = [...new Set(cfg.rules.map(label))];
  const tag = names.find(n => hasTag(details.subject, n));
  if (tag) {
    const { contacts = {} } = await getState({ contacts: {} });
    const emails = [...(details.to || []), ...(details.cc || [])].map(x => emailOf(typeof x === "string" ? x : x?.email || "")).filter(Boolean)
      .filter(e => !myEmails.has(e));
    const score = {};
    for (const r of cfg.rules) {
      const c = contacts[ruleKey(r)] || {};
      const senders = splitList(r.senders);
      for (const e of emails) {
        const bySender = senders.some(s => e === s || (s.startsWith("@") && e.endsWith(s)));
        if (bySender || (c[e]?.n || 0) >= 3) score[label(r)] = (score[label(r)] || 0) + 1;
      }
    }
    const best = Object.entries(score).sort((a, b) => b[1] - a[1]);
    if (best.length && !score[tag] && best[0][1] >= Math.max(1, Math.ceil(emails.length / 2))) {
      issues.push({ type: "project", tag, suggested: best[0][0] });
    }
  }
  return issues;
}

async function askGuard(issues, subject, cfg) {
  const id = `g${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
  guardData.set(id, { issues, subject, lang: cfg.catLang });
  const answer = new Promise(resolve => guardWaits.set(id, resolve));
  let win;
  try {
    win = await messenger.windows.create({ url: messenger.runtime.getURL(`warn.html?id=${id}`), type: "popup", width: 560, height: 460 });
  } catch (e) {
    guardWaits.delete(id);
    return { ok: true };
  }
  const onRemoved = wid => {
    if (wid === win.id && guardWaits.has(id)) guardWaits.get(id)({ ok: false });
  };
  messenger.windows.onRemoved.addListener(onRemoved);
  const timer = setTimeout(() => guardWaits.get(id)?.({ ok: false }), 10 * 60000);
  const res = await answer;
  clearTimeout(timer);
  messenger.windows.onRemoved.removeListener(onRemoved);
  guardWaits.delete(id);
  guardData.delete(id);
  messenger.windows.remove(win.id).catch(() => {});
  return res;
}

// Called from compose.onBeforeSend (background.js). Returns { cancel } or { subject } or null.
async function sendGuard(tab, details, cfg) {
  if (!cfg.sendGuard) return null;
  const issues = await guardIssues(tab, details, cfg);
  if (!issues.length) return null;
  const res = await askGuard(issues, details.subject || "", cfg);
  if (!res.ok) return { cancel: true };
  if (res.retag) return { subject: retagSubject(details.subject, cfg.rules, res.retag) };
  return null;
}

// ---------------------------------------------------------------------
// Per-mail "remind me if no reply" (compose toolbar)
// ---------------------------------------------------------------------

const composeRemind = new Map(); // tabId -> days (0 = no reminder)

messenger.compose.onAfterSend.addListener((tab, sendInfo) => {
  if (!composeRemind.has(tab.id) || sendInfo?.error) return;
  const days = composeRemind.get(tab.id);
  composeRemind.delete(tab.id);
  const msgs = sendInfo?.messages || [];
  // runs after the regular sent-mail processing (same serial queue)
  serial(async () => {
    const { pending = [] } = await getState({ pending: [] });
    let list = pending;
    for (const m of msgs) {
      const hmid = cleanId(m.headerMessageId);
      if (!hmid) continue;
      if (!days) {
        list = list.filter(p => p.hmid !== hmid);
        continue;
      }
      let p = list.find(x => x.hmid === hmid);
      if (!p) {
        p = { hmid, headerMessageId: m.headerMessageId, subject: m.subject || "", to: (m.recipients || []).join(", "), project: "", keys: [],
          sentAt: Date.now(), notified: false };
        list.push(p);
      }
      p.remindDays = days;
    }
    await setState({ pending: list });
  });
});
messenger.tabs.onRemoved.addListener(id => composeRemind.delete(id));

// ---------------------------------------------------------------------
// Snooze: hide a mail until a given time, then bring it back as unread
// ---------------------------------------------------------------------

const SNOOZE_FOLDER = "Snoozed";

function snoozeUntil(kind, cfg) {
  const d = new Date();
  const [h, mi] = (cfg.workStart || "08:00").split(":").map(Number);
  const at = x => {
    x.setHours(h || 8, mi || 0, 0, 0);
    return x.getTime();
  };
  if (kind === "3h") return Date.now() + 3 * 3600000;
  if (kind === "tomorrow") {
    d.setDate(d.getDate() + 1);
    return at(d);
  }
  if (kind === "monday") {
    d.setDate(d.getDate() + (((8 - d.getDay()) % 7) || 7));
    return at(d);
  }
  if (kind === "week") {
    d.setDate(d.getDate() + 7);
    return at(d);
  }
  return Date.now() + FX_DAY;
}

async function snoozeFolderFor(accountId) {
  const acc = await messenger.accounts.get(accountId, false);
  const root = acc?.rootFolder?.id ?? acc?.rootFolder ?? acc;
  return subFolderId(root, SNOOZE_FOLDER, true);
}

async function snoozeMessages(msgs, kind) {
  const cfg = await getConfig();
  const until = snoozeUntil(kind, cfg);
  const { snoozed = [] } = await getState({ snoozed: [] });
  const byAcc = new Map();
  for (const m of msgs) {
    if (!m.folder?.accountId) continue;
    const list = byAcc.get(m.folder.accountId) || [];
    list.push(m);
    byAcc.set(m.folder.accountId, list);
  }
  for (const [acc, list] of byAcc) {
    const target = await snoozeFolderFor(acc);
    for (const m of list) {
      snoozed.push({ hmid: m.headerMessageId, subject: m.subject || "", from: m.author || "", folderId: m.folder.id, target, until });
    }
    await messenger.messages.move(list.filter(m => m.folder.id !== target).map(m => m.id), target);
  }
  await setState({ snoozed });
  return until;
}

async function unsnooze(hmid, now) {
  const { snoozed = [] } = await getState({ snoozed: [] });
  const s = snoozed.find(x => x.hmid === hmid);
  if (!s) return false;
  const found = await findByHmid(s.hmid, s.target);
  for (const m of found) {
    await messenger.messages.move([m.id], s.folderId).catch(e => console.warn("Project Manager: unsnooze move", e));
  }
  for (const m of await findByHmid(s.hmid, s.folderId)) await messenger.messages.update(m.id, { read: false }).catch(() => {});
  await setState({ snoozed: snoozed.filter(x => x !== s && x.hmid !== s.hmid) });
  if (!now) {
    const cfg = await getConfig();
    notify({ type: "basic", iconUrl: "cat.svg", title: LX(cfg, "💤 Mail je späť", "💤 Mail is back"), message: `${s.subject}\n${s.from}` }).catch(() => {});
  }
  return true;
}

async function checkSnoozed() {
  const { snoozed = [] } = await getState({ snoozed: [] });
  for (const s of snoozed.filter(x => x.until <= Date.now())) await unsnooze(s.hmid, false);
}

// ---------------------------------------------------------------------
// Deadlines → .ics
// ---------------------------------------------------------------------

async function exportIcs() {
  const cfg = await getConfig();
  const { deadlines = [] } = await getState({ deadlines: [] });
  const esc = s => String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  const fold = line => line.match(/.{1,73}/g).join("\r\n ");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Martin Lukacin//Project Manager//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Project Manager – deadlines"];
  const list = deadlines.filter(d => deadlineVisible(d, cfg));
  for (const d of list) {
    const day = d.date.replace(/-/g, "");
    const next = isoDate(new Date(new Date(d.date + "T00:00:00").getTime() + FX_DAY)).replace(/-/g, "");
    lines.push("BEGIN:VEVENT", `UID:${slug(d.key)}@project-manager`, `DTSTAMP:${stamp}`);
    if (d.time) {
      const t = d.time.replace(":", "") + "00";
      lines.push(`DTSTART:${day}T${t}`, `DTEND:${day}T${t}`);
    } else lines.push(`DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${next}`);
    lines.push(fold(`SUMMARY:${esc(`⏰ ${d.project ? `[${d.project}] ` : ""}${d.snippet}`)}`));
    if (d.subject || d.note) lines.push(fold(`DESCRIPTION:${esc([d.subject, d.note].filter(Boolean).join("\n"))}`));
    lines.push("BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Deadline", "TRIGGER:-P1D", "END:VALARM", "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  const url = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/calendar" }));
  try {
    const id = await messenger.downloads.download({ url, filename: "Project Manager/deadlines.ics", conflictAction: "overwrite", saveAs: false });
    setTimeout(() => messenger.downloads.show(id).catch(() => {}), 800);
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  return list.length;
}

// ---------------------------------------------------------------------
// Meeting preparation & notes
// ---------------------------------------------------------------------

const prepNotes = new Map(); // notification id -> { uid, start, notes }

async function checkMeetingPrep() {
  const cfg = await getConfig();
  if (!cfg.meetingsEnabled) return;
  const lead = (Number(cfg.meetingPrepMin) || 0) * 60000;
  const { meetingPrepDone = [] } = await getState({ meetingPrepDone: [] });
  const done = new Set(meetingPrepDone);
  let changed = false;
  const occ = await meetingOccurrences(Date.now() - 30 * 60000, Date.now() + lead + 60000);
  for (const m of occ) {
    if (m.cancelled || m.allDay) continue;
    const left = m.start - Date.now();
    if (lead && left > 0 && left <= lead && !done.has("p" + m.occKey)) {
      done.add("p" + m.occKey);
      changed = true;
      const id = `pm-prep-${slug(m.uid).slice(0, 20)}-${m.start}`;
      prepNotes.set(id, { uid: m.uid, start: m.start });
      notify(id, { type: "basic", iconUrl: "cat.svg", title: LX(cfg, `📋 Príprava: ${m.summary}`, `📋 Get ready: ${m.summary}`),
        message: LX(cfg, `${m.project ? m.project + " · " : ""}posledné maily, dokumenty a poznámky – klikni`, `${m.project ? m.project + " · " : ""}recent mails, documents and notes – click`) }).catch(() => {});
    }
    if (cfg.meetingNotesAsk && Date.now() >= m.end && Date.now() < m.end + 20 * 60000 && !done.has("n" + m.occKey) && m.start > Date.now() - 6 * 3600000) {
      done.add("n" + m.occKey);
      changed = true;
      const id = `pm-notes-${slug(m.uid).slice(0, 20)}-${m.start}`;
      prepNotes.set(id, { uid: m.uid, start: m.start, notes: true });
      notify(id, { type: "basic", iconUrl: "cat.svg", title: LX(cfg, `📝 Poznámky k „${m.summary}“?`, `📝 Notes for “${m.summary}”?`),
        message: LX(cfg, "Klikni a zapíš, čo sa dohodlo.", "Click to write down what was agreed.") }).catch(() => {});
    }
  }
  if (changed) await setState({ meetingPrepDone: [...done].slice(-400) });
}

function openPrep(uid, start, notes) {
  const q = new URLSearchParams({ uid, start: String(start || "") });
  if (notes) q.set("notes", "1");
  return messenger.windows.create({ url: messenger.runtime.getURL(`prep.html?${q}`), type: "popup", width: 980, height: 720 });
}

async function queryRecent(q, limit = 15) {
  try {
    const page = await messenger.messages.query(q);
    return [...(page?.messages || [])].slice(0, 200);
  } catch (e) {
    return [];
  }
}

const mailRow = m => ({ id: m.id, subject: m.subject || "", author: m.author || "", date: m.date ? new Date(m.date).getTime() : 0, read: !!m.read,
  folder: m.folder?.name || "" });

async function projectMails(rule, days = 45, limit = 15) {
  if (!rule) return [];
  const from = new Date(Date.now() - days * FX_DAY);
  let list = [];
  if (rule.folderId) {
    list = await queryRecent({ folder: rule.folderId, fromDate: from });
    if (!list.length) {
      try {
        list = (await listFolder(rule.folderId)).filter(m => m.date && new Date(m.date) >= from);
      } catch (e) {
        list = [];
      }
    }
  } else {
    list = await queryRecent({ tags: { mode: "any", tags: { [ruleKey(rule)]: true } }, fromDate: from });
  }
  return list.sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, limit).map(mailRow);
}

async function prepData(uid, start) {
  const cfg = await getConfig();
  const st = await getState({ meetings: [], notes: [], docs: [], deadlines: [] });
  const m = st.meetings.find(x => x.uid === uid);
  if (!m) return null;
  const s = Number(start) || m.start;
  const occ = occurrencesBetween([m], s - 60000, s + 60000, cfg.myTzResolved)[0] || { ...m, occKey: `${m.uid}@${m.start}` };
  const projectName = (m.project || "").split(", ")[0];
  const rule = cfg.rules.find(r => label(r) === projectName);
  let mails = await projectMails(rule, 45, 12);
  if (m.organizerEmail && !myEmails.has(m.organizerEmail)) {
    const fromOrg = (await queryRecent({ author: m.organizerEmail, fromDate: new Date(Date.now() - 60 * FX_DAY) }))
      .sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 6).map(mailRow);
    const ids = new Set(mails.map(x => x.id));
    mails = [...mails, ...fromOrg.filter(x => !ids.has(x.id))].sort((a, b) => b.date - a.date).slice(0, 15);
  }
  const docs = groupDocs(st.docs, projectName).slice(0, 12).map(g => ({ name: g.latest.name, rev: g.latest.rev, versions: g.items.length,
    date: g.latest.date, from: g.latest.from, hmid: g.latest.hmid }));
  const notes = st.notes.filter(n => n.uid === uid).sort((a, b) => b.date - a.date);
  const deadlines = st.deadlines.filter(d => projectName && (d.project || "").split(", ").includes(projectName) && deadlineVisible(d, cfg))
    .sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
  return { lang: cfg.catLang, tz: cfg.myTzResolved, meeting: { ...m, start: occ.start, end: occ.end, occKey: occ.occKey }, project: projectName,
    mails, docs, notes, deadlines };
}

async function saveNote(note) {
  const { notes = [] } = await getState({ notes: [] });
  const i = notes.findIndex(n => n.id === note.id);
  const item = { ...note, id: note.id || `n${Date.now()}${Math.random().toString(36).slice(2, 5)}`, updated: Date.now(), date: note.date || Date.now() };
  if (!item.text?.trim()) {
    if (i >= 0) notes.splice(i, 1);
  } else if (i >= 0) notes[i] = { ...notes[i], ...item };
  else notes.push(item);
  await setState({ notes: notes.slice(-800) });
  return item.id;
}

async function runningLate(uid) {
  const { meetings = [] } = await getState({ meetings: [] });
  const m = meetings.find(x => x.uid === uid);
  if (!m?.organizerEmail) return false;
  const sk = /\.sk$|\.cz$/i.test(m.organizerEmail);
  await messenger.compose.beginNew({
    to: [m.organizer && m.organizer !== m.organizerEmail ? `${m.organizer} <${m.organizerEmail}>` : m.organizerEmail],
    subject: `${sk ? "Meškám" : "Running late"}: ${m.summary}`,
    plainTextBody: sk ? "Dobrý deň,\n\nmeškám približne 5 minút, hneď sa pripojím. Ospravedlňujem sa.\n" : "Hi,\n\nI'm running about 5 minutes late and will join shortly. Sorry for the delay.\n",
    isPlainText: true,
  });
  return true;
}

messenger.notifications.onClicked.addListener(id => {
  const p = prepNotes.get(id);
  if (p) openPrep(p.uid, p.start, p.notes);
  if (id === "pm-suggest") messenger.runtime.openOptionsPage();
});

// ---------------------------------------------------------------------
// Templates (inserted from the compose toolbar)
// ---------------------------------------------------------------------

function fillTemplate(text, ctx) {
  return String(text || "").replace(/\{(project|name|date|me)\}/g, (_, k) => ctx[k] || "");
}

async function insertTemplate(tabId, id) {
  const cfg = await getConfig();
  const { templates = [] } = await getState({ templates: [] });
  const tpl = templates.find(t => t.id === id);
  if (!tpl) return false;
  const details = await messenger.compose.getComposeDetails(tabId);
  const first = [...(details.to || [])].map(x => (typeof x === "string" ? x : x?.name ? `${x.name} <${x.email}>` : x?.email || ""))[0] || "";
  let name = first.replace(/<.*$/, "").replace(/["']/g, "").trim();
  if (!name || name.includes("@")) {
    // no display name: look it up in the project contacts, else use the address
    const email = emailOf(first);
    const { contacts = {} } = await getState({ contacts: {} });
    name = Object.values(contacts).map(c => c[email]?.name).find(Boolean) || email.split("@")[0].split(/[._-]/)[0];
    name = name ? name.charAt(0).toUpperCase() + name.slice(1) : "";
  }
  name = name.includes(",") ? name.split(",")[1].trim().split(/\s+/)[0] : name.split(/\s+/)[0];
  const project = tpl.project || cfg.rules.map(label).find(n => hasTag(details.subject, n)) || "";
  const ctx = { project, name, date: new Date().toLocaleDateString(cfg.catLang === "en" ? "en-GB" : "sk-SK"), me: (myIdNames[0] || "").split(" ")[0] };
  const body = fillTemplate(tpl.body, ctx);
  const upd = {};
  if (tpl.subject && !(details.subject || "").trim()) upd.subject = retagSubject(fillTemplate(tpl.subject, ctx), cfg.rules, project || "");
  if (details.isPlainText) upd.plainTextBody = `${body}\n\n${details.plainTextBody || ""}`;
  else {
    const html = escHtml(body).split(/\n{2,}/).map(p => `<p>${p.replace(/\n/g, "<br>")}</p>`).join("");
    const cur = details.body || "";
    upd.body = /<body[^>]*>/i.test(cur) ? cur.replace(/(<body[^>]*>)/i, `$1${html}`) : html + cur;
  }
  await messenger.compose.setComposeDetails(tabId, upd);
  return true;
}

// ---------------------------------------------------------------------
// Rule learning (manual moves) + suggestions for unsorted mail
// ---------------------------------------------------------------------

const FREEMAIL = /(^|\.)(gmail\.com|googlemail\.com|outlook\.com|hotmail\.\w+|live\.\w+|yahoo\.\w+|icloud\.com|me\.com|azet\.sk|centrum\.sk|post\.sk|zoznam\.sk|seznam\.cz|gmx\.\w+|proton(mail)?\.\w+)$/i;

async function addSuggestion(s) {
  const { suggestions = [] } = await getState({ suggestions: [] });
  const ex = suggestions.find(x => x.type === s.type && x.value === s.value && x.project === s.project);
  if (ex) {
    if (ex.dismissed) return;
    ex.n = Math.max(ex.n, s.n || 0) + (s.inc ? 1 : 0);
    ex.examples = [...new Set([...(ex.examples || []), ...(s.examples || [])])].slice(-3);
  } else suggestions.push({ id: `s${Date.now()}${Math.random().toString(36).slice(2, 5)}`, type: s.type, project: s.project, value: s.value,
    n: s.n || 1, examples: s.examples || [], t: Date.now() });
  await setState({ suggestions: suggestions.slice(-100) });
}

messenger.messages.onMoved?.addListener(async (original, moved) => {
  try {
    const cfg = await getConfig();
    if (!cfg.learnRules || !cfg.rules.length) return;
    const msgs = await collectPages(moved);
    await new Promise(r => setTimeout(r, 6000)); // let the add-on's own sorting store its thread map first
    await refreshMyEmails();
    const { threads = {} } = await getState({ threads: {} });
    for (const m of msgs) {
      const rule = cfg.rules.find(r => r.folderId && r.folderId === m.folder?.id);
      if (!rule) continue;
      if ((threads[cleanId(m.headerMessageId)] || []).includes(ruleKey(rule))) continue; // sorted by the add-on
      const matched = await matchedRules(m, [rule], false, new Map());
      if (matched.length) continue; // already covered by the rule (or our own sorting)
      const email = emailOf(m.author || "");
      if (!email || myEmails.has(email)) continue;
      const dom = email.split("@")[1] || "";
      const mine = new Set([...myEmails].map(e => e.split("@")[1]));
      const value = FREEMAIL.test(dom) || mine.has(dom) ? email : `@${dom}`;
      await addSuggestion({ type: "sender", project: label(rule), value, inc: true, examples: [m.subject || ""] });
    }
  } catch (e) {
    console.warn("Project Manager: learning", e);
  }
});

// Daily: domains that write often but match no project
async function scanUnsorted() {
  const cfg = await getConfig();
  if (!cfg.learnRules || !cfg.rules.length) return;
  const { lastUnsortedScan = 0 } = await getState({ lastUnsortedScan: 0 });
  if (Date.now() - lastUnsortedScan < FX_DAY) return;
  await setState({ lastUnsortedScan: Date.now() });
  await refreshMyEmails();
  const mine = new Set([...myEmails].map(e => e.split("@")[1]));
  const known = new Set(cfg.rules.flatMap(r => splitList(r.senders)).map(s => s.replace(/^.*@/, "@")));
  const count = new Map();
  const cache = new Map();
  for (const acc of await messenger.accounts.list(true)) {
    for (const f of findFolders(acc.folders, "inbox")) {
      let msgs = [];
      try {
        msgs = (await recentOf(f, Date.now() - 30 * FX_DAY)).filter(m => m.date && Date.now() - new Date(m.date) < 30 * FX_DAY);
      } catch (e) {
        continue;
      }
      for (const m of msgs) {
        cache.clear();
        const email = emailOf(m.author || "");
        const dom = email.split("@")[1] || "";
        if (!dom || mine.has(dom) || FREEMAIL.test(dom) || known.has(`@${dom}`)) continue;
        if ((await matchedRules(m, cfg.rules, false, cache)).length) continue;
        if (await isAutomatic(m, cache, cfg)) continue;
        const c = count.get(dom) || { n: 0, ex: [] };
        c.n++;
        if (c.ex.length < 3) c.ex.push(m.subject || "");
        count.set(dom, c);
      }
    }
  }
  for (const [dom, c] of count) if (c.n >= 5) await addSuggestion({ type: "new", project: dom.split(".").slice(-2, -1)[0] || dom, value: `@${dom}`, n: c.n, examples: c.ex });
}

async function acceptSuggestion(id) {
  const cfg = await getConfig();
  const { suggestions = [] } = await getState({ suggestions: [] });
  const s = suggestions.find(x => x.id === id);
  if (!s) return false;
  const rules = cfg.rules;
  if (s.type === "sender") {
    const r = rules.find(x => label(x) === s.project);
    if (r) r.senders = [...new Set([...splitList(r.senders), s.value])].join(", ");
  } else {
    const name = s.project.charAt(0).toUpperCase() + s.project.slice(1);
    let folderId = "";
    if (cfg.parentId && cfg.mode !== "tags") {
      try {
        folderId = (await messenger.folders.create(cfg.parentId, sanitize(name))).id;
      } catch (e) {
        console.warn("Project Manager: suggestion folder", e);
      }
    }
    rules.push({ name, keywords: "", field: "any", exclude: "", senders: s.value, notify: false, folderId });
  }
  await setState({ rules, suggestions: suggestions.filter(x => x.id !== id) });
  return true;
}

async function dismissSuggestion(id) {
  const { suggestions = [] } = await getState({ suggestions: [] });
  const s = suggestions.find(x => x.id === id);
  if (s) s.dismissed = true;
  await setState({ suggestions });
  return true;
}

// ---------------------------------------------------------------------
// Focus on one project
// ---------------------------------------------------------------------

async function focusProject(name) {
  const cfg = await getConfig();
  const rule = cfg.rules.find(r => label(r) === name);
  if (!rule) return false;
  if (rule.folderId && cfg.mode !== "tags") return openFolder(rule.folderId);
  const tabs = await messenger.mailTabs.query({});
  const tab = tabs.find(t => t.active) || tabs[0];
  if (!tab) return false;
  await messenger.mailTabs.setQuickFilter(tab.id, { tags: { mode: "any", tags: { [ruleKey(rule)]: true } } });
  await messenger.tabs.update(tab.id, { active: true });
  return true;
}

// ---------------------------------------------------------------------
// Notification digest
// ---------------------------------------------------------------------

async function digestAdd(project, msg) {
  const { digestQueue = [] } = await getState({ digestQueue: [] });
  digestQueue.push({ t: Date.now(), project, subject: msg.subject || "", from: msg.author || "" });
  await setState({ digestQueue: digestQueue.slice(-300) });
}

async function flushDigest(force) {
  const cfg = await getConfig();
  const { digestQueue = [] } = await getState({ digestQueue: [] });
  if (!digestQueue.length) return;
  if (!force && Date.now() - digestQueue[0].t < (Number(cfg.digestMinutes) || 30) * 60000) return;
  const by = {};
  digestQueue.forEach(x => (by[x.project] = (by[x.project] || 0) + 1));
  const last = digestQueue[digestQueue.length - 1];
  await setState({ digestQueue: [] });
  notify("pm-digest", { type: "basic", iconUrl: "cat.svg",
    title: LX(cfg, `📬 Nové maily: ${digestQueue.length}`, `📬 New mails: ${digestQueue.length}`),
    message: `${Object.entries(by).map(([p, n]) => `${p} ${n}`).join(" · ")}\n${last.from}: ${last.subject}` }).catch(() => {});
}

// ---------------------------------------------------------------------
// Quick search index (headers of Inbox / Sent / project folders, kept in memory)
// ---------------------------------------------------------------------

const searchIdx = { ready: false, building: false, items: new Map(), builtAt: 0 };
const idxItem = m => ({ id: m.id, hmid: m.headerMessageId || "", subject: m.subject || "", author: m.author || "", recipients: (m.recipients || []).join(", "),
  cc: (m.ccList || []).join(", "), date: m.date ? new Date(m.date).getTime() : 0, read: !!m.read, flagged: !!m.flagged, tags: m.tags || [],
  folderId: m.folder?.id || "", folder: m.folder?.name || "", folderPath: m.folder?.path || "", size: m.size || 0 });

async function buildSearchIndex() {
  if (searchIdx.building) return;
  searchIdx.building = true;
  try {
    const cfg = await getConfig();
    const ids = new Set();
    const targets = [];
    const add = f => {
      const k = f.id ?? f;
      if (!ids.has(k)) {
        ids.add(k);
        targets.push(f);
      }
    };
    for (const acc of await messenger.accounts.list(true)) {
      findFolders(acc.folders, "inbox").forEach(add);
      findFolders(acc.folders, "sent").forEach(add);
    }
    cfg.rules.filter(r => r.folderId).forEach(r => add(r.folderId));
    const cutoff = Date.now() - 400 * FX_DAY;
    const items = new Map();
    for (const f of targets) {
      try {
        for (const m of await listFolder(f)) if (!m.date || new Date(m.date).getTime() >= cutoff) items.set(m.id, idxItem(m));
      } catch (e) {
        /* folder gone */
      }
    }
    searchIdx.items = items;
    searchIdx.ready = true;
    searchIdx.builtAt = Date.now();
  } catch (e) {
    console.warn("Project Manager: search index", e);
  } finally {
    searchIdx.building = false;
  }
}

messenger.messages.onNewMailReceived.addListener(async (folder, list) => {
  if (!searchIdx.ready) return;
  for (const m of await collectPages(list)) searchIdx.items.set(m.id, idxItem(m));
});
messenger.messages.onMoved?.addListener(async (orig, moved) => {
  if (!searchIdx.ready) return;
  for (const m of await collectPages(orig)) searchIdx.items.delete(m.id);
  for (const m of await collectPages(moved)) searchIdx.items.set(m.id, idxItem(m));
});
messenger.messages.onDeleted?.addListener(async list => {
  if (!searchIdx.ready) return;
  for (const m of await collectPages(list)) searchIdx.items.delete(m.id);
});
messenger.messages.onUpdated?.addListener(m => {
  if (searchIdx.ready && searchIdx.items.has(m.id)) searchIdx.items.set(m.id, idxItem(m));
});

// Instant results from the index (subject / sender / recipients only – the body is searched by the full search)
async function searchFast(params) {
  searchIdx.used = Date.now();
  if (!searchIdx.ready) {
    buildSearchIndex();
    return { ready: false, results: [], total: 0 };
  }
  const cfg = await getConfig();
  const { threads = {} } = await getState({ threads: {} });
  const t0 = Date.now();
  const fold = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const terms = (params.terms || []).filter(t => t?.value).map(t => ({ field: t.field, v: fold(t.value) }));
  if (terms.some(t => t.field === "body")) return { ready: true, results: [], total: 0, skipped: true };
  const from = params.from ? new Date(params.from + "T00:00:00").getTime() : 0;
  const to = params.to ? new Date(params.to + "T23:59:59").getTime() : Infinity;
  const out = [];
  for (const it of searchIdx.items.values()) {
    if (it.date < from || it.date > to) continue;
    if (params.unread && it.read) continue;
    if (params.flagged && !it.flagged) continue;
    const hay = { subject: fold(it.subject), from: fold(it.author), to: fold(it.recipients + " " + it.cc) };
    hay.any = `${hay.subject} ${hay.from} ${hay.to}`;
    if (!terms.every(t => (hay[t.field] || hay.any).includes(t.v))) continue;
    const projects = projectsOfMsg({ folder: { id: it.folderId }, tags: it.tags, headerMessageId: it.hmid }, cfg, threads);
    if (params.project === "__none" ? projects.length : params.project && !projects.includes(params.project)) continue;
    out.push({ ...it, projects, recipients: it.recipients });
  }
  const seen = new Set();
  const uniq = out.sort((a, b) => b.date - a.date).filter(r => (seen.has(r.hmid || r.id) ? false : seen.add(r.hmid || r.id)));
  return { ready: true, total: uniq.length, ms: Date.now() - t0, results: uniq.slice(0, Math.min(1000, Number(params.limit) || 300)) };
}

// ---------------------------------------------------------------------
// Diagnostics report
// ---------------------------------------------------------------------

async function diagReport() {
  const cfg = await getConfig();
  const st = await getState({ meetings: [], deadlines: [], pending: [], docs: [], notes: [], snoozed: [], suggestions: [], log: [], templates: [] });
  let browser = {};
  let platform = {};
  try {
    browser = await messenger.runtime.getBrowserInfo();
  } catch (e) {
    /* ignore */
  }
  try {
    platform = await messenger.runtime.getPlatformInfo();
  } catch (e) {
    /* ignore */
  }
  return {
    generated: new Date().toISOString(), addon: messenger.runtime.getManifest().version, thunderbird: `${browser.name || ""} ${browser.version || ""}`.trim(),
    os: `${platform.os || ""} ${platform.arch || ""}`.trim(), language: cfg.catLang, timeZone: cfg.myTzResolved,
    
    settings: { mode: cfg.mode, auto: cfg.auto, rules: cfg.rules.length, rulesWithFolder: cfg.rules.filter(r => r.folderId).length,
      panelLocation: (await getState({ panelLocation: "folder" })).panelLocation, mood: catMood(cfg), autoSync: cfg.autoSync, notifyMode: cfg.notifyMode,
      sendGuard: cfg.sendGuard, deadlineScope: cfg.deadlineScope },
    counts: { meetings: st.meetings.length, deadlines: st.deadlines.length, pending: st.pending.length, docs: st.docs.length, notes: st.notes.length,
      snoozed: st.snoozed.length, suggestions: st.suggestions.length, templates: st.templates.length, log: st.log.length,
      searchIndex: searchIdx.ready ? searchIdx.items.size : "not built" },
    log: diagBuf.slice(-200),
  };
}

// ---------------------------------------------------------------------
// Messages from the pages
// ---------------------------------------------------------------------

const fxCommands = {
  guardData: m => guardData.get(m.id) || null,
  guardAnswer: m => {
    guardWaits.get(m.id)?.({ ok: !!m.ok, retag: m.retag || "" });
    return true;
  },
  setComposeRemind: m => {
    if (m.days == null) composeRemind.delete(m.tabId);
    else composeRemind.set(m.tabId, Number(m.days));
    return true;
  },
  composeExtras: async m => {
    const { templates = [] } = await getState({ templates: [] });
    return { remind: composeRemind.has(m.tabId) ? composeRemind.get(m.tabId) : null, templates };
  },
  insertTemplate: m => insertTemplate(m.tabId, m.id),
  exportIcs: () => exportIcs(),
  prepData: m => prepData(m.uid, m.start),
  openPrep: m => openPrep(m.uid, m.start, m.notes),
  saveNote: m => saveNote(m.note),
  runningLate: m => runningLate(m.uid),
  focusProject: m => focusProject(m.project),
  suggestions: async () => (await getState({ suggestions: [] })).suggestions.filter(s => !s.dismissed),
  acceptSuggestion: m => acceptSuggestion(m.id),
  dismissSuggestion: m => dismissSuggestion(m.id),
  scanUnsorted: async () => {
    await setState({ lastUnsortedScan: 0 });
    await scanUnsorted();
    return (await getState({ suggestions: [] })).suggestions.filter(s => !s.dismissed).length;
  },
  snoozedList: async () => (await getState({ snoozed: [] })).snoozed,
  unsnooze: m => unsnooze(m.hmid, true),
  searchFast: m => searchFast(m.params || {}),
  diagReport: () => diagReport(),
  diagClear: async () => {
    diagBuf.length = 0;
    await setState({ diagLog: [] });
    return true;
  },
  openDiag: () => messenger.tabs.create({ url: messenger.runtime.getURL("diag.html") }),
};

messenger.runtime.onMessage.addListener(msg => {
  const fn = fxCommands[msg?.cmd];
  return fn ? Promise.resolve(fn(msg)) : undefined;
});

// ---------------------------------------------------------------------
// Timers
// ---------------------------------------------------------------------

setInterval(() => {
  checkSnoozed().catch(e => console.warn("Project Manager: snooze", e));
  checkMeetingPrep().catch(e => console.warn("Project Manager: meeting prep", e));
  flushDigest(false).catch(e => console.warn("Project Manager: digest", e));
}, 60000);
setTimeout(() => scanUnsorted().catch(e => console.warn("Project Manager: unsorted scan", e)), 5 * 60000);
setInterval(() => scanUnsorted().catch(e => console.warn("Project Manager: unsorted scan", e)), 6 * 3600000);
// the search index (every mail of the last 400 days) is built when the search is used and freed again afterwards
setInterval(() => {
  if (!searchIdx.ready) return;
  if (Date.now() - (searchIdx.used || 0) > 20 * 60000) {
    searchIdx.items = new Map();
    searchIdx.ready = false;
  }
}, 5 * 60000);
