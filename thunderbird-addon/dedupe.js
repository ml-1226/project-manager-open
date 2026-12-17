// Duplicate mails: scan a folder (with subfolders) or the whole account, show what would go, move it to the Trash.
const T = {
  sk: { title: "Duplicitné maily", scope: "Kde hľadať", folder: "Vybraný priečinok a podpriečinky", account: "Celý účet", help: "Ten istý mail (rovnaké Message-ID) viackrát – napr. kópie, ktoré robili staršie verzie doplnku. Ponechá sa jeden (prednostne v Odoslaných / Doručených), ostatné idú do Koša – dajú sa obnoviť.",
    scan: "Prehľadať", scanning: "Prehľadávam…", none: "Žiadne duplicity. ✓", found: "{n} duplicitných mailov", scanned: "Prehľadané: {m} mailov v {f} priečinkoch", del: "Presunúť do Koša ({n})", deleting: "Presúvam do Koša…", done: "Hotovo – {n} mailov je v Koši.", close: "Zavrieť" },
  en: { title: "Duplicate mails", scope: "Where to look", folder: "The selected folder and subfolders", account: "The whole account", help: "The same mail (same Message-ID) several times – e.g. copies made by older versions of the add-on. One stays (preferably in Sent / Inbox), the others go to the Trash – they can be restored.",
    scan: "Scan", scanning: "Scanning…", none: "No duplicates. ✓", found: "{n} duplicate mails", scanned: "Scanned: {m} mails in {f} folders", del: "Move to Trash ({n})", deleting: "Moving to Trash…", done: "Done – {n} mails are in the Trash.", close: "Close" },
};
const $ = id => document.getElementById(id);
let L = T.sk, ids = [];
const fmt = (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);

(async () => {
  const { catLang } = await messenger.storage.local.get("catLang");
  L = T[catLang === "en" ? "en" : "sk"];
  for (const k of ["title", "help"]) $(k).textContent = L[k];
  $("scopeL").textContent = L.scope; $("scan").textContent = L.scan; $("del").textContent = L.del; $("close").textContent = L.close;
  const folder = new URLSearchParams(location.search).get("f");
  const sel = $("scope");
  if (folder) sel.append(new Option(L.folder, folder));
  for (const a of await messenger.runtime.sendMessage({ cmd: "dedupeAccounts" })) sel.append(new Option(`${L.account}: ${a.name}`, a.id));
  $("close").onclick = () => window.close();
  $("scan").onclick = scan;
  $("del").onclick = del;
})();

async function scan() {
  $("result").hidden = true; $("del").hidden = true;
  $("state").textContent = L.scanning;
  $("scan").disabled = true;
  try {
    const r = await messenger.runtime.sendMessage({ cmd: "dedupeScan", folderId: $("scope").value });
    ids = r.remove;
    $("state").textContent = fmt(L.scanned, { m: r.scanned, f: r.folders });
    $("result").hidden = false;
    $("count").textContent = ids.length ? fmt(L.found, { n: ids.length }) : L.none;
    $("list").replaceChildren(...Object.entries(r.perFolder).sort((a, b) => b[1] - a[1]).map(([p, n]) => {
      const d = document.createElement("div");
      d.append(Object.assign(document.createElement("span"), { textContent: p }), Object.assign(document.createElement("b"), { textContent: n }));
      return d;
    }));
    $("list").hidden = !ids.length;
    $("del").hidden = !ids.length;
    $("del").textContent = fmt(L.del, { n: ids.length });
  } catch (e) {
    $("state").textContent = "⚠ " + (e.message || e);
  }
  $("scan").disabled = false;
}

async function del() {
  $("del").disabled = true; $("scan").disabled = true;
  $("state").textContent = L.deleting;
  try {
    const r = await messenger.runtime.sendMessage({ cmd: "dedupeDelete", ids });
    $("state").textContent = fmt(L.done, { n: r.deleted });
    $("del").hidden = true; $("result").hidden = true;
  } catch (e) {
    $("state").textContent = "⚠ " + (e.message || e);
  }
  $("scan").disabled = false; $("del").disabled = false;
}
