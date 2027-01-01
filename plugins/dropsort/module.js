// "Sort dropped files": drop a file (or an e-mail saved as .eml) on a project – a project card, its sidebar entry, its tab or its page –
// or on nothing at all, and the app PROPOSES where each file belongs: an input the project is waiting for, a document of Document
// control, a task from an e-mail, or a new input. Rules (word match, the project's folder) propose at once; the optional local AI
// (module "ai") picks only from the short list. Nothing is filed until the person clicks "File them" (see logic.js).
import { droppedFiles, destOptions, planFiles, ruleProject, destSpec, projectSpec, groupPlan, inputPatch, docPatch, newInput, parseEml, nameOf, extOf, filesOf } from "./logic.js";

export default sdk => {
  const { html, useState, useEffect, useMemo, useRef, api, t, services, registry, util, suggest } = sdk;
  const rank = suggest.rankByWords;
  const lang = () => (sdk.getLang() === "en" ? "en" : "sk");
  const has = c => registry.collections.includes(c);
  const ICON = { pdf: "📕", doc: "📘", docx: "📘", xls: "📗", xlsx: "📗", xlsm: "📗", csv: "📗", eml: "✉", msg: "✉", zip: "🗜", png: "🖼", jpg: "🖼", jpeg: "🖼" };
  const DOTS = { high: "●●●", medium: "●●○", low: "●○○" };

  /** first ~600 characters for the model (text, CSV, e-mail, first page of a PDF with a text layer); "" when there is none – never throws */
  async function excerptOf(path) {
    try {
      const ext = extOf(path);
      if (["txt", "csv", "md", "log"].includes(ext)) return String((await api.call("fs_read_text", { path, max: 1500 })).text || "").replace(/\s+/g, " ").slice(0, 600);
      if (ext === "eml") { const m = parseEml((await api.call("fs_read_text", { path, max: 60000 })).text); return `${m.subject} ${m.text}`.replace(/\s+/g, " ").slice(0, 600); }
      if (ext === "pdf") return String(await sdk.pdfText(path, null, 1)).replace(/\s+/g, " ").slice(0, 600);
    } catch { /* no text: the name and the folder are still used */ }
    return "";
  }

  function DropSort({ data, actions, close, paths = [], projectId = "" }) {
    const files = useMemo(() => droppedFiles(paths), [paths]);
    const open = data.projects.filter(p => p.status !== "done");
    const rp = useMemo(() => (projectId ? null : ruleProject(files, data.projects, rank)), []); // eslint-disable-line
    const [pid, setPid] = useState(projectId || rp?.id || "");
    const [pidSug, setPidSug] = useState(rp ? { src: "rules", conf: rp.score >= 3 ? "high" : "medium" } : null);
    const linked = useMemo(() => new Set((data.inputs || []).flatMap(i => filesOf(i).map(f => String(f.path || "").toLowerCase()))), [data.inputs]);
    const buildPlan = p => planFiles(files, p ? destOptions(data, p) : [], rank, { linked });
    const [items, setItems] = useState(() => buildPlan(pid));
    const planFor = useRef(pid);
    const [ai, setAi] = useState({ st: "check" });           // check | off | idle | busy | done | err | none
    const stop = useRef({ v: false });
    const touched = useRef({});
    useEffect(() => {
      if (planFor.current === pid) return;
      planFor.current = pid; touched.current = {}; setItems(buildPlan(pid));
    }, [pid]); // eslint-disable-line
    useEffect(() => {
      const k = e => e.key === "Escape" && close();
      addEventListener("keydown", k);
      return () => { removeEventListener("keydown", k); stop.current.v = true; };
    }, [close]);
    useEffect(() => {
      let live = true;
      (async () => {
        const ready = await Promise.resolve(services.aiReady ? services.aiReady() : false).catch(() => false);
        if (!live) return;
        if (!ready) return setAi({ st: "off" });
        const s = await Promise.resolve(services.aiStatus ? services.aiStatus() : null).catch(() => null);
        if (!live) return;
        setAi({ st: "idle" });
        if (s?.running) runAi();                              // the model is already warm: no waiting, no load
      })();
      return () => { live = false; };
    }, []); // eslint-disable-line

    const opts = useMemo(() => (pid ? destOptions(data, pid) : []), [pid, data]);
    const setPick = (path, pick) => { touched.current[path] = true; setItems(l => l.map(x => (x.path === path ? { ...x, pick, conf: "", src: "you" } : x))); };

    const runAi = async () => {
      stop.current = { v: false };
      setAi({ st: "busy", i: 0, n: files.length });
      try {
        let p = pid, local = items;
        if (!p) {                                             // which project? one call for the whole drop (names + the text of the first file)
          const ranked = rank(files.map(f => nameOf(f)).join(" "), open.map(x => ({ id: x.id, text: `${x.name} ${x.client || ""}` }))).map(r => r.id);
          const r = await services.aiSortOne(projectSpec({ paths: files, projects: data.projects, excerpt: await excerptOf(files[0]), fit: suggest.fitOptions, rankIds: ranked, lang: lang() }));
          const c = services.sugCombine(rp, r && r.values.project != null ? { id: r.values.project, certainty: r.certainty } : null);
          if (stop.current.v) return;
          if (!c?.id) return setAi({ st: "none" });
          p = c.id; setPidSug({ src: c.src, conf: c.conf });
          local = buildPlan(p); planFor.current = p; touched.current = {};
          setPid(p); setItems(local);
        }
        const options = destOptions(data, p);
        if (!options.length) return setAi({ st: "done" });
        const todo = local.filter(x => !x.already && (x.rule?.score || 0) < 2);                       // a clear word match needs no model
        let n = 0;
        for (const it of todo) {
          if (stop.current.v) return;
          const ranked = rank(`${nameOf(it.path)}`, options.map(o => ({ id: o.id, text: o.text }))).map(r => r.id);
          const r = await services.aiSortOne(destSpec({ file: it.path, excerpt: await excerptOf(it.path), options, rankIds: ranked, fit: suggest.fitOptions, lang: lang() }));
          const c = services.sugCombine(it.rule, r && r.values.target != null ? { id: r.values.target, certainty: r.certainty } : null);
          n++; setAi({ st: "busy", i: n, n: todo.length });
          if (c && !touched.current[it.path]) setItems(l => l.map(x => (x.path === it.path ? { ...x, pick: c.id, conf: c.conf, src: c.src } : x)));
        }
        setAi({ st: "done" });
      } catch (e) { setAi({ st: "err", msg: String(e?.message || e) }); }
    };

    const project = data.projects.find(p => p.id === pid);
    const chosen = items.filter(x => x.pick);
    const apply = async () => {
      if (!project) return;
      const g = groupPlan(items);
      const today = util.todayIso();
      const ups = Object.entries(g.inputs).map(([id, ps]) => { const i = (data.inputs || []).find(x => x.id === id); return i && inputPatch(i, ps, today); }).filter(Boolean);
      if (ups.length) await api.upsert("inputs", ups);
      const dups = Object.entries(g.docs).map(([id, ps]) => { const d = (data.docctl || []).find(x => x.id === id); return d && docPatch(d, ps); }).filter(Boolean);
      if (dups.length) await api.upsert("docctl", dups);
      if (g.news.length) {
        let order = Math.max(0, ...(data.inputs || []).filter(i => i.projectId === pid).map(i => i.order || 0));
        await api.upsert("inputs", g.news.map(p => newInput(pid, p, { category: t("dropCat"), today, order: ++order })));
      }
      await actions.refresh();
      const inFiles = [...Object.values(g.inputs).flat(), ...g.news];
      if (inFiles.length) actions.guardInputFiles?.(inFiles, { projectId: pid });                // duplicates / jumps: only a warning
      if (g.mails.length) {                                                                     // the first e-mail opens "task from e-mail"; it replaces this dialog
        let m = { subject: "", from: "", date: "", text: "" };
        try { m = parseEml((await api.call("fs_read_text", { path: g.mails[0], max: 400000 })).text); } catch (e) { actions.toast("⚠ " + (e?.message || e)); }   // unreadable: the dialog still opens, with the file name
        if (g.mails.length > 1) actions.toast("✉ " + t("dsMoreMails", { n: g.mails.length - 1 }));
        actions.open("mailTask", { subject: m.subject || nameOf(g.mails[0]).replace(/\.[^.]+$/, ""), from: m.from, date: m.date, text: m.text, project: project.name });
        return;
      }
      const docFiles = Object.values(g.docs).flat();
      actions.toast("📥 " + t("dsDone", { n: inFiles.length + docFiles.length }), { label: t("open"), fn: () => actions.go({ view: "project", projectId: pid, tab: docFiles.length && !inFiles.length ? "docctl" : "inputs" }) });
      close();
    };

    const sel = it => html`<select value=${it.pick} onChange=${e => setPick(it.path, e.target.value)}>
      ${it.ext === "eml" && html`<option value="mail">✉ ${t("dsMail")}</option>`}
      ${has("inputs") && html`<option value="new">＋ ${t("dsNew")}</option>`}
      ${opts.some(o => o.kind === "input") && html`<optgroup label=${t("inputs")}>${opts.filter(o => o.kind === "input").map(o => html`<option key=${o.id} value=${o.id}>${o.label}</option>`)}</optgroup>`}
      ${opts.some(o => o.kind === "doc") && html`<optgroup label=${t("dsDocs")}>${opts.filter(o => o.kind === "doc").map(o => html`<option key=${o.id} value=${o.id}>${o.label}</option>`)}</optgroup>`}
      <option value="">— ${t("dsSkip")}</option>
    </select>`;
    const chip = (conf, src) => (conf ? html`<span className=${"sug conf-" + conf} title=${t("dsSrc_" + src)}><i className="sug-dots">${DOTS[conf]}</i> <small>${src === "rules" ? "💡" : "✨"}</small></span>` : null);

    return html`<div className="overlay" onMouseDown=${close}>
      <div className="modal ds-modal" onMouseDown=${e => e.stopPropagation()}>
        <h2>📥 ${t("dsTitle")}</h2>
        <div className="ds-proj">
          <label>${t("project")}
            <select value=${pid} onChange=${e => { setPid(e.target.value); setPidSug(null); }}>
              <option value="">— ${t("dsPickProject")}</option>
              ${open.map(p => html`<option key=${p.id} value=${p.id}>${p.name}</option>`)}
            </select>
          </label>
          ${pidSug && pid && chip(pidSug.conf, pidSug.src)}
          <span className="sp" />
          ${ai.st === "idle" && html`<button className="ghost" onClick=${runAi}>✨ ${t("dsAi")}</button>`}
          ${ai.st === "busy" && html`<span className="muted">⏳ ${t("sgRun", { i: ai.i || 0, n: ai.n || files.length })} <button className="ghost sm" onClick=${() => { stop.current.v = true; setAi({ st: "idle" }); }}>${t("cancel")}</button></span>`}
          ${ai.st === "off" && html`<small className="muted" title=${t("aiOff")}>${t("dsRulesOnly")}</small>`}
          ${ai.st === "none" && html`<small className="muted">${t("dsAiNone")}</small>`}
          ${ai.st === "err" && html`<small className="late">⚠ ${t("aiErr", { msg: ai.msg || "" })}</small>`}
        </div>
        ${!pid && html`<p className="muted">${t("dsNoProject")}</p>`}
        <div className="ds-list">
          ${pid && items.map(it => html`<div className="ds-row" key=${it.path}>
            <span className="ds-file" title=${it.path}>${ICON[it.ext] || "📄"} ${it.name}</span>
            ${it.already ? html`<small className="muted">${t("dsAlready")}</small>` : sel(it)}
            <span className="ds-chip">${!it.already && chip(it.conf, it.src)}</span>
          </div>`)}
        </div>
        <small className="muted">${t("dsHelp")}</small>
        <div className="modal-foot">
          <span className="sp" />
          <button onClick=${close}>${t("cancel")}</button>
          <button className="primary" disabled=${!project || !chosen.length} onClick=${apply}>${t("dsApply", { n: chosen.length })}</button>
        </div>
      </div>
    </div>`;
  }

  function DropSettings({ data, actions }) {
    const on = !(data.settings || {}).dropSortOff;
    return html`<section className="panel">
      <h2>📥 ${t("dsSetTitle")}</h2>
      <label className="check"><input type="checkbox" checked=${on} onChange=${async e => { await window.pm.saveSettings({ dropSortOff: !e.target.checked }); actions.refresh(); }} /> ${t("dsSetOn")}</label>
      <p className="muted">${t("dsSetHelp")}</p>
    </section>`;
  }

  return {
    id: "dropsort",
    order: 64,
    projectDropOrder: 10,                                    // asked before the plain "received input" of the Inputs module
    // a project page / card / sidebar entry (project given) or nothing at all (project = null): open the dialog; off = the quick add as before
    projectDrop: async (paths, project, ctx) => {
      const files = droppedFiles(paths);
      if (!files.length) return false;
      if (project && ctx.settings().dropSortOff) return false;
      ctx.open("dropSort", { paths: files, projectId: project?.id || "" });
      return true;
    },
    overlays: { dropSort: DropSort },
    settings: [{ order: 30, view: DropSettings }],
    i18n: {
      sk: {
        dsTitle: "Kam patria pustené súbory?", dsPickProject: "vyber projekt", dsNoProject: "Vyber projekt, do ktorého súbory patria.", dsNew: "Nový prijatý vstup", dsMail: "Úloha z tohto e-mailu", dsDocs: "Dokumenty (odoslané súbory)", dsSkip: "vynechať",
        dsAlready: "už je v niektorom vstupe", dsAi: "Navrhnúť s AI", dsRulesOnly: "bez AI – návrhy podľa názvov", dsAiNone: "AI nevie určiť projekt – vyber ho", dsApply: "Zaradiť ({n})", dsDone: "Zaradené súbory: {n}",
        dsMoreMails: "Ďalšie e-maily ({n}) pusti na projekt po jednom", dsSrc_rules: "z pravidiel (zhoda slov / priečinok projektu)", dsSrc_ai: "navrhla AI", dsSrc_both: "AI aj pravidlá sa zhodujú", dsSrc_you: "vybral si ty",
        dsHelp: "Nič sa nezaradí samo – návrh potvrdíš tlačidlom. Súbory ostávajú tam, kde sú; do vstupu sa uloží iba odkaz. E-mail ako súbor .eml otvorí „Úloha z e-mailu“.",
        dsSetTitle: "Súbory pustené na projekt", dsSetOn: "Pri pustení súboru na projekt ponúknuť, kam patrí", dsSetHelp: "Vypnuté = súbory sa rovno pridajú do Vstupov ako prijaté (ako doteraz). Súbor pustený mimo projektu sa vždy opýta na projekt.",
      },
      en: {
        dsTitle: "Where do the dropped files belong?", dsPickProject: "choose a project", dsNoProject: "Choose the project the files belong to.", dsNew: "New received input", dsMail: "Task from this e-mail", dsDocs: "Documents (sent files)", dsSkip: "leave out",
        dsAlready: "already in an input", dsAi: "Suggest with AI", dsRulesOnly: "no AI – suggestions from the names", dsAiNone: "The AI cannot tell the project – choose it", dsApply: "File them ({n})", dsDone: "Files filed: {n}",
        dsMoreMails: "Drop the other e-mails ({n}) on the project one by one", dsSrc_rules: "from the rules (word match / project folder)", dsSrc_ai: "suggested by the AI", dsSrc_both: "AI and rules agree", dsSrc_you: "chosen by you",
        dsHelp: "Nothing is filed by itself – you confirm the proposal with the button. Files stay where they are; an input only keeps a link. An e-mail as an .eml file opens “Task from e-mail”.",
        dsSetTitle: "Files dropped on a project", dsSetOn: "When a file is dropped on a project, offer where it belongs", dsSetHelp: "Off = the files are added straight to Inputs as received (as before). A file dropped on no project always asks for the project.",
      },
    },
    css: `
.ds-modal { width: min(820px, 96vw); max-height: 88vh; display: flex; flex-direction: column; gap: 8px; }
.ds-proj { display: flex; align-items: flex-end; gap: 10px; flex-wrap: wrap; } .ds-proj label { display: grid; gap: 3px; min-width: 200px; } .ds-proj .sp { flex: 1; }
.ds-list { overflow: auto; border-top: 1px solid var(--border); min-height: 0; }
.ds-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr) 74px; gap: 10px; align-items: center; padding: 7px 2px; border-bottom: 1px solid var(--border); }
.ds-file { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .ds-row select { width: 100%; min-width: 0; }
.ds-row .sug { cursor: default; padding: 2px 8px; } .ds-row .sug small { margin-left: 4px; }
@media (max-width: 640px) { .ds-row { grid-template-columns: minmax(0, 1fr) 74px; gap: 4px 8px; } .ds-file { grid-column: 1 / -1; } }`,
  };
};
