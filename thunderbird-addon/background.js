"use strict";

// =====================================================================
// Project Manager – background logic
// Vibecoded by Martin Lukacin
// =====================================================================

const DEFAULTS = {
  rules: [], auto: true, multi: true, mode: "folders", sent: true, parentId: "",
  followThreads: true,
  remind: true, remindDays: 5,
  attEnabled: false, attPath: "Projects/{project}", attSaveAs: false, attMinImageKB: 50,
  archiveMonths: 12, archiveAuto: false, lastArchive: 0,
  detectDeadlines: true, subjectTag: true, catLang: "auto", myTz: "auto", extraTzs: [],
  ignoreAuto: true, ignoreLists: false, ignoreSenders: "",
  meetingsEnabled: true, meetingRemindMin: 10, meetingBanner: true,
  inviteFolder: true, inviteFolderName: "Teams_invites", inviteAll: false,
  exportPath: "Project Manager/Mails/{project}", exportSaveAs: false, exportRemoteImages: false, exportClose: true,
  // working hours / out of office (quiet notifications)
  workDays: [1, 2, 3, 4, 5], workStart: "08:00", workEnd: "16:30", sleepFrom: "04:00", sleepTo: "07:00",
  oooEnabled: false, oooFrom: "", oooTo: "", oooMute: true, quietOffHours: false,
  // automatic sync + retroactive analysis
  autoSync: true, syncMinutes: 15, analyzeDays: 90,
  // compose
  subjectTagOnOpen: true,
  accentColor: "#6366f1",
  // deadlines: whose are they? "mine" | "mineUnknown" | "all" shown in notifications and sent to the app
  deadlineScope: "mineUnknown", myNames: "",
  // attachment bar on top of the displayed mail (Outlook-like)
  attBar: true,
};
const LOG_MAX = 500;
const THREADS_MAX = 5000;
const SAVED_MAX = 5000;
const BATCHES_MAX = 10;
const NOREPLY_TAG = "ps_noreply";
const COLORS = ["#1f77b4", "#ff7f0e", "#2ca02c", "#d62728", "#9467bd", "#8c564b", "#e377c2", "#17becf"];
// project colours (also shown by the desktop app)
const PANEL_COLORS = ["#5b5fc7", "#e8590c", "#2f9e44", "#d6336c", "#1c7ed6", "#ae3ec9", "#f08c00", "#0ca678", "#7048e8", "#c92a2a"];

// Do-not-disturb: notifications pause until dndUntil.
async function dndActive() {
  const { dndUntil = 0 } = await messenger.storage.local.get({ dndUntil: 0 });
  return dndUntil > Date.now();
}
async function notify(...args) {
  if (await dndActive()) return "";
  const cfg = await messenger.storage.local.get(DEFAULTS);
  const mood = catMood(cfg);
  if ((mood === "ooo" && cfg.oooMute) || (cfg.quietOffHours && mood !== "work")) return "";
  return messenger.notifications.create(...args);
}

// ---------------------------------------------------------------------
// Working hours / out of office
// ---------------------------------------------------------------------

const hmOf = s => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || "").trim());
  return m ? Math.min(1439, Number(m[1]) * 60 + Number(m[2])) : null;
};
// [from, to) in minutes of the day; wraps over midnight when from > to
function inSpan(min, from, to) {
  if (from == null || to == null || from === to) return false;
  return from < to ? min >= from && min < to : min >= from || min < to;
}
function oooActive(cfg, now = new Date()) {
  if (!cfg.oooEnabled) return false;
  const d = isoDate(now);
  return (!cfg.oooFrom || d >= cfg.oooFrom) && (!cfg.oooTo || d <= cfg.oooTo);
}
// "sleep" (night), "ooo" (out of office), "work" (working hours) or "off"
function catMood(cfg, now = new Date()) {
  const min = now.getHours() * 60 + now.getMinutes();
  if (inSpan(min, hmOf(cfg.sleepFrom), hmOf(cfg.sleepTo))) return "sleep";
  if (oooActive(cfg, now)) return "ooo";
  const days = (cfg.workDays || []).map(Number);
  if (days.includes(now.getDay()) && inSpan(min, hmOf(cfg.workStart), hmOf(cfg.workEnd))) return "work";
  return "off";
}

const getConfig = async () => {
  const cfg = await messenger.storage.local.get(DEFAULTS);
  cfg.catLang = resolveLang(cfg.catLang);
  cfg.myTzResolved = resolveTz(cfg.myTz);
  return cfg;
};
const getState = keys => messenger.storage.local.get(keys);
const setState = obj => messenger.storage.local.set(obj);
const splitList = s => (s || "").split(",").map(k => k.trim().toLowerCase()).filter(Boolean);
const label = r => r.name || r.keywords || r.senders || "project";

function emailOf(s) {
  const m = /<([^>]+)>/.exec(s || "");
  return (m ? m[1] : s || "").trim().toLowerCase();
}

function slug(s) {
  return (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40) || "project";
}

const ruleKey = r => "ps_" + slug(label(r));

function isKind(folder, kind) {
  return !!folder && (folder.type === kind || !!folder.specialUse?.includes(kind));
}

function cleanId(id) {
  return (id || "").trim().replace(/^<|>$/g, "");
}

// Serialize all sorting runs so storage updates never overlap.
let runQueue = Promise.resolve();
function serial(fn) {
  const p = runQueue.then(fn, fn);
  runQueue = p.catch(() => {});
  return p;
}

// ---------------------------------------------------------------------
// Message content (one getFull per message per run)
// ---------------------------------------------------------------------

function partsText(part, out = []) {
  if (part?.body && /^text\//i.test(part.contentType || "")) {
    out.push(/html/i.test(part.contentType) ? part.body.replace(/<[^>]*>/g, " ") : part.body);
  }
  (part?.parts || []).forEach(p => partsText(p, out));
  return out;
}

async function fullOf(msg, cache) {
  if (!cache.has(msg.id)) {
    let full = null;
    try {
      full = await messenger.messages.getFull(msg.id);
    } catch (e) {
      console.warn("Project Manager: getFull failed", msg.id, e);
    }
    cache.set(msg.id, full);
  }
  return cache.get(msg.id);
}

async function bodyText(msg, cache) {
  const key = `body:${msg.id}`;
  if (!cache.has(key)) {
    const full = await fullOf(msg, cache);
    cache.set(key, full ? partsText(full).join(" ").toLowerCase() : "");
  }
  return cache.get(key);
}

