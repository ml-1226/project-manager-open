"use strict";

const DEFAULTS = {
  rules: [], auto: true, multi: true, mode: "folders", sent: true, parentId: "",
  followThreads: true,
  remind: true, remindDays: 5,
  attEnabled: false, attPath: "Projects/{project}", attSaveAs: false, attMinImageKB: 50,
  archiveMonths: 12, archiveAuto: false, autoBackup: true,
  detectDeadlines: true, subjectTag: true, catLang: "auto", myTz: "auto", extraTzs: [],
  ignoreAuto: true, ignoreLists: false, ignoreSenders: "",
  meetingsEnabled: true, meetingRemindMin: 10, meetingBanner: true,
  exportPath: "Project Manager/Mails/{project}", exportSaveAs: false, exportRemoteImages: false, exportClose: true,
  inviteFolder: true, inviteFolderName: "Teams_invites", inviteAll: false, 
  workDays: [1, 2, 3, 4, 5], workStart: "08:00", workEnd: "16:30", sleepFrom: "04:00", sleepTo: "07:00",
  oooEnabled: false, oooFrom: "", oooTo: "", oooMute: true, quietOffHours: false,
  autoSync: true, syncMinutes: 15, analyzeDays: 90,
  subjectTagOnOpen: true, accentColor: "#6366f1",
  desktopEnabled: false, desktopPort: 47321, desktopToken: "", desktopAutoPair: true,
  deadlineScope: "mineUnknown", myNames: "", attBar: true, 
  sendGuard: true, meetingPrepMin: 15, meetingNotesAsk: true, notifyMode: "each", digestMinutes: 30,
  learnRules: true,
};
const TIMES = ["workStart", "workEnd", "sleepFrom", "sleepTo"];
const STRINGS = ["oooFrom", "oooTo"];
let LANG = "sk";
const T = (key, vars) => tr(LANG, key, vars);
const CHECKS = ["auto", "multi", "sent", "followThreads", "remind", "attEnabled", "attSaveAs", "archiveAuto", "autoBackup", "subjectTag", "detectDeadlines", "ignoreAuto", "ignoreLists", "meetingsEnabled", "meetingBanner", "exportSaveAs", "exportRemoteImages", "exportClose", "inviteFolder", "inviteAll", 
  "quietOffHours", "oooEnabled", "oooMute", "autoSync", "subjectTagOnOpen", "attBar", 
  "sendGuard", "learnRules", "meetingNotesAsk", "desktopEnabled", "desktopAutoPair"];
const NUMBERS = ["remindDays", "attMinImageKB", "archiveMonths", "meetingRemindMin", "syncMinutes", 
  "meetingPrepMin", "digestMinutes", "desktopPort"];
const FIELDS = ["any", "subject", "from", "to", "body", "all"];
const NEW_FOLDER = "__new__";
let folderOptions = [];

const $ = id => document.getElementById(id);

function el(tag, props = {}, children = []) {
  const e = Object.assign(document.createElement(tag), props);
  children.forEach(c => e.appendChild(c));
  return e;
}

function flatten(folders, accName, out) {
  for (const f of folders || []) {
    out.push({ id: f.id, label: `${accName}${f.path}` });
    flatten(f.subFolders, accName, out);
  }
  return out;
}

async function loadFolders() {
  const accounts = await messenger.accounts.list(true);
  folderOptions = accounts.flatMap(a => flatten(a.folders, a.name, []));
}

const folderLabel = id => folderOptions.find(f => f.id === id)?.label || "";
const folderByLabel = lbl => folderOptions.find(f => f.label === lbl)?.id || "";

function folderSelect(value, withNew) {
  const opts = [el("option", { value: "", textContent: T("folder.none") })];
  if (withNew) opts.push(el("option", { value: NEW_FOLDER, textContent: T("folder.new") }));
  folderOptions.forEach(f => opts.push(el("option", { value: f.id, textContent: f.label })));
  const s = el("select", {}, opts);
  s.value = value || "";
  return s;
}

let statusTimer;
function status(text, keep) {
  $("status").textContent = text;
  clearTimeout(statusTimer);
  if (!keep) statusTimer = setTimeout(() => ($("status").textContent = ""), 6000);
}

