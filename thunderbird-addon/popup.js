"use strict";
// Project Manager – toolbar panel: quick search, working hours / out of office, sync, analysis, tools.
// (Meetings, deadlines, waiting mail and projects live in the cat panel – not repeated here.)
// Vibecoded by Martin Lukacin

const $ = id => document.getElementById(id);
let LANG = "sk";
const T = (k, v) => tr(LANG, k, v);
const loc = () => (LANG === "en" ? "en-GB" : "sk-SK");
const send = (cmd, extra = {}) => messenger.runtime.sendMessage({ cmd, ...extra });
const label = r => r.name || r.keywords || r.senders || "project";

const ICONS = {
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  belloff: '<path d="M8.7 3A6 6 0 0 1 18 8a21 21 0 0 0 .6 5"/><path d="M17 17H3s3-2 3-9a4.67 4.67 0 0 1 .3-1.7"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/><path d="M2 2l20 20"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4"/>',
  zip: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M10 7h1M10 10h1M10 13h1M10 16h1"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  folder: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v7a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5z"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5L12 18l2.5-2.5"/>',
  bug: '<rect x="7" y="8" width="10" height="12" rx="5"/><path d="M12 8V5M9 5l1.5 1.5M15 5l-1.5 1.5M3 13h4M17 13h4M4 19l3-2M20 19l-3-2M4 7l3 2M20 7l-3 2"/>',
};

