"use strict";
// Project Manager – connector to the Project Manager desktop app (runs on this computer, 127.0.0.1 only).
// The add-on pushes projects, deadlines, meetings, waiting mail, documents and notes; the app sends back
// commands (open a mail, join a meeting, open a folder…). Nothing leaves the computer.
// Vibecoded by Martin Lukacin

Object.assign(DEFAULTS, { desktopEnabled: false, desktopPort: 47321, desktopToken: "", desktopAutoPair: true });
["desktopEnabled", "desktopPort", "desktopToken", "desktopAutoPair"].forEach(k => SETTING_KEYS.add(k));

const desk = { ok: false, lastOk: 0, lastSync: 0, lastSig: "", error: "", polling: null, timer: null };

async function deskCfg() {
  const c = await getConfig();
  return { on: !!c.desktopEnabled && !!String(c.desktopToken || "").trim(), port: Number(c.desktopPort) || 47321, token: String(c.desktopToken || "").trim().toUpperCase(), cfg: c };
}

async function deskFetch(path, opts = {}) {
  const d = await deskCfg();
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), opts.timeout || 4000);
  try {
    const res = await fetch(`http://127.0.0.1:${d.port}${path}`, {
      method: opts.body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", "X-PM-Token": d.token },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: ctrl.signal,
    });
    const json = await res.json().catch(() => ({}));
    if (res.status === 401) throw new Error("pairing");
    if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
    return json;
  } finally {
    clearTimeout(t);
  }
}

// Everything the desktop app shows from Thunderbird
async function deskPayload() {
  const cfg = await getConfig();
  const st = await getState({ meetings: [], deadlines: [], pending: [], docs: [], notes: [] });
  const names = [...new Set(cfg.rules.map(label))];
  const projects = [];
  for (const [i, n] of names.entries()) {
    const r = cfg.rules.find(x => label(x) === n);
    let unread = 0;
    try {
      if (r.folderId) unread = (await messenger.folders.getFolderInfo(r.folderId)).unreadMessageCount || 0;
    } catch (e) {
      /* folder gone */
    }
    projects.push({ name: n, color: PANEL_COLORS[i % PANEL_COLORS.length], unread });
  }
  const now = Date.now();
  const meetings = occurrencesBetween(st.meetings, now - 7 * 86400000, now + 30 * 86400000, cfg.myTzResolved)
    .filter(m => !m.cancelled)
    .map(m => ({ uid: m.uid, summary: m.summary, start: m.start, end: m.end, allDay: !!m.allDay, project: m.project || "", url: m.url || "", organizer: m.organizer || "", recur: !!m.recur }));
  return {
    version: messenger.runtime.getManifest().version, generated: now, projects, meetings,
    deadlines: st.deadlines.map(d => ({ key: d.key, date: d.date, time: d.time || "", snippet: d.snippet, subject: d.subject || "", project: d.project || "",
      owner: d.owner || (d.manual ? "me" : "unknown"), hmid: d.hmid || "", manual: !!d.manual })),
    pending: st.pending.map(p => ({ hmid: p.hmid, headerMessageId: p.headerMessageId || "", subject: p.subject, to: p.to, project: p.project || "", sentAt: p.sentAt })),
    docs: st.docs.slice(-400).map(d => ({ name: d.name, rev: d.rev, date: d.date, from: d.from, project: d.project, hmid: d.hmid, dir: d.dir,
      key: d.key || "", part: String(d.key || "").split("|")[1] || "", size: d.size || 0, subject: d.subject || "" })),
    notes: st.notes.slice(-200).map(n => ({ id: n.id, title: n.title, project: n.project, date: n.date, text: n.text })),
  };
}

async function deskSync(force) {
  const payload = await deskPayload();
  const sig = JSON.stringify({ ...payload, generated: 0, projects: payload.projects.map(p => p.name + p.unread) });
  if (!force && sig === desk.lastSig && Date.now() - desk.lastSync < 10 * 60000) return false;
  await deskFetch("/api/sync", { body: payload, timeout: 15000 });
  desk.lastSig = sig;
  desk.lastSync = Date.now();
  return true;
}