// ---------- rules table ----------

function addRow(rule = {}) {
  const field = el("select", { className: "field" },
    FIELDS.map(v => el("option", { value: v, textContent: T("field." + v) })));
  field.value = rule.field || "any";
  const folder = folderSelect(rule.folderId, true);
  folder.className = "folder";
  const del = el("button", { textContent: "✕", className: "del", title: T("tip.remove") });
  const text = (cls, value, placeholder) => el("input", { type: "text", className: cls, value: value || "", placeholder });
  const handle = el("td", { className: "handle", textContent: "⋮⋮", title: T("tip.drag") });
  const tr = el("tr", { draggable: true }, [
    handle,
    el("td", { className: "num" }),
    el("td", {}, [text("name", rule.name, "Hill Wind Farm")]),
    el("td", {}, [text("keywords", rule.keywords, "Hill Wind Farm, PFV")]),
    el("td", {}, [field]),
    el("td", {}, [text("exclude", rule.exclude, "newsletter")]),
    el("td", {}, [text("senders", rule.senders, "@example.com")]),
    el("td", {}, [folder]),
    el("td", {}, [el("input", { type: "checkbox", className: "notify", checked: !!rule.notify })]),
    el("td", {}, [del]),
  ]);
  del.onclick = () => {
    tr.remove();
    renumber();
  };
  tr.addEventListener("dragstart", e => {
    if (!e.target.closest || e.target !== tr) return;
    dragRow = tr;
    tr.classList.add("dragging");
    e.dataTransfer.effectAllowed = "move";
  });
  tr.addEventListener("dragend", () => {
    tr.classList.remove("dragging");
    dragRow = null;
    renumber();
  });
  tr.addEventListener("dragover", e => {
    if (!dragRow || dragRow === tr) return;
    e.preventDefault();
    const r = tr.getBoundingClientRect();
    tr.parentNode.insertBefore(dragRow, e.clientY < r.top + r.height / 2 ? tr : tr.nextSibling);
  });
  // Only start dragging from the handle, so text inputs stay selectable.
  tr.addEventListener("mousedown", e => (tr.draggable = e.target === handle));
  $("rules").appendChild(tr);
  renumber();
}

let dragRow = null;
function renumber() {
  [...document.querySelectorAll("#rules tr")].forEach((tr, i) => {
    tr.querySelector(".num").textContent = i < 9 ? String(i + 1) : "";
    tr.querySelector(".num").title = i < 9 ? `Ctrl+Shift+${i + 1}` : "";
  });
}

function renderRules(rules) {
  $("rules").replaceChildren();
  (rules.length ? rules : [{}]).forEach(addRow);
}

function readRules() {
  return [...document.querySelectorAll("#rules tr")].map(tr => ({
    name: tr.querySelector(".name").value.trim(),
    keywords: tr.querySelector(".keywords").value.trim(),
    field: tr.querySelector(".field").value,
    exclude: tr.querySelector(".exclude").value.trim(),
    senders: tr.querySelector(".senders").value.trim(),
    folderId: tr.querySelector(".folder").value,
    notify: tr.querySelector(".notify").checked,
  })).filter(r => r.keywords || r.senders);
}

function renderParent(value) {
  const s = folderSelect(value, false);
  s.id = "parent";
  $("parent").replaceWith(s);
}

// ---------- save / folders ----------

async function createFolders(rules, parentId) {
  let created = 0;
  for (const r of rules) {
    if (r.folderId !== NEW_FOLDER) continue;
    if (!r.name || !parentId) {
      r.folderId = "";
      status(!parentId ? T("s.noParent") : T("s.nameReq"));
      continue;
    }
    try {
      const f = await messenger.folders.create(parentId, r.name);
      r.folderId = f.id;
      created++;
    } catch (e) {
      r.folderId = folderByLabel(`${folderLabel(parentId)}/${r.name}`);
      if (!r.folderId) status(T("s.cantCreate", { name: r.name, err: e.message }));
    }
  }
  if (created) await loadFolders();
  return created;
}