// Body text in original letter case (for readable deadline snippets).
async function rawBodyText(msg, cache) {
  const key = `raw:${msg.id}`;
  if (!cache.has(key)) {
    const full = await fullOf(msg, cache);
    cache.set(key, full ? partsText(full).join("\n").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&") : "");
  }
  return cache.get(key);
}

async function threadRefs(msg, cache) {
  const full = await fullOf(msg, cache);
  const h = full?.headers || {};
  const raw = [...(h["in-reply-to"] || []), ...(h["references"] || [])].join(" ");
  return (raw.match(/<[^>]+>/g) || []).map(cleanId);
}

// ---------------------------------------------------------------------
// Matching
// ---------------------------------------------------------------------

function headerText(msg, field) {
  const subject = msg.subject || "";
  const from = msg.author || "";
  const to = [...(msg.recipients || []), ...(msg.ccList || [])].join(" ");
  switch (field) {
    case "subject": return subject;
    case "from": return from;
    case "to": return to;
    default: return `${subject} ${from} ${to}`;
  }
}

async function textFor(msg, field, cache) {
  let t = field === "body" ? "" : headerText(msg, field).toLowerCase();
  if (field === "body" || field === "all") t += " " + await bodyText(msg, cache);
  return t;
}

async function ruleMatches(msg, rule, cache) {
  const field = rule.field || "any";
  const excludes = splitTerms(rule.exclude);
  if (excludes.length) {
    const t = await textFor(msg, field, cache);
    if (excludes.some(k => termMatches(t, k))) return false;
  }
  // "[Project]" in the subject (added by the subject-tag feature) always matches.
  if ((msg.subject || "").toLowerCase().includes(`[${label(rule).toLowerCase()}]`)) return true;
  const senders = splitList(rule.senders);
  if (senders.length) {
    const addr = emailOf(msg.author);
    if (senders.some(s => addr === s || (s.startsWith("@") && addr.endsWith(s)))) return true;
  }
  const keys = splitTerms(rule.keywords);
  if (!keys.length) return false;
  if (field !== "body") {
    const h = headerText(msg, field).toLowerCase();
    if (keys.some(k => termMatches(h, k))) return true;
  }
  if (field === "body" || field === "all") {
    const b = await bodyText(msg, cache);
    return keys.some(k => termMatches(b, k));
  }
  return false;
}

// Terms: comma = OR, "a + b" = AND, "/regex/flags" = regular expression.
function splitTerms(s) {
  const out = [];
  let i = 0;
  s = s || "";
  while (i < s.length) {
    while (i < s.length && /[\s,]/.test(s[i])) i++;
    if (i >= s.length) break;
    if (s[i] === "/") {
      const m = /^\/((?:\\.|[^\\/])+)\/([a-z]*)/.exec(s.slice(i));
      if (m) {
        out.push({ re: m[1], flags: m[2] });
        i += m[0].length;
        continue;
      }
    }
    let j = s.indexOf(",", i);
    if (j < 0) j = s.length;
    const t = s.slice(i, j).trim();
    if (t) out.push({ all: t.split("+").map(x => x.trim().toLowerCase()).filter(Boolean) });
    i = j + 1;
  }
  return out;
}

const reCache = new Map();
function termMatches(text, term) {
  if (term.re) {
    const key = term.re + "/" + term.flags;
    if (!reCache.has(key)) {
      let re = null;
      try {
        re = new RegExp(term.re, term.flags.includes("i") ? term.flags : term.flags + "i");
      } catch (e) {
        console.warn("Project Manager: invalid regex", term.re);
      }
      reCache.set(key, re);
    }
    const re = reCache.get(key);
    if (!re) return false;
    re.lastIndex = 0;
    return re.test(text);
  }
  return term.all.length > 0 && term.all.every(k => text.includes(k));
}

async function matchedRules(msg, rules, multi, cache) {
  const out = [];
  for (const r of rules) {
    if (await ruleMatches(msg, r, cache)) {
      out.push(r);
      if (!multi) break;
    }
  }
  return out;
}

function threadMatch(refs, threads, rules) {
  for (const ref of refs) {
    const keys = threads[ref];
    if (!keys) continue;
    const found = rules.filter(r => keys.includes(ruleKey(r)));
    if (found.length) return found;
  }
  return [];
}

// ---------------------------------------------------------------------
// Log / undo batches
// ---------------------------------------------------------------------

async function addLog(entries) {
  if (!entries.length) return;
  const { log = [] } = await getState({ log: [] });
  await setState({ log: [...entries.reverse(), ...log].slice(0, LOG_MAX) });
}

async function pushBatch(label, ops) {
  if (!ops.length) return;
  const { batches = [] } = await getState({ batches: [] });
  await setState({ batches: [{ t: Date.now(), label, ops }, ...batches].slice(0, BATCHES_MAX) });
}

async function findByHmid(hmid, folderId) {
  if (!hmid) return [];
  try {
    const q = { headerMessageId: hmid };
    if (folderId) q.folder = folderId;
    return (await messenger.messages.query(q)).messages;
  } catch (e) {
    return [];
  }
}

async function undoLast() {
  const { batches = [] } = await getState({ batches: [] });
  const batch = batches.shift();
  if (!batch) return { undone: 0, label: "" };
  let undone = 0;
  for (const op of [...batch.ops].reverse()) {
    try {
      if (op.type === "move") {
        const [m] = await findByHmid(op.hmid, op.to);
        if (m) { await messenger.messages.move([m.id], op.from); undone++; }
      } else if (op.type === "copy") {
        const [m] = await findByHmid(op.hmid, op.to);
        if (m) { await messenger.messages.delete([m.id], false); undone++; }
      } else if (op.type === "tag") {
        for (const m of await findByHmid(op.hmid)) {
          await messenger.messages.update(m.id, { tags: (m.tags || []).filter(t => !op.keys.includes(t)) });
        }
        undone++;
      }
    } catch (e) {
      console.error("Project Manager: undo step failed", op, e);
    }
  }
  await setState({ batches });
  await addLog([{ t: Date.now(), action: "undo", target: batch.label, subject: `${undone} change(s) reverted`,
    from: "", source: "" }]);
  return { undone, label: batch.label };
}

// ---------------------------------------------------------------------
// Tags
// ---------------------------------------------------------------------

async function ensureTags(rules) {
  const existing = new Set((await messenger.messages.listTags()).map(t => t.key));
  let i = existing.size;
  const wanted = rules.map(r => [ruleKey(r), label(r), COLORS[i++ % COLORS.length]]);
  wanted.push([NOREPLY_TAG, "No reply", "#dc2626"]);
  for (const [key, name, color] of wanted) {
    if (existing.has(key)) continue;
    try {
      await messenger.messages.createTag(key, name, color);
      existing.add(key);
    } catch (e) {
      console.error("Project Manager: createTag failed", key, e);
    }
  }
}

// ---------------------------------------------------------------------
// Attachments
// ---------------------------------------------------------------------

const sanitize = s => (s || "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/^\.+/, "_").trim() || "_";

function buildPath(template, rule, msg) {
  const d = msg.date ? new Date(msg.date) : new Date();
  const values = {
    project: label(rule),
    year: String(d.getFullYear()),
    month: String(d.getMonth() + 1).padStart(2, "0"),
    sender: emailOf(msg.author) || "unknown",
  };
  return (template || DEFAULTS.attPath)
    .split(/[\\/]+/)
    .map(seg => seg.replace(/\{(project|year|month|sender)\}/g, (_, k) => values[k]))
    .filter(seg => seg && seg !== "." && seg !== "..")
    .map(sanitize)
    .join("/");
}

async function attachmentsToSave(msg, rule, cfg, saved) {
  let list = [];
  try {
    list = await messenger.messages.listAttachments(msg.id);
  } catch (e) {
    return [];
  }
  const minImg = (Number(cfg.attMinImageKB) || 0) * 1024;
  return list
    .filter(a => !(/^image\//i.test(a.contentType || "") && (a.size || 0) < minImg))
    .map(a => ({ a, key: `${msg.headerMessageId}|${a.partName}|${ruleKey(rule)}` }))
    .filter(x => !saved.has(x.key))
    .map(x => ({ ...x, path: `${buildPath(cfg.attPath, rule, msg)}/${sanitize(x.a.name)}` }));
}

async function download(msg, item, saveAs) {
  const file = await messenger.messages.getAttachmentFile(msg.id, item.a.partName);
  const url = URL.createObjectURL(file);
  try {
    await messenger.downloads.download({ url, filename: item.path, conflictAction: "uniquify", saveAs: !!saveAs });
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 120000);
  }
}

// ---------------------------------------------------------------------
// Core processing
// ---------------------------------------------------------------------
// opts.source : "inbox" | "sent" | null (decide from folder)
// opts.dryRun : only return the plan
// opts.fresh  : message was just sent (register for no-reply reminder)
// opts.notify : show notifications for rules with notify = true
// opts.only   : restrict to these rules (context menu "add sender")

function addTo(map, key, val) {
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(val);
}

// ---------------------------------------------------------------------
// What has been processed already. The periodic sync looks at Inbox / Sent again and again – without this note it
// read every mail each time (CPU, memory) and counted it into the statistics each time.
//   counted = ever processed (a mail is never counted twice) · done = processed with the current rules
const LEDGER_MAX = 60000;
function mailKey(msg) {
  const s = String(msg.headerMessageId || msg.id);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36) + s.length.toString(36);
}
const rulesSig = cfg => JSON.stringify([cfg.mode, cfg.followThreads, cfg.meetingsEnabled, cfg.detectDeadlines, cfg.attEnabled,
  cfg.rules.map(r => [label(r), r.keywords, r.senders, r.exclude, r.field, r.folderId])]);
async function loadLedger(cfg) {
  const { mailSeen = null } = await getState({ mailSeen: null });
  const sig = rulesSig(cfg);
  return { sig, counted: new Set(mailSeen?.counted || []), done: new Set(mailSeen?.sig === sig ? mailSeen.done : []) };
}
const saveLedger = l => setState({ mailSeen: { sig: l.sig, counted: [...l.counted].slice(-LEDGER_MAX), done: [...l.done].slice(-LEDGER_MAX) } });

// Contacts from scratch (older versions counted the same mails at every sync): every project mail
// exactly once – one Message-ID is one mail, wherever its copies are. Headers only, no mail is opened.
async function recountContacts() {
  return serial(async () => {
    const cfg = await getConfig();
    if (!cfg.rules.length) return { mails: 0 };
    myEmailsAt = 0;
    await refreshMyEmails();
    const st = await getState({ threads: {} });
    const contacts = {};
    const ledger = await loadLedger(cfg);
    const byHeader = cfg.rules.filter(r => !["body", "all"].includes(r.field));
    const seen = new Set();
    const cache = new Map();
    let mails = 0;
    let n = 0;
    for (const acc of await messenger.accounts.list(true)) {
      const folders = walkFolders(acc.rootFolder?.subFolders || acc.folders);
      // rules whose project folder holds this folder (the folder itself, its Archive/<year> …)
      const inRules = f => cfg.rules.filter(r => r.folderId && folders.some(p => p.id === r.folderId && (f.id === p.id || (f.path || "").startsWith(p.path + "/"))));
      // project folders first: their copy says best which project a mail belongs to
      for (const f of folders.slice().sort((a, b) => (inRules(b).length ? 1 : 0) - (inRules(a).length ? 1 : 0))) {
        let list = [];
        try {
          list = await listFolder(f);
        } catch (e) {
          continue;
        }
        const here = inRules(f);
        for (const m of list) {
          const key = mailKey(m);
          if (seen.has(key)) continue;
          seen.add(key);
          ledger.counted.add(key);
          if (++n % 200 === 0) await new Promise(r => setTimeout(r, 30));
          const names = new Set([...here.map(label), ...projectsOfMsg(m, cfg, st.threads)]);
          let matched = cfg.rules.filter(r => names.has(label(r)));
          const mine = isKind(f, "sent") || myEmails.has(emailOf(m.author));
          if (!matched.length) {
            if (!mine && cfg.ignoreAuto && (AUTO_SENDER.test(emailOf(m.author)) || AUTO_SUBJECT.test(m.subject || ""))) continue;
            matched = await matchedRules(m, byHeader, cfg.multi, cache);
          }
          if (!matched.length) continue;
          recordContacts(contacts, matched, m);
          mails++;
        }
      }
    }
    await setState({ contacts, contactsRecounted: Date.now() });
    await saveLedger(ledger);
    return { mails };
  });
}

// once after the update, in the background
setTimeout(async () => {
  try {
    const { contactsRecounted = 0 } = await getState({ contactsRecounted: 0 });
    if (!contactsRecounted) await recountContacts();
  } catch (e) {
    console.warn("Project Manager: contacts", e);
  }
}, 4 * 60000);

async function processMessages(messages, cfg, opts = {}) {
  const rules = opts.only || cfg.rules;
  if (!rules.length || !messages.length) return { hits: 0, plan: [] };
  const { multi, mode } = cfg;
  const dry = !!opts.dryRun;
  const useTags = mode !== "folders";
  const useFolders = mode !== "tags";

  const ledger = dry ? null : await loadLedger(cfg);
  // the periodic sync: nothing new in this folder = nothing to load or save
  if (opts.onlyNew && ledger && messages.every(m => ledger.done.has(mailKey(m)))) return { hits: 0, plan: [] };

  const st = await getState({ threads: {}, pending: [], savedAtt: [], contacts: {}, deadlines: [], deadlinesDone: [] });
  const { contacts } = st;
  let deadlines = st.deadlines;
  const deadlinesDone = new Set(st.deadlinesDone); // ticked off (here or in the desktop app) – never detected again
  let insightsChanged = false;
  const threads = st.threads;
  let pending = st.pending;
  const saved = new Set(st.savedAtt);
  let threadsChanged = false;
  let pendingChanged = false;

  if (useTags && !dry) await ensureTags(cfg.rules);
  if (!dry) await refreshMyEmails();

  const cache = new Map();
  const moves = new Map();
  const plan = [];
  const log = [];
  const ops = [];
  let hits = 0;

  let worked = 0;
  for (const msg of messages) {
    const key0 = mailKey(msg);
    if (opts.onlyNew && ledger?.done.has(key0)) continue;
    const isNew = !ledger?.counted.has(key0);
    if (ledger) { ledger.done.add(key0); ledger.counted.add(key0); }
    // first run after the update: mail from before the last sync has been processed long ago
    if (opts.since && msg.date && new Date(msg.date).getTime() < opts.since) continue;
    cache.clear(); // one message at a time – keeping every body until the end of the run took gigabytes
    if (++worked % 10 === 0) await new Promise(r => setTimeout(r, 30)); // leave Thunderbird time to breathe
    const src = opts.source || (isKind(msg.folder, "sent") ? "sent" : "inbox");
    const hmid = cleanId(msg.headerMessageId);
    if (cfg.ignoreAuto && src === "inbox" && !opts.only && await isAutomatic(msg, cache, cfg)) {
      if (dry) plan.push({ t: Date.now(), action: "ignore (auto)", target: "", subject: msg.subject || "", from: msg.author || "", source: src });
      continue;
    }
    // reading the references needs the whole message: only when something asks for them
    let refsRead = null;
    const getRefs = async () => (refsRead ||= await threadRefs(msg, cache));
    const refs = cfg.remind && src === "inbox" && !dry && pending.length ? await getRefs() : [];

    // A reply arrived -> clear pending reminders it answers.
    if (src === "inbox" && !dry && refs.length && pending.length) {
      const answered = pending.filter(p => refs.includes(p.hmid));
      if (answered.length) {
        pending = pending.filter(p => !refs.includes(p.hmid));
        pendingChanged = true;
        for (const p of answered.filter(p => p.notified)) {
          for (const m of await findByHmid(p.hmid)) {
            await messenger.messages.update(m.id, { tags: (m.tags || []).filter(t => t !== NOREPLY_TAG) })
              .catch(() => {});
          }
        }
      }
    }

    let matched = await matchedRules(msg, rules, multi, cache);
    let via = "rule";
    if (!matched.length && cfg.followThreads && !opts.only) {
      const r = await getRefs();
      if (r.length) matched = threadMatch(r, threads, rules);
      via = "thread";
    }
    let inviteTarget = null;
    if (cfg.meetingsEnabled && src === "inbox") {
      try {
        const m = await parseMeeting(msg, cache);
        if (m) {
          const projectName = matched.map(label)[0] || "";
          if (!dry) {
            const res = await storeMeeting(m, matched.map(label).join(", "));
            if (res) log.push({ t: Date.now(), action: res, target: m.summary, subject: msg.subject || "", from: msg.author || "", source: "meeting" });
          }
          if (cfg.inviteFolder && (m.isTeams || cfg.inviteAll) && useFolders && !opts.analyze) {
            inviteTarget = await inviteFolderFor(msg, projectName, cfg, !dry);
          }
        }
      } catch (e) {
        console.warn("Project Manager: meeting parse failed", e);
      }
    }
    if (!matched.length) {
      if (inviteTarget && inviteTarget.id !== msg.folder?.id) {
        hits++;
        addTo(moves, inviteTarget.id, { msg, info: { t: Date.now(), subject: msg.subject || "", from: msg.author || "", source: "meeting" }, name: inviteTarget.label });
      }
      continue;
    }
    hits++;

    const info = { t: Date.now(), subject: msg.subject || "", from: msg.author || "", source: src + (via === "thread" ? " (thread)" : "") };

    if (!dry && hmid) {
      threads[hmid] = [...new Set([...(threads[hmid] || []), ...matched.map(ruleKey)])];
      threadsChanged = true;
    }
    if (!dry && !opts.resort) {
      if (isNew) recordContacts(contacts, matched, msg);
      insightsChanged = true;
      if (cfg.detectDeadlines && src === "inbox") {
        const found = findDeadlines(await rawBodyText(msg, cache), msg.date ? new Date(msg.date) : new Date());
        for (const d of found) {
          const key = `${hmid}|${d.date}`;
          if (deadlines.some(x => x.key === key) || deadlinesDone.has(key)) continue;
          const who = deadlineOwner(msg, d.snippet, cfg);
          deadlines.push({ key, hmid, date: d.date, snippet: d.snippet, subject: msg.subject || "", from: msg.author || "",
            project: matched.map(label).join(", "), notified: [], owner: who.owner, ownerWhy: who.why });
          log.push({ ...info, action: "deadline", target: `${d.date} – ${d.snippet}` });
        }
      }
    }

    // Documents register (attachments with revisions)
    if (!dry && typeof recordDocs === "function") {
      try {
        await recordDocs(msg, matched.map(label), src);
      } catch (e) {
        console.warn("Project Manager: docs", e);
      }
    }

    // Tags
    if (useTags && !opts.analyze) {
      const current = msg.tags || [];
      const add = matched.map(ruleKey).filter(k => !current.includes(k));
      if (add.length) {
        if (dry) plan.push({ ...info, action: "tag", target: matched.map(label).join(", ") });
        else {
          try {
            await messenger.messages.update(msg.id, { tags: [...current, ...add] });
            log.push({ ...info, action: "tag", target: matched.map(label).join(", ") });
            ops.push({ type: "tag", hmid: msg.headerMessageId, keys: add });
          } catch (e) {
            console.error("Project Manager: tagging failed", e);
          }
        }
      }
    }

    // Attachments (received mail only, before the message is moved)
    if (cfg.attEnabled && src === "inbox" && !opts.resort && !opts.analyze) {
      for (const r of matched) {
        for (const item of await attachmentsToSave(msg, r, cfg, saved)) {
          if (dry) {
            plan.push({ ...info, action: "save file", target: item.path });
            continue;
          }
          try {
            await download(msg, item, cfg.attSaveAs);
            saved.add(item.key);
            log.push({ ...info, action: "save file", target: item.path });
          } catch (e) {
            console.error("Project Manager: attachment save failed", item.path, e);
          }
        }
      }
    }

    // Notifications
    if (opts.notify && !dry) {
      for (const r of matched.filter(r => r.notify)) {
        if (cfg.notifyMode === "digest" && typeof digestAdd === "function") {
          await digestAdd(label(r), msg);
          continue;
        }
        notify({
          type: "basic", iconUrl: "cat.svg",
          title: tr(cfg.catLang, "n.newMail", { p: label(r) }),
          message: `${msg.author || ""}\n${msg.subject || ""}`,
        }).catch(() => {});
      }
    }

    // No-reply reminder for freshly sent mail
    if (opts.fresh && cfg.remind && !dry && hmid && !pending.some(p => p.hmid === hmid)) {
      pending.push({
        hmid, headerMessageId: msg.headerMessageId, subject: msg.subject || "",
        to: (msg.recipients || []).join(", "), project: matched.map(label).join(", "), keys: matched.map(ruleKey),
        sentAt: Date.now(), notified: false,
      });
      pendingChanged = true;
    }

    // Folders – meeting invitations go to Teams_invites/<project> instead
    if (inviteTarget) {
      if (inviteTarget.id !== msg.folder?.id) addTo(moves, inviteTarget.id, { msg, info, name: inviteTarget.label });
    } else if (useFolders && !opts.analyze) {
      // Only received mail is moved – into the FIRST matching project folder. No copies are made any more: sent mail
      // stays in Sent and a mail of several projects is not duplicated into every folder (that filled the mailbox);
      // the other projects get their tag. A mail already in one of its project folders stays there.
      const inOwn = matched.some(r => r.folderId && r.folderId === msg.folder?.id);
      const moveTarget = src === "sent" || inOwn ? null : matched.find(r => r.folderId && r.folderId !== msg.folder?.id);
      if (moveTarget) addTo(moves, moveTarget.folderId, { msg, info, name: label(moveTarget) });
    }
  }

  for (const [op, map] of [["move", moves]]) {
    for (const [folderId, items] of map) {
      if (dry) {
        items.forEach(i => plan.push({ ...i.info, action: op, target: i.name }));
        continue;
      }
      try {
        await messenger.messages[op](items.map(i => i.msg.id), folderId);
        for (const i of items) {
          log.push({ ...i.info, action: op, target: i.name });
          ops.push(op === "move"
            ? { type: "move", hmid: i.msg.headerMessageId, from: i.msg.folder?.id, to: folderId }
            : { type: "copy", hmid: i.msg.headerMessageId, to: folderId });
        }
      } catch (e) {
        console.error(`Project Manager: ${op} to ${folderId} failed`, e);
        items.forEach(i => ledger?.done.delete(mailKey(i.msg))); // try again next time
      }
    }
  }

  if (!dry) {
    const update = {};
    if (threadsChanged) {
      const keys = Object.keys(threads);
      if (keys.length > THREADS_MAX) keys.slice(0, keys.length - THREADS_MAX).forEach(k => delete threads[k]);
      update.threads = threads;
    }
    if (pendingChanged) update.pending = pending;
    if (saved.size !== st.savedAtt.length) update.savedAtt = [...saved].slice(-SAVED_MAX);
    if (insightsChanged) {
      const today = new Date().toISOString().slice(0, 10);
      deadlines = deadlines.filter(d => d.date >= today).slice(-200);
      Object.assign(update, { contacts, deadlines });
    }
    if (Object.keys(update).length) await setState(update);
    await saveLedger(ledger);
    await addLog(log);
    await pushBatch(opts.batchLabel || "Sort", ops);
  }
  return { hits, plan };
}

const runProcess = (messages, cfg, opts) => serial(() => processMessages(messages, cfg, opts));

// ---------------------------------------------------------------------
// Folder scanning
// ---------------------------------------------------------------------

async function collectPages(page) {
  const all = [...(page?.messages || [])];
  while (page?.id) {
    page = await messenger.messages.continueList(page.id);
    all.push(...page.messages);
  }
  return all;
}

// ---------------------------------------------------------------------
// Duplicate mails: the same mail (Message-ID) several times – e.g. the project copies older versions made.
// Scope: a folder with its subfolders, or the whole account (folder = account root). One copy stays: the one in
// Sent / Inbox if there is one, else the first one found; the others go to the Trash (can be restored).
const DEDUPE_SKIP = ["trash", "junk", "drafts", "templates", "outbox"];
function walkFolders(folders, out = []) {
  for (const f of folders || []) {
    if (!DEDUPE_SKIP.some(k => isKind(f, k))) out.push(f);
    walkFolders(f.subFolders, out);
  }
  return out;
}
async function dedupeFolders(folderId) {
  for (const acc of await messenger.accounts.list(true)) {
    if (acc.rootFolder?.id === folderId || acc.id === folderId) return walkFolders(acc.rootFolder?.subFolders || acc.folders);
    const find = list => { for (const f of list || []) { if (f.id === folderId) return f; const x = find(f.subFolders); if (x) return x; } return null; };
    const f = find(acc.rootFolder?.subFolders || acc.folders);
    if (f) return walkFolders([f]);
  }
  return [];
}
const dedupeRank = m => (isKind(m.folder, "sent") ? 0 : isKind(m.folder, "inbox") ? 1 : 2);
async function dedupeScan(folderId) {
  const folders = await dedupeFolders(folderId);
  const groups = new Map();
  let scanned = 0;
  for (const f of folders) {
    let list = [];
    try { list = await listFolder(f); } catch (e) { continue; }
    scanned += list.length;
    for (const m of list) {
      const k = cleanId(m.headerMessageId);
      if (!k) continue;
      (groups.get(k) || groups.set(k, []).get(k)).push(m);
    }
  }
  const remove = [], perFolder = {};
  for (const l of groups.values()) {
    if (l.length < 2) continue;
    l.sort((a, b) => dedupeRank(a) - dedupeRank(b));
    for (const m of l.slice(1)) {
      remove.push(m.id);
      const p = m.folder?.path || m.folder?.name || "?";
      perFolder[p] = (perFolder[p] || 0) + 1;
    }
  }
  return { folders: folders.length, scanned, remove, perFolder };
}
async function openDedupe(folderId) {
  await messenger.windows.create({ url: messenger.runtime.getURL(`dedupe.html?f=${encodeURIComponent(folderId)}`), type: "popup", width: 520, height: 560 });
}
messenger.runtime.onMessage.addListener(msg => {
  if (msg?.cmd === "dedupeScan") return dedupeScan(msg.folderId);
  if (msg?.cmd === "dedupeDelete") return (async () => {
    let n = 0;
    for (let i = 0; i < msg.ids.length; i += 200) {
      const part = msg.ids.slice(i, i + 200);
      await messenger.messages.delete(part, false); // false = to the Trash, not permanently
      n += part.length;
    }
    return { deleted: n };
  })();
  if (msg?.cmd === "dedupeAccounts") return messenger.accounts.list(false).then(l => l.map(a => ({ id: a.rootFolder?.id || a.id, name: a.name })));
  return undefined;
});

function findFolders(folders, kind, out = []) {
  for (const f of folders || []) {
    if (isKind(f, kind)) out.push(f);
    findFolders(f.subFolders, kind, out);
  }
  return out;
}

const listFolder = async f => collectPages(await messenger.messages.list(f.id ?? f));

// only the mail of a folder from a date on – Thunderbird filters, the rest is never turned into objects here.
// Falls back to the whole folder when the query is not available.
async function recentOf(folder, since) {
  const id = folder.id ?? folder;
  try {
    const page = await messenger.messages.query({ folderId: id, fromDate: new Date(since) });
    return (await collectPages(page)).filter(m => m.folder?.id === id);
  } catch (e) {
    return listFolder(folder);
  }
}

// resort = also re-check mails that are already in project folders (and Teams_invites/*),
// e.g. after rules were changed. Mails that no longer match anything stay where they are.
// extra: { onlyNew: skip what was processed already, since: first run – older mail only gets noted as processed,
//          recent: look only at mail from this date on }
async function sortAll(dryRun = false, resort = false, extra = {}) {
  const cfg = await getConfig();
  if (!cfg.rules.length) return { hits: 0, plan: [] };
  const accounts = await messenger.accounts.list(true);
  const total = { hits: 0, plan: [] };
  const run = async (folder, source, extra = {}) => {
    const list = extra.recent ? await recentOf(folder, extra.recent) : await listFolder(folder);
    const r = await runProcess(list, cfg, { source, dryRun, batchLabel: resort ? "Re-sort" : "Manual sort", ...extra });
    total.hits += r.hits;
    total.plan.push(...r.plan);
  };
  for (const acc of accounts) {
    for (const f of findFolders(acc.folders, "inbox")) await run(f, "inbox", extra);
    if (cfg.sent) for (const f of findFolders(acc.folders, "sent")) await run(f, "sent", extra);
  }
  if (resort) {
    const ids = new Set(cfg.rules.map(r => r.folderId).filter(Boolean));
    const inviteRoot = sanitize(cfg.inviteFolderName || "Teams_invites");
    const walk = fs => (fs || []).forEach(f => {
      if (f.name === inviteRoot) (f.subFolders || []).forEach(s => ids.add(s.id));
      walk(f.subFolders);
    });
    accounts.forEach(a => walk(a.folders));
    for (const id of ids) await run(id, null, { resort: true });
  }
  return total;
}

async function sortFolder(folderId, dryRun = false) {
  const cfg = await getConfig();
  if (!cfg.rules.length) return { hits: 0, plan: [] };
  return runProcess(await listFolder(folderId), cfg, { source: null, dryRun, resort: true, batchLabel: "Folder sort" });
}

// ---------------------------------------------------------------------
// Archive by year
// ---------------------------------------------------------------------

async function ensureSub(parentId, name) {
  const subs = await messenger.folders.getSubFolders(parentId, false);
  const found = subs.find(f => f.name === name);
  if (found) return found.id;
  return (await messenger.folders.create(parentId, name)).id;
}

async function archiveNow() {
  return serial(async () => {
    const cfg = await getConfig();
    const months = Number(cfg.archiveMonths) || 12;
    const cutoff = Date.now() - months * 30.44 * 86400000;
    const done = new Set();
    const ops = [];
    const log = [];
    for (const r of cfg.rules) {
      if (!r.folderId || done.has(r.folderId)) continue;
      done.add(r.folderId);
      const old = (await listFolder(r.folderId)).filter(m => m.date && new Date(m.date).getTime() < cutoff);
      if (!old.length) continue;
      const byYear = new Map();
      old.forEach(m => addTo(byYear, String(new Date(m.date).getFullYear()), m));
      const archiveId = await ensureSub(r.folderId, "Archive");
      for (const [year, msgs] of byYear) {
        const yearId = await ensureSub(archiveId, year);
        await messenger.messages.move(msgs.map(m => m.id), yearId);
        for (const m of msgs) {
          ops.push({ type: "move", hmid: m.headerMessageId, from: r.folderId, to: yearId });
          log.push({ t: Date.now(), action: "archive", target: `${label(r)}/Archive/${year}`,
            subject: m.subject || "", from: m.author || "", source: "archive" });
        }
      }
    }
    await addLog(log);
    await pushBatch("Archive", ops);
    await setState({ lastArchive: Date.now() });
    return log.length;
  });
}

// ---------------------------------------------------------------------
// No-reply reminders
// ---------------------------------------------------------------------

async function checkReminders() {
  const cfg = await getConfig();
  if (!cfg.remind) return;
  const { pending = [] } = await getState({ pending: [] });
  let changed = false;
  for (const p of pending) {
    const limit = (Number(p.remindDays) || Number(cfg.remindDays) || 5) * 86400000;
    if (p.notified || Date.now() - p.sentAt < limit) continue;
    p.notified = true;
    changed = true;
    await ensureTags([]);
    for (const m of await findByHmid(p.headerMessageId || p.hmid)) {
      await messenger.messages.update(m.id, { tags: [...new Set([...(m.tags || []), NOREPLY_TAG])] }).catch(() => {});
    }
    notify({
      type: "basic", iconUrl: "cat.svg",
      title: tr(cfg.catLang, "n.noReply", { p: p.project }),
      message: `${p.subject}\nTo: ${p.to}`,
    }).catch(() => {});
  }
  if (changed) await setState({ pending });
}

async function dismissPending(hmid) {
  const { pending = [] } = await getState({ pending: [] });
  const p = pending.find(x => x.hmid === hmid);
  if (p) {
    for (const m of await findByHmid(p.headerMessageId || p.hmid)) {
      await messenger.messages.update(m.id, { tags: (m.tags || []).filter(t => t !== NOREPLY_TAG) }).catch(() => {});
    }
  }
  await setState({ pending: pending.filter(x => x.hmid !== hmid) });
}

// ---------------------------------------------------------------------
// Context menu
// ---------------------------------------------------------------------

const CTX = ["message_list"];

async function buildMenus() {
  await messenger.menus.removeAll();
  const { rules, catLang } = await getConfig();
  const t = (k, v) => tr(catLang, k, v);
  messenger.menus.create({ id: "ps-root", title: "Project Manager", contexts: CTX });
  messenger.menus.create({ id: "ps-folder-sort", title: t("menu.sortFolder"), contexts: ["folder_pane"] });
  messenger.menus.create({ id: "ps-folder-dedupe", title: t("menu.dedupeFolder"), contexts: ["folder_pane"] });
  messenger.menus.create({ id: "ps-sort", parentId: "ps-root", title: t("menu.sortSel"), contexts: CTX });
  if (rules.length) {
    messenger.menus.create({ id: "ps-sep1", parentId: "ps-root", type: "separator", contexts: CTX });
    rules.forEach((r, i) => messenger.menus.create({
      id: `ps-add-${i}`, parentId: "ps-root", title: t("menu.addSender", { p: label(r) }), contexts: CTX,
    }));
  }
  messenger.menus.create({ id: "ps-sep2", parentId: "ps-root", type: "separator", contexts: CTX });
  messenger.menus.create({ id: "ps-deadline", parentId: "ps-root", title: t("menu.deadline"), contexts: CTX });
  messenger.menus.create({ id: "ps-snooze", parentId: "ps-root", title: t("menu.snooze"), contexts: CTX });
  for (const k of ["3h", "tomorrow", "monday", "week"]) {
    messenger.menus.create({ id: `ps-snz-${k}`, parentId: "ps-snooze", title: t("menu.snz." + k), contexts: CTX });
  }
  messenger.menus.create({ id: "ps-export-pdf", parentId: "ps-root", title: t("menu.pdf"), contexts: CTX });
  messenger.menus.create({ id: "ps-export-png", parentId: "ps-root", title: t("menu.png"), contexts: CTX });
  messenger.menus.create({ id: "ps-sep3", parentId: "ps-root", type: "separator", contexts: CTX });
  messenger.menus.create({ id: "ps-open", parentId: "ps-root", title: t("menu.settings"), contexts: CTX });
}

messenger.menus.onClicked.addListener(async info => {
  const id = String(info.menuItemId);
  if (id === "ps-open") return messenger.runtime.openOptionsPage();
  if (id === "ps-folder-dedupe") {
    const folder = info.selectedFolders?.[0] || info.selectedFolder;
    if (folder) return openDedupe(folder.id ?? folder);
    return;
  }
  if (id === "ps-folder-sort") {
    const folder = info.selectedFolders?.[0] || info.selectedFolder;
    if (folder) return sortFolder(folder.id ?? folder);
    return;
  }
  const selected = info.selectedMessages ? await collectPages(info.selectedMessages) : [];
  if (!selected.length) return;
  const cfg = await getConfig();

  if (id === "ps-sort") return runProcess(selected, cfg, { batchLabel: "Selected messages" });
  if (id === "ps-deadline") return openDeadlineWindow(selected[0].id);
  if (id.startsWith("ps-snz-")) return snoozeMessages(selected, id.slice(7));
  if (id === "ps-export-pdf" || id === "ps-export-png") return openExport(selected.map(m => m.id), id.slice(-3));

  if (id.startsWith("ps-add-")) {
    const rule = cfg.rules[Number(id.slice(7))];
    if (!rule) return;
    const senders = new Set(splitList(rule.senders));
    selected.forEach(m => { const a = emailOf(m.author); if (a) senders.add(a); });
    rule.senders = [...senders].join(", ");
    await setState({ rules: cfg.rules });
    return runProcess(selected, cfg, { only: [rule], batchLabel: `Add sender → ${label(rule)}` });
  }
});

messenger.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && (changes.rules || changes.catLang)) buildMenus();
});

