"use strict";
// Project Manager – send guard dialog. Vibecoded by Martin Lukacin

(async () => {
  const $ = id => document.getElementById(id);
  const id = new URLSearchParams(location.search).get("id");
  const d = await messenger.runtime.sendMessage({ cmd: "guardData", id });
  if (!d) return window.close();
  const sk = d.lang !== "en";
  const loc = sk ? "sk-SK" : "en-GB";
  const L = sk ? {
    title: "Mačka niečo zbadala pred odoslaním 🐾", rev: "Prikladáš starší dokument", revTxt: (a, b, from, date) => `„${a}“ – v projekte už existuje novšia verzia „${b}“ (${from}, ${date}).`,
    proj: "Projektový tag nesedí s príjemcami", projTxt: (t, s) => `V predmete je [${t}], ale príjemcovia patria skôr k projektu ${s}.`,
    send: "Odoslať aj tak", cancel: "Späť do mailu", retag: s => `Zmeniť tag na [${s}] a odoslať`,
  } : {
    title: "The cat noticed something before sending 🐾", rev: "You're attaching an older document", revTxt: (a, b, from, date) => `“${a}” – the project already has a newer version “${b}” (${from}, ${date}).`,
    proj: "Project tag doesn't match the recipients", projTxt: (t, s) => `The subject says [${t}], but the recipients rather belong to ${s}.`,
    send: "Send anyway", cancel: "Back to the mail", retag: s => `Change the tag to [${s}] and send`,
  };
  document.documentElement.lang = sk ? "sk" : "en";
  $("title").textContent = L.title;
  $("subject").textContent = d.subject;
  for (const it of d.issues) {
    const box = document.createElement("div");
    box.className = "w-item";
    const b = document.createElement("b");
    const p = document.createElement("div");
    p.className = "pm-hint";
    if (it.type === "rev") {
      b.textContent = `📎 ${L.rev}`;
      p.textContent = L.revTxt(it.name, it.newest, (it.from || "").replace(/\s*<.*$/, ""), new Date(it.date).toLocaleDateString(loc));
    } else {
      b.textContent = `🏷 ${L.proj}`;
      p.textContent = L.projTxt(it.tag, it.suggested);
    }
    box.append(b, p);
    $("list").append(box);
  }
  const answer = (ok, retag) => messenger.runtime.sendMessage({ cmd: "guardAnswer", id, ok, retag });
  const btn = (text, cls, fn) => {
    const x = document.createElement("button");
    x.textContent = text;
    if (cls) x.className = cls;
    x.onclick = fn;
    $("act").append(x);
    return x;
  };
  btn(L.cancel, "", () => answer(false));
  const proj = d.issues.find(i => i.type === "project");
  if (proj) btn(L.retag(proj.suggested), "", () => answer(true, proj.suggested));
  btn(L.send, "primary", () => answer(true)).focus();
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") answer(false);
  });
})();