function readGeneral() {
  const out = { mode: $("mode").value, catLang: $("catLang").value,
    myTz: $("myTz").value, extraTzs: [...extraTzs],
    exportPath: $("exportPath").value.trim() || DEFAULTS.exportPath,
    inviteFolderName: $("inviteFolderName").value.trim() || DEFAULTS.inviteFolderName,
    ignoreSenders: $("ignoreSenders").value.trim(), attPath: $("attPath").value.trim() || DEFAULTS.attPath };
  CHECKS.forEach(k => (out[k] = $(k).checked));
  TIMES.forEach(k => (out[k] = /^\d{1,2}:\d{2}$/.test($(k).value) ? $(k).value : DEFAULTS[k]));
  STRINGS.forEach(k => (out[k] = $(k).value || ""));
  out.workDays = [...document.querySelectorAll("#workDays input:checked")].map(i => Number(i.value));
  out.analyzeDays = Number($("analyzeDays").value);
  out.deadlineScope = $("deadlineScope").value;
  out.notifyMode = $("notifyMode").value;
  out.desktopToken = $("desktopToken").value.trim().toUpperCase();
  out.myNames = $("myNames").value.trim();
  NUMBERS.forEach(k => {
    const v = Number($(k).value);
    out[k] = $(k).value !== "" && Number.isFinite(v) ? Math.max(0, v) : DEFAULTS[k];
  });
  return out;
}

async function save() {
  const parentId = $("parent").value;
  const rules = readRules();
  const created = await createFolders(rules, parentId);
  await messenger.storage.local.set({ rules, parentId, ...readGeneral() });
  if (created) {
    renderRules(rules);
    renderParent(parentId);
  }
  status(created ? T("s.savedFolders", { n: created }) : T("s.saved"));
}

// ---------- export / import ----------

async function exportSettings() {
  await save();
  const cfg = await messenger.storage.local.get({ ...DEFAULTS, theme: "auto" });
  cfg.rules = cfg.rules.map(r => ({ ...r, folderLabel: folderLabel(r.folderId) }));
  cfg.parentLabel = folderLabel(cfg.parentId);
  const blob = new Blob([JSON.stringify(cfg, null, 2)], { type: "application/json" });
  const a = el("a", { href: URL.createObjectURL(blob), download: "project-manager-settings.json" });
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(a.href);
}

const resolveFolder = (id, lbl) =>
  (folderOptions.some(f => f.id === id) ? id : "") || (lbl ? folderByLabel(lbl) : "");

async function importSettings(file) {
  if (!file) return;
  try {
    const cfg = JSON.parse(await file.text());
    if (!Array.isArray(cfg.rules)) throw new Error("missing rules");
    const next = { ...DEFAULTS };
    for (const k of Object.keys(DEFAULTS)) if (k in cfg && typeof cfg[k] === typeof DEFAULTS[k]) next[k] = cfg[k];
    next.rules = cfg.rules.map(r => ({
      name: r.name || "", keywords: r.keywords || "", field: r.field || "any",
      exclude: r.exclude || "", senders: r.senders || "", notify: !!r.notify,
      folderId: resolveFolder(r.folderId, r.folderLabel),
    }));
    next.parentId = resolveFolder(cfg.parentId, cfg.parentLabel);
    if (!["folders", "tags", "both"].includes(next.mode)) next.mode = "folders";
    if (!["sk", "en", "auto"].includes(next.catLang)) next.catLang = "auto";
    if (Array.isArray(cfg.extraTzs)) next.extraTzs = cfg.extraTzs.filter(z => typeof z === "string");
    await messenger.storage.local.set(next);
    if (cfg.theme) {
      await messenger.storage.local.set({ theme: cfg.theme });
      applyTheme(cfg.theme);
    }
    applyConfig(next);
    status(T("s.imported", { n: next.rules.length }));
  } catch (e) {
    status(T("s.importFail", { err: e.message }));
  }
}

// ---------- tables ----------

function fillTable(tbody, rows, cols, empty) {
  tbody.replaceChildren(...rows.map(r => el("tr", {}, cols.map(c => el("td", { textContent: c(r) })))));
  if (!rows.length) tbody.appendChild(el("tr", {}, [el("td", { colSpan: cols.length, className: "preview-empty", textContent: empty })]));
}