function svg(name, size = 18) {
  const s = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ""}</svg>`, "image/svg+xml").documentElement;
  const n = document.importNode(s, true);
  n.setAttribute("class", "pc-svg");
  return n;
}

function el(tag, props = {}, children = []) {
  const e = Object.assign(document.createElement(tag), props);
  children.forEach(c => e.appendChild(typeof c === "string" ? document.createTextNode(c) : c));
  return e;
}

const status = text => ($("status").textContent = text);
let st = null;

// ---------- do not disturb ----------

function renderDnd() {
  const on = st.dndUntil > Date.now();
  $("dndBtn").replaceChildren(svg(on ? "belloff" : "bell"));
  $("dndBtn").classList.toggle("on", on);
  $("dndBtn").title = T("pc.dnd");
  $("dndBanner").hidden = !on;
  if (on) $("dndBanner").textContent = "🔕 " + T("pc.dndOn", { t: new Date(st.dndUntil).toLocaleString(loc(), { weekday: "short", hour: "2-digit", minute: "2-digit" }) });
}

async function setDnd(until) {
  await send("setDnd", { until });
  st.dndUntil = until;
  $("dndMenu").hidden = true;
  renderDnd();
}

// ---------- working hours / out of office ----------

const fmtDate = iso => (iso ? new Date(iso + "T00:00:00").toLocaleDateString(loc()) : "");

function renderMood() {
  const m = st.mood;
  const map = { work: ["💼", "pop.mWork"], off: ["🌙", "pop.mOff"], sleep: ["😴", "pop.mSleep"], ooo: ["🌴", "pop.mOoo"] };
  $("moodEmo").textContent = map[m][0];
  $("moodTitle").textContent = T(map[m][1]);
  const days = (st.work.days || []).map(d => T("pop.wd" + d)).join(", ");
  $("moodSub").textContent = st.ooo.enabled
    ? T("pop.oooRange", { a: fmtDate(st.ooo.from) || "…", b: fmtDate(st.ooo.to) || "…" })
    : `${st.work.start}–${st.work.end} · ${days}`;
  $("oooBtn").textContent = st.ooo.enabled ? T("pop.oooOff") : T("pop.oooOn");
}

async function toggleOoo() {
  if (st.ooo.enabled) {
    await messenger.storage.local.set({ oooEnabled: false });
    status(T("pop.oooEnded"));
    return refresh();
  }
  const today = new Date();
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  $("oooFrom").value = st.ooo.from && st.ooo.from >= iso(today) ? st.ooo.from : iso(today);
  const wk = new Date(today);
  wk.setDate(wk.getDate() + 7);
  $("oooTo").value = st.ooo.to && st.ooo.to >= $("oooFrom").value ? st.ooo.to : iso(wk);
  $("oooForm").hidden = !$("oooForm").hidden;
}

async function saveOoo() {
  const from = $("oooFrom").value;
  const to = $("oooTo").value;
  if (from && to && to < from) return status(T("pop.badRange"));
  await messenger.storage.local.set({ oooEnabled: true, oooFrom: from, oooTo: to });
  $("oooForm").hidden = true;
  status(T("pop.oooSet"));
  refresh();
}

// ---------- sync ----------

function ago(t) {
  if (!t) return T("pop.never");
  const mins = Math.round((Date.now() - t) / 60000);
  const rtf = new Intl.RelativeTimeFormat(loc(), { numeric: "auto" });
  if (mins < 60) return rtf.format(-mins, "minute");
  if (mins < 48 * 60) return rtf.format(-Math.round(mins / 60), "hour");
  return rtf.format(-Math.round(mins / 1440), "day");
}

function renderSync() {
  $("autoSync").checked = !!st.autoSync;
  $("syncSub").textContent = `${T("pop.last", { t: ago(st.lastSync) })}${st.lastSync ? ` (${st.lastSyncHits || 0})` : ""} · ` +
    (st.autoSync ? T("pop.every", { n: st.syncMinutes }) : T("pop.manual"));
  $("syncBtn").disabled = !!st.syncing;
}

// ---------- retroactive analysis ----------

let anTimer;
function renderAnalyze() {
  const a = st.analyze;
  $("anDays").value = String(st.analyzeDays ?? 90);
  const running = a?.running;
  $("anBtn").disabled = !!running;
  $("anBar").hidden = !running;
  if (running) {
    $("anBar").firstElementChild.style.width = `${Math.round((100 * a.done) / Math.max(1, a.total))}%`;
    $("anSub").textContent = T("pop.anRunning", { d: a.done, t: a.total, n: a.mails });
    clearTimeout(anTimer);
    anTimer = setTimeout(refresh, 1500);
  } else if (a?.finished) {
    $("anSub").textContent = T("pop.anLast", { t: ago(a.finished), n: a.mails, d: a.newDeadlines || 0, m: a.newMeetings || 0 });
  }
}

async function analyze() {
  const days = Number($("anDays").value);
  await messenger.storage.local.set({ analyzeDays: days });
  $("anBtn").disabled = true;
  send("analyze", { days });
  setTimeout(refresh, 600);
}

// ---------- tools ----------

async function renderTools() {
  const { rules = [] } = await messenger.storage.local.get({ rules: [] });
  const tool = (icon, text, fn) => {
    const b = el("button", { title: text }, [svg(icon, 18), el("span", { textContent: text })]);
    b.onclick = fn;
    return b;
  };
  const sel = el("select", { id: "expSel" });
  rules.forEach((r, i) => sel.append(el("option", { value: String(i), textContent: label(r) })));
  const exp = el("button", { className: "pc-btn", textContent: T("pop.export") });
  exp.onclick = async () => {
    status(T("s.exporting"));
    const r = await send("exportProject", { index: Number(sel.value) });
    status(r?.error ? r.error : T("pop.exported"));
  };
  const kids = [
    tool("undo", T("pc.undo"), async () => {
      const r = await send("undo");
      status(r?.label ? T("s.undone", { label: r.label, n: r.undone }) : T("s.nothingUndo"));
    }),
    tool("archive", T("pop.archive"), async () => {
      status(T("s.archiving"));
      const n = await send("archiveNow");
      status(T("s.archived", { n: n ?? 0 }));
    }),
    tool("eye", T("pop.preview"), async () => {
      status(T("s.sorting"));
      const r = await send("preview", { resort: false });
      status(T("s.planned", { n: r?.plan?.length || 0 }));
    }),
    tool("cal", T("fx.ics"), async () => {
      const n = await send("exportIcs");
      status(T("fx.icsDone", { n: n ?? 0 }));
    }),
    tool("bug", T("opt.diag"), async () => { await send("openDiag"); window.close(); }),
  ];
  const snz = (await send("snoozedList")) || [];
  if (snz.length) {
    const loc2 = loc();
    const list = el("div", { className: "pc-snz" }, [el("div", { className: "pc-snz-h", textContent: `💤 ${T("fx.snoozed")} (${snz.length})` }),
      ...snz.slice(0, 6).map(s => {
        const b = el("button", { textContent: T("fx.unsnooze") });
        b.onclick = async () => { await send("unsnooze", { hmid: s.hmid }); renderTools(); };
        return el("div", { className: "pc-snz-r" }, [el("span", { textContent: s.subject || "—", title: s.subject }),
          el("small", { textContent: new Date(s.until).toLocaleString(loc2, { weekday: "short", hour: "2-digit", minute: "2-digit" }) }), b]);
      })]);
    kids.push(list);
  }
  if (rules.length) kids.push(el("div", { className: "pc-export" }, [sel, exp]));
  $("tools").replaceChildren(...kids);
}

// ---------- quick search ----------

let searchTimer;
async function quickSearch(q) {
  const box = $("results");
  if (q.trim().length < 2) {
    $("resultsWrap").hidden = true;
    $("home").hidden = false;
    return;
  }
  const res = (await send("search", { query: q })) || [];
  $("resultsWrap").hidden = false;
  $("home").hidden = true;
  box.replaceChildren(...res.slice(0, 8).map(r => {
    const row = el("div", { className: "pc-res" }, [
      el("b", { className: r.read ? "" : "unread", textContent: r.subject || "—" }),
      el("span", { className: "d", textContent: r.date ? new Date(r.date).toLocaleDateString(loc()) : "" }),
      el("div", { className: "m", textContent: `${r.author}${r.project ? " · 📁 " + r.project : r.folder ? " · " + r.folder : ""}` }),
    ]);
    row.onclick = async () => { await send("openMessage", { id: r.id }); window.close(); };
    return row;
  }));
  if (!res.length) box.append(el("div", { className: "pc-empty", textContent: T("pc.noResults") }));
}

async function openAdvanced() {
  await send("openSearch", { query: $("q").value.trim() });
  window.close();
}

// ---------- init ----------

async function refresh() {
  st = await send("status");
  renderDnd();
  renderMood();
  renderSync();
  renderAnalyze();
}

async function init() {
  LANG = await getLang();
  applyI18n(LANG);
  $("searchIcon").append(svg("search", 16));
  $("settingsBtn").append(svg("settings"));
  $("settingsBtn").title = T("pc.settings");
  $("settingsBtn").onclick = () => { messenger.runtime.openOptionsPage(); window.close(); };
  $("dndBtn").onclick = () => ($("dndMenu").hidden = !$("dndMenu").hidden);
  $("dnd1h").onclick = () => setDnd(Date.now() + 3600000);
  $("dndTomorrow").onclick = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(8, 0, 0, 0); setDnd(d.getTime()); };
  $("dndOff").onclick = () => setDnd(0);
  $("oooBtn").onclick = toggleOoo;
  $("oooSave").onclick = saveOoo;
  $("autoSync").onchange = async e => { await messenger.storage.local.set({ autoSync: e.target.checked }); refresh(); };
  $("syncBtn").onclick = async () => {
    $("syncBtn").disabled = true;
    status(T("s.sorting"));
    const r = await send("syncNow");
    status(r?.busy ? T("pop.busy") : T("s.processed", { n: r?.hits ?? 0 }));
    refresh();
  };
  $("anBtn").onclick = analyze;
  $("advBtn").onclick = openAdvanced;
  $("moreBtn").onclick = openAdvanced;
  $("q").addEventListener("input", e => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => quickSearch(e.target.value), 250);
  });
  $("q").addEventListener("keydown", e => {
    if (e.key === "Enter") {
      e.preventDefault();
      openAdvanced();
    } else if (e.key === "Escape" && e.target.value) {
      e.preventDefault();
      e.target.value = "";
      quickSearch("");
    }
  });
  await refresh();
  await renderTools();
  $("q").focus();
}

init();
