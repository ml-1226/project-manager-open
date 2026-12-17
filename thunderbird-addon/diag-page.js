// Project Manager – diagnostics page. Vibecoded by Martin Lukacin
"use strict";
(async () => {
  const $ = id => document.getElementById(id);
  const lang = await getLang();
  const sk = lang !== "en";
  const L = sk ? { title: "Diagnostika", sub: "Ak niečo nefunguje, klikni Kopírovať a pošli mi to.", copy: "📋 Kopírovať správu", save: "⬇ Uložiť JSON", clear: "Vymazať log",
    env: "Prostredie", counts: "Údaje", log: "Log (varovania a chyby)", copied: "Skopírované ✓", all: "Všetko", error: "Chyby", warn: "Varovania", none: "Žiadne chyby 🎉" }
    : { title: "Diagnostics", sub: "If something doesn't work, click Copy and send it to me.", copy: "📋 Copy report", save: "⬇ Save JSON", clear: "Clear log",
      env: "Environment", counts: "Data", log: "Log (warnings and errors)", copied: "Copied ✓", all: "All", error: "Errors", warn: "Warnings", none: "No errors 🎉" };
  for (const [id, k] of [["title", "title"], ["sub", "sub"], ["copy", "copy"], ["save", "save"], ["clear", "clear"], ["hEnv", "env"], ["hCounts", "counts"], ["hLog", "log"]]) $(id).textContent = L[k];
  let R = null;
  let lv = "all";
  const kv = (box, obj) => box.replaceChildren(...Object.entries(obj).flatMap(([k, v]) => [Object.assign(document.createElement("dt"), { textContent: k }),
    Object.assign(document.createElement("dd"), { textContent: typeof v === "object" ? JSON.stringify(v) : String(v) })]));
  const render = () => {
    kv($("env"), { "Add-on": R.addon, Thunderbird: R.thunderbird, OS: R.os, Language: R.language, "Time zone": R.timeZone, "Panel API": R.experiment ? "OK" : "missing",
      "Folder pane": R.pane ? JSON.stringify(R.pane) : "—", ...R.settings });
    kv($("counts"), R.counts);
    $("filter").replaceChildren(...["all", "error", "warn"].map(k => {
      const b = Object.assign(document.createElement("button"), { textContent: `${L[k]} ${k === "all" ? R.log.length : R.log.filter(x => x.level === k).length}`, className: lv === k ? "on" : "" });
      b.onclick = () => { lv = k; render(); };
      return b;
    }));
    const rows = R.log.filter(x => lv === "all" || x.level === lv).slice().reverse();
    $("log").replaceChildren(...(rows.length ? rows.map(x => {
      const tr = document.createElement("tr");
      tr.append(Object.assign(document.createElement("td"), { textContent: new Date(x.t).toLocaleString(sk ? "sk-SK" : "en-GB"), style: "white-space:nowrap" }),
        Object.assign(document.createElement("td"), { textContent: x.level, className: "lv-" + x.level }),
        Object.assign(document.createElement("td"), { textContent: x.text, className: "msg" }));
      return tr;
    }) : [Object.assign(document.createElement("tr"), { innerHTML: `<td class="pm-empty">${L.none}</td>` })]));
  };
  const load = async () => { R = await messenger.runtime.sendMessage({ cmd: "diagReport" }); render(); };
  $("copy").onclick = async () => {
    await navigator.clipboard.writeText("```json\n" + JSON.stringify(R, null, 2) + "\n```");
    $("copy").textContent = L.copied;
    setTimeout(() => ($("copy").textContent = L.copy), 1500);
  };
  $("save").onclick = () => {
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([JSON.stringify(R, null, 2)], { type: "application/json" })), download: "project-manager-diagnostics.json" });
    a.click();
  };
  $("refresh").onclick = load;
  $("clear").onclick = async () => { await messenger.runtime.sendMessage({ cmd: "diagClear" }); load(); };
  load();
})();