// ---------------------------------------------------------------------
// Triggers
// ---------------------------------------------------------------------

messenger.messages.onNewMailReceived.addListener(async (folder, messageList) => {
  const cfg = await getConfig();
  if (!cfg.auto) return;
  await runProcess(await collectPages(messageList), cfg, { source: "inbox", notify: true, batchLabel: "New mail" });
});

messenger.compose.onAfterSend.addListener(async (tab, sendInfo) => {
  const cfg = await getConfig();
  if (!cfg.auto || !cfg.sent || sendInfo?.error) return;
  const msgs = sendInfo?.messages || [];
  if (msgs.length) await runProcess(msgs, cfg, { source: "sent", fresh: true, batchLabel: "Sent mail" });
});

messenger.runtime.onMessage.addListener((msg, sender) => {
  switch (msg?.cmd) {
    case "meetingForDisplayed": return sender?.tab ? meetingForDisplayed(sender.tab.id) : Promise.resolve(null);
    case "attachmentsForDisplayed": return sender?.tab ? attachmentsForDisplayed(sender.tab.id) : Promise.resolve(null);
    case "attachmentAction": return attachmentAction(msg.msgId, msg.partName, msg.mode);
    case "joinMeeting": return joinMeeting(msg.url);
    case "setRecurrence": return setRecurrence(msg.uid, msg.recur, msg.meeting);
    case "openFolder": return openFolder(msg.folderId);
    case "exportData": return exportData(msg.id);
    case "openExport": return openExport(msg.ids, msg.fmt);
    case "saveExport": return saveExport(msg.url, msg.filename, msg.saveAs, msg.title);
    case "openDownload": return messenger.downloads.open(msg.id).catch(() => messenger.downloads.show(msg.id));
    case "showDownload": return messenger.downloads.show(msg.id);
    case "sortNow": return sortAll(false).then(r => r.hits);
    case "preview": return sortAll(true, !!msg.resort);
    case "resortNow": return sortAll(false, true).then(r => r.hits);
    case "undo": return undoLast();
    case "archiveNow": return archiveNow();
    case "dismiss": return dismissPending(msg.hmid);
    case "checkReminders": return checkReminders();
    case "exportProject": return exportProject(msg.index);
    case "dismissDeadline": return dismissDeadline(msg.key);
    case "setDeadlineOwner": return setDeadlineOwner(msg.key, msg.owner);
    case "openMailByHmid": return messenger.messageDisplay.open({ headerMessageId: msg.hmid, location: "tab" }).catch(() => {});
    case "addDeadline": return addDeadline(msg.deadline);
    case "deadlineFormData": return deadlineFormData(msg.msgId, msg.key);
    case "openDeadline": return openDeadlineWindow(msg.msgId, msg.key);
    case "search": return searchMail(msg.query);
    case "openMessage": return messenger.messageDisplay.open({ messageId: msg.id, location: "tab" }).catch(() => {});
    case "setDnd": return setState({ dndUntil: msg.until || 0 });
    case "composeInfo": return composeInfo(msg.tabId);
    case "setComposeProject": return setComposeProject(msg.tabId, msg.name);
    case "searchAdvanced": return searchAdvanced(msg.params || {});
    case "searchPreview": return searchPreview(msg.id);
    case "searchMeta": return searchMeta();
    case "openSearch": return openSearch(msg.query || "");
    case "openInFolder": return openInFolder(msg.id);
    case "analyze": return analyzeMail(Number(msg.days) || 0);
    case "syncNow": return syncNow();
    case "status": return pmStatus();
  }
});

// Periodic jobs: reminders every 30 min, auto-archive once a day.
async function periodic() {
  try {
    await checkReminders();
    await checkDeadlines();
    const cfg = await getConfig();
    if (cfg.archiveAuto && Date.now() - (cfg.lastArchive || 0) > 86400000) await archiveNow();
  } catch (e) {
    console.error("Project Manager: periodic job failed", e);
  }
}