async function deskRunCommand(c) {
  try {
    switch (c.type) {
      case "openMail":
        return await messenger.messageDisplay.open({ headerMessageId: c.hmid, location: "tab" });
      case "joinMeeting":
        return await joinMeeting(c.url);
      case "openPrep":
        return await openPrep(c.uid, c.start);
      case "openFolder":
        return await focusProject(c.project);
      case "compose":
        return await messenger.compose.beginNew({ to: c.to || [], cc: c.cc || [], subject: c.subject || "", plainTextBody: c.body || "", isPlainText: !!c.body });
      case "search":
        return await openSearch(c.query || "");
      case "saveAttachment":
        return await deskSendAttachment(c);
      case "mailText":
        return await deskSendMailText(c);
      case "getSettings":
        return await deskSendSettings(c.req);
      case "setSettings":
        return await deskApplySettings(c);
      case "openOptions":
        return await messenger.runtime.openOptionsPage();
      case "dismissDeadline":
        await dismissDeadline(c.key);
        return await deskSync(true);
    }
  } catch (e) {
    console.warn("Project Manager: desktop command", c.type, e);
  }
}

// The app asked for one attachment (click on a document): read it from the mail and hand it to the app,
// which writes it into the folder the user picked. Only to 127.0.0.1 with the pairing code.
function blobToBase64(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).replace(/^data:[^,]*,/, ""));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
}
async function deskSendAttachment(c) {
  const reply = body => deskFetch("/api/attachment", { body: { req: c.req, key: c.key || "", ...body }, timeout: 120000 }).catch(e => console.warn("Project Manager: attachment", e));
  try {
    const msgs = await findByHmid(c.hmid);
    if (!msgs.length) return reply({ error: "mail not found" });
    const msg = msgs[0];
    let part = c.part;
    if (!part || c.name) {
      const list = await messenger.messages.listAttachments(msg.id);
      const hit = list.find(a => a.partName === part) || list.find(a => a.name === c.name);
      if (!hit) return reply({ error: "attachment not found" });
      part = hit.partName;
    }
    const file = await messenger.messages.getAttachmentFile(msg.id, part);
    if (file.size > 60 * 1024 * 1024) return reply({ error: "file larger than 60 MB" });
    return reply({ name: c.name || file.name || "attachment", data: await blobToBase64(file) });
  } catch (e) {
    return reply({ error: String(e?.message || e) });
  }
}

// "Task from e-mail": the app asked for the text of ONE mail (the given one, or the mail selected in Thunderbird). It gets the subject, the sender,
// the start of the text, the project by this add-on's own rules and the dates found in the text – only over 127.0.0.1, in memory in the app.
async function mailForTask(hmid) {
  if (hmid) return (await findByHmid(hmid))[0] || null;
  let list = [];
  try { list = await messenger.mailTabs.getSelectedMessages(); } catch (e) { /* not a mail tab */ }
  let msg = list.messages?.[0];
  if (!msg) {
    try {
      const [tab] = await messenger.tabs.query({ active: true, lastFocusedWindow: true });
      msg = tab ? (await messenger.messageDisplay.getDisplayedMessages(tab.id)).messages?.[0] : null;
    } catch (e) { /* no message tab */ }
  }
  return msg || null;
}
async function deskSendMailText(c) {
  const reply = body => deskFetch("/api/mail-text", { body: { req: c.req, ...body }, timeout: 15000 }).catch(e => console.warn("Project Manager: mail text", e));
  try {
    const msg = await mailForTask(c.hmid);
    if (!msg) return reply({ error: "no mail" });
    const cfg = await getConfig();
    const cache = new Map();
    const text = await rawBodyText(msg, cache);
    return reply({
      hmid: msg.headerMessageId || "", subject: msg.subject || "", from: msg.author || "", date: msg.date ? isoDate(new Date(msg.date)) : "",
      project: await projectForMessage(msg, cfg), text: text.slice(0, 8000),
      dates: findDeadlines(text, msg.date ? new Date(msg.date) : new Date()).slice(0, 8),
    });
  } catch (e) {
    return reply({ error: String(e?.message || e).slice(0, 200) });
  }
}