async function renderLog() {
  const { log = [] } = await messenger.storage.local.get({ log: [] });
  fillTable($("log").querySelector("tbody"), log.slice(0, 200), [
    e => new Date(e.t).toLocaleString(), e => e.action, e => e.target, e => e.subject, e => e.from, e => e.source,
  ], T("log.none"));
}

let previewResort = false;
async function runPreview(resort = false) {
  previewResort = resort === true;
  await save();
  status(T("s.building"), true);
  $("apply").disabled = true;
  const { plan = [] } = await messenger.runtime.sendMessage({ cmd: "preview", resort: previewResort }) || {};
  fillTable($("planTable").querySelector("tbody"), plan, [
    e => e.action, e => e.target, e => e.subject, e => e.from, e => e.source,
  ], T("prev.nothing"));
  $("apply").disabled = !plan.length;
  status(T("s.planned", { n: plan.length }));
  $("preview").scrollIntoView({ behavior: "smooth" });
}

// ---------- insights ----------

const label = r => r.name || r.keywords || r.senders || "project";
const slug = s => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40) || "project";
const ruleKey = r => "ps_" + slug(label(r));

async function renderInsights() {
  const { rules, contacts = {}, deadlines = [] } = await messenger.storage.local.get({ rules: [], contacts: {}, deadlines: [] });

  // project selectors
  for (const id of ["contactsProject", "exportProject"]) {
    const sel = $(id);
    const prev = sel.value;
    sel.replaceChildren(...rules.map((r, i) => el("option", { value: String(i), textContent: label(r) })));
    if (prev && Number(prev) < rules.length) sel.value = prev;
  }
  renderContacts(rules, contacts);

  // deadlines
  const dl = $("deadlineTable").querySelector("tbody");
  const list = [...deadlines].sort((a, b) => a.date.localeCompare(b.date));
  dl.replaceChildren(...list.map(d => {
    const x = el("button", { textContent: "✕", className: "del", title: T("tip.dismiss") });
    x.onclick = async () => {
      await messenger.runtime.sendMessage({ cmd: "dismissDeadline", key: d.key });
      renderInsights();
    };
    return el("tr", {}, [
      el("td", { textContent: new Date(d.date + "T00:00:00").toLocaleDateString() }),
      el("td", { textContent: d.project }),
      el("td", { textContent: d.snippet }),
      el("td", {}, [ownerSelect(d)]),
      el("td", { textContent: d.subject }),
      el("td", {}, [x]),
    ]);
  }));
  if (!list.length) dl.appendChild(el("tr", {}, [el("td", { colSpan: 6, className: "preview-empty", textContent: T("dl.none") })]));
}

function ownerSelect(d) {
  const s = el("select", { style: "width:auto" }, ["me", "unknown", "others"].map(o => el("option", { value: o, textContent: T("own." + o) })));
  s.value = d.owner || (d.manual ? "me" : "unknown");
  s.onchange = () => messenger.runtime.sendMessage({ cmd: "setDeadlineOwner", key: d.key, owner: s.value });
  return s;
}

function renderContacts(rules, contacts) {
  const r = rules[Number($("contactsProject").value)];
  const c = r ? contacts[ruleKey(r)] || {} : {};
  const rows = Object.entries(c).sort((a, b) => b[1].last - a[1].last);
  fillTable($("contactsTable").querySelector("tbody"), rows, [
    ([, v]) => v.name || "",
    ([e]) => e,
    ([e]) => e.split("@")[1] || "",
    ([, v]) => String(v.n),
    ([, v]) => new Date(v.last).toLocaleDateString(),
  ], T("ct.none"));
}

// ---------- init ----------

function applyTheme(theme) {
  document.documentElement.dataset.theme = ["light", "dark"].includes(theme) ? theme : "auto";
  $("theme").value = document.documentElement.dataset.theme;
}