// ---------------------------------------------------------------------
// Automatic mail detection (out-of-office, notifications, newsletters…)
// ---------------------------------------------------------------------

const AUTO_SENDER = /^(no[-_.]?reply|do[-_.]?not[-_.]?reply|mailer-daemon|postmaster|notifications?|notify|alerts?|bounces?)@/i;
const AUTO_SUBJECT = new RegExp([
  "^(automatic reply|auto(?:matic)?[- ]?reply|autoreply|out of (?:the )?office|ooo\\b|abwesenheit|automatische antwort)",
  "^(automatická odpoveď|automatická odpověď|neprítomnosť|nepřítomnost|mimo kancelárie|mimo kancelář)",
  "^(respuesta automática|fuera de la oficina|réponse automatique|absence)",
  "(delivery status notification|undeliverable|delivery has failed|mail delivery failed|returned mail|nedoručiteľn)",
  "^(read:|přečteno:|prečítané:|accepted:|declined:|tentative:|prijaté:|odmietnuté:)",
].join("|"), "i");

const hdr = (h, k) => ((h && h[k]) || []).join(" ").toLowerCase();

async function isAutomatic(msg, cache, cfg) {
  const from = emailOf(msg.author);
  const extra = splitList(cfg.ignoreSenders);
  if (extra.some(s => from === s || (s.startsWith("@") && from.endsWith(s)))) return true;
  if (AUTO_SENDER.test(from)) return true;
  if (AUTO_SUBJECT.test((msg.subject || "").trim())) return true;
  const full = await fullOf(msg, cache);
  const h = full?.headers || {};
  const auto = hdr(h, "auto-submitted");
  if (auto && auto !== "no") return true;
  if (/\b(junk|auto_reply)\b/.test(hdr(h, "precedence"))) return true;
  if (hdr(h, "x-autoreply") || hdr(h, "x-autorespond") || hdr(h, "x-auto-response-suppress").includes("all")) return true;
  // Mailing lists / newsletters only when enabled – project distribution lists use the same headers.
  if (cfg.ignoreLists && (/\b(bulk|list)\b/.test(hdr(h, "precedence")) || hdr(h, "list-unsubscribe") || hdr(h, "list-id"))) return true;
  if (/^multipart\/report/.test(full?.contentType || "")) return true;
  return false;
}

// ---------------------------------------------------------------------
// Contacts of the projects (used by the check before sending)
// ---------------------------------------------------------------------

let myEmails = new Set();
let myIdNames = [];
let myEmailsAt = 0;
async function refreshMyEmails() {
  if (Date.now() - myEmailsAt < 3600000) return;
  myEmailsAt = Date.now();
  try {
    const accounts = await messenger.accounts.list(false);
    myEmails = new Set(accounts.flatMap(a => (a.identities || []).map(i => (i.email || "").toLowerCase())));
    myIdNames = accounts.flatMap(a => (a.identities || []).map(i => i.name || "")).filter(Boolean);
  } catch (e) {
    /* ignore */
  }
}

function parsePerson(s) {
  const email = emailOf(s);
  const name = (s || "").replace(/<[^>]*>/, "").replace(/"/g, "").trim();
  return { email, name: name && name !== email ? name : "" };
}

function weekKey(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  const w = Math.ceil(((t - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
  return `${y}-W${String(w).padStart(2, "0")}`;
}

function recordContacts(contacts, matched, msg) {
  const d = msg.date ? new Date(msg.date) : new Date();
  const people = [msg.author, ...(msg.recipients || []), ...(msg.ccList || [])].map(parsePerson)
    .filter(p => p.email && p.email.includes("@") && !myEmails.has(p.email));
  for (const r of matched) {
    const key = ruleKey(r);
    const c = (contacts[key] ||= {});
    for (const p of people) {
      const e = (c[p.email] ||= { name: "", n: 0, last: 0, first: d.getTime() });
      if (p.name) e.name = p.name;
      e.n++;
      e.last = Math.max(e.last, d.getTime());
      e.first = Math.min(e.first || d.getTime(), d.getTime());
    }
    const emails = Object.keys(c);
    if (emails.length > 300) {
      emails.sort((a, b) => c[a].last - c[b].last).slice(0, emails.length - 300).forEach(e => delete c[e]);
    }
  }
}

// ---------------------------------------------------------------------
// Deadline detection
// ---------------------------------------------------------------------

const MONTHS = {
  january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3, april: 4, apr: 4, may: 5, june: 6, jun: 6,
  july: 7, jul: 7, august: 8, aug: 8, september: 9, sept: 9, sep: 9, october: 10, oct: 10,
  november: 11, nov: 11, december: 12, dec: 12,
  "januára": 1, "februára": 2, "marca": 3, "apríla": 4, "mája": 5, "júna": 6, "júla": 7,
  "augusta": 8, "septembra": 9, "októbra": 10, "novembra": 11, "decembra": 12,
};
const MON = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join("|");
// Phrases that introduce a deadline (longest first). English + Slovak.
const TRIG = "(?:" + [
  "the deadline for this is", "the deadline is", "deadline is", "deadline would be", "deadline will be", "deadline:", "deadline of",
  "deadline", "the due date is", "due date is", "due date:", "due date", "is due on", "is due by", "is due", "due on", "due by", "due",
  "no later than", "not later than", "on or before", "at the latest by", "at the latest on", "latest by", "until", "till", "before", "by",
  "termín je", "termín na", "termín:", "termínom", "termín", "najneskôr do", "najneskôr v", "najneskôr", "uzávierka je", "uzávierka",
].map(x => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")
  // Slovak "do" (= by/until), but not the English "Do you…/do not…"
  + "|do(?!\\s+(?:you|we|i|they|not|so|it|this|that|the|a|an|me|us|he|she)(?![\\p{L}]))" + ")";
const PRE = `(?<![\\p{L}])${TRIG}(?![\\p{L}])[^.\\n]{0,30}?`;
const DATE_PATTERNS = [
  [new RegExp(`${PRE}(?<!\\d)(\\d{1,2})(?:st|nd|rd|th)?\\.?\\s+(?:of\\s+)?(${MON})(?![\\p{L}])\\.?(?:,?\\s+(\\d{4}))?`, "giu"), m => [m[1], MONTHS[m[2].toLowerCase()], m[3]]],
  [new RegExp(`${PRE}(${MON})(?![\\p{L}])\\.?\\s+(\\d{1,2})(?!\\d)(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?`, "giu"), m => [m[2], MONTHS[m[1].toLowerCase()], m[3]]],
  [new RegExp(`${PRE}(?<!\\d)(\\d{1,2})\\.\\s?(\\d{1,2})\\.\\s?(\\d{4})`, "giu"), m => [m[1], m[2], m[3]]],
  [new RegExp(`${PRE}(?<!\\d)(\\d{1,2})\\.\\s?(\\d{1,2})\\.(?!\\s?\\d)`, "giu"), m => [m[1], m[2], undefined]],
  [new RegExp(`${PRE}(?<!\\d)(\\d{1,2})\\/(\\d{1,2})\\/(\\d{4})`, "giu"), m => [m[1], m[2], m[3]]],
  [new RegExp(`${PRE}(?<![\\d/])(\\d{1,2})\\/(\\d{1,2})(?![\\d/])`, "giu"), m => [m[1], m[2], undefined]],
  [new RegExp(`${PRE}(\\d{4})-(\\d{2})-(\\d{2})`, "giu"), m => [m[3], m[2], m[1]]],
];

// Relative expressions: "by Friday", "next Monday", "tomorrow", "end of the week", "within 5 working days", "do piatku"…
const WEEKDAYS = {
  monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6, sunday: 0,
  pondelok: 1, pondelka: 1, utorok: 2, utorka: 2, streda: 3, stredu: 3, stredy: 3, "štvrtok": 4, "štvrtka": 4,
  piatok: 5, piatku: 5, sobota: 6, sobotu: 6, soboty: 6, "nedeľa": 0, "nedeľu": 0, "nedele": 0,
};
const WD = Object.keys(WEEKDAYS).sort((a, b) => b.length - a.length).join("|");
const NUMS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, ten: 10, fourteen: 14, "jeden": 1, "dva": 2, "tri": 3, "päť": 5, "sedem": 7, "desať": 10 };
const NUM = `(\\d{1,2}|${Object.keys(NUMS).join("|")})`;
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const addWorkdays = (d, n) => {
  let x = new Date(d);
  while (n > 0) {
    x = addDays(x, 1);
    if (x.getDay() !== 0 && x.getDay() !== 6) n--;
  }
  return x;
};
const RELATIVE_PATTERNS = [
  [new RegExp(`${PRE}(next|this|coming|budúci|budúceho|tento|tohto)?\\s*(${WD})(?![\\p{L}])`, "giu"), (m, ref) => {
    const wd = WEEKDAYS[m[2].toLowerCase()];
    let diff = (wd - ref.getDay() + 7) % 7;
    if (/next|budúc/i.test(m[1] || "")) diff += diff === 0 ? 7 : (ref.getDay() === 0 || wd > ref.getDay() ? 7 : 0);
    return addDays(ref, diff);
  }],
  [new RegExp(`${PRE}(tomorrow|zajtra|zajtrajška)(?![\\p{L}])`, "giu"), (m, ref) => addDays(ref, 1)],
  [new RegExp(`${PRE}(today|tonight|dnes|eod|cob|end of (?:the )?(?:business )?day|konca dňa)(?![\\p{L}])`, "giu"), (m, ref) => addDays(ref, 0)],
  [new RegExp(`${PRE}(?:the\\s+)?(end of (?:the |this )?week|eow|konca týždňa|konca tohto týždňa)(?![\\p{L}])`, "giu"), (m, ref) => addDays(ref, (5 - ref.getDay() + 7) % 7)],
  [new RegExp(`${PRE}(?:the\\s+)?(end of next week|konca budúceho týždňa)(?![\\p{L}])`, "giu"), (m, ref) => addDays(ref, ((5 - ref.getDay() + 7) % 7) + 7)],
  [new RegExp(`${PRE}(?<!end of |end of the |konca )(next week|budúci týždeň|budúceho týždňa)(?![\\p{L}])`, "giu"), (m, ref) => addDays(ref, ((1 - ref.getDay() + 7) % 7) || 7)],
  [new RegExp(`${PRE}(?:the\\s+)?(end of (?:the |this )?month|eom|konca mesiaca)(?![\\p{L}])`, "giu"), (m, ref) => new Date(ref.getFullYear(), ref.getMonth() + 1, 0)],
  [new RegExp(`(?<![\\p{L}])(?:within|in|do|počas|v priebehu)\\s+(?:the\\s+next\\s+)?${NUM}\\s+(working |business |pracovných |pracovné )?(days?|dní|dni|weeks?|týždňov|týždne)(?![\\p{L}])`, "giu"), (m, ref) => {
    const n = Number(m[1]) || NUMS[m[1].toLowerCase()] || 0;
    if (!n) return null;
    if (/week|týžd/i.test(m[3])) return addDays(ref, n * 7);
    return m[2] ? addWorkdays(ref, n) : addDays(ref, n);
  }],
];

const isoDate = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// The whole sentence around a match, e.g. "Please send the G99 forms by Friday".
function sentenceAround(text, start, end) {
  let a = start;
  while (a > 0 && !/[.!?\n]/.test(text[a - 1]) && start - a < 120) a--;
  let b = end;
  while (b < text.length && !/[.!?\n]/.test(text[b]) && b - end < 80) b++;
  return text.slice(a, b).replace(/\s+/g, " ").trim().slice(0, 160);
}

function findDeadlines(text, refDate) {
  const out = new Map();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const max = today.getTime() + 366 * 86400000;
  const ref = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
  const add = (d, m) => {
    if (!d || isNaN(d) || d < today || d.getTime() > max) return;
    const iso = isoDate(d);
    if (!out.has(iso)) out.set(iso, sentenceAround(text, m.index, m.index + m[0].length));
  };
  for (const [re, pick] of DATE_PATTERNS) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) {
      const [dd, mm, yy] = pick(m).map(x => (x === undefined ? undefined : Number(x)));
      if (!mm || mm > 12 || !dd || dd > 31) continue;
      const y = yy || ref.getFullYear();
      let d = new Date(y, mm - 1, dd);
      if (d.getMonth() !== mm - 1 || d.getDate() !== dd) continue;
      if (!yy && d < ref) d = new Date(y + 1, mm - 1, dd);
      add(d, m);
    }
  }
  for (const [re, calc] of RELATIVE_PATTERNS) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) add(calc(m, ref), m);
  }
  return [...out].map(([date, snippet]) => ({ date, snippet }));
}

// ---------------------------------------------------------------------
// Whose deadline is it? "me" | "others" | "unknown"
// ---------------------------------------------------------------------

const fold = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const wordRe = w => new RegExp(`(?<![\\p{L}])${fold(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}])`, "u");
const YOU = /(?<![\p{L}])(you|your|yours|u|can you|could you|please|pls|vy|vas|vam|vami|ty|tebe|tvoj\w*|vas\w*|prosim|posli\w*|dodaj\w*|pripravi\w*|potvrd\w*|zasli\w*|send|provide|submit|confirm|review)(?![\p{L}])/u;
const WE = /(?<![\p{L}])(we|us|our|my|nas|nam|nasi|nasu|musime|posleme|dodame)(?![\p{L}])/u;

function myNameList(cfg) {
  const names = new Set();
  for (const n of [...myIdNames, ...splitList(cfg.myNames)]) {
    const parts = String(n).trim().split(/\s+/).filter(x => x.length > 1);
    if (parts.length) names.add(parts[0]);
    if (parts.length > 1) names.add(parts.join(" "));
  }
  return [...names];
}