// ---------- settings of this add-on, edited from the desktop app ----------
// The form is generated from this add-on's own options page (same sections, labels and choices), so the app
// always shows exactly what Thunderbird shows. Values travel only over 127.0.0.1.
const DESK_SKIP_SECTIONS = new Set(["welcome", "preview", "sugCard", "tplCard", "deskCard"]);
const DESK_SKIP_KEYS = new Set(["desktopEnabled", "desktopToken", "desktopPort", "desktopAutoPair", "parentId", "rules", "templates", "extraTzs", "lastArchive", "lastWeekly"]);
const deskAllowed = k => (SETTING_KEYS.has(k) || k === "autoBackup") && !DESK_SKIP_KEYS.has(k);

async function deskSettingsSchema() {
  const cfg = await getConfig();
  const lang = resolveLang(cfg.catLang);
  const html = await (await fetch(messenger.runtime.getURL("options.html"))).text();
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("[data-i18n]").forEach(e => (e.innerHTML = tr(lang, e.dataset.i18n)));
  const text = n => (n?.textContent || "").replace(/\s+/g, " ").trim();
  const groups = [];
  let cur = null;
  const fieldOf = el => {
    const key = el.id === "parent" ? "parentId" : el.id;
    if (!key || !deskAllowed(key) || el.type === "file" || el.type === "button") return null;
    const lab = el.closest("label");
    let before = "", after = "";
    if (lab) {
      let seen = false;
      for (const n of lab.childNodes) {
        if (n === el || n.contains?.(el)) { seen = true; continue; }
        if (n.nodeName === "INPUT" || n.nodeName === "SELECT") continue;
        seen ? (after += " " + text(n)) : (before += " " + text(n));
      }
    }
    const f = { key, label: before.trim(), after: after.trim(), indent: /margin-left/.test(lab?.getAttribute("style") || "") };
    if (el.tagName === "SELECT") {
      f.type = "select";
      f.options = key === "myTz" ? [{ value: "auto", label: tr(lang, "tz.auto", { tz: systemTz() }) }, ...allTimeZones().map(z => ({ value: z, label: z }))]
        : [...el.options].map(o => ({ value: o.value, label: text(o) }));
    } else {
      f.type = el.type === "checkbox" ? "bool" : ["number", "time", "date", "color"].includes(el.type) ? el.type : "text";
      if (el.min) f.min = Number(el.min);
      if (el.max) f.max = Number(el.max);
      if (el.placeholder) f.placeholder = el.placeholder;
    }
    return f;
  };
  const done = new Set();
  const add = el => {
    const lab = el.closest("label");
    const ctrls = lab ? [...lab.querySelectorAll("input, select")].filter(c => fieldOf(c)) : [];
    if (lab && ctrls.length > 1) {
      if (done.has(lab)) return;
      done.add(lab);
      const parts = [];
      const walk = n => {
        for (const c of n.childNodes) {
          if (c.nodeName === "INPUT" || c.nodeName === "SELECT") { const f = fieldOf(c); if (f) parts.push({ field: { ...f, label: "", after: "" } }); }
          else if (c.nodeType === 3 || !c.querySelector?.("input, select")) { const tx = text(c); if (tx) parts.push({ text: tx }); }
          else walk(c);
        }
      };
      walk(lab);
      cur.fields.push({ key: ctrls.map(c => c.id).join("+"), type: "row", parts, indent: /margin-left/.test(lab.getAttribute("style") || "") });
      return;
    }
    const f = fieldOf(el);
    if (f) cur.fields.push(f);
  };
  // header: language, theme, accent
  cur = { title: tr(lang, "app.settings"), fields: [] };
  doc.querySelectorAll("header select, header input").forEach(add);
  groups.push(cur);
  for (const sec of doc.querySelectorAll("section.card")) {
    if (DESK_SKIP_SECTIONS.has(sec.id)) continue;
    cur = null;
    for (const el of sec.querySelectorAll("h3, p.hint, input, select, #workDays")) {
      if (el.tagName === "H3") { cur = { title: text(el), fields: [] }; groups.push(cur); continue; }
      if (!cur) { cur = { title: "", fields: [] }; groups.push(cur); }
      if (el.tagName === "P") { if (!cur.fields.length && !cur.hint) cur.hint = text(el); continue; }
      if (el.id === "workDays") {
        const fmt = new Intl.DateTimeFormat(lang === "sk" ? "sk-SK" : "en-GB", { weekday: "short" });
        cur.fields.push({ key: "workDays", type: "days", label: "", options: [1, 2, 3, 4, 5, 6, 0].map(d => ({ value: d, label: fmt.format(new Date(2024, 0, 7 + d)) })) });
        continue;
      }
      if (el.closest("#workDays")) continue;
      add(el);
    }
  }
  const keys = [...new Set(groups.flatMap(g => g.fields.flatMap(f => (f.parts ? f.parts.filter(x => x.field).map(x => x.field.key) : [f.key]))))];
  const values = await getState(Object.fromEntries(keys.map(k => [k, k in DEFAULTS ? DEFAULTS[k] : k === "autoBackup" ? true : k === "theme" ? "auto" : ""])));
  return { version: messenger.runtime.getManifest().version, lang, groups: groups.filter(g => g.fields.length), values,
    rules: (cfg.rules || []).map(r => ({ name: label(r), keywords: r.keywords || "", senders: r.senders || "" })) };
}
async function deskSendSettings(req) {
  try {
    await deskFetch("/api/addon-settings", { body: { req: req || "", ...(await deskSettingsSchema()) }, timeout: 15000 });
  } catch (e) {
    console.warn("Project Manager: settings → app", e);
  }
}
// values from the app: only known keys, coerced to the type of the default
async function deskApplySettings(c) {
  const out = {};
  for (const [k, v] of Object.entries(c.values || {})) {
    if (!deskAllowed(k)) continue;
    const def = k in DEFAULTS ? DEFAULTS[k] : k === "autoBackup" ? true : "";
    if (Array.isArray(def)) out[k] = Array.isArray(v) ? v.map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 6) : def;
    else if (typeof def === "boolean") out[k] = !!v;
    else if (typeof def === "number") { const n = Number(v); out[k] = Number.isFinite(n) ? Math.max(0, n) : def; }
    else out[k] = String(v ?? "").slice(0, 2000);
  }
  if (Object.keys(out).length) await messenger.storage.local.set(out);
  await deskSendSettings(c.req);
}

