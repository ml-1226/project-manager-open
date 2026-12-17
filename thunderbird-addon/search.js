"use strict";
// Project Manager – search page. Vibecoded by Martin Lukacin
// Operators: from: to: subject: body: project: has:attachment is:unread is:flagged after: before: "exact phrase"

const $ = id => document.getElementById(id);
let LANG = "sk";
const T = (k, v) => tr(LANG, k, v);
const loc = () => (LANG === "en" ? "en-GB" : "sk-SK");
const send = (cmd, extra = {}) => messenger.runtime.sendMessage({ cmd, ...extra });
const DAY = 86400000;

let meta = { projects: [] };
let results = [];
let sel = -1;
let seq = 0;
const toggles = { unread: false, flagged: false, attachment: false };
let hiTerms = [];

function el(tag, props = {}, children = []) {
  const e = Object.assign(document.createElement(tag), props);
  children.forEach(c => c != null && e.appendChild(typeof c === "string" ? document.createTextNode(c) : c));
  return e;
}

const isoDay = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// ---------- query parsing ----------

const OPS = { from: "from", od: "from", to: "to", komu: "to", subject: "subject", predmet: "subject", body: "body", telo: "body" };

function parse(q) {
  const out = { terms: [], project: "", after: "", before: "", unread: false, flagged: false, attachment: false };
  const re = /(-?)(\w+:)?("([^"]*)"|\S+)/g;
  let m;
  while ((m = re.exec(q))) {
    const op = (m[2] || "").slice(0, -1).toLowerCase();
    const val = m[4] != null ? m[4] : m[3];
    if (!val) continue;
    if (op === "has" && /^att|^pr[ií]l/i.test(val)) out.attachment = true;
    else if (op === "is" && /^(unread|nepre)/i.test(val)) out.unread = true;
    else if (op === "is" && /^(flag|star|ozna)/i.test(val)) out.flagged = true;
    else if (op === "project" || op === "projekt") out.project = val;
    else if (op === "after" || op === "po" || op === "od_dna") out.after = val;
    else if (op === "before" || op === "pred") out.before = val;
    else if (OPS[op]) out.terms.push({ field: OPS[op], value: val });
    else out.terms.push({ field: null, value: m[2] ? m[0] : val });
  }
  return out;
}

function params() {
  const p = parse($("q").value);
  const field = $("field").value;
  const terms = p.terms.map(t => ({ field: t.field || field, value: t.value }));
  let from = p.after;
  let to = p.before;
  const w = $("when").value;
  if (w === "custom") {
    from = from || $("dFrom").value;
    to = to || $("dTo").value;
  } else if (w) {
    const d = new Date(Date.now() - (Number(w) - 1) * DAY);
    from = from || isoDay(d);
  }
  const project = p.project
    ? (meta.projects.find(x => x.name.toLowerCase() === p.project.toLowerCase())?.name || p.project)
    : $("project").value;
  hiTerms = terms.map(t => t.value.toLowerCase()).filter(Boolean);
  return { terms, project, from, to, unread: toggles.unread || p.unread, flagged: toggles.flagged || p.flagged,
    attachment: toggles.attachment || p.attachment, limit: 400 };
}

// ---------- rendering ----------

function highlight(text) {
  const frag = document.createDocumentFragment();
  const s = String(text || "");
  if (!hiTerms.length) {
    frag.append(s);
    return frag;
  }
  const esc = hiTerms.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).sort((a, b) => b.length - a.length);
  const re = new RegExp(`(${esc.join("|")})`, "gi");
  let last = 0;
  let m;
  while ((m = re.exec(s))) {
    if (m.index > last) frag.append(s.slice(last, m.index));
    frag.append(el("mark", { textContent: m[0] }));
    last = m.index + m[0].length;
    if (!m[0].length) re.lastIndex++;
  }
  frag.append(s.slice(last));
  return frag;
}

function chip(name) {
  const p = meta.projects.find(x => x.name === name);
  const c = el("span", { className: "sr-chip" }, [el("i", { style: `background:${p?.color || "#6b7280"}` }), name]);
  return c;
}