function personFirstNames(list) {
  const out = [];
  for (const p of list || []) {
    const name = String(p).replace(/<[^>]*>/g, "").replace(/["']/g, "").trim();
    if (!name || name.includes("@")) continue;
    const parts = name.includes(",") ? name.split(",").reverse().join(" ").trim().split(/\s+/) : name.split(/\s+/);
    if (parts[0] && parts[0].length > 1) out.push(parts[0]);
  }
  return out;
}

function deadlineOwner(msg, snippet, cfg) {
  const me = e => myEmails.has(emailOf(e));
  if (me(msg.author || "")) return { owner: "others", why: "sent" };
  const text = fold(snippet);
  const mine = myNameList(cfg);
  if (mine.some(n => wordRe(n).test(text))) return { owner: "me", why: "name" };
  const others = personFirstNames([msg.author, ...(msg.recipients || []), ...(msg.ccList || [])])
    .filter(n => !mine.some(m => fold(m) === fold(n)));
  const hit = others.find(n => wordRe(n).test(text));
  if (hit) return { owner: "others", why: hit };
  const to = (msg.recipients || []).filter(Boolean);
  const inTo = to.some(me);
  const inCc = (msg.ccList || []).some(me) || (msg.bccList || []).some(me);
  if (!inTo && inCc) return { owner: "others", why: "cc" };
  if (inTo && (YOU.test(text) || WE.test(text))) return { owner: to.length <= 3 ? "me" : "unknown", why: "you" };
  if (inTo && to.length <= 2) return { owner: "me", why: "to" };
  return { owner: "unknown", why: inTo ? "group" : "" };
}

// Which deadlines the cat, the panel and notifications care about.
function deadlineVisible(d, cfg) {
  const o = d.owner || (d.manual ? "me" : "unknown");
  if (cfg.deadlineScope === "all") return true;
  if (cfg.deadlineScope === "mine") return o === "me";
  return o !== "others";
}

async function setDeadlineOwner(key, owner) {
  const { deadlines = [] } = await getState({ deadlines: [] });
  const d = deadlines.find(x => x.key === key);
  if (!d || !["me", "others", "unknown"].includes(owner)) return false;
  d.owner = owner;
  d.ownerManual = true;
  await setState({ deadlines });
  return true;
}

// One-time: classify deadlines stored before 5.10.
async function migrateDeadlineOwners() {
  const { deadlines = [], ownerMigrated = false } = await getState({ deadlines: [], ownerMigrated: false });
  if (ownerMigrated) return;
  const cfg = await getConfig();
  myEmailsAt = 0;
  await refreshMyEmails();
  for (const d of deadlines) {
    if (d.owner) continue;
    if (d.manual) {
      d.owner = "me";
      continue;
    }
    try {
      const [msg] = d.hmid ? await findByHmid(d.hmid) : [];
      if (msg) Object.assign(d, { owner: deadlineOwner(msg, d.snippet, cfg).owner, from: msg.author || "" });
    } catch (e) {
      /* message gone */
    }
  }
  await setState({ deadlines, ownerMigrated: true });
}
setTimeout(() => migrateDeadlineOwners().catch(e => console.warn("Project Manager: owner migration", e)), 20000);

async function checkDeadlines() {
  const cfg = await getConfig();
  const { deadlines: all = [] } = await getState({ deadlines: [] });
  const deadlines = all;
  if (!cfg.detectDeadlines && !deadlines.some(d => d.manual)) return;
  const today = isoDate(new Date());
  const tomorrow = isoDate(new Date(Date.now() + 86400000));
  let changed = false;
  for (const d of deadlines) {
    const when = d.date === today ? "today" : d.date === tomorrow ? "tomorrow" : null;
    if (!when || d.notified.includes(when) || (!cfg.detectDeadlines && !d.manual) || !deadlineVisible(d, cfg)) continue;
    d.notified.push(when);
    changed = true;
    notify({
      type: "basic", iconUrl: "cat.svg",
      title: tr(cfg.catLang, "n.deadline", { when: tr(cfg.catLang, "n." + when), p: d.project }),
      message: `${d.snippet}\n${d.subject}`,
    }).catch(() => {});
  }
  if (changed) await setState({ deadlines });
}

async function addDeadline(d) {
  const { deadlines = [] } = await getState({ deadlines: [] });
  const item = {
    key: d.key || `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, manual: true,
    date: d.date, time: d.time || "", snippet: (d.title || "").trim() || "—", subject: d.subject || "",
    note: d.note || "", project: d.project || "", hmid: d.hmid || "", notified: [],
    owner: ["me", "others", "unknown"].includes(d.owner) ? d.owner : "me", ownerManual: true,
  };
  const i = deadlines.findIndex(x => x.key === item.key);
  if (i >= 0) {
    const old = deadlines[i];
    deadlines[i] = { ...old, ...item, manual: !!old.manual || !old.hmid, ownerManual: old.ownerManual || item.owner !== (old.owner || "unknown"),
      notified: old.date === item.date ? old.notified : [] };
  }
  else deadlines.push(item);
  await setState({ deadlines });
  await addLog([{ t: Date.now(), action: "deadline", target: `${item.date} – ${item.snippet}`, subject: item.subject, from: "", source: "manual" }]);
  return item.key;
}

// Prefill for the deadline window (optionally from a mail).
async function deadlineFormData(msgId, key) {
  const cfg = await getConfig();
  const out = { lang: cfg.catLang, projects: [...new Set(cfg.rules.map(label))], suggestions: [] };
  if (key) {
    const { deadlines = [] } = await getState({ deadlines: [] });
    out.existing = deadlines.find(d => d.key === key) || null;
  }
  if (msgId) {
    try {
      const msg = await messenger.messages.get(msgId);
      const cache = new Map();
      out.subject = msg.subject || "";
      out.hmid = msg.headerMessageId || "";
      out.project = await projectForMessage(msg, cfg);
      out.suggestions = findDeadlines(await rawBodyText(msg, cache), msg.date ? new Date(msg.date) : new Date());
    } catch (e) {
      /* message gone */
    }
  }
  return out;
}

async function openDeadlineWindow(msgId, key) {
  const q = new URLSearchParams();
  if (msgId) q.set("msg", msgId);
  if (key) q.set("key", key);
  await messenger.windows.create({ url: messenger.runtime.getURL(`deadline.html?${q}`), type: "popup", width: 480, height: 620 });
}

async function dismissDeadline(key) {
  const { deadlines = [], deadlinesDone = [] } = await getState({ deadlines: [], deadlinesDone: [] });
  await setState({ deadlines: deadlines.filter(d => d.key !== key), deadlinesDone: [...deadlinesDone.filter(k => k !== key), key].slice(-3000) });
}

// ---------------------------------------------------------------------
// Keyboard shortcuts: Ctrl+Shift+1..9 = file selection into project 1..9
// ---------------------------------------------------------------------

async function forceFile(msgs, rule) {
  return serial(async () => {
    const cfg = await getConfig();
    const useTags = cfg.mode !== "folders";
    const useFolders = cfg.mode !== "tags";
    const st = await getState({ threads: {}, contacts: {} });
    const ops = [];
    const log = [];
    const key = ruleKey(rule);
    await refreshMyEmails();
    if (useTags) await ensureTags(cfg.rules);
    const ledger = await loadLedger(cfg);
    for (const m of msgs) {
      const info = { t: Date.now(), subject: m.subject || "", from: m.author || "", source: "shortcut" };
      const hmid = cleanId(m.headerMessageId);
      if (hmid) st.threads[hmid] = [...new Set([...(st.threads[hmid] || []), key])];
      if (!ledger.counted.has(mailKey(m))) recordContacts(st.contacts, [rule], m);
      ledger.counted.add(mailKey(m));
      if (useTags && !(m.tags || []).includes(key)) {
        await messenger.messages.update(m.id, { tags: [...(m.tags || []), key] }).catch(() => {});
        ops.push({ type: "tag", hmid: m.headerMessageId, keys: [key] });
        log.push({ ...info, action: "tag", target: label(rule) });
      }
    }
    if (useFolders && rule.folderId) {
      const toMove = msgs.filter(m => m.folder?.id !== rule.folderId);
      if (toMove.length) {
        await messenger.messages.move(toMove.map(m => m.id), rule.folderId);
        for (const m of toMove) {
          ops.push({ type: "move", hmid: m.headerMessageId, from: m.folder?.id, to: rule.folderId });
          log.push({ t: Date.now(), subject: m.subject || "", from: m.author || "", source: "shortcut",
            action: "move", target: label(rule) });
        }
      }
    }
    await setState({ threads: st.threads, contacts: st.contacts });
    await saveLedger(ledger);
    await addLog(log);
    await pushBatch(`Shortcut → ${label(rule)}`, ops);
    return msgs.length;
  });
}

messenger.commands.onCommand.addListener(async name => {
  const m = /^file-(\d)$/.exec(name);
  if (!m) return;
  const { rules } = await getConfig();
  const rule = rules[Number(m[1]) - 1];
  if (!rule) return;
  const list = await messenger.mailTabs.getSelectedMessages();
  const msgs = await collectPages(list);
  if (msgs.length) await forceFile(msgs, rule);
});

// ---------------------------------------------------------------------
// Subject tag: "[Project]" is added to outgoing mail of a project
// ---------------------------------------------------------------------

async function projectForCompose(details, cfg) {
  const rules = cfg.rules;
  const cache = new Map();
  if (details.relatedMessageId) {
    try {
      const msg = await messenger.messages.get(details.relatedMessageId);
      const byFolder = rules.find(r => r.folderId && r.folderId === msg.folder?.id);
      if (byFolder) return byFolder;
      const { threads = {} } = await getState({ threads: {} });
      const keys = threads[cleanId(msg.headerMessageId)];
      const byThread = keys && rules.find(r => keys.includes(ruleKey(r)));
      if (byThread) return byThread;
      const [byRule] = await matchedRules(msg, rules, false, cache);
      if (byRule) return byRule;
    } catch (e) {
      /* related message may be gone */
    }
  }
  const recips = [...(details.to || []), ...(details.cc || [])].map(x => (typeof x === "string" ? x : x?.email || ""));
  const emails = recips.map(emailOf);
  const bySender = rules.find(r => splitList(r.senders).some(s =>
    emails.some(e => e === s || (s.startsWith("@") && e.endsWith(s)))));
  if (bySender) return bySender;
  const pseudo = { id: -1, subject: details.subject || "", author: "", recipients: recips };
  const [bySubject] = await matchedRules(pseudo, rules.map(r => ({ ...r, field: r.field === "body" || r.field === "all" ? "any" : r.field })), false, cache);
  if (bySubject) return rules.find(r => label(r) === label(bySubject));
  try {
    const tabs = await messenger.mailTabs.query({ active: true });
    for (const t of tabs) {
      const fid = t.displayedFolder?.id;
      const byOpen = fid && rules.find(r => r.folderId === fid);
      if (byOpen) return byOpen;
    }
  } catch (e) {
    /* ignore */
  }
  return null;
}

const TAG_PREFIX = /^((?:(?:re|fw|fwd|aw|wg|odp|sv|tr)\s*:\s*)*)(.*)$/is;
const escRe = x => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Removes every known "[Project]" tag from a subject and optionally inserts a new one after Re:/Fw:.
function retagSubject(subject, rules, name) {
  let rest = subject || "";
  for (const n of new Set(rules.map(label))) rest = rest.replace(new RegExp(`\\s*\\[${escRe(n)}\\]\\s*`, "gi"), " ");
  rest = rest.replace(/\s{2,}/g, " ").trim();
  if (!name) return rest;
  const m = TAG_PREFIX.exec(rest);
  return `${m[1]}[${name}] ${m[2]}`.trim();
}
const hasTag = (subject, name) => (subject || "").toLowerCase().includes(`[${name}]`.toLowerCase());

// Compose tab id -> project chosen in the compose toolbar picker ("" = no tag)
const composeChoice = new Map();

async function composeInfo(tabId) {
  const cfg = await getConfig();
  const details = await messenger.compose.getComposeDetails(tabId);
  const names = [...new Set(cfg.rules.map(label))];
  let suggested = "";
  try {
    suggested = label(await projectForCompose(details, cfg) || {}) || "";
    if (suggested === "project") suggested = "";
  } catch (e) {
    /* ignore */
  }
  return {
    lang: cfg.catLang, subject: details.subject || "",
    projects: names.map((n, i) => ({ name: n, color: PANEL_COLORS[i % PANEL_COLORS.length] })),
    current: names.find(n => hasTag(details.subject, n)) || "",
    suggested, choice: composeChoice.has(tabId) ? composeChoice.get(tabId) : null,
  };
}

async function setComposeProject(tabId, name) {
  const cfg = await getConfig();
  const details = await messenger.compose.getComposeDetails(tabId);
  const subject = retagSubject(details.subject, cfg.rules, name);
  await messenger.compose.setComposeDetails(tabId, { subject });
  composeChoice.set(tabId, name || "");
  return subject;
}

// When a compose window opens (reply / forward / new from a project folder), add the tag right away.
messenger.tabs.onCreated.addListener(tab => {
  if (tab.type !== "messageCompose") return;
  setTimeout(async () => {
    try {
      const cfg = await getConfig();
      if (!cfg.subjectTag || !cfg.subjectTagOnOpen || !cfg.rules.length || composeChoice.has(tab.id)) return;
      const details = await messenger.compose.getComposeDetails(tab.id);
      if (cfg.rules.some(r => hasTag(details.subject, label(r)))) return;
      const rule = await projectForCompose(details, cfg);
      if (rule) await messenger.compose.setComposeDetails(tab.id, { subject: retagSubject(details.subject, cfg.rules, label(rule)) });
    } catch (e) {
      console.warn("Project Manager: compose tag", e);
    }
  }, 1200);
});
messenger.tabs.onRemoved.addListener(id => composeChoice.delete(id));

async function subjectForSend(tab, details, cfg) {
  if (!cfg.subjectTag || !cfg.rules.length) return null;
  if (composeChoice.has(tab.id)) {
    const choice = composeChoice.get(tab.id);
    if (!choice || hasTag(details.subject, choice)) return null;
    return retagSubject(details.subject, cfg.rules, choice);
  }
  if (cfg.rules.some(r => hasTag(details.subject, label(r)))) return null;
  const rule = await projectForCompose(details, cfg);
  return rule ? retagSubject(details.subject, cfg.rules, label(rule)) : null;
}

messenger.compose.onBeforeSend.addListener(async (tab, details) => {
  const cfg = await getConfig();
  let subject = null;
  try {
    subject = await subjectForSend(tab, details, cfg);
  } catch (e) {
    console.warn("Project Manager: subject tag", e);
  }
  // send guard: older revision attached / project tag does not fit the recipients
  if (typeof sendGuard === "function") {
    try {
      const g = await sendGuard(tab, { ...details, subject: subject ?? details.subject }, cfg);
      if (g?.cancel) return { cancel: true };
      if (g?.subject) subject = g.subject;
    } catch (e) {
      console.warn("Project Manager: send guard", e);
    }
  }
  return subject != null && subject !== details.subject ? { details: { subject } } : undefined;
});

// ---------------------------------------------------------------------
// Export project correspondence as ZIP (EML + attachments + CSV index)
// ---------------------------------------------------------------------

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(data) {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function makeZip(files) {
  const enc = new TextEncoder();
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = f.data;
    const d = f.date || new Date();
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
    const date = ((Math.max(d.getFullYear(), 1980) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint16(8, 0, true);
    local.setUint16(10, time, true);
    local.setUint16(12, date, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true);
    chunks.push(local.buffer, name, data);
    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true);
    cd.setUint16(4, 20, true);
    cd.setUint16(6, 20, true);
    cd.setUint16(8, 0x0800, true);
    cd.setUint16(10, 0, true);
    cd.setUint16(12, time, true);
    cd.setUint16(14, date, true);
    cd.setUint32(16, crc, true);
    cd.setUint32(20, data.length, true);
    cd.setUint32(24, data.length, true);
    cd.setUint16(28, name.length, true);
    cd.setUint32(42, offset, true);
    central.push(cd.buffer, name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((n, c) => n + (c.byteLength ?? c.length), 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, end.buffer], { type: "application/zip" });
}

async function rawBytes(id) {
  try {
    const f = await messenger.messages.getRaw(id, { data_format: "File" });
    if (f && typeof f.arrayBuffer === "function") return new Uint8Array(await f.arrayBuffer());
  } catch (e) {
    /* fall back to binary string */
  }
  const s = await messenger.messages.getRaw(id);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
  return out;
}

const csvCell = v => `"${String(v ?? "").replace(/"/g, '""')}"`;

async function projectMessages(rule) {
  if (rule.folderId) {
    const ids = [rule.folderId];
    try {
      const subs = await messenger.folders.getSubFolders(rule.folderId, true);
      const walk = fs => fs.forEach(f => { ids.push(f.id); walk(f.subFolders || []); });
      walk(subs);
    } catch (e) {
      /* no subfolders */
    }
    const all = [];
    for (const id of ids) all.push(...await listFolder(id));
    return all;
  }
  const page = await messenger.messages.query({ tags: { mode: "all", tags: { [ruleKey(rule)]: true } } });
  return collectPages(page);
}

async function exportProject(index) {
  const { rules } = await getConfig();
  const rule = rules[index];
  if (!rule) return 0;
  const msgs = (await projectMessages(rule)).sort((a, b) => new Date(a.date) - new Date(b.date));
  const enc = new TextEncoder();
  const files = [];
  const rows = [["Date", "From", "To", "Subject", "Folder", "File", "Attachments"].map(csvCell).join(";")];
  const used = new Set();
  for (const m of msgs) {
    const d = m.date ? new Date(m.date) : new Date();
    let base = `${isoDate(d)}_${sanitize(m.subject || "no subject").slice(0, 70)}`;
    let n = 1;
    while (used.has(base)) base = `${base.replace(/_\d+$/, "")}_${++n}`;
    used.add(base);
    try {
      files.push({ name: `eml/${base}.eml`, data: await rawBytes(m.id), date: d });
    } catch (e) {
      console.error("Project Manager: export getRaw failed", e);
      continue;
    }
    const attNames = [];
    try {
      for (const a of await messenger.messages.listAttachments(m.id)) {
        const file = await messenger.messages.getAttachmentFile(m.id, a.partName);
        const name = sanitize(a.name || "attachment");
        attNames.push(name);
        files.push({ name: `attachments/${base}/${name}`, data: new Uint8Array(await file.arrayBuffer()), date: d });
      }
    } catch (e) {
      /* message without attachments */
    }
    rows.push([d.toLocaleString(), m.author, (m.recipients || []).join(", "), m.subject,
      m.folder?.path || "", `eml/${base}.eml`, attNames.join(", ")].map(csvCell).join(";"));
  }
  files.push({ name: "index.csv", data: enc.encode("﻿" + rows.join("\r\n")), date: new Date() });
  const url = URL.createObjectURL(makeZip(files));
  try {
    await messenger.downloads.download({
      url, saveAs: true, conflictAction: "uniquify",
      filename: `Project Manager/Exports/${sanitize(label(rule))}_${isoDate(new Date())}.zip`,
    });
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 300000);
  }
  await addLog([{ t: Date.now(), action: "export", target: label(rule), subject: `${msgs.length} mail(s)`, from: "", source: "" }]);
  return msgs.length;
}

// ---------------------------------------------------------------------
// Meetings (Teams invitations and other iCalendar invites)
// ---------------------------------------------------------------------

const WIN_TZ = {
  "Central Europe Standard Time": "Europe/Budapest", "Central European Standard Time": "Europe/Warsaw",
  "W. Europe Standard Time": "Europe/Berlin", "Romance Standard Time": "Europe/Paris",
  "GMT Standard Time": "Europe/London", "Greenwich Standard Time": "Atlantic/Reykjavik",
  "UTC": "UTC", "Coordinated Universal Time": "UTC", "E. Europe Standard Time": "Europe/Chisinau",
  "FLE Standard Time": "Europe/Kiev", "GTB Standard Time": "Europe/Bucharest", "Russian Standard Time": "Europe/Moscow",
  "Turkey Standard Time": "Europe/Istanbul", "Israel Standard Time": "Asia/Jerusalem", "Arabian Standard Time": "Asia/Dubai",
  "Pakistan Standard Time": "Asia/Karachi", "India Standard Time": "Asia/Kolkata", "SE Asia Standard Time": "Asia/Bangkok",
  "China Standard Time": "Asia/Shanghai", "Singapore Standard Time": "Asia/Singapore", "Taipei Standard Time": "Asia/Taipei",
  "Tokyo Standard Time": "Asia/Tokyo", "Korea Standard Time": "Asia/Seoul",
  "AUS Eastern Standard Time": "Australia/Sydney", "E. Australia Standard Time": "Australia/Brisbane",
  "W. Australia Standard Time": "Australia/Perth", "Cen. Australia Standard Time": "Australia/Adelaide",
  "AUS Central Standard Time": "Australia/Darwin", "Tasmania Standard Time": "Australia/Hobart",
  "New Zealand Standard Time": "Pacific/Auckland", "Eastern Standard Time": "America/New_York",
  "Central Standard Time": "America/Chicago", "Mountain Standard Time": "America/Denver",
  "US Mountain Standard Time": "America/Phoenix", "Pacific Standard Time": "America/Los_Angeles",
  "Alaskan Standard Time": "America/Anchorage", "Hawaiian Standard Time": "Pacific/Honolulu",
  "Atlantic Standard Time": "America/Halifax", "Canada Central Standard Time": "America/Regina",
  "Central Standard Time (Mexico)": "America/Mexico_City", "SA Pacific Standard Time": "America/Bogota",
  "E. South America Standard Time": "America/Sao_Paulo", "Argentina Standard Time": "America/Argentina/Buenos_Aires",
  "South Africa Standard Time": "Africa/Johannesburg", "Egypt Standard Time": "Africa/Cairo",
  "Morocco Standard Time": "Africa/Casablanca",
};

const TEAMS_URL = /https:\/\/teams\.(?:microsoft|live)\.com\/(?:l\/meetup-join|meet)\/[^\s"'<>\])]+/i;

function unfoldIcs(text) {
  return text.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "");
}

function icsUnescape(v) {
  return (v || "").replace(/\\n/gi, "\n").replace(/\\([,;\\])/g, "$1");
}

function parseIcsLine(line) {
  const i = line.indexOf(":");
  if (i < 0) return null;
  const [name, ...params] = line.slice(0, i).split(";");
  const p = {};
  for (const x of params) {
    const j = x.indexOf("=");
    if (j > 0) p[x.slice(0, j).toUpperCase()] = x.slice(j + 1).replace(/^"|"$/g, "");
  }
  return { name: name.toUpperCase(), params: p, value: line.slice(i + 1) };
}

function parseIcs(text) {
  const lines = unfoldIcs(text).split("\n").map(parseIcsLine).filter(Boolean);
  const cal = { method: "", event: null, timezones: {} };
  let cur = null;
  let tz = null;
  let tzPart = null;
  for (const l of lines) {
    if (l.name === "METHOD" && !cur) cal.method = l.value.trim().toUpperCase();
    if (l.name === "BEGIN" && l.value === "VEVENT" && !cal.event) cur = { attendees: 0 };
    else if (l.name === "END" && l.value === "VEVENT" && cur) { cal.event = cur; cur = null; }
    else if (l.name === "BEGIN" && l.value === "VTIMEZONE") tz = { parts: [] };
    else if (l.name === "END" && l.value === "VTIMEZONE" && tz) { if (tz.id) cal.timezones[tz.id] = tz; tz = null; }
    else if (tz && l.name === "BEGIN" && (l.value === "STANDARD" || l.value === "DAYLIGHT")) tzPart = { type: l.value };
    else if (tz && l.name === "END" && tzPart) { tz.parts.push(tzPart); tzPart = null; }
    else if (tzPart) tzPart[l.name] = l.value;
    else if (tz && l.name === "TZID") tz.id = l.value;
    else if (cur) {
      if (l.name === "ATTENDEE") cur.attendees++;
      else cur[l.name] = l;
    }
  }
  return cal;
}

function parseOffset(s) {
  const m = /^([+-])(\d{2})(\d{2})/.exec(s || "");
  return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) * 60000 : 0;
}