// ---------- automatic pairing ----------
// When the desktop app runs and we have no (valid) code, ask it once; the user clicks "Allow" in the app
// and the code + port come back. No typing. A refused or unanswered request is not repeated for 30 minutes.
const pair = { busy: false, lastAsk: 0 };
async function deskPing(port) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 1500);
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/ping`, { signal: ctrl.signal });
    return r.ok ? await r.json() : null;
  } catch (e) {
    return null;
  } finally {
    clearTimeout(t);
  }
}
async function deskAutoPair(force) {
  const d = await deskCfg();
  if (pair.busy || (!force && (d.cfg.desktopAutoPair === false || Date.now() - pair.lastAsk < 30 * 60000))) return { ok: false, error: "wait" };
  const ping = await deskPing(d.port);
  if (!ping) return { ok: false, error: "offline" };
  if (ping.paired && d.on) return { ok: true, app: ping.version };
  pair.busy = true;
  pair.lastAsk = Date.now();
  try {
    const res = await fetch(`http://127.0.0.1:${d.port}/api/pair`, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ client: "Thunderbird · Project Manager", version: messenger.runtime.getManifest().version }) });
    const req = await res.json();
    if (!req.ok) return { ok: false, error: req.error || "refused" };
    for (let i = 0; i < 90; i++) {
      await new Promise(r => setTimeout(r, 2000));
      const st = await (await fetch(`http://127.0.0.1:${d.port}/api/pair/${req.id}`)).json().catch(() => ({}));
      if (st.status === "approved") {
        await messenger.storage.local.set({ desktopToken: st.token, desktopPort: st.port || d.port, desktopEnabled: true });
        desk.lastSig = "";
        return { ok: true, app: ping.version, paired: true };
      }
      if (st.status === "denied" || st.status === "unknown") return { ok: false, error: "denied" };
    }
    return { ok: false, error: "timeout" };
  } catch (e) {
    return { ok: false, error: "offline" };
  } finally {
    pair.busy = false;
  }
}

