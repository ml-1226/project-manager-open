// "Data check": finds problems in the user's own data and offers a fix for each – duplicate tasks / inputs / projects, tasks without a project,
// records of a deleted project, broken links between records and links to files that are gone. Nothing changes until the user clicks a fix;
// every fix is an ordinary record change (Undo button in the toast, removed records also wait in the Trash). Files on disk are never touched.
// Pure logic (and its tests): logic.js. The disk check (file_stats) runs when the page opens and on "Check again".
import { analyze, damage, mergeTasksPlan, removeInputsPlan, assignPlan, removeRowsPlan, cleanLinksPlan, clearFieldPlan, fileRefs, missingFiles, locate, relinkPlan, baseName } from "./logic.js";

export default sdk => {
  const { html, useState, useEffect, useMemo, useRef, api, t, dialog } = sdk;
  const rank = (...a) => sdk.suggest.rankByWords(...a);
  const ignoredOf = d => new Set(Array.isArray(d.settings?.dataCheckIgnore) ? d.settings.dataCheckIgnore : []);
  const saveIgnore = list => window.pm.saveSettings({ dataCheckIgnore: [...new Set(list)].slice(-500) });
  const colName = c => { const k = "dk_" + c; const v = t(k); return v && v !== k ? v : c; };
  const recName = r => r.title || r.name || r.note || r.code || r.id;

  // ---------- disk check: which linked files / folders are gone, where they may have moved to ----------
  async function diskCheck(data) {
    const refs = fileRefs(data);
    const stats = [];
    for (let i = 0; i < refs.length; i += 2000) stats.push(...((await api.call("file_stats", { paths: refs.slice(i, i + 2000).map(r => r.path) })) || []));
    const miss = missingFiles(refs, stats);
    // a moved file is usually still somewhere in the project folder: one scan per project that has something missing
    const byProject = new Map(data.projects.map(p => [p.id, p]));
    const folderOk = new Set(stats.filter(s => s.exists && s.dir).map(s => String(s.path).toLowerCase()));
    const found = new Map();
    let n = 0;
    for (const pid of new Set(miss.filter(m => m.refKind !== "folder").map(m => m.projectId).filter(Boolean))) {
      const fp = byProject.get(pid)?.folderPath;
      if (!fp || !folderOk.has(String(fp).toLowerCase()) || n++ >= 12) continue;
      try { found.set(pid, ((await api.call("scan_folder", { path: fp, exts: null }))?.files || []).map(f => f?.path).filter(Boolean)); } catch { /* no suggestion */ }
    }
    return { checked: refs.length, miss: miss.map(m => ({ ...m, cand: m.refKind === "folder" ? "" : locate(m.path, found.get(m.projectId) || []) })) };
  }

  // ---------- the page ----------
  function Page({ data, actions }) {
    const proj = useMemo(() => new Map(data.projects.map(p => [p.id, p])), [data.projects]);
    const ignored = ignoredOf(data);
    const [disk, setDisk] = useState({ run: true, miss: [], checked: 0, err: "" });
    const live = useRef(true);
    const dataRef = useRef(data); dataRef.current = data;
    const check = async () => {
      setDisk(d => ({ ...d, run: true, err: "" }));
      try { const r = await diskCheck(dataRef.current); live.current && setDisk({ run: false, err: "", ...r }); }
      catch (e) { live.current && setDisk({ run: false, miss: [], checked: 0, err: String(e?.message || e) }); }
    };
    useEffect(() => { live.current = true; check(); return () => { live.current = false; }; }, []); // eslint-disable-line
    const all = useMemo(() => analyze(data, rank), [data]);
    const plain = all.filter(f => !ignored.has(f.key));
    // a file finding disappears as soon as its record no longer holds that link (relinked / removed)
    const files = disk.miss.filter(m => !ignored.has(m.key) && fileRefs(data).some(r => r.key === m.key.slice(3) && r.path === m.path));
    const nIgnored = all.filter(f => ignored.has(f.key)).length + disk.miss.filter(m => ignored.has(m.key)).length;
    const [pick, setPick] = useState({});   // key → chosen project id

    const run = async (p, msg) => {
      try {
        for (const u of p.up) await api.upsert(u.col, u.items);
        for (const r of p.rm) await api.remove(r.col, r.ids);
        await actions.refresh();
        if (p.rm.length) await new Promise(r => setTimeout(r, 700));   // the Trash module shows its own toast 600 ms after a delete – ours (it undoes the whole fix) must come last
        // Undo by button and by Ctrl+Z are the same entry and put back the whole fix (relinks and removed rows), not only the trash batch
        sdk.undo.undoToast(actions, "✓ " + msg, "↶ " + t("dkUndo"), msg, async () => { for (const b of p.back) await api.upsert(b.col, b.items); return true; });
      } catch (e) { actions.toast("⚠ " + String(e?.message || e)); }
    };
    const ignore = f => saveIgnore([...ignored, f.key]).then(() => actions.refresh());
    const restore = () => saveIgnore([]).then(() => actions.refresh());
    const pname = id => proj.get(id)?.name || t("dkNoProject");
    const chosen = (f, def) => pick[f.key] ?? def ?? "";
    const projSelect = (f, def, empty) => html`<select className="dkc-sel" value=${chosen(f, def)} onChange=${e => setPick(p => ({ ...p, [f.key]: e.target.value }))}>
      <option value="">${empty || t("dkChoose")}</option>${data.projects.filter(p => p.status !== "done").map(p => html`<option key=${p.id} value=${p.id}>${p.name}</option>`)}</select>`;
    const Ign = ({ f }) => html`<button className="ghost sm" title=${t("dkIgnoreT")} onClick=${() => ignore(f)}>${t("dkIgnore")}</button>`;
    const Row = ({ f, children, buttons }) => html`<div className="row dkc-row">
      <div className="row-tx">${children}</div><div className="dkc-btn">${buttons}<${Ign} f=${f} /></div></div>`;

    const relink = async (f, np) => run(relinkPlan(data, f, np), np ? t("dkRelinked") : t("dkLinkGone"));
    const locateFile = async f => {
      const def = f.path.replace(/[\\/][^\\/]*$/, "");
      const p = f.refKind === "folder" ? await window.pm.pickFolder(def) : await window.pm.pickFile(def);
      if (p) relink(f, p);
    };

    const view = f => {
      if (f.kind === "dupTask") return html`<${Row} key=${f.key} f=${f} buttons=${html`<button className="primary sm" onClick=${() => run(mergeTasksPlan(data, f), t("dkMerged", { n: f.drop.length }))}>${t("dkMerge")}</button>`}>
        <b>${f.title}</b> <span className="muted">${pname(f.projectId)}${f.keep.due ? " · " + sdk.util.fmtDate(f.keep.due) : ""}</span>
        <small>${t("dkDupTaskD", { n: f.drop.length + 1 })}</small><//>`;
      if (f.kind === "dupInput") return html`<${Row} key=${f.key} f=${f} buttons=${f.drop.length
        ? html`<button className="primary sm" onClick=${() => run(removeInputsPlan(f), t("dkRemoved", { n: f.drop.length }))}>${t("dkRemoveEmpty")}</button>`
        : html`<button className="sm" onClick=${() => actions.go({ view: "project", projectId: f.projectId, tab: "inputs" })}>${t("dkOpenProject")}</button>`}>
        <b>${f.title}</b> <span className="muted">${pname(f.projectId)}</span>
        <small>${f.drop.length ? t("dkDupInputEmpty") : t("dkDupInputFull")}${f.drop.length && f.manual ? " " + t("dkDupInputMore") : ""}</small><//>`;
      if (f.kind === "dupProject") return html`<${Row} key=${f.key} f=${f} buttons=${f.rows.slice(0, 2).map((p, i) => html`<button key=${p.id} className="sm" onClick=${() => actions.go({ view: "project", projectId: p.id })}>${t("dkOpenN", { n: i + 1 })}</button>`)}>
        <b>${f.title}</b><small>${t("dkDupProjectD", { n: f.rows.length })}</small><//>`;
      if (f.kind === "noProject") return html`<${Row} key=${f.key} f=${f} buttons=${html`${projSelect(f, f.suggest)}<button className="primary sm" disabled=${!chosen(f, f.suggest)} onClick=${() => run(assignPlan({ col: "tasks", rows: [f.task] }, chosen(f, f.suggest)), t("dkAssigned", { n: 1 }))}>${t("dkAssign")}</button>`}>
        <b>${f.title}</b>${f.suggest && chosen(f, f.suggest) === f.suggest ? html` <small className="dkc-sug">✨ ${t("dkSuggested")}</small>` : ""}<//>`;
      if (f.kind === "orphan") {
        const d = chosen(f, "");
        return html`<${Row} key=${f.key} f=${f} buttons=${html`${projSelect(f, "")}<button className="primary sm" disabled=${!d} onClick=${() => run(assignPlan(f, d), t("dkAssigned", { n: f.rows.length }))}>${t("dkAssign")}</button>
          ${f.col === "tasks" && html`<button className="sm" onClick=${() => run(assignPlan(f, ""), t("dkAssigned", { n: f.rows.length }))}>${t("dkNoProjectBtn")}</button>`}
          <button className="sm danger" onClick=${async () => (await dialog.ask(t("dkRemoveQ", { n: f.rows.length }))) && run(removeRowsPlan(f), t("dkRemoved", { n: f.rows.length }))}>${t("dkDelete")}</button>`}>
          <b>${f.rows.length}× ${colName(f.col)}</b> <span className="muted">${t("dkOrphanD")}</span>
          <small>${f.rows.slice(0, 3).map(recName).join(", ")}${f.rows.length > 3 ? " +" + (f.rows.length - 3) : ""}</small><//>`;
      }
      if (f.kind === "deadLink") return html`<${Row} key=${f.key} f=${f} buttons=${html`<button className="primary sm" onClick=${() => run(cleanLinksPlan(data, f), t("dkCleaned", { n: f.rows.length }))}>${t("dkClean")}</button>`}>
        <b>${f.rows.length}× ${colName(f.col)}</b> <span className="muted">${t("dkDeadLinkD")}</span><small>${f.rows.slice(0, 3).map(recName).join(", ")}</small><//>`;
      if (f.kind === "badTask") return html`<${Row} key=${f.key} f=${f} buttons=${html`<button className="primary sm" onClick=${() => run(clearFieldPlan(f), t("dkCleaned", { n: f.rows.length }))}>${f.field === "taskId" ? t("dkUnlinkHours") : t("dkUnlinkAfter")}</button>`}>
        <b>${f.rows.length}× ${colName(f.col)}</b> <span className="muted">${f.field === "taskId" ? t("dkBadTaskHours") : t("dkBadTaskAfter")}</span><small>${f.rows.slice(0, 3).map(recName).join(", ")}</small><//>`;
      return null;
    };

    const fileRow = f => html`<${Row} key=${f.key} f=${f} buttons=${html`
      ${f.cand && html`<button className="primary sm" title=${f.cand} onClick=${() => relink(f, f.cand)}>${t("dkUseFound")}</button>`}
      <button className="sm" onClick=${() => locateFile(f)}>${t("dkLocate")}</button>
      <button className="sm" title=${t("dkForgetT")} onClick=${() => relink(f, null)}>${f.refKind === "folder" ? t("dkForgetFolder") : t("dkForget")}</button>`}>
      <b>${f.refKind === "folder" ? "📁 " : ""}${baseName(f.path) || f.path}</b> <span className="muted">${f.label}</span>
      <small className="dkc-path" title=${f.path}>${f.path}</small>
      ${f.cand && html`<small className="dkc-sug" title=${f.cand}>✨ ${t("dkFoundAt")} ${f.cand}</small>`}<//>`;

    const sections = [
      { id: "files", title: t("dkSecFiles"), list: files, render: fileRow },
      { id: "dup", title: t("dkSecDup"), list: plain.filter(f => ["dupTask", "dupInput", "dupProject"].includes(f.kind)) },
      { id: "broken", title: t("dkSecBroken"), list: plain.filter(f => ["orphan", "deadLink", "badTask"].includes(f.kind)) },
      { id: "np", title: t("dkSecNoProject"), list: plain.filter(f => f.kind === "noProject") },
    ];
    const total = sections.reduce((s, x) => s + x.list.length, 0);
    const accept = plain.filter(f => f.kind === "noProject" && f.suggest && pick[f.key] === undefined);
    const acceptAll = async () => {
      const by = new Map();
      for (const f of accept) by.set(f.suggest, [...(by.get(f.suggest) || []), f.task]);
      const p = { up: [], rm: [], back: [] };
      for (const [pid, rows] of by) { const x = assignPlan({ col: "tasks", rows }, pid); p.up.push(...x.up); p.back.push(...x.back); }
      await run(p, t("dkAssigned", { n: accept.length }));
    };

    return html`<div className="page dkc-page">
      <div className="page-head"><h1>🩺 ${t("dkTitle")}</h1>
        <button className="ghost" disabled=${disk.run} onClick=${check}>${disk.run ? "⏳" : "↻"} ${t("dkAgain")}</button></div>
      <p className="muted dkc-lead">${t("dkLead")}</p>
      ${disk.err && html`<p className="late">${t("dkDiskErr", { msg: disk.err })}</p>`}
      ${!total && !disk.run && html`<section className="panel dkc-ok"><b>✓ ${t("dkAllOk")}</b><small className="muted">${t("dkChecked", { n: disk.checked, t: data.tasks.length, p: data.projects.length })}</small></section>`}
      ${disk.run && html`<p className="muted">⏳ ${t("dkRunning")}</p>`}
      ${sections.filter(s => s.list.length).map(s => html`<section className="panel" key=${s.id}>
        <h2>${s.title} <em>${s.list.length}</em>${s.id === "np" && accept.length > 1 ? html`<span className="sp"></span><button className="sm" onClick=${acceptAll}>✨ ${t("dkAcceptAll", { n: accept.length })}</button>` : ""}</h2>
        <div className="rows">${s.list.slice(0, 60).map(s.render || view)}</div>
        ${s.list.length > 60 && html`<small className="muted">${t("dkMore", { n: s.list.length - 60 })}</small>`}
      </section>`)}
      ${nIgnored > 0 && html`<p className="muted dkc-ign">${t("dkIgnored", { n: nIgnored })} <button className="linklike" onClick=${restore}>${t("dkRestore")}</button></p>`}
      <p className="muted dkc-never">${t("dkNever")}</p>
    </div>`;
  }

  // ---------- Today: only real damage (duplicates, dead links) – tasks without a project are a normal state ----------
  function Card({ data, actions }) {
    if (data.settings?.dataCheckToday === false) return null;
    const ig = ignoredOf(data);
    const list = analyze(data, rank).filter(f => !ig.has(f.key));
    const n = damage(list);
    if (!n) return null;
    return html`<section className="panel dkc-card"><h2>🩺 ${t("dkCardT")} <em>${n}</em></h2>
      <p className="muted dkc-cd">${t("dkCardD")}</p>
      <button className="sm primary" onClick=${() => actions.go({ view: "datacheck" })}>${t("dkCardGo")}</button></section>`;
  }

  function Settings({ data }) {
    const on = data.settings?.dataCheckToday !== false;
    return html`<section className="panel"><h2>🩺 ${t("dkTitle")}</h2>
      <label className="inl"><input type="checkbox" checked=${on} onChange=${e => window.pm.saveSettings({ dataCheckToday: e.target.checked })} /> ${t("dkSetToday")}</label>
      <small className="muted">${t("dkSetHelp")}</small></section>`;
  }

  return {
    id: "datacheck",
    order: 43,
    nav: { section: "tools", order: 62, icon: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4", label: "dkTitle", desc: "dkNavDesc", view: Page },
    today: [{ order: 43, view: Card }],
    settings: [{ order: 38, view: Settings }],
    commands: a => [{ id: "dk-open", icon: "🩺", label: t("dkTitle"), keys: "kontrola dat data check duplicity duplicates chybajuce subory missing files oprava fix problemy problems", run: () => a.go({ view: "datacheck" }) }],
    i18n: {
      sk: {
        dkTitle: "Kontrola dát", dkNavDesc: "Duplicity, úlohy bez projektu, chýbajúce súbory – s ponukou opravy", dkLead: "Nájdem duplicity, úlohy bez projektu, záznamy zmazaného projektu a odkazy na súbory, ktoré už neexistujú. Nič sa nezmení, kým nekliknete na opravu – každú opravu vrátite tlačidlom Späť.",
        dkAgain: "Skontrolovať znova", dkRunning: "Kontrolujem súbory na disku…", dkAllOk: "Všetko v poriadku – nenašiel som žiadny problém.", dkChecked: "Skontrolované: {n} odkazov na súbory, {t} úloh, {p} projektov.", dkDiskErr: "Súbory sa nepodarilo skontrolovať: {msg}",
        dkSecFiles: "Chýbajúce súbory a priečinky", dkSecDup: "Duplicity", dkSecBroken: "Záznamy bez projektu alebo úlohy", dkSecNoProject: "Úlohy bez projektu",
        dkMerge: "Zlúčiť", dkMerged: "Zlúčené duplicity: {n}", dkDupTaskD: "{n}× rovnaká úloha (názov aj termín). Ostane tá s najviac údajmi, poznámky a hodiny sa presunú na ňu.",
        dkRemoveEmpty: "Zmazať prázdnu kópiu", dkRemoved: "Zmazané: {n}", dkDupInputEmpty: "Prázdna kópia vstupu (bez súboru, poznámky a stavu).", dkDupInputFull: "Viac vstupov s rovnakým názvom a obsahom – spojte ich ručne.", dkDupInputMore: "Ďalšie kópie majú obsah – tie ostanú.",
        dkOpenProject: "Otvoriť projekt", dkOpenN: "Otvoriť {n}", dkDupProjectD: "{n} projekty s rovnakým názvom – spojiť ich musíte vy (úlohy a vstupy sa sami neprenesú).",
        dkChoose: "Vybrať projekt…", dkNoProject: "bez projektu", dkAssign: "Priradiť", dkAssigned: "Priradené: {n}", dkNoProjectBtn: "Bez projektu", dkSuggested: "návrh podľa slov v názve", dkAcceptAll: "Prijať všetky návrhy ({n})",
        dkOrphanD: "patria projektu, ktorý už neexistuje", dkDelete: "Zmazať", dkRemoveQ: "Zmazať {n} záznamov? (Ostanú 30 dní v Koši, dá sa aj Späť.)",
        dkClean: "Vyčistiť odkazy", dkCleaned: "Opravené: {n}", dkDeadLinkD: "odkazujú na zmazaný projekt", dkBadTaskHours: "hodiny odkazujú na zmazanú úlohu", dkBadTaskAfter: "úlohy čakajú na zmazanú úlohu", dkUnlinkHours: "Odpojiť od úlohy", dkUnlinkAfter: "Zrušiť závislosť",
        dkUseFound: "Použiť nájdený", dkFoundAt: "Nájdené:", dkLocate: "Nájsť…", dkForget: "Odstrániť odkaz", dkForgetFolder: "Vymazať cestu", dkForgetT: "Odstráni len odkaz v programe, žiadny súbor na disku sa nemení", dkRelinked: "Odkaz opravený", dkLinkGone: "Odkaz odstránený",
        dkIgnore: "Ignorovať", dkIgnoreT: "Toto je v poriadku – už to neukazovať", dkIgnored: "Ignorované: {n}.", dkRestore: "Ukázať znova", dkMore: "…a ďalších {n} (oprav prvé a skontroluj znova)", dkUndo: "Späť",
        dkNever: "Program nikdy nemaže súbory na disku – opravuje len záznamy a odkazy v ňom. Zmazané záznamy nájdete v Koši.",
        dkCardT: "Problémy v dátach", dkCardD: "Duplicity alebo záznamy zmazaného projektu – oprava je na jeden klik.", dkCardGo: "Skontrolovať", dkSetToday: "Ukázať na Dnes, keď nájde duplicity alebo záznamy zmazaného projektu", dkSetHelp: "Kontrola súborov na disku beží len keď otvoríte stránku Kontrola dát (Ctrl+K → Kontrola dát).",
        dk_tasks: "úloh", dk_inputs: "vstupov", dk_notes: "poznámok", dk_time: "záznamov hodín", dk_docctl: "dokumentov v registri", dk_comments: "pripomienok", dk_compliance: "riadkov compliance", dk_events: "udalostí", dk_leave: "dovoleniek", dk_waiting: "čakaní", dk_standards: "noriem",
      },
      en: {
        dkTitle: "Data check", dkNavDesc: "Duplicates, tasks without a project, missing files – with a fix offered", dkLead: "Finds duplicates, tasks without a project, records of a deleted project and links to files that no longer exist. Nothing changes until you click a fix – every fix can be undone.",
        dkAgain: "Check again", dkRunning: "Checking files on disk…", dkAllOk: "All good – no problem found.", dkChecked: "Checked: {n} file links, {t} tasks, {p} projects.", dkDiskErr: "The files could not be checked: {msg}",
        dkSecFiles: "Missing files and folders", dkSecDup: "Duplicates", dkSecBroken: "Records without a project or task", dkSecNoProject: "Tasks without a project",
        dkMerge: "Merge", dkMerged: "Duplicates merged: {n}", dkDupTaskD: "{n}× the same task (title and due date). The one with most data stays, notes and hours move to it.",
        dkRemoveEmpty: "Delete the empty copy", dkRemoved: "Deleted: {n}", dkDupInputEmpty: "Empty copy of an input (no file, note or status).", dkDupInputFull: "Several inputs with the same name and content – merge them by hand.", dkDupInputMore: "Other copies have content – they stay.",
        dkOpenProject: "Open project", dkOpenN: "Open {n}", dkDupProjectD: "{n} projects with the same name – you have to merge them (tasks and inputs do not move by themselves).",
        dkChoose: "Choose a project…", dkNoProject: "no project", dkAssign: "Assign", dkAssigned: "Assigned: {n}", dkNoProjectBtn: "No project", dkSuggested: "suggested from words in the title", dkAcceptAll: "Accept all suggestions ({n})",
        dkOrphanD: "belong to a project that no longer exists", dkDelete: "Delete", dkRemoveQ: "Delete {n} records? (They stay 30 days in the Trash, Undo works too.)",
        dkClean: "Clean the links", dkCleaned: "Fixed: {n}", dkDeadLinkD: "point to a deleted project", dkBadTaskHours: "hours point to a deleted task", dkBadTaskAfter: "tasks wait for a deleted task", dkUnlinkHours: "Unlink from the task", dkUnlinkAfter: "Remove the dependency",
        dkUseFound: "Use the found file", dkFoundAt: "Found:", dkLocate: "Locate…", dkForget: "Remove the link", dkForgetFolder: "Clear the path", dkForgetT: "Removes only the link in the program, no file on disk changes", dkRelinked: "Link fixed", dkLinkGone: "Link removed",
        dkIgnore: "Ignore", dkIgnoreT: "This is fine – do not show it again", dkIgnored: "Ignored: {n}.", dkRestore: "Show again", dkMore: "…and {n} more (fix the first ones and check again)", dkUndo: "Undo",
        dkNever: "The program never deletes files on disk – it only fixes records and links inside it. Deleted records are in the Trash.",
        dkCardT: "Problems in the data", dkCardD: "Duplicates or records of a deleted project – one click to fix.", dkCardGo: "Check", dkSetToday: "Show on Today when duplicates or records of a deleted project are found", dkSetHelp: "The check of files on disk runs only when you open the Data check page (Ctrl+K → Data check).",
        dk_tasks: "tasks", dk_inputs: "inputs", dk_notes: "notes", dk_time: "hour entries", dk_docctl: "register documents", dk_comments: "comments", dk_compliance: "compliance rows", dk_events: "events", dk_leave: "leave entries", dk_waiting: "waiting items", dk_standards: "standards",
      },
    },
    css: `.dkc-lead { margin: 0 0 8px; } .dkc-row { align-items: flex-start; gap: 10px; } .dkc-row .row-tx { flex: 1; min-width: 0; overflow-wrap: anywhere; } .dkc-row small { display: block; } .dkc-btn { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; align-items: center; max-width: 60%; }
.dkc-sel { max-width: 190px; min-height: 32px; } .dkc-path { color: var(--muted); font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .dkc-sug { color: var(--accent); overflow-wrap: anywhere; }
.dkc-ok { display: flex; flex-direction: column; gap: 4px; } .dkc-ign, .dkc-never { font-size: 12px; margin: 8px 0 0; } .dkc-ign .linklike { background: none; border: 0; padding: 0; color: var(--accent); cursor: pointer; font: inherit; text-decoration: underline; } .dkc-cd { margin: 0 0 8px; }
@media (max-width: 760px) { .dkc-row { flex-direction: column; } .dkc-btn { max-width: 100%; justify-content: flex-start; } }`,
  };
};