function applyConfig(cfg) {
  CHECKS.forEach(k => ($(k).checked = !!cfg[k]));
  TIMES.forEach(k => ($(k).value = cfg[k] || DEFAULTS[k]));
  STRINGS.forEach(k => ($(k).value = cfg[k] || ""));
  const wd = (cfg.workDays || DEFAULTS.workDays).map(Number);
  document.querySelectorAll("#workDays input").forEach(i => (i.checked = wd.includes(Number(i.value))));
  $("analyzeDays").value = String(cfg.analyzeDays ?? 90);
  $("deadlineScope").value = ["mine", "all"].includes(cfg.deadlineScope) ? cfg.deadlineScope : "mineUnknown";
  $("myNames").value = cfg.myNames || "";
  $("notifyMode").value = cfg.notifyMode === "digest" ? "digest" : "each";
  $("desktopToken").value = cfg.desktopToken || "";
  $("accentColor").value = /^#[0-9a-f]{6}$/i.test(cfg.accentColor || "") ? cfg.accentColor : "#6366f1";
  NUMBERS.forEach(k => ($(k).value = cfg[k]));
  $("mode").value = cfg.mode;
  $("catLang").value = ["sk", "en"].includes(cfg.catLang) ? cfg.catLang : "auto";
  $("myTz").value = cfg.myTz && cfg.myTz !== "auto" ? cfg.myTz : "auto";
  extraTzs = Array.isArray(cfg.extraTzs) ? [...cfg.extraTzs] : [];
  renderExtraTzs();
  $("exportPath").value = cfg.exportPath || DEFAULTS.exportPath;
  $("inviteFolderName").value = cfg.inviteFolderName || DEFAULTS.inviteFolderName;
  $("ignoreSenders").value = cfg.ignoreSenders || "";
  $("attPath").value = cfg.attPath;
  renderParent(cfg.parentId);
  renderRules(cfg.rules);
}

async function sortNow() {
  await save();
  status(T("s.sorting"), true);
  const n = await messenger.runtime.sendMessage({ cmd: "sortNow" });
  status(T("s.processed", { n: n ?? 0 }));
  renderLog();
}

// ---------- time zones ----------

let extraTzs = [];
const tzLabel = z => {
  try {
    const off = new Intl.DateTimeFormat("en-US", { timeZone: z, timeZoneName: "shortOffset" }).formatToParts(new Date())
      .find(p => p.type === "timeZoneName")?.value || "";
    return `${z.replace(/_/g, " ")} (${off})`;
  } catch (e) {
    return z;
  }
};

function fillTzSelects() {
  const zones = allTimeZones();
  $("myTz").replaceChildren(el("option", { value: "auto", textContent: T("tz.auto", { tz: systemTz() }) }),
    ...zones.map(z => el("option", { value: z, textContent: tzLabel(z) })));
  $("extraTzPick").replaceChildren(...zones.map(z => el("option", { value: z, textContent: tzLabel(z) })));
  $("extraTzPick").value = "Australia/Brisbane";
}

function renderExtraTzs() {
  $("extraTzList").replaceChildren(...extraTzs.map(z => {
    const x = el("button", { textContent: "✕", className: "del", title: T("tz.remove") });
    x.onclick = () => {
      extraTzs = extraTzs.filter(y => y !== z);
      renderExtraTzs();
    };
    return el("span", { className: "pill tz-pill" }, [document.createTextNode(tzLabel(z)), x]);
  }));
}

// Create rules from existing numbered project folders, e.g. "08_Hill Wind Farm".
async function rulesFromFolders() {
  if (!window.confirm(T("ff.prompt"))) return;
  const accounts = await messenger.accounts.list(true);
  const existing = new Set(readRules().map(r => r.folderId));
  const found = [];
  const walk = folders => (folders || []).forEach(f => {
    const m = /^\d+[_\-. ]+(.+)$/.exec(f.name || "");
    if (m && !existing.has(f.id) && !f.specialUse?.length) {
      const name = m[1].replace(/_/g, " ").trim();
      found.push({ name, keywords: name, field: "any", folderId: f.id });
    }
    walk(f.subFolders);
  });
  accounts.forEach(a => walk(a.folders));
  if (!found.length) return status(T("s.fromFoldersNone"));
  const rows = document.querySelectorAll("#rules tr");
  if (rows.length === 1 && !readRules().length) rows[0].remove();
  found.forEach(addRow);
  status(T("s.fromFolders", { n: found.length }), true);
}