// Offset (ms) of an IANA zone at a UTC instant.
function ianaOffset(utc, tz) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(new Date(utc)).map(p => [p.type, p.value]));
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour % 24, +parts.minute, +parts.second);
  return asUtc - Math.floor(utc / 1000) * 1000;
}

function validIana(tz) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch (e) {
    return false;
  }
}

// Local transition (naive ms) of a VTIMEZONE part in a given year.
function vtzTransition(part, year) {
  const rr = Object.fromEntries((part.RRULE || "").split(";").map(x => x.split("=")));
  const t = /T(\d{2})(\d{2})(\d{2})/.exec(part.DTSTART || "") || [0, 0, 0, 0];
  const month = Number(rr.BYMONTH || (part.DTSTART || "").slice(4, 6)) - 1;
  if (!rr.BYDAY) return Date.UTC(year, month, Number((part.DTSTART || "").slice(6, 8)) || 1, +t[1], +t[2], +t[3]);
  const m = /^(-?\d)?(SU|MO|TU|WE|TH|FR|SA)$/.exec(rr.BYDAY);
  const wd = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"].indexOf(m[2]);
  const n = Number(m[1] || 1);
  let day;
  if (n > 0) {
    const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
    day = 1 + ((wd - first + 7) % 7) + (n - 1) * 7;
  } else {
    const lastDate = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const lastWd = new Date(Date.UTC(year, month, lastDate)).getUTCDay();
    day = lastDate - ((lastWd - wd + 7) % 7);
  }
  return Date.UTC(year, month, day, +t[1], +t[2], +t[3]);
}

function vtzOffset(vtz, naive) {
  const std = vtz.parts.find(p => p.type === "STANDARD");
  const dst = vtz.parts.find(p => p.type === "DAYLIGHT");
  if (!dst || !std) return parseOffset((std || dst || {}).TZOFFSETTO);
  const y = new Date(naive).getUTCFullYear();
  const ds = vtzTransition(dst, y);
  const st = vtzTransition(std, y);
  const inDst = ds < st ? naive >= ds && naive < st : !(naive >= st && naive < ds);
  return parseOffset(inDst ? dst.TZOFFSETTO : std.TZOFFSETTO);
}

// Returns { utc, allDay, zone, approx }
function icsTime(prop, cal) {
  if (!prop) return null;
  const v = prop.value.trim();
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(v);
  if (!m) return null;
  const naive = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  if (!m[4]) return { utc: naive, allDay: true, zone: "" };
  if (m[7]) return { utc: naive, allDay: false, zone: "UTC" };
  const tzid = prop.params.TZID || "";
  if (tzid && validIana(tzid)) {
    let utc = naive - ianaOffset(naive, tzid);
    utc = naive - ianaOffset(utc, tzid);
    return { utc, allDay: false, zone: tzid };
  }
  if (tzid && cal.timezones[tzid]) return { utc: naive - vtzOffset(cal.timezones[tzid], naive), allDay: false, zone: tzid };
  if (tzid && WIN_TZ[tzid]) {
    const z = WIN_TZ[tzid];
    let utc = naive - ianaOffset(naive, z);
    utc = naive - ianaOffset(utc, z);
    return { utc, allDay: false, zone: tzid };
  }
  // Floating time: interpret in the local zone.
  return { utc: new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime(), allDay: false, zone: tzid || "local", approx: !!tzid };
}

async function icsTextOf(msg, cache) {
  const full = await fullOf(msg, cache);
  const find = part => {
    if (!part) return "";
    if (/^text\/calendar/i.test(part.contentType || "") && part.body) return part.body;
    for (const p of part.parts || []) {
      const r = find(p);
      if (r) return r;
    }
    return "";
  };
  let ics = find(full);
  if (!ics) {
    try {
      const att = (await messenger.messages.listAttachments(msg.id))
        .find(a => /calendar/i.test(a.contentType || "") || /\.ics$/i.test(a.name || ""));
      if (att) ics = await (await messenger.messages.getAttachmentFile(msg.id, att.partName)).text();
    } catch (e) {
      /* no attachment */
    }
  }
  return ics;
}

async function parseMeeting(msg, cache) {
  const ics = await icsTextOf(msg, cache);
  const fullBody = (await fullOf(msg, cache)) ? partsText(await fullOf(msg, cache)).join("\n") : "";
  if (!ics && !TEAMS_URL.test(fullBody)) return null;
  const cal = ics ? parseIcs(ics) : { method: "", event: null, timezones: {} };
  const ev = cal.event;
  if (!ev) return null; // a Teams link without an invite (e.g. forwarded) is not a meeting
  const start = icsTime(ev.DTSTART, cal);
  if (!start) return null;
  const end = icsTime(ev.DTEND, cal) || { ...start, utc: start.utc + 3600000 };
  const desc = icsUnescape(ev.DESCRIPTION?.value || "");
  const xUrl = ev["X-MICROSOFT-SKYPETEAMSMEETINGURL"]?.value || ev["X-MICROSOFT-ONLINEMEETINGEXTERNALLINK"]?.value || "";
  const haystack = `${xUrl}\n${desc}\n${fullBody}`;
  const url = (TEAMS_URL.exec(haystack) || [""])[0].replace(/&amp;/g, "&");
  const idMatch = /meeting id:?\s*([\d][\d ]{6,}\d)/i.exec(haystack) || /id schôdze:?\s*([\d][\d ]{6,}\d)/i.exec(haystack);
  const pcMatch = /(?:passcode|pass code|heslo|prístupový kód):?\s*([A-Za-z0-9]{4,})/i.exec(haystack);
  const org = ev.ORGANIZER;
  const status = (ev.STATUS?.value || "").toUpperCase();
  return {
    uid: ev.UID?.value || msg.headerMessageId,
    seq: Number(ev.SEQUENCE?.value || 0),
    summary: icsUnescape(ev.SUMMARY?.value || msg.subject || ""),
    start: start.utc, end: end.utc, allDay: start.allDay, zone: start.zone, approx: !!start.approx,
    organizer: org?.params.CN || (org?.value || "").replace(/^mailto:/i, ""),
    organizerEmail: (org?.value || "").replace(/^mailto:/i, "").toLowerCase(),
    attendees: ev.attendees || 0,
    location: icsUnescape(ev.LOCATION?.value || ""),
    url, isTeams: !!url,
    meetingId: idMatch ? idMatch[1].trim() : "",
    passcode: pcMatch ? pcMatch[1] : "",
    cancelled: cal.method === "CANCEL" || status === "CANCELLED",
    recur: ev.RRULE ? recurFromRRule(ev.RRULE.value, ianaZoneOf(start.zone) || systemTz()) : undefined,
    hmid: msg.headerMessageId,
    received: msg.date ? new Date(msg.date).getTime() : Date.now(),
  };
}

// Expanded occurrences of all stored meetings (recurring series included) in [from, to).
async function meetingOccurrences(from, to) {
  const cfg = await getConfig();
  const { meetings = [] } = await getState({ meetings: [] });
  return occurrencesBetween(meetings, from, to, cfg.myTzResolved);
}

function ianaZoneOf(zone) {
  if (zone && validIana(zone)) return zone;
  if (zone && WIN_TZ[zone]) return WIN_TZ[zone];
  return null;
}

async function setRecurrence(uid, recur, meeting) {
  const { meetings = [] } = await getState({ meetings: [] });
  let m = meetings.find(x => x.uid === uid);
  if (!m && meeting) {
    m = { ...meeting, notified: false };
    meetings.push(m);
  }
  if (!m) return false;
  if (recur) m.recur = { ...recur, source: "manual" };
  else {
    delete m.recur;
    m.recurOff = true; // don't re-apply an RRULE from the invitation
  }
  await setState({ meetings });
  return true;
}

// Returns "meeting" | "meeting updated" | "meeting cancelled" | null
async function storeMeeting(m, project) {
  const { meetings = [] } = await getState({ meetings: [] });
  const i = meetings.findIndex(x => x.uid === m.uid);
  let result = "meeting";
  if (i >= 0) {
    const old = meetings[i];
    if (m.seq < old.seq) return null;
    if (m.cancelled) result = "meeting cancelled";
    else if (old.start !== m.start || old.end !== m.end) result = "meeting updated";
    else if (old.hmid === m.hmid) return null;
    meetings[i] = { ...old, ...m, project: project || old.project, notified: old.start === m.start ? old.notified : false,
      previousStart: old.start !== m.start ? old.start : old.previousStart,
      changedAt: result === "meeting" ? old.changedAt : (m.received || Date.now()) };
    // A recurrence set by hand wins over the invitation; "not recurring" stays off.
    if (old.recur?.source === "manual") meetings[i].recur = old.recur;
    else if (old.recurOff) delete meetings[i].recur;
  } else {
    if (m.cancelled) result = "meeting cancelled";
    meetings.push({ ...m, project, notified: false, changedAt: m.cancelled ? (m.received || Date.now()) : undefined });
  }
  const keep = meetings.filter(x => recurAlive(x, Date.now() - 86400000)).sort((a, b) => a.start - b.start).slice(-200);
  await setState({ meetings: keep });
  return result;
}

