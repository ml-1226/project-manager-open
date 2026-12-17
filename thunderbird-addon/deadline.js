"use strict";
// Project Manager – add / edit a deadline (manually or from a mail). Vibecoded by Martin Lukacin

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const msgId = params.get("msg") ? Number(params.get("msg")) : null;
const key = params.get("key") || null;
let LANG = "sk";
const T = (k, v) => tr(LANG, k, v);
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return d; };

function chip(text, onClick, cls = "") {
  const b = document.createElement("button");
  b.className = "pc-chip " + cls;
  b.type = "button";
  b.textContent = text;
  b.onclick = onClick;
  return b;
}

async function init() {
  LANG = await getLang();
  applyI18n(LANG);
  const { theme = "auto" } = await messenger.storage.local.get({ theme: "auto" });
  document.documentElement.dataset.theme = theme;
  document.title = `Project Manager – ${T("dl.winTitle")}`;

  const data = await messenger.runtime.sendMessage({ cmd: "deadlineFormData", msgId, key }) || {};
  const loc = LANG === "en" ? "en-GB" : "sk-SK";

  $("project").replaceChildren(
    Object.assign(document.createElement("option"), { value: "", textContent: T("dl.noProject") }),
    ...(data.projects || []).map(p => Object.assign(document.createElement("option"), { value: p, textContent: p })));

  const ex = data.existing;
  if (ex) {
    $("title").value = ex.snippet || "";
    $("date").value = ex.date || "";
    $("time").value = ex.time || "";
    $("project").value = ex.project || "";
    $("note").value = ex.note || "";
    $("owner").value = ex.owner || (ex.manual ? "me" : "unknown");
    if (!ex.manual && ex.owner && !ex.ownerManual) {
      $("ownerWhy").hidden = false;
      $("ownerWhy").textContent = T("own.auto", { from: ex.from || "—" });
    }
    if (ex.hmid) {
      $("openMail").hidden = false;
      $("openMail").onclick = () => messenger.runtime.sendMessage({ cmd: "openMailByHmid", hmid: ex.hmid });
    }
  } else {
    $("date").value = iso(addDays(1));
    if (data.project) $("project").value = data.project;
  }
  if (data.subject) {
    $("fromMail").hidden = false;
    $("fromMail").textContent = `${T("dl.fromMail")} ${data.subject}`;
    if (!ex && !$("title").value) $("title").value = data.subject.replace(/^((re|fw|fwd|aw|odp)\s*:\s*)+/i, "");
  }

  // dates found in the mail
  if (data.suggestions?.length) {
    $("found").hidden = false;
    $("foundList").replaceChildren(...data.suggestions.map(s => chip(
      `${new Date(s.date + "T12:00:00").toLocaleDateString(loc, { weekday: "short", day: "numeric", month: "numeric" })} · ${s.snippet.slice(0, 60)}`,
      e => {
        $("date").value = s.date;
        if (!ex) $("title").value = s.snippet;
        document.querySelectorAll("#foundList .pc-chip").forEach(c => c.classList.remove("on"));
        e.currentTarget.classList.add("on");
      }, "pc-chip-wide")));
  }

  const friday = addDays((5 - new Date().getDay() + 7) % 7 || 7);
  const monthEnd = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0);
  $("quick").replaceChildren(
    chip(T("dl.qToday"), () => ($("date").value = iso(new Date()))),
    chip(T("dl.qTomorrow"), () => ($("date").value = iso(addDays(1)))),
    chip(T("dl.qFriday"), () => ($("date").value = iso(friday))),
    chip(T("dl.qNextWeek"), () => ($("date").value = iso(addDays(7)))),
    chip(T("dl.qMonthEnd"), () => ($("date").value = iso(monthEnd))),
  );

  $("cancel").onclick = () => window.close();
  $("save").onclick = async () => {
    if (!$("date").value) return $("date").focus();
    await messenger.runtime.sendMessage({
      cmd: "addDeadline",
      deadline: {
        key: ex?.key, date: $("date").value, time: $("time").value, title: $("title").value,
        project: $("project").value, note: $("note").value, owner: $("owner").value, subject: data.subject || ex?.subject || "", hmid: data.hmid || ex?.hmid || "",
      },
    });
    $("status").textContent = T("dl.saved");
    setTimeout(() => window.close(), 700);
  };
  $("title").focus();
}

init();