async function init() {
  LANG = await getLang();
  applyI18n(LANG);
  const { theme = "auto" } = await messenger.storage.local.get({ theme: "auto" });
  applyTheme(theme);
  $("catLang").onchange = async e => {
    await save();
    await messenger.storage.local.set({ catLang: e.target.value });
    location.reload();
  };
  $("fromFolders").onclick = rulesFromFolders;
  $("theme").onchange = async e => {
    applyTheme(e.target.value);
    await messenger.storage.local.set({ theme: e.target.value });
  };
  $("ver").textContent = "v" + messenger.runtime.getManifest().version;

  await loadFolders();
  fillTzSelects();
  $("extraTzAdd").onclick = () => {
    const z = $("extraTzPick").value;
    if (z && !extraTzs.includes(z)) extraTzs.push(z);
    renderExtraTzs();
  };
  // working days (Mon..Sun)
  $("workDays").replaceChildren(...[1, 2, 3, 4, 5, 6, 0].map(d => el("label", { className: "wh-day" },
    [el("input", { type: "checkbox", value: String(d) }), el("span", { textContent: T("pop.wd" + d) })])));
  applyConfig(await messenger.storage.local.get(DEFAULTS));
  // the work-hours / sync cards and the accent save immediately
  const quick = async () => {
    await messenger.storage.local.set(readGeneral());
    status(T("s.saved"));
  };
  for (const box of document.querySelectorAll("#workDays, #workStart, #workEnd, #sleepFrom, #sleepTo, #quietOffHours, #oooEnabled, #oooFrom, #oooTo, #oooMute, #autoSync, #syncMinutes, #analyzeDays, #subjectTagOnOpen, #deadlineScope, #myNames, #attBar, #sendGuard, #learnRules, #meetingPrepMin, #meetingNotesAsk, #notifyMode, #digestMinutes, #desktopEnabled, #desktopToken, #desktopPort, #desktopAutoPair")) {
    box.addEventListener("change", quick);
  }
  $("accentColor").oninput = async e => messenger.storage.local.set({ accentColor: e.target.value });
  const showSync = async () => {
    const st = await messenger.runtime.sendMessage({ cmd: "status" });
    const loc = LANG === "en" ? "en-GB" : "sk-SK";
    $("syncInfo").textContent = st?.lastSync ? T("sync.last", { t: new Date(st.lastSync).toLocaleString(loc) }) : "";
    const a = st?.analyze;
    if (a?.running) {
      $("analyzeInfo").textContent = T("pop.anRunning", { d: a.done, t: a.total, n: a.mails });
      $("analyzeBtn").disabled = true;
      setTimeout(showSync, 1500);
    } else {
      $("analyzeBtn").disabled = false;
      $("analyzeInfo").textContent = a?.finished ? T("an.result", { n: a.mails, d: a.newDeadlines || 0, m: a.newMeetings || 0 }) : "";
    }
  };
  $("syncNowBtn").onclick = async () => {
    await save();
    status(T("s.sorting"), true);
    const r = await messenger.runtime.sendMessage({ cmd: "syncNow" });
    status(T("s.processed", { n: r?.hits ?? 0 }));
    showSync();
    renderLog();
  };
  $("analyzeBtn").onclick = async () => {
    await save();
    $("analyzeBtn").disabled = true;
    messenger.runtime.sendMessage({ cmd: "analyze", days: Number($("analyzeDays").value) });
    setTimeout(showSync, 700);
  };
  showSync();
  $("deskPair").onclick = async () => {
    await messenger.storage.local.set(readGeneral());
    $("deskInfo").textContent = T("dk.waiting");
    const r = await messenger.runtime.sendMessage({ cmd: "desktopPair" });
    if (r?.ok) {
      const c = await messenger.storage.local.get(["desktopToken", "desktopPort", "desktopEnabled"]);
      $("desktopToken").value = c.desktopToken || "";
      $("desktopPort").value = c.desktopPort || 47321;
      $("desktopEnabled").checked = !!c.desktopEnabled;
    }
    $("deskInfo").textContent = r?.ok ? T("dk.ok", { v: r.app }) : T({ offline: "dk.offline", denied: "dk.denied", timeout: "dk.timeout" }[r?.error] || "dk.offline");
  };
  $("deskTest").onclick = async () => {
    await messenger.storage.local.set(readGeneral());
    $("deskInfo").textContent = "…";
    const r = await messenger.runtime.sendMessage({ cmd: "desktopTest" });
    $("deskInfo").textContent = r?.ok ? T("dk.ok", { v: r.app }) + (r.disabled ? " " + T("dk.disabled") : "") : T(r?.error === "pairing" ? "dk.badCode" : "dk.offline");
  };
  $("openDiag").onclick = () => messenger.runtime.sendMessage({ cmd: "openDiag" });
  await renderSuggestions();
  $("scanNow").onclick = async () => {
    $("scanInfo").textContent = "…";
    const n = await messenger.runtime.sendMessage({ cmd: "scanUnsorted" });
    $("scanInfo").textContent = T("sug.found", { n });
    renderSuggestions();
  };
  await renderTemplates();
  $("tplAdd").onclick = async () => {
    const { templates = [] } = await messenger.storage.local.get({ templates: [] });
    templates.push({ id: `t${Date.now()}`, name: T("tpl.new"), project: "", subject: "", body: "" });
    await messenger.storage.local.set({ templates });
    renderTemplates(true);
  };
  await renderLog();

  $("add").onclick = () => addRow();
  $("save").onclick = save;
  $("sort").onclick = sortNow;
  $("previewBtn").onclick = () => runPreview(false);
  $("resortPreview").onclick = () => runPreview(true);
  $("resort").onclick = async () => {
    await save();
    status(T("s.resorting"), true);
    const n = await messenger.runtime.sendMessage({ cmd: "resortNow" });
    status(T("s.processed", { n: n ?? 0 }));
    renderLog();
  };
  $("apply").onclick = async () => {
    $("apply").disabled = true;
    if (previewResort) {
      status(T("s.resorting"), true);
      const n = await messenger.runtime.sendMessage({ cmd: "resortNow" });
      status(T("s.processed", { n: n ?? 0 }));
      renderLog();
    } else await sortNow();
    fillTable($("planTable").querySelector("tbody"), [], [() => ""], T("prev.applied"));
  };
  $("undo").onclick = async () => {
    const r = await messenger.runtime.sendMessage({ cmd: "undo" });
    status(r?.label ? T("s.undone", { label: r.label, n: r.undone }) : T("s.nothingUndo"));
    renderLog();
  };
  $("archiveNow").onclick = async () => {
    await save();
    status(T("s.archiving"), true);
    const n = await messenger.runtime.sendMessage({ cmd: "archiveNow" });
    status(T("s.archived", { n: n ?? 0 }));
    renderLog();
  };
  $("export").onclick = exportSettings;
  $("import").onclick = () => $("importFile").click();
  $("importFile").onchange = e => importSettings(e.target.files[0]);
  $("logRefresh").onclick = renderLog;
  $("logClear").onclick = async () => {
    await messenger.storage.local.set({ log: [] });
    renderLog();
  };

  await renderInsights();
  $("contactsProject").onchange = async () => {
    const { rules, contacts = {} } = await messenger.storage.local.get({ rules: [], contacts: {} });
    renderContacts(rules, contacts);
  };
  $("addDeadline").onclick = () => messenger.runtime.sendMessage({ cmd: "openDeadline" });
  $("exportBtn").onclick = async () => {
    await save();
    status(T("s.exporting"), true);
    const n = await messenger.runtime.sendMessage({ cmd: "exportProject", index: Number($("exportProject").value) });
    status(T("s.exported", { n: n ?? 0 }));
    renderLog();
  };
  messenger.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && (changes.contacts || changes.deadlines || changes.pending)) renderInsights();
  });

  if (location.hash === "#preview") runPreview();
  if (["#sugCard", "#tplCard"].includes(location.hash)) {
    const card = document.querySelector(location.hash);
    card?.scrollIntoView({ behavior: "smooth", block: "start" });
    card?.animate([{ boxShadow: "0 0 0 3px var(--accent)" }, { boxShadow: "0 0 0 0 transparent" }], { duration: 2200 });
  }
  if (location.hash === "#welcome") {
    $("welcome").hidden = false;
    $("welcomeImport").onclick = () => $("importFile").click();
    $("welcomeSkip").onclick = () => ($("welcome").hidden = true);
    $("importFile").addEventListener("change", () => ($("welcome").hidden = true));
  }
}

