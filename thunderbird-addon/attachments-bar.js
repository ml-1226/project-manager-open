"use strict";
// Project Manager – attachment bar on top of the displayed mail (like Outlook). Vibecoded by Martin Lukacin

(async () => {
  const api = globalThis.messenger || globalThis.browser;
  if (document.getElementById("pm-att")) return;
  let d = null;
  // the displayed message is sometimes not known yet when the script starts – retry a few times
  for (let i = 0; i < 4 && !d; i++) {
    if (i) await new Promise(r => setTimeout(r, 400 * i));
    try {
      d = await api.runtime.sendMessage({ cmd: "attachmentsForDisplayed" });
    } catch (e) {
      d = null;
    }
    if (d && !d.items?.length) return;
  }
  if (!d?.items?.length) return;
  const sk = d.lang !== "en";
  const L = sk
    ? { one: "príloha", few: "prílohy", many: "príloh", saveAll: "Uložiť všetky", open: "Otvoriť", save: "Uložiť ako…", more: "+ ďalšie ({n})", less: "Menej", opening: "Otváram…" }
    : { one: "attachment", few: "attachments", many: "attachments", saveAll: "Save all", open: "Open", save: "Save as…", more: "+ {n} more", less: "Less", opening: "Opening…" };
  const n = d.items.length;
  const word = n === 1 ? L.one : n >= 2 && n <= 4 ? L.few : L.many;
  const fmtSize = b => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : b >= 1024 ? `${Math.round(b / 1024)} kB` : `${b} B`);
  const total = d.items.reduce((a, x) => a + x.size, 0);

  const KIND = [
    [/\.pdf$/i, "PDF", "#e5484d"], [/\.(xlsx?|xlsm|csv|ods)$/i, "XLS", "#1f9d55"], [/\.(docx?|odt|rtf)$/i, "DOC", "#2563eb"],
    [/\.(pptx?|odp)$/i, "PPT", "#ea580c"], [/\.(zip|7z|rar|gz|tar)$/i, "ZIP", "#6b7280"], [/\.(png|jpe?g|gif|bmp|webp|svg|tiff?)$/i, "IMG", "#9333ea"],
    [/\.(dwg|dxf)$/i, "DWG", "#0e7490"], [/\.(pfd|dz|pfdx)$/i, "PF", "#0f766e"], [/\.(ics)$/i, "ICS", "#5b5fc7"], [/\.(eml|msg)$/i, "MAIL", "#0891b2"],
    [/\.(txt|log|md)$/i, "TXT", "#64748b"],
  ];
  const kind = name => {
    for (const [re, label, color] of KIND) if (re.test(name)) return { label, color };
    const ext = (/\.([a-z0-9]{1,4})$/i.exec(name) || [, "FILE"])[1].toUpperCase();
    return { label: ext, color: "#64748b" };
  };
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const act = (partName, mode) => api.runtime.sendMessage({ cmd: "attachmentAction", msgId: d.msgId, partName, mode });

  const box = el("div");
  box.id = "pm-att";
  const head = el("div", "pm-att-head");
  head.append(el("span", "pm-att-clip", "📎"), el("b", "", `${n} ${word}`), el("span", "pm-att-total", fmtSize(total)));
  const spacer = el("span", "pm-att-sp");
  const all = el("button", "pm-att-all", `⬇ ${L.saveAll}`);
  all.addEventListener("click", () => act("", "all"));
  head.append(spacer, all);
  box.append(head);

  const grid = el("div", "pm-att-grid");
  for (const it of d.items) {
    const k = kind(it.name);
    const card = el("div", "pm-att-card");
    card.title = `${it.name} · ${fmtSize(it.size)}\n${L.open}`;
    const ic = el("span", "pm-att-ic", k.label);
    ic.style.background = k.color;
    const tx = el("span", "pm-att-tx");
    tx.append(el("span", "pm-att-name", it.name), el("span", "pm-att-size", fmtSize(it.size)));
    const save = el("button", "pm-att-save", "⬇");
    save.title = L.save;
    save.addEventListener("click", e => {
      e.stopPropagation();
      act(it.partName, "saveAs");
    });
    card.append(ic, tx, save);
    card.addEventListener("click", async () => {
      const sz = card.querySelector(".pm-att-size");
      sz.textContent = L.opening;
      try {
        await act(it.partName, "open");
      } finally {
        sz.textContent = fmtSize(it.size);
      }
    });
    grid.append(card);
  }
  box.append(grid);
  if (n > 6) {
    box.classList.add("pm-att-folded");
    const more = el("button", "pm-att-more", L.more.replace("{n}", n - 6));
    more.addEventListener("click", () => {
      const folded = box.classList.toggle("pm-att-folded");
      more.textContent = folded ? L.more.replace("{n}", n - 6) : L.less;
    });
    box.append(more);
  }
  const meeting = document.getElementById("pm-meeting");
  if (meeting) meeting.after(box);
  else document.body.prepend(box);
})();