function groupOf(t) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const d = today.getTime();
  if (t >= d) return T("sr.gToday");
  if (t >= d - DAY) return T("sr.gYesterday");
  if (t >= d - 6 * DAY) return T("sr.gWeek");
  if (t >= d - 30 * DAY) return T("sr.gMonth");
  return new Date(t).getFullYear() === today.getFullYear() ? T("sr.gYear") : String(new Date(t).getFullYear());
}

function fmtDate(t) {
  const d = new Date(t);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return d.toLocaleTimeString(loc(), { hour: "2-digit", minute: "2-digit" });
  return d.toLocaleDateString(loc(), { day: "numeric", month: "short", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}

function renderList() {
  const list = $("list");
  list.replaceChildren();
  if (!results.length) {
    list.append(el("div", { className: "sr-empty" }, [el("img", { src: "cat.svg" }), T($("q").value.trim() ? "sr.none" : "sr.start")]));
    return;
  }
  let group = "";
  results.forEach((r, i) => {
    const g = groupOf(r.date);
    if (g !== group) {
      group = g;
      list.append(el("div", { className: "sr-grp", textContent: g }));
    }
    const row = el("div", { className: "sr-row" + (r.read ? "" : " unread") + (i === sel ? " sel" : "") }, [
      el("span", { className: "u" }),
      el("span", { className: "s", title: r.subject }, [highlight(r.subject || T("sr.noSubject")), r.flagged ? " ⭐" : ""]),
      el("span", { className: "d", textContent: fmtDate(r.date) }),
      el("div", { className: "a" }, [el("span", { className: "who", title: r.author }, [highlight(r.author)]), ...r.projects.slice(0, 2).map(chip),
        el("span", { className: "fl", textContent: r.projects.length ? "" : `· ${r.folder}`, title: r.folderPath })]),
    ]);
    row.dataset.i = String(i);
    row.onclick = () => select(i);
    row.ondblclick = () => openMsg(r);
    list.append(row);
  });
}

async function select(i, scroll) {
  if (i < 0 || i >= results.length) return;
  sel = i;
  for (const row of $("list").querySelectorAll(".sr-row")) row.classList.toggle("sel", Number(row.dataset.i) === i);
  const rowEl = $("list").querySelector(`.sr-row[data-i="${i}"]`);
  if (scroll && rowEl) rowEl.scrollIntoView({ block: "nearest" });
  const r = results[i];
  $("prevEmpty").hidden = true;
  $("prevBody").hidden = false;
  document.querySelector(".sr-main").classList.add("show-prev");
  $("pSubject").replaceChildren(highlight(r.subject || T("sr.noSubject")));
  $("pMeta").replaceChildren(
    el("div", {}, [el("b", { textContent: T("sr.from") + " " }), highlight(r.author)]),
    el("div", {}, [el("b", { textContent: T("sr.to") + " " }), highlight(r.recipients)]),
    el("div", {}, [el("b", { textContent: T("sr.date") + " " }), new Date(r.date).toLocaleString(loc(), { dateStyle: "full", timeStyle: "short" })]),
    el("div", {}, [el("b", { textContent: T("sr.folder") + " " }), r.folderPath || r.folder, " ", ...r.projects.map(chip)]),
  );
  $("pText").textContent = "…";
  $("pAtt").replaceChildren();
  const my = ++seq;
  const prev = await send("searchPreview", { id: r.id });
  if (my !== seq) return;
  $("pText").replaceChildren(highlight(prev?.text || T("sr.noText")));
  $("pAtt").replaceChildren(...(prev?.attachments || []).map(a => el("span", { className: "sr-chip", textContent: `📎 ${a.name}` })));
  const firstMark = $("pText").querySelector("mark");
  $("pText").scrollTop = firstMark ? Math.max(0, firstMark.offsetTop - $("pText").offsetTop - 60) : 0;
}

async function openMsg(r) {
  await send("openMessage", { id: r.id });
}

// ---------- search ----------

let timer;
let runId = 0;
async function search(saveHistory) {
  const p = params();
  const my = ++runId;
  const empty = !p.terms.length && !p.project && !p.from && !p.to && !p.unread && !p.flagged && !p.attachment;
  if (empty) {
    results = [];
    sel = -1;
    $("meta").replaceChildren(T("sr.hint"));
    renderList();
    return;
  }
  $("meta").replaceChildren(el("span", { className: "sr-spin" }), T("sr.searching"));
  // instant results from the header index, then the full search (incl. mail text) replaces them
  try {
    const fast = await send("searchFast", { params: p });
    if (my !== runId) return;
    if (fast?.ready && fast.results?.length) {
      results = fast.results;
      sel = -1;
      renderList();
      $("meta").replaceChildren(el("span", { className: "sr-spin" }), T("sr.fast", { n: fast.total }));
    }
  } catch (e) {
    /* index not available */
  }
  let res;
  try {
    res = await send("searchAdvanced", { params: p });
  } catch (e) {
    res = { results: [], total: 0, error: String(e) };
  }
  if (my !== runId) return;
  results = res?.results || [];
  sel = -1;
  const shown = results.length < (res?.total || 0) ? T("sr.shown", { n: results.length }) : "";
  $("meta").replaceChildren(T("sr.count", { n: res?.total || 0, ms: res?.ms ?? 0 }) + (shown ? ` · ${shown}` : ""));
  renderList();
  $("prevEmpty").hidden = false;
  $("prevBody").hidden = true;
  if (results.length) select(0);
  if (saveHistory && $("q").value.trim()) remember($("q").value.trim());
  updateStar();
  history.replaceState(null, "", `?q=${encodeURIComponent($("q").value)}`);
}

const schedule = (ms = 350) => {
  clearTimeout(timer);
  timer = setTimeout(() => search(false), ms);
};

async function remember(q) {
  const { searchHistory = [] } = await messenger.storage.local.get({ searchHistory: [] });
  const h = [q, ...searchHistory.filter(x => x !== q)].slice(0, 10);
  await messenger.storage.local.set({ searchHistory: h });
  renderRecent(h);
}

function renderRecent(h) {
  $("recent").replaceChildren(...(h || []).map(q => {
    const b = el("button", { textContent: `🕘 ${q}` });
    b.onclick = () => {
      $("q").value = q;
      search(true);
    };
    return b;
  }));
}

// ---------- saved searches ----------

const curState = () => ({ q: $("q").value.trim(), field: $("field").value, project: $("project").value, when: $("when").value,
  from: $("dFrom").value, to: $("dTo").value, ...toggles });
const sameState = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let savedList = [];

function updateStar() {
  const on = savedList.some(s => sameState(s.state, curState()));
  $("starBtn").textContent = on ? "★" : "☆";
  $("starBtn").classList.toggle("on", on);
}

function applyState(st) {
  $("q").value = st.q || "";
  $("field").value = st.field || "any";
  $("project").value = st.project || "";
  $("when").value = st.when || "";
  $("dFrom").value = st.from || "";
  $("dTo").value = st.to || "";
  $("dates").hidden = st.when !== "custom";
  for (const [id, k] of [["tUnread", "unread"], ["tFlag", "flagged"], ["tAtt", "attachment"]]) {
    toggles[k] = !!st[k];
    $(id).classList.toggle("on", toggles[k]);
  }
  search(true);
}

function renderSaved() {
  $("saved").replaceChildren(...savedList.map(s => {
    const b = el("button", { className: "sr-saved", textContent: `⭐ ${s.name}`, title: s.state.q });
    b.onclick = () => applyState(s.state);
    b.oncontextmenu = async e => {
      e.preventDefault();
      savedList = savedList.filter(x => x !== s);
      await messenger.storage.local.set({ savedSearches: savedList });
      renderSaved();
      updateStar();
    };
    return b;
  }));
}

async function toggleStar() {
  const st = curState();
  const ex = savedList.find(s => sameState(s.state, st));
  if (ex) savedList = savedList.filter(s => s !== ex);
  else {
    const name = st.q || [st.project, st.unread && T("sr.unread"), st.attachment && "📎"].filter(Boolean).join(" ") || T("sr.title");
    savedList.push({ name: name.slice(0, 40), state: st });
  }
  await messenger.storage.local.set({ savedSearches: savedList.slice(-20) });
  renderSaved();
  updateStar();
}

function renderHelp() {
  const rows = [
    ["from:jan", "sr.hFrom"], ["to:elia", "sr.hTo"], ["subject:offer", "sr.hSubject"], ["body:\"grid code\"", "sr.hBody"],
    ["project:Hill Wind Farm", "sr.hProject"], ["has:attachment", "sr.hAtt"], ["is:unread  is:flagged", "sr.hIs"],
    ["after:2026-01-01  before:2026-06-30", "sr.hDate"], ["\"exact phrase\"", "sr.hPhrase"],
  ];
  $("help").replaceChildren(el("div", { innerHTML: T("sr.helpIntro") }),
    el("table", {}, rows.map(([c, k]) => el("tr", {}, [el("td", {}, [el("code", { textContent: c })]), el("td", { textContent: T(k) })]))));
}

// ---------- init ----------

async function init() {
  LANG = await getLang();
  applyI18n(LANG);
  document.title = `Project Manager – ${T("sr.title")}`;
  $("sIcon").append(new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>', "image/svg+xml").documentElement);
  meta = (await send("searchMeta")) || meta;
  const ps = $("project");
  ps.append(el("option", { value: "", textContent: T("sr.allProjects") }), el("option", { value: "__none", textContent: T("sr.noProject") }),
    ...meta.projects.map(p => el("option", { value: p.name, textContent: p.name })));
  renderHelp();
  const { searchHistory = [] } = await messenger.storage.local.get({ searchHistory: [] });
  renderRecent(searchHistory);
  savedList = (await messenger.storage.local.get({ savedSearches: [] })).savedSearches;
  renderSaved();
  $("starBtn").onclick = toggleStar;

  $("helpBtn").onclick = () => ($("help").hidden = !$("help").hidden);
  $("q").addEventListener("input", () => schedule());
  $("q").addEventListener("keydown", e => {
    if (e.key === "Enter") {
      clearTimeout(timer);
      search(true);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      $("list").focus();
      select(Math.max(0, sel), true);
    }
  });
  $("list").addEventListener("keydown", e => {
    if (e.key === "ArrowDown") { e.preventDefault(); select(Math.min(results.length - 1, sel + 1), true); }
    else if (e.key === "ArrowUp") { e.preventDefault(); if (sel <= 0) $("q").focus(); else select(sel - 1, true); }
    else if (e.key === "Enter" && results[sel]) openMsg(results[sel]);
  });
  for (const id of ["field", "project", "dFrom", "dTo"]) $(id).addEventListener("change", () => schedule(50));
  $("when").addEventListener("change", () => {
    $("dates").hidden = $("when").value !== "custom";
    schedule(50);
  });
  for (const [id, key] of [["tUnread", "unread"], ["tFlag", "flagged"], ["tAtt", "attachment"]]) {
    $(id).onclick = () => {
      toggles[key] = !toggles[key];
      $(id).classList.toggle("on", toggles[key]);
      schedule(50);
    };
  }
  $("reset").onclick = () => {
    $("q").value = "";
    $("field").value = "any";
    $("project").value = "";
    $("when").value = "";
    $("dates").hidden = true;
    for (const k of Object.keys(toggles)) toggles[k] = false;
    document.querySelectorAll(".sr-tg").forEach(b => b.classList.remove("on"));
    search(false);
    $("q").focus();
  };
  $("pOpen").onclick = () => results[sel] && openMsg(results[sel]);
  $("pFolder").onclick = () => results[sel] && send("openInFolder", { id: results[sel].id });
  $("back").onclick = () => document.querySelector(".sr-main").classList.remove("show-prev");
  messenger.runtime.onMessage.addListener(msg => {
    if (msg?.cmd === "searchSetQuery") {
      $("q").value = msg.query || "";
      search(true);
    }
  });

  const q = new URLSearchParams(location.search).get("q") || "";
  $("q").value = q;
  if (q) search(true);
  else {
    $("meta").replaceChildren(T("sr.hint"));
    renderList();
  }
  $("q").focus();
}

init();