// Responsive tables: every cell gets its column name, shown as a label on narrow screens.
function labelCells() {
  for (const table of document.querySelectorAll("table")) {
    const heads = [...table.querySelectorAll("thead th")].map(th => th.textContent.trim());
    for (const tr of table.querySelectorAll("tbody tr")) {
      [...tr.children].forEach((td, i) => {
        if (td.colSpan > 1) return;
        const lbl = heads[i] || "";
        if (td.dataset.label !== lbl) td.dataset.label = lbl;
      });
    }
  }
}
let labelTimer;
new MutationObserver(() => {
  clearTimeout(labelTimer);
  labelTimer = setTimeout(labelCells, 30);
}).observe(document.body, { childList: true, subtree: true });

init();

// ---------- rule suggestions ----------

async function renderSuggestions() {
  const list = (await messenger.runtime.sendMessage({ cmd: "suggestions" })) || [];
  const box = $("suggestions");
  box.replaceChildren();
  if (!list.length) {
    box.append(el("p", { className: "hint", textContent: T("sug.none") }));
    return;
  }
  for (const s of list) {
    const ok = el("button", { className: "primary", textContent: T("sug.accept") });
    ok.onclick = async () => {
      await messenger.runtime.sendMessage({ cmd: "acceptSuggestion", id: s.id });
      const { rules } = await messenger.storage.local.get({ rules: [] });
      renderRules(rules);
      renderSuggestions();
      status(T("s.saved"));
    };
    const no = el("button", { textContent: T("sug.dismiss") });
    no.onclick = async () => {
      await messenger.runtime.sendMessage({ cmd: "dismissSuggestion", id: s.id });
      renderSuggestions();
    };
    const text = s.type === "sender" ? T("sug.sender", { v: s.value, p: s.project, n: s.n }) : T("sug.new", { v: s.value, n: s.n, p: s.project });
    const ex = (s.examples || []).filter(Boolean).slice(0, 2).join(" · ");
    box.append(el("div", { className: "sug" }, [el("div", {}, [el("b", { textContent: text }), ...(ex ? [el("div", { className: "hint", textContent: ex })] : [])]),
      el("div", {}, [ok, no])]));
  }
}