async function deskTick() {
  const d = await deskCfg();
  const wasOk = desk.ok;
  if (!d.on) {
    desk.ok = false;
    if (!String(d.cfg.desktopToken || "").trim() && d.cfg.desktopAutoPair !== false) deskAutoPair(false).catch(() => {});
    return;
  }
  try {
    const r = await deskFetch("/api/commands");
    desk.ok = true;
    desk.lastOk = Date.now();
    desk.error = "";
    for (const c of r.commands || []) await deskRunCommand(c);
    // commands are asked for every few seconds; the data is collected only when something changed, else once a minute
    if (!wasOk || desk.dirty || Date.now() - (desk.built || 0) > 60000) {
      desk.dirty = false;
      desk.built = Date.now();
      await deskSync(false);
    }
  } catch (e) {
    desk.ok = false;
    desk.error = e.message === "pairing" ? "pairing" : "offline";
    // the code was changed in the app → ask again automatically
    if (desk.error === "pairing" && d.cfg.desktopAutoPair !== false) deskAutoPair(false).catch(() => {});
  }
}

function deskSchedule() {
  clearTimeout(desk.timer);
  // poll often while the app is reachable, rarely when it is not running
  desk.timer = setTimeout(async () => {
    await deskTick().catch(() => {});
    deskSchedule();
  }, desk.ok ? 4000 : 30000);
}
deskSchedule();
setTimeout(() => deskTick().catch(() => {}), 8000);

messenger.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.desktopEnabled || changes.desktopPort || changes.desktopToken) {
    desk.lastSig = "";
    desk.built = 0;
    deskTick().then(deskSchedule).catch(() => {});
  } else if (desk.ok && ["deadlines", "meetings", "pending", "docs", "notes", "rules"].some(k => k in changes)) {
    clearTimeout(desk.syncT);
    desk.syncT = setTimeout(() => deskSync(false).catch(() => {}), 3000);
  }
});

messenger.folders.onFolderInfoChanged?.addListener(() => {
  desk.dirtyT ||= setTimeout(() => { desk.dirtyT = null; desk.dirty = true; }, 15000); // unread counts
});

// "Create a task in the desktop app" from a mail
async function deskTaskFromMail(msg) {
  const cfg = await getConfig();
  const project = await projectForMessage(msg, cfg);
  return deskFetch("/api/task", { body: { title: (msg.subject || "").replace(/^((re|fw|fwd|aw|odp)\s*:\s*)+/i, "") || "Task", project,
    mail: { hmid: msg.headerMessageId, subject: msg.subject || "", from: msg.author || "", date: msg.date ? new Date(msg.date).getTime() : 0 } } });
}

async function deskNoteFromMail(msg) {
  const cfg = await getConfig();
  const project = await projectForMessage(msg, cfg);
  let text = "";
  try {
    const full = await messenger.messages.getFull(msg.id);
    text = (findBodyPart(full, "text/plain")?.body || "").trim().slice(0, 20000);
  } catch (e) {
    /* ignore */
  }
  const head = `> ✉️ **${msg.subject || ""}**  \n> ${msg.author || ""} · ${msg.date ? new Date(msg.date).toLocaleString() : ""}\n\n`;
  return deskFetch("/api/note", { body: { title: msg.subject || "Mail", project, text: head + text } });
}

// a mail → question to the client / DNO-TSO comment / Inbox item in the desktop app (POST /api/record)
async function deskRecordFromMail(msg, col) {
  const cfg = await getConfig();
  const project = await projectForMessage(msg, cfg);
  let text = "";
  try {
    const full = await messenger.messages.getFull(msg.id);
    text = (findBodyPart(full, "text/plain")?.body || "").trim();
  } catch (e) {
    /* ignore */
  }
  const subject = (msg.subject || "").replace(/^((re|fw|fwd|aw|odp)\s*:\s*)+/i, "");
  const date = msg.date ? new Date(msg.date) : new Date();
  const iso = date.toISOString().slice(0, 10);
  const mail = { hmid: msg.headerMessageId, subject: msg.subject || "", from: msg.author || "", date: date.getTime() };
  const first = text.split(/\n\s*\n|\n>|\nOn .* wrote:|\nDňa .* napísal/)[0].trim().slice(0, 2000);
  const item = col === "rfi" ? { question: subject + (first ? "\n\n" + first : ""), to: msg.recipients?.[0] || "", asked: iso, status: "open" }
    : col === "comments" ? { comment: first || subject, by: msg.author || "", ref: "", round: 1, status: "open", order: Date.now() }
    : { text: subject + (first ? "\n" + first.slice(0, 500) : ""), at: Date.now() };
  return deskFetch("/api/record", { body: { col, project, item, mail } });
}