function overlaps(a, b) {
  return a.uid !== b.uid && !b.cancelled && !a.allDay && !b.allDay && a.start < b.end && b.start < a.end;
}

async function meetingForDisplayed(tabId) {
  const cfg = await getConfig();
  if (!cfg.meetingsEnabled || !cfg.meetingBanner) return null;
  const msg = await messenger.messageDisplay.getDisplayedMessage(tabId);
  if (!msg) return null;
  const cache = new Map();
  const m = await parseMeeting(msg, cache);
  if (!m) return null;
  const { meetings = [] } = await getState({ meetings: [] });
  const stored = meetings.find(x => x.uid === m.uid);
  let project = stored?.project || "";
  if (!project) {
    const byFolder = cfg.rules.find(r => r.folderId && r.folderId === msg.folder?.id);
    project = byFolder ? label(byFolder) : (await matchedRules(msg, cfg.rules, true, cache)).map(label).join(", ");
  }
  const occ = occurrencesBetween(meetings, m.start - 86400000, m.end + 86400000, cfg.myTzResolved);
  const conflicts = occ.filter(x => overlaps(m, x)).map(x => ({ summary: x.summary, start: x.start, end: x.end }));
  const recur = stored ? (stored.recur || null) : (m.recur || null);
  const orgOffset = m.zone && m.zone !== "local" && !m.allDay
    ? (validIana(m.zone) ? ianaOffset(m.start, m.zone) : WIN_TZ[m.zone] ? ianaOffset(m.start, WIN_TZ[m.zone]) : null)
    : null;
  const previousStart = stored && stored.start === m.start ? stored.previousStart : undefined;
  return { ...m, recur, recurText: describeRecur(recur, cfg.catLang), recurTz: recur?.tz || ianaZoneOf(m.zone) || cfg.myTzResolved,
    previousStart, project, conflicts, orgOffset, lang: cfg.catLang === "en" ? "en" : "sk",
    myTz: cfg.myTzResolved, extraTzs: (cfg.extraTzs || []).filter(z => validIana(z) && z !== cfg.myTzResolved),
    latest: !stored || stored.hmid === m.hmid || stored.seq <= m.seq, currentStart: stored?.start };
}

const meetingUrls = new Map();

async function checkMeetings() {
  const cfg = await getConfig();
  if (!cfg.meetingsEnabled) return;
  const lead = (Number(cfg.meetingRemindMin) || 0) * 60000;
  if (!lead) return;
  const occ = await meetingOccurrences(Date.now() - 5 * 60000, Date.now() + lead + 60000);
  const { meetingNotified = [] } = await getState({ meetingNotified: [] });
  const done = new Set(meetingNotified);
  let changed = false;
  const sk = cfg.catLang !== "en";
  for (const m of occ) {
    if (m.cancelled || m.allDay || done.has(m.occKey)) continue;
    const left = m.start - Date.now();
    if (left > lead || left < -5 * 60000) continue;
    done.add(m.occKey);
    changed = true;
    const id = `ps-meet-${slug(m.uid).slice(0, 30)}-${m.start}`;
    if (m.url) meetingUrls.set(id, m.url);
    const mins = Math.max(0, Math.round(left / 60000));
    notify(id, {
      type: "basic", iconUrl: "cat.svg",
      title: sk ? `📅 O ${mins} min: ${m.summary}` : `📅 In ${mins} min: ${m.summary}`,
      message: (m.project ? `${m.project}\n` : "") + (m.url ? (sk ? "Klikni sem a pripoj sa cez Teams" : "Click to join in Teams") : m.location),
    }).catch(() => {});
  }
  if (changed) await setState({ meetingNotified: [...done].slice(-300) });
}

async function joinMeeting(url) {
  if (!url) return;
  await messenger.windows.openDefaultBrowser(url);
}

messenger.notifications.onClicked.addListener(id => {
  const url = meetingUrls.get(id);
  if (url) joinMeeting(url);
});

// Banner in the message view
messenger.messageDisplayScripts?.register({
  css: [{ file: "meeting-banner.css" }, { file: "attachments-bar.css" }],
  js: [{ file: "recur.js" }, { file: "meeting-banner.js" }, { file: "attachments-bar.js" }],
}).catch(e => console.warn("Project Manager: banner registration failed", e));

// ---------------------------------------------------------------------
// Attachment bar on top of the displayed mail
// ---------------------------------------------------------------------

// null = displayed message not known yet (the content script retries), { items: [] } = nothing to show
async function attachmentsForDisplayed(tabId) {
  const cfg = await getConfig();
  if (!cfg.attBar) return { items: [] };
  const msg = await messenger.messageDisplay.getDisplayedMessage(tabId);
  if (!msg) return null;
  let list = [];
  try {
    list = await messenger.messages.listAttachments(msg.id);
  } catch (e) {
    // fallback: walk the MIME tree for parts with a file name
    try {
      const walk = (p, out = []) => {
        const name = p.name || /filename\*?="?([^";]+)/i.exec((p.headers?.["content-disposition"] || []).join(" "))?.[1];
        if (name && p.partName) out.push({ partName: p.partName, name, size: p.size || 0, contentType: p.contentType || "" });
        (p.parts || []).forEach(c => walk(c, out));
        return out;
      };
      list = walk(await messenger.messages.getFull(msg.id));
    } catch (e2) {
      console.warn("Project Manager: attachments", e, e2);
      return { items: [] };
    }
  }
  const minImg = (Number(cfg.attMinImageKB) || 0) * 1024;
  // inline signature logos etc. are skipped (small images with a Content-ID)
  const items = list.filter(a => !(/^image\//i.test(a.contentType || "") && a.contentId && (a.size || 0) < Math.max(minImg, 20 * 1024)))
    .map(a => ({ partName: a.partName, name: a.name || "attachment", size: a.size || 0, type: a.contentType || "" }));
  return { lang: cfg.catLang, msgId: msg.id, subject: msg.subject || "", items };
}

function waitDownload(id) {
  return new Promise(resolve => {
    const l = delta => {
      if (delta.id !== id || !delta.state) return;
      if (delta.state.current === "complete" || delta.state.current === "interrupted") {
        messenger.downloads.onChanged.removeListener(l);
        resolve(delta.state.current === "complete");
      }
    };
    messenger.downloads.onChanged.addListener(l);
    setTimeout(() => {
      messenger.downloads.onChanged.removeListener(l);
      resolve(true);
    }, 30000);
  });
}

async function attachmentAction(msgId, partName, mode) {
  const msg = await messenger.messages.get(msgId);
  const list = await messenger.messages.listAttachments(msgId);
  const parts = partName ? list.filter(a => a.partName === partName) : list;
  const dir = mode === "all" ? `Project Manager/Attachments/${sanitize((msg.subject || "mail").slice(0, 80))}` : "Project Manager/Attachments";
  let last = null;
  for (const a of parts) {
    const file = await messenger.messages.getAttachmentFile(msgId, a.partName);
    const url = URL.createObjectURL(file);
    try {
      last = await messenger.downloads.download({ url, filename: `${dir}/${sanitize(a.name || "attachment")}`, conflictAction: "uniquify",
        saveAs: mode === "saveAs" });
      if (mode === "open") {
        await waitDownload(last);
        await messenger.downloads.open(last).catch(() => messenger.downloads.show(last));
      }
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 120000);
    }
  }
  if (mode === "all" && last != null) {
    await waitDownload(last);
    messenger.downloads.show(last).catch(() => {});
  }
  return true;
}

// ---------------------------------------------------------------------
// Export a mail to PDF / PNG (rendering happens in export.html)
// ---------------------------------------------------------------------

const escHtml = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function findBodyPart(part, type) {
  if (!part) return null;
  if ((part.contentType || "").toLowerCase().startsWith(type) && typeof part.body === "string"
      && !/attachment/i.test((part.headers?.["content-disposition"] || []).join(" "))) return part;
  for (const p of part.parts || []) {
    const r = findBodyPart(p, type);
    if (r) return r;
  }
  return null;
}

function collectCids(part, out = []) {
  const cid = (part?.headers?.["content-id"] || [])[0];
  if (cid && part.partName) out.push({ cid: cleanId(cid), partName: part.partName, type: part.contentType });
  (part?.parts || []).forEach(p => collectCids(p, out));
  return out;
}

const blobToDataUrl = blob => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = reject;
  r.readAsDataURL(blob);
});