// ---------- templates ----------

async function renderTemplates(focusLast) {
  const { templates = [], rules = [] } = await messenger.storage.local.get({ templates: [], rules: [] });
  const projects = [...new Set(rules.map(label))];
  const box = $("templates");
  box.replaceChildren();
  const save = async () => messenger.storage.local.set({ templates });
  templates.forEach((t, i) => {
    const name = el("input", { type: "text", value: t.name, placeholder: T("tpl.name") });
    const proj = el("select", {}, [el("option", { value: "", textContent: T("tpl.allProjects") }), ...projects.map(p => el("option", { value: p, textContent: p }))]);
    proj.value = t.project || "";
    const subj = el("input", { type: "text", value: t.subject || "", placeholder: T("tpl.subject") });
    const body = el("textarea", { value: t.body || "", rows: 4, placeholder: T("tpl.body") });
    const del = el("button", { className: "del", textContent: "✕", title: T("tip.dismiss") });
    for (const [inp, k] of [[name, "name"], [proj, "project"], [subj, "subject"], [body, "body"]]) {
      inp.addEventListener("change", () => { t[k] = inp.value; save(); });
    }
    del.onclick = async () => { templates.splice(i, 1); await save(); renderTemplates(); };
    box.append(el("div", { className: "tpl" }, [el("div", { className: "tpl-row" }, [name, proj, del]), subj, body]));
    if (focusLast && i === templates.length - 1) setTimeout(() => name.select(), 0);
  });
  if (!templates.length) box.append(el("p", { className: "hint", textContent: T("tpl.none") }));
}
