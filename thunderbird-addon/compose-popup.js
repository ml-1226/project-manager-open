"use strict";
// Project Manager – compose toolbar: pick the project tag for the subject. Vibecoded by Martin Lukacin

(async () => {
  const $ = id => document.getElementById(id);
  const [tab] = await messenger.tabs.query({ active: true, currentWindow: true });
  const info = await messenger.runtime.sendMessage({ cmd: "composeInfo", tabId: tab.id });
  const lang = info?.lang || (await getLang());
  applyI18n(lang);
  const T = k => tr(lang, k);
  const show = subject => ($("subject").textContent = subject ? `„${subject}“` : T("cp.noSubject"));
  show(info?.subject);
  const list = $("list");
  const pick = async name => {
    const subject = await messenger.runtime.sendMessage({ cmd: "setComposeProject", tabId: tab.id, name });
    show(subject);
    window.close();
  };
  // templates + per-mail reminder
  const ex = await messenger.runtime.sendMessage({ cmd: "composeExtras", tabId: tab.id });
  const proj = info?.current || info?.suggested || "";
  const tpls = (ex?.templates || []).filter(t => !t.project || t.project === proj).sort((a, b) => (b.project ? 1 : 0) - (a.project ? 1 : 0));
  if (tpls.length) {
    $("tplSec").hidden = false;
    for (const t of tpls) {
      const b = document.createElement("button");
      b.className = "tpl";
      const span = document.createElement("span");
      span.textContent = `📄 ${t.name}`;
      b.append(span);
      if (t.project) {
        const s = document.createElement("small");
        s.textContent = t.project;
        b.append(s);
      }
      b.onclick = async () => {
        await messenger.runtime.sendMessage({ cmd: "insertTemplate", tabId: tab.id, id: t.id });
        window.close();
      };
      $("tpls").append(b);
    }
  }
  $("remind").value = ex?.remind == null ? "" : String(ex.remind);
  $("remind").onchange = e => messenger.runtime.sendMessage({ cmd: "setComposeRemind", tabId: tab.id, days: e.target.value === "" ? null : Number(e.target.value) });
  for (const p of info?.projects || []) {
    const b = document.createElement("button");
    if (p.name === info.current) b.className = "on";
    const dot = document.createElement("i");
    dot.style.background = p.color;
    const span = document.createElement("span");
    span.textContent = p.name;
    b.append(dot, span);
    if (p.name === info.suggested) {
      const s = document.createElement("small");
      s.textContent = T("cp.suggested");
      b.append(s);
    }
    b.onclick = () => pick(p.name);
    list.append(b);
  }
  if (!info?.projects?.length) {
    const p = document.createElement("p");
    p.className = "cp-sub";
    p.textContent = T("cp.noProjects");
    list.append(p);
  }
  const none = document.createElement("button");
  none.className = "none" + (info?.choice === "" ? " on" : "");
  none.textContent = T("cp.none");
  none.onclick = () => pick("");
  list.append(none);
})();