function sanitizeMailHtml(html, allowRemote) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("script, iframe, frame, frameset, object, embed, applet, base, form, meta[http-equiv], link")
    .forEach(n => n.remove());
  for (const n of doc.querySelectorAll("*")) {
    for (const a of [...n.attributes]) {
      const name = a.name.toLowerCase();
      const val = a.value.trim().toLowerCase();
      if (name.startsWith("on")) n.removeAttribute(a.name);
      else if ((name === "href" || name === "src" || name === "xlink:href" || name === "action") && val.startsWith("javascript:")) n.removeAttribute(a.name);
      else if (!allowRemote && (name === "src" || name === "background" || name === "srcset") && /^(https?:)?\/\//.test(val)) {
        n.removeAttribute(a.name);
        if (n.tagName === "IMG") n.setAttribute("alt", n.getAttribute("alt") || "[image]");
      }
    }
    if (!allowRemote && n.getAttribute("style") && /url\(\s*['"]?(https?:)?\/\//i.test(n.getAttribute("style"))) {
      n.setAttribute("style", n.getAttribute("style").replace(/url\([^)]*\)/gi, "none"));
    }
  }
  if (!allowRemote) doc.querySelectorAll("style").forEach(st => (st.textContent = st.textContent.replace(/@import[^;]+;/gi, "").replace(/url\(\s*['"]?(https?:)?\/\/[^)]*\)/gi, "none")));
  const styles = [...doc.querySelectorAll("style")].map(x => x.outerHTML).join("\n");
  return { styles, body: doc.body ? doc.body.innerHTML : "" };
}

async function projectForMessage(msg, cfg) {
  const byFolder = cfg.rules.find(r => r.folderId && r.folderId === msg.folder?.id);
  if (byFolder) return label(byFolder);
  const { threads = {} } = await getState({ threads: {} });
  const keys = threads[cleanId(msg.headerMessageId)];
  const byThread = keys && cfg.rules.find(r => keys.includes(ruleKey(r)));
  if (byThread) return label(byThread);
  const [byRule] = await matchedRules(msg, cfg.rules, false, new Map());
  return byRule ? label(byRule) : "";
}

async function exportData(id) {
  const cfg = await getConfig();
  const msg = await messenger.messages.get(id);
  const full = await messenger.messages.getFull(id);
  let bodyHtml = "";
  let styles = "";
  const htmlPart = findBodyPart(full, "text/html");
  if (htmlPart) {
    let html = htmlPart.body;
    for (const c of collectCids(full)) {
      if (!html.includes(`cid:${c.cid}`)) continue;
      try {
        const url = await blobToDataUrl(await messenger.messages.getAttachmentFile(id, c.partName));
        html = html.split(`cid:${c.cid}`).join(url);
      } catch (e) {
        /* inline image unavailable */
      }
    }
    ({ body: bodyHtml, styles } = sanitizeMailHtml(html, cfg.exportRemoteImages));
  } else {
    const textPart = findBodyPart(full, "text/plain");
    bodyHtml = `<pre style="white-space:pre-wrap;word-wrap:break-word;font:14px/1.5 system-ui,sans-serif;margin:0">${escHtml(textPart?.body || "")}</pre>`;
  }
  let attachments = [];
  try {
    attachments = (await messenger.messages.listAttachments(id)).map(a => `${a.name} (${Math.max(1, Math.round((a.size || 0) / 1024))} kB)`);
  } catch (e) {
    /* none */
  }
  const project = await projectForMessage(msg, cfg);
  const d = msg.date ? new Date(msg.date) : new Date();
  const rule = { name: project || "No project" };
  const dir = buildPath(cfg.exportPath || DEFAULTS.exportPath, rule, msg);
  const time = `${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}`;
  const base = `${isoDate(d)}_${time}_${sanitize(msg.subject || "no subject").slice(0, 80)}`;
  return {
    subject: msg.subject || "", from: msg.author || "", to: (msg.recipients || []).join(", "),
    cc: (msg.ccList || []).join(", "), date: d.getTime(), attachments, project,
    styles, bodyHtml, dir, base, saveAs: !!cfg.exportSaveAs, close: !!cfg.exportClose,
    lang: cfg.catLang === "en" ? "en" : "sk",
  };
}

async function openExport(ids, fmt) {
  const url = messenger.runtime.getURL(`export.html?fmt=${encodeURIComponent(fmt)}&ids=${ids.join(",")}`);
  await messenger.windows.create({ url, type: "popup", width: 960, height: 760 });
}

const exportDownloads = new Map();

async function saveExport(blobUrl, filename, saveAs, title) {
  const id = await messenger.downloads.download({ url: blobUrl, filename, saveAs, conflictAction: "uniquify" });
  const nid = `ps-export-${id}`;
  exportDownloads.set(nid, id);
  notify(nid, {
    type: "basic", iconUrl: "cat.svg", title: "📄 " + title, message: filename.split("/").pop(),
  }).catch(() => {});
  return id;
}

messenger.notifications.onClicked.addListener(nid => {
  const id = exportDownloads.get(nid);
  if (id != null) messenger.downloads.open(id).catch(() => messenger.downloads.show(id));
});

// show a folder in the first mail tab
async function openFolder(folderId) {
  const mailTabs = await messenger.mailTabs.query({});
  const tab = mailTabs.find(t => t.active) || mailTabs[0];
  if (tab) {
    await messenger.mailTabs.update(tab.id, { displayedFolder: folderId });
    await messenger.tabs.update(tab.id, { active: true });
  } else {
    await messenger.mailTabs.create({ displayedFolder: folderId });
  }
}

// ---------------------------------------------------------------------
// Quick search (toolbar panel)
// ---------------------------------------------------------------------

async function searchMail(query) {
  const q = (query || "").trim();
  if (q.length < 2) return [];
  const cfg = await getConfig();
  let page;
  try {
    page = await messenger.messages.query({ fullText: q });
  } catch (e) {
    try {
      page = await messenger.messages.query({ subject: q });
    } catch (e2) {
      return [];
    }
  }
  const msgs = [...(page?.messages || [])];
  const byFolder = new Map(cfg.rules.filter(r => r.folderId).map(r => [r.folderId, label(r)]));
  return msgs.sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 25).map(m => ({
    id: m.id, subject: m.subject || "", author: m.author || "", date: m.date ? new Date(m.date).getTime() : 0,
    project: byFolder.get(m.folder?.id) || "", folder: m.folder?.name || m.folder?.path || "", read: !!m.read,
  }));
}

// ---------------------------------------------------------------------
// Teams_invites/<project> folders
// ---------------------------------------------------------------------

const inviteFolderCache = new Map();
const NO_PROJECT = "_No project";

async function subFolderId(parentId, name, create) {
  const subs = await messenger.folders.getSubFolders(parentId, false);
  const found = subs.find(f => f.name === name);
  if (found) return found.id;
  if (!create) return null;
  return (await messenger.folders.create(parentId, name)).id;
}

// Returns { id, label } – in a dry run the folder is not created (id may be a placeholder).
async function inviteFolderFor(msg, project, cfg, create) {
  const rootName = sanitize(cfg.inviteFolderName || "Teams_invites");
  const sub = sanitize(project || NO_PROJECT);
  const lbl = `${rootName}/${sub}`;
  const accountId = msg.folder?.accountId;
  if (!accountId) return null;
  const key = `${accountId}|${lbl}`;
  if (inviteFolderCache.has(key)) return { id: inviteFolderCache.get(key), label: lbl };
  const acc = await messenger.accounts.get(accountId, false);
  const rootParent = acc?.rootFolder?.id ?? acc?.rootFolder ?? acc;
  const rootId = await subFolderId(rootParent, rootName, create);
  const id = rootId ? await subFolderId(rootId, sub, create) : null;
  if (!id) return create ? null : { id: `dry:${lbl}`, label: lbl };
  inviteFolderCache.set(key, id);
  return { id, label: lbl };
}

// ---------------------------------------------------------------------
// Automatic settings backup (add-ons cannot ask before uninstall,
// so a copy of the settings is kept in the download folder)
// ---------------------------------------------------------------------

const BACKUP_FILE = "Project Manager/project-manager-settings.json";
const SETTING_KEYS = new Set([...Object.keys(DEFAULTS), "theme"]);
let backupTimer;

function flattenFolders(folders, accName, out = []) {
  for (const f of folders || []) {
    out.push({ id: f.id, label: `${accName}${f.path}` });
    flattenFolders(f.subFolders, accName, out);
  }
  return out;
}

async function backupSettings() {
  const { autoBackup = true } = await getState({ autoBackup: true });
  if (!autoBackup) return;
  const cfg = await getState({ ...DEFAULTS, theme: "auto" });
  if (!cfg.rules.length) return;
  const accounts = await messenger.accounts.list(true);
  const folders = accounts.flatMap(a => flattenFolders(a.folders, a.name));
  const lbl = id => folders.find(f => f.id === id)?.label || "";
  delete cfg.lastArchive;
  cfg.rules = cfg.rules.map(r => ({ ...r, folderLabel: lbl(r.folderId) }));
  cfg.parentLabel = lbl(cfg.parentId);
  cfg.backupDate = new Date().toISOString();
  const url = URL.createObjectURL(new Blob([JSON.stringify(cfg, null, 2)], { type: "application/json" }));
  try {
    const id = await messenger.downloads.download({ url, filename: BACKUP_FILE, conflictAction: "overwrite", saveAs: false });
    // Keep the file, hide the entry from the downloads list.
    setTimeout(() => messenger.downloads.erase({ id }).catch(() => {}), 5000);
  } catch (e) {
    console.error("Project Manager: backup failed", e);
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
}

messenger.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !Object.keys(changes).some(k => SETTING_KEYS.has(k) && k !== "lastArchive")) return;
  clearTimeout(backupTimer);
  backupTimer = setTimeout(backupSettings, 5000);
});

messenger.runtime.onInstalled.addListener(async ({ reason, previousVersion }) => {
  // after an update: forget what only removed features stored
  if (reason === "update" && previousVersion !== messenger.runtime.getManifest().version) {
    await messenger.storage.local.remove(["stats", "weeklySummary", "weeklySeen", "lastWeekly", "autoIgnored", "tbAccent", "whatsNewUntil",
      "statsRecounted", "statsRecountedMails", "catEnabled", "catAnimations", "catJokes", "catDays", "panelEnabled", "panelLocation", "panelHeight",
      "panelFolderHeight", "panelLocked", "panelAutoHeight", "panelCollapsed", "dockWidth", "dockHeight", "weeklyEnabled", "weeklyDay", "weeklyHour",
      "accentMode", "catBriefing", "catEndOfDay", "hoursPerSent", "hoursPerReceived", "eodNotified"]);
    return;
  }
  if (reason !== "install") return;
  const { rules = [] } = await getState({ rules: [] });
  if (!rules.length) messenger.tabs.create({ url: messenger.runtime.getURL("options.html#welcome") });
});

buildMenus();
setTimeout(periodic, 60000);
setInterval(periodic, 30 * 60000);
setInterval(() => checkMeetings().catch(e => console.warn("Project Manager: meeting check", e)), 60000);


// ---------------------------------------------------------------------
// Automatic sync: periodically sorts Inbox/Sent (catches mail that arrived
// while Thunderbird was closed or was moved by server-side filters)
// ---------------------------------------------------------------------

let syncing = false;
async function syncNow() {
  if (syncing) return { busy: true };
  syncing = true;
  try {
    const { mailSeen = null, lastSync = 0, lastFullSync = 0 } = await getState({ mailSeen: null, lastSync: 0, lastFullSync: 0 });
    // usually only the last days; the whole folders once a day and after the rules changed (mail that a server filter
    // or another program put there with an old date)
    const full = !lastSync || Date.now() - lastFullSync > 86400000 || mailSeen?.sig !== rulesSig(await getConfig());
    const r = await sortAll(false, false, { onlyNew: true, since: !mailSeen?.done?.length && lastSync ? lastSync - 3 * 86400000 : 0,
      recent: full ? 0 : lastSync - 3 * 86400000 });
    await setState({ lastSync: Date.now(), lastSyncHits: r.hits, ...(full ? { lastFullSync: Date.now() } : {}) });
    return { hits: r.hits };
  } finally {
    syncing = false;
  }
}

async function autoSyncTick() {
  try {
    const cfg = await getConfig();
    if (!cfg.autoSync || !cfg.rules.length) return;
    const { lastSync = 0 } = await getState({ lastSync: 0 });
    const every = Math.max(5, Number(cfg.syncMinutes) || 15) * 60000;
    if (Date.now() - lastSync >= every - 30000) await syncNow();
  } catch (e) {
    console.warn("Project Manager: auto sync", e);
  }
}
setTimeout(autoSyncTick, 90000);
setInterval(autoSyncTick, 60000);

// ---------------------------------------------------------------------
// Retroactive analysis: deadlines, meetings, threads and statistics from
// existing mail (nothing is moved or tagged)
// ---------------------------------------------------------------------

let analyzing = null;
async function analyzeMail(days) {
  if (analyzing) return { busy: true, ...analyzing };
  const cfg = await getConfig();
  if (!cfg.rules.length) return { error: "norules" };
  const cutoff = days > 0 ? Date.now() - days * 86400000 : 0;
  const accounts = await messenger.accounts.list(true);
  const targets = [];
  const seen = new Set();
  const add = (id, source) => {
    const key = typeof id === "object" ? id.id : id;
    if (key == null || seen.has(key)) return;
    seen.add(key);
    targets.push({ id, source });
  };
  for (const acc of accounts) {
    for (const f of findFolders(acc.folders, "inbox")) add(f, "inbox");
    if (cfg.sent) for (const f of findFolders(acc.folders, "sent")) add(f, "sent");
  }
  for (const r of cfg.rules) if (r.folderId) add(r.folderId, null);
  const inviteRoot = sanitize(cfg.inviteFolderName || "Teams_invites");
  const walk = fs => (fs || []).forEach(f => {
    if (f.name === inviteRoot) (f.subFolders || []).forEach(x => add(x.id, "inbox"));
    walk(f.subFolders);
  });
  accounts.forEach(a => walk(a.folders));

  const before = await getState({ meetings: [], deadlines: [] });
  analyzing = { done: 0, total: targets.length, mails: 0, started: Date.now(), days };
  await setState({ analyzeProgress: { ...analyzing, running: true } });
  try {
    for (const t of targets) {
      let msgs = [];
      try {
        msgs = await listFolder(t.id);
      } catch (e) {
        /* folder gone */
      }
      if (cutoff) msgs = msgs.filter(m => m.date && new Date(m.date).getTime() >= cutoff);
      for (let i = 0; i < msgs.length; i += 150) {
        await runProcess(msgs.slice(i, i + 150), cfg, { source: t.source, analyze: true, batchLabel: "Analyze" });
      }
      analyzing.done++;
      analyzing.mails += msgs.length;
      await setState({ analyzeProgress: { ...analyzing, running: true } });
    }
  } finally {
    const after = await getState({ meetings: [], deadlines: [] });
    const result = { ...analyzing, running: false, finished: Date.now(),
      newMeetings: Math.max(0, after.meetings.length - before.meetings.length),
      newDeadlines: Math.max(0, after.deadlines.length - before.deadlines.length) };
    analyzing = null;
    await setState({ analyzeProgress: result });
    notify({ type: "basic", iconUrl: "cat.svg", title: "Project Manager",
      message: tr(cfg.catLang, "an.done", { n: result.mails, d: result.newDeadlines, m: result.newMeetings }) }).catch(() => {});
  }
  return (await getState({ analyzeProgress: {} })).analyzeProgress;
}

async function pmStatus() {
  const cfg = await getConfig();
  const st = await getState({ lastSync: 0, lastSyncHits: 0, analyzeProgress: null, dndUntil: 0 });
  return { mood: catMood(cfg), lastSync: st.lastSync, lastSyncHits: st.lastSyncHits, autoSync: cfg.autoSync, syncMinutes: cfg.syncMinutes,
    analyze: st.analyzeProgress, analyzeDays: cfg.analyzeDays, ooo: { enabled: cfg.oooEnabled, from: cfg.oooFrom, to: cfg.oooTo },
    work: { start: cfg.workStart, end: cfg.workEnd, days: cfg.workDays }, dndUntil: st.dndUntil, syncing };
}

// ---------------------------------------------------------------------
// Search (search.html): full text + filters, operators parsed in the page
// ---------------------------------------------------------------------

const SEARCH_URL = () => messenger.runtime.getURL("search.html");

async function openSearch(query) {
  const url = SEARCH_URL() + (query ? `?q=${encodeURIComponent(query)}` : "");
  try {
    const tabs = await messenger.tabs.query({});
    const existing = tabs.find(t => t.url && t.url.startsWith(SEARCH_URL()));
    if (existing) {
      await messenger.tabs.update(existing.id, { active: true });
      if (query) messenger.runtime.sendMessage({ cmd: "searchSetQuery", query }).catch(() => {});
      return;
    }
  } catch (e) {
    /* fall through */
  }
  return messenger.tabs.create({ url });
}

async function searchMeta() {
  const cfg = await getConfig();
  const accounts = await messenger.accounts.list(false);
  return {
    lang: cfg.catLang,
    projects: [...new Set(cfg.rules.map(label))].map((n, i) => ({ name: n, color: PANEL_COLORS[i % PANEL_COLORS.length] })),
    accounts: accounts.map(a => ({ id: a.id, name: a.name })),
  };
}

function projectsOfMsg(msg, cfg, threads) {
  const out = new Set();
  for (const r of cfg.rules) {
    if (r.folderId && msg.folder?.id === r.folderId) out.add(label(r));
    if ((msg.tags || []).includes(ruleKey(r))) out.add(label(r));
  }
  const keys = threads[cleanId(msg.headerMessageId)];
  if (keys) for (const r of cfg.rules) if (keys.includes(ruleKey(r))) out.add(label(r));
  return [...out];
}

// params: { terms: [{field, value}], project, account, from, to, unread, flagged, attachment, limit }
// field: any | subject | from | to | body
async function searchAdvanced(params) {
  const cfg = await getConfig();
  const { threads = {} } = await getState({ threads: {} });
  const limit = Math.min(1000, Number(params.limit) || 300);
  const base = {};
  if (params.from) base.fromDate = new Date(params.from + "T00:00:00");
  if (params.to) base.toDate = new Date(params.to + "T23:59:59");
  if (params.unread) base.unread = true;
  if (params.flagged) base.flagged = true;
  if (params.attachment) base.attachment = true;
  if (params.account) base.accountId = params.account;
  const FIELD = { any: "fullText", subject: "subject", from: "author", to: "recipients", body: "body" };
  const terms = (params.terms || []).filter(t => t && String(t.value || "").trim().length >= 1).slice(0, 5);
  const t0 = Date.now();

  const run = async qi => {
    let page;
    try {
      page = await messenger.messages.query(qi);
    } catch (e) {
      if (qi.fullText) {
        // older builds: fall back to subject search
        const { fullText, ...rest } = qi;
        page = await messenger.messages.query({ ...rest, subject: fullText });
      } else throw e;
    }
    const all = [...(page?.messages || [])];
    while (page?.id && all.length < limit * 3) {
      page = await messenger.messages.continueList(page.id);
      all.push(...(page?.messages || []));
    }
    return all;
  };

  let msgs;
  if (!terms.length) {
    if (!Object.keys(base).length && !params.project) return { results: [], total: 0, ms: 0 };
    msgs = await run(base);
  } else {
    // every term must match (AND); TB matches each value as a phrase
    let ids = null;
    const byId = new Map();
    for (const t of terms) {
      const list = await run({ ...base, [FIELD[t.field] || "fullText"]: String(t.value).trim() });
      const set = new Set(list.map(m => m.id));
      list.forEach(m => byId.set(m.id, m));
      ids = ids ? new Set([...ids].filter(id => set.has(id))) : set;
      if (!ids.size) break;
    }
    msgs = [...(ids || [])].map(id => byId.get(id));
  }

  let results = msgs.map(m => ({ m, projects: projectsOfMsg(m, cfg, threads) }));
  if (params.project === "__none") results = results.filter(r => !r.projects.length);
  else if (params.project) results = results.filter(r => r.projects.includes(params.project));
  // de-duplicate copies of the same mail (project copies) – keep the first
  const seenH = new Set();
  results = results.filter(r => {
    const k = r.m.headerMessageId || r.m.id;
    if (seenH.has(k)) return false;
    seenH.add(k);
    return true;
  });
  results.sort((a, b) => new Date(b.m.date) - new Date(a.m.date));
  const total = results.length;
  return {
    total, ms: Date.now() - t0,
    results: results.slice(0, limit).map(({ m, projects }) => ({
      id: m.id, subject: m.subject || "", author: m.author || "", recipients: (m.recipients || []).join(", "),
      date: m.date ? new Date(m.date).getTime() : 0, read: !!m.read, flagged: !!m.flagged, size: m.size || 0,
      folder: m.folder?.name || "", folderPath: m.folder?.path || "", folderId: m.folder?.id || "", projects,
    })),
  };
}

async function searchPreview(id) {
  const out = { text: "", attachments: [] };
  try {
    const full = await messenger.messages.getFull(id);
    const html = findBodyPart(full, "text/html");
    let text = findBodyPart(full, "text/plain")?.body || "";
    if (!text && html?.body) text = html.body.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, " ").replace(/<br\s*\/?>|<\/p>|<\/div>/gi, "\n")
      .replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
    out.text = text.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, 6000);
  } catch (e) {
    /* ignore */
  }
  try {
    out.attachments = (await messenger.messages.listAttachments(id)).map(a => ({ name: a.name, size: a.size }));
  } catch (e) {
    /* ignore */
  }
  return out;
}

async function openInFolder(id) {
  const msg = await messenger.messages.get(id);
  const tabs = await messenger.mailTabs.query({});
  const tab = tabs.find(t => t.active) || tabs[0];
  if (!tab) return messenger.mailTabs.create({ displayedFolder: msg.folder.id });
  await messenger.mailTabs.update(tab.id, { displayedFolder: msg.folder.id });
  await messenger.mailTabs.setSelectedMessages(tab.id, [id]).catch(() => {});
  await messenger.tabs.update(tab.id, { active: true });
}