async function deskMenus() {
  const d = await deskCfg();
  for (const id of ["ps-desk-sep", "ps-desk-task", "ps-desk-note", "ps-desk-rfi", "ps-desk-comment", "ps-desk-inbox"]) await messenger.menus.remove(id).catch(() => {});
  if (!d.on) return;
  const sk = d.cfg.catLang !== "en";
  messenger.menus.create({ id: "ps-desk-sep", parentId: "ps-root", type: "separator", contexts: ["message_list"] });
  messenger.menus.create({ id: "ps-desk-task", parentId: "ps-root", title: sk ? "☑️ Vytvoriť úlohu v desktop aplikácii" : "☑️ Create a task in the desktop app", contexts: ["message_list"] });
  messenger.menus.create({ id: "ps-desk-note", parentId: "ps-root", title: sk ? "📝 Uložiť do poznámok v desktop aplikácii" : "📝 Save to notes in the desktop app", contexts: ["message_list"] });
  messenger.menus.create({ id: "ps-desk-rfi", parentId: "ps-root", title: sk ? "❓ Otázka na klienta (čakám na odpoveď)" : "❓ Question to the client (waiting for an answer)", contexts: ["message_list"] });
  messenger.menus.create({ id: "ps-desk-comment", parentId: "ps-root", title: sk ? "💬 Pripomienka DNO / TSO" : "💬 DNO / TSO comment", contexts: ["message_list"] });
  messenger.menus.create({ id: "ps-desk-inbox", parentId: "ps-root", title: sk ? "📥 Do Inboxu (roztriedim neskôr)" : "📥 To the Inbox (sort later)", contexts: ["message_list"] });
}
messenger.menus.onClicked.addListener(async info => {
  const id = String(info.menuItemId);
  const REC = { "ps-desk-rfi": "rfi", "ps-desk-comment": "comments", "ps-desk-inbox": "inbox" };
  if (id !== "ps-desk-task" && id !== "ps-desk-note" && !REC[id]) return;
  const msgs = info.selectedMessages ? await collectPages(info.selectedMessages) : [];
  for (const m of msgs.slice(0, 20)) {
    try {
      if (id === "ps-desk-task") await deskTaskFromMail(m);
      else if (REC[id]) await deskRecordFromMail(m, REC[id]);
      else await deskNoteFromMail(m);
    } catch (e) {
      const cfg = await getConfig();
      notify({ type: "basic", iconUrl: "cat.svg", title: "Project Manager",
        message: cfg.catLang === "en" ? "The desktop app is not running or the pairing code is wrong." : "Desktop aplikácia nebeží alebo nesedí párovací kód." }).catch(() => {});
      break;
    }
  }
});
setTimeout(deskMenus, 3000);
messenger.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && (changes.desktopEnabled || changes.desktopToken || changes.catLang || changes.rules)) setTimeout(deskMenus, 1500);
});

messenger.runtime.onMessage.addListener(msg => {
  if (msg?.cmd === "desktopPair") return deskAutoPair(true);
  if (msg?.cmd === "desktopTest") {
    return (async () => {
      try {
        const d = await deskCfg();
        const ping = await deskFetch("/api/ping");
        if (!ping.paired) return { ok: false, error: "pairing", app: ping.version };
        if (!d.on) return { ok: true, app: ping.version, disabled: true };
        await deskSync(true);
        desk.ok = true;
        deskSchedule();
        return { ok: true, app: ping.version };
      } catch (e) {
        return { ok: false, error: e.message === "pairing" ? "pairing" : "offline" };
      }
    })();
  }
  if (msg?.cmd === "desktopStatus") return Promise.resolve({ ok: desk.ok, lastOk: desk.lastOk, lastSync: desk.lastSync, error: desk.error });
  return undefined;
});
