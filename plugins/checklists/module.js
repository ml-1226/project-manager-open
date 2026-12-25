// Checklists: your own repeatable lists ("model check before simulation", "before sending a report" …). Templates are edited in one
// window (one item per line); a list is started on a project, ticked there and shown on the project overview while unfinished.
// Pure parts: logic.js (tests/checklists.test.js). Nothing is created by itself – the example lists are added by a click.
import { linesOf, newRun, progress, forProject, openCount, toggle, setText, removeItem, addItem, toMarkdown, presets } from "./logic.js";

export default sdk => {
  const { html, useState, useEffect, useRef, api, t, util, dialog } = sdk;
  const lang = () => (sdk.getLang() === "en" ? "en" : "sk");
  const TPL = "checklists", RUN = "checkruns";
  const fmt = x => (x && /^\d{4}-\d{2}-\d{2}$/.test(x) ? util.fmtDate(x) : x || "");

  const start = async (tpl, projectId, actions) => {
    const run = await api.save(RUN, newRun(tpl, projectId));
    await actions.refresh();
    actions.go({ view: "project", projectId, tab: "checklists" });
    return run;
  };
  const starters = (data, projectId, actions) => {
    const own = (data[TPL] || []).slice().sort((a, b) => String(a.name).localeCompare(String(b.name)));
    const src = own.length ? own : presets(lang());
    return [...src.map(x => ({ label: "☑ " + x.name, onClick: () => start(x, projectId, actions) })), { label: "＋ " + t("ckEmptyRun"), onClick: () => start({ name: t("ckNewName"), items: [] }, projectId, actions) }];
  };

  function Run({ run, actions }) {
    // ticking several items quickly must not lose a click: the list lives here first, writes go one after another,
    // and a change that comes from outside (Undo, another window) is taken over only when nothing is being written
    const [items, setItems] = useState(run.items);
    const w = useRef({ pending: 0, chain: Promise.resolve(), saved: JSON.stringify(run.items) });
    useEffect(() => {
      const sig = JSON.stringify(run.items);
      if (w.current.pending === 0 && sig !== w.current.saved) { w.current.saved = sig; setItems(run.items); }
    }, [run.items]);
    const cur = { ...run, items };
    const p = progress(cur);
    const [txt, setTxt] = useState(""), [hide, setHide] = useState(false);
    const save = next => {
      setItems(next);
      w.current.pending++;
      w.current.chain = w.current.chain.then(() => api.save(RUN, { id: run.id, items: next })).then(() => { w.current.saved = JSON.stringify(next); }).catch(() => {}).finally(() => { w.current.pending--; });
    };
    const rows = hide ? items.filter(x => !x.done) : items;
    return html`<section className=${"panel ck-run" + (p.complete ? " ck-done" : "")}>
      <h2><input className="ck-name" defaultValue=${run.name} onBlur=${e => e.target.value.trim() && e.target.value !== run.name && api.save(RUN, { id: run.id, name: e.target.value.trim() })} />
        <span className="sp"></span><em>${p.done}/${p.total}</em>
        <button className="ghost sm" title=${t("ckHide")} onClick=${() => setHide(!hide)}>${hide ? "👁" : "🙈"}</button>
        <button className="ghost sm" title=${t("ckCopy")} onClick=${async () => { try { await navigator.clipboard.writeText(toMarkdown(cur, fmt)); actions.toast("✓ " + t("ckCopied")); } catch { actions.toast("⚠ " + t("ckCopyFail")); } }}>⧉</button>
        <button className="ghost sm danger" title=${t("delete")} onClick=${async () => { if (await dialog.ask(t("deleteConfirm"))) { await api.remove(RUN, run.id); await actions.refresh(); } }}>🗑</button></h2>
      <div className="ck-bar"><i style=${{ width: p.pct + "%" }}></i></div>
      <div className="ck-items">${rows.map(x => html`<div key=${x.id} className=${"ck-item" + (x.done ? " done" : "")}>
        <input type="checkbox" checked=${x.done} onChange=${() => save(toggle(cur, x.id, util.todayIso()))} />
        <input className="ck-text" defaultValue=${x.text} key=${x.id + ":" + x.text} onBlur=${e => { const v = e.target.value.trim(); if (v && v !== x.text) save(setText(cur, x.id, v)); }} />
        ${x.done && x.on && html`<small className="muted">${fmt(x.on)}</small>`}
        <button className="ghost sm" title=${t("delete")} onClick=${() => save(removeItem(cur, x.id))}>✕</button>
      </div>`)}</div>
      <div className="ck-add"><input value=${txt} placeholder=${t("ckAddPh")} onChange=${e => setTxt(e.target.value)} onKeyDown=${e => { if (e.key === "Enter" && txt.trim()) { save(addItem(cur, txt)); setTxt(""); } }} /></div>
      ${p.complete && html`<small className="muted">✓ ${t("ckAllDone")}</small>`}
    </section>`;
  }

  function Tab({ data, actions, project }) {
    const runs = forProject(data[RUN], project.id);
    return html`<div className="ck">
      <div className="inline" style=${{ marginBottom: 8 }}>
        <${sdk.ui.Menu} label=${"＋ " + t("ckStart")} items=${() => starters(data, project.id, actions)} />
        <button className="ghost sm" onClick=${() => actions.open("checklists", {})}>✎ ${t("ckEdit")}</button>
      </div>
      ${!runs.length && html`<div className="empty">${t("ckNone")}</div>`}
      ${runs.map(r => html`<${Run} key=${r.id} run=${r} actions=${actions} />`)}
    </div>`;
  }

  function Panel({ data, actions, project }) {
    const runs = forProject(data[RUN], project.id).filter(r => !progress(r).complete);
    if (!runs.length) return null;
    return html`<section className="panel"><h2>☑ ${t("ckTitle")} <em>${runs.length}</em><span className="sp"></span>
      <button className="ghost sm" onClick=${() => actions.go({ view: "project", projectId: project.id, tab: "checklists" })}>${t("ckOpen")}</button></h2>
      ${runs.slice(0, 4).map(r => { const p = progress(r); return html`<div key=${r.id} className="ck-ov"><span>${r.name}</span><div className="ck-bar"><i style=${{ width: p.pct + "%" }}></i></div><small className="muted">${p.done}/${p.total}</small></div>`; })}
    </section>`;
  }

  function Manager({ data, actions, close }) {
    const list = (data[TPL] || []).slice().sort((a, b) => String(a.name).localeCompare(String(b.name)));
    const [sel, setSel] = useState(list[0]?.id || "");
    const cur = list.find(x => x.id === sel) || list[0];
    useEffect(() => { const k = e => e.key === "Escape" && close(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [close]);
    const add = async () => { const r = await api.save(TPL, { name: t("ckNewName"), items: [] }); await actions.refresh(); setSel(r.id); };
    const examples = async () => { for (const p of presets(lang())) await api.save(TPL, p); await actions.refresh(); };
    return html`<div className="overlay" onMouseDown=${close}>
      <div className="modal ck-modal" onMouseDown=${e => e.stopPropagation()}>
        <div className="inline"><h2 style=${{ margin: 0 }}>☑ ${t("ckTitle")}</h2><span className="sp"></span>
          <button className="primary sm" onClick=${add}>＋ ${t("ckNewList")}</button><button className="ghost" onClick=${close}>✕</button></div>
        <div className="ck-wrap">
          <div className="ck-list">${list.map(x => html`<button key=${x.id} className=${"note-item" + (x.id === cur?.id ? " on" : "")} onClick=${() => setSel(x.id)}><b>${x.name}</b><small>${(x.items || []).length} ${t("ckItems")}</small></button>`)}
            ${!list.length && html`<p className="muted">${t("ckNoTpl")}</p>`}
            ${!list.length && html`<button className="sm" onClick=${examples}>＋ ${t("ckExamples")}</button>`}</div>
          ${cur && html`<div className="ck-ed" key=${cur.id}>
            <input defaultValue=${cur.name} onBlur=${e => e.target.value.trim() && api.save(TPL, { id: cur.id, name: e.target.value.trim() })} />
            <textarea rows="12" defaultValue=${(cur.items || []).join("\n")} placeholder=${t("ckItemsPh")} onBlur=${e => api.save(TPL, { id: cur.id, items: linesOf(e.target.value) })}></textarea>
            <small className="muted">${t("ckTplHelp")}</small>
            <div className="inline"><span className="sp"></span><button className="ghost danger" onClick=${async () => { if (await dialog.ask(t("deleteConfirm"))) { await api.remove(TPL, cur.id); setSel(""); await actions.refresh(); } }}>🗑</button></div>
          </div>`}
        </div>
      </div>
    </div>`;
  }

  return {
    id: "checklists",
    order: 47,
    collections: [TPL, RUN],
    projectTab: { order: 47, more: true, id: "checklists", label: (d, p) => { const n = openCount(d[RUN], p.id); return `${t("ckTab")} ${n || ""}`; }, view: Tab },
    overview: [{ order: 15, view: Panel }],
    overlays: { checklists: Manager },
    onProjectDelete: pid => api.where(RUN, "projectId", pid),
    commands: a => {
      const r = a.route(), d = a.data() || {};
      const inProject = r.view === "project";
      return [
        { id: "ck-edit", icon: "☑", label: t("ckEditCmd"), keys: "kontrolný zoznam checklist šablóna", run: () => a.open("checklists", {}) },
        ...(inProject ? (d[TPL] || []).map(x => ({ id: "ck-" + x.id, icon: "☑", label: t("ckStartCmd", { n: x.name }), keys: "checklist zoznam spustiť start " + x.name, run: () => start(x, r.projectId, a) })) : []),
      ];
    },
    i18n: {
      sk: { ckTab: "Zoznamy", ckTitle: "Kontrolné zoznamy", ckStart: "Spustiť zoznam", ckEdit: "Upraviť šablóny", ckEmptyRun: "Prázdny zoznam", ckNewName: "Nový zoznam", ckNone: "Zatiaľ nič. Spusti zoznam (napr. kontrola modelu pred simuláciou) a odškrtávaj. Šablóny si upravíš cez „Upraviť šablóny“.", ckHide: "Skryť / ukázať hotové", ckCopy: "Kopírovať ako text", ckCopied: "Zoznam skopírovaný", ckCopyFail: "Kopírovanie zlyhalo", ckAddPh: "Pridať bod do tohto zoznamu (Enter)…", ckAllDone: "Všetko hotové",
        ckNewList: "Nový zoznam", ckItems: "bodov", ckNoTpl: "Zatiaľ žiadne šablóny. Pri spustení zoznamu sa ponúknu ukážkové.", ckExamples: "Pridať ukážkové zoznamy", ckItemsPh: "Jeden bod na riadok…", ckTplHelp: "Jeden bod na riadok. Spustený zoznam je kópia – zmena šablóny neprepíše zoznamy, ktoré už bežia.", ckEditCmd: "Kontrolné zoznamy – upraviť šablóny", ckStartCmd: "Spustiť zoznam: {n}", ckOpen: "Otvoriť" },
      en: { ckTab: "Checklists", ckTitle: "Checklists", ckStart: "Start a list", ckEdit: "Edit templates", ckEmptyRun: "Empty list", ckNewName: "New list", ckNone: "Nothing yet. Start a list (e.g. the model check before simulation) and tick the items. Edit the templates via “Edit templates”.", ckHide: "Hide / show done", ckCopy: "Copy as text", ckCopied: "List copied", ckCopyFail: "Copy failed", ckAddPh: "Add an item to this list (Enter)…", ckAllDone: "All done",
        ckNewList: "New list", ckItems: "items", ckNoTpl: "No templates yet. Example lists are offered when you start a list.", ckExamples: "Add example lists", ckItemsPh: "One item per line…", ckTplHelp: "One item per line. A started list is a copy – editing the template does not change lists that are already running.", ckEditCmd: "Checklists – edit templates", ckStartCmd: "Start list: {n}", ckOpen: "Open" },
    },
    css: `.ck-run h2 { display: flex; align-items: center; gap: 8px; } .ck-name { flex: 1; min-width: 0; font: inherit; font-weight: 600; border: 0; background: transparent; color: inherit; padding: 2px 4px; border-radius: 4px; } .ck-name:focus { outline: 1px solid var(--accent); }
.ck-bar { height: 6px; border-radius: 3px; background: var(--card-2); overflow: hidden; margin: 4px 0 8px; flex: 1; } .ck-bar i { display: block; height: 100%; background: var(--accent); transition: width .2s; } .ck-done .ck-bar i { background: var(--ok); }
.ck-items { display: flex; flex-direction: column; gap: 2px; } .ck-item { display: flex; align-items: center; gap: 8px; padding: 2px 0; } .ck-text { flex: 1; min-width: 0; border: 0; background: transparent; font: inherit; color: inherit; padding: 3px 4px; border-radius: 4px; } .ck-text:focus { outline: 1px solid var(--accent); }
.ck-item.done .ck-text { text-decoration: line-through; opacity: .6; } .ck-add input { width: 100%; margin-top: 8px; } .ck-ov { display: grid; grid-template-columns: minmax(0, 1fr) 90px auto; gap: 10px; align-items: center; } .ck-ov span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ck-modal { width: min(820px, 96vw); } .ck-wrap { display: grid; grid-template-columns: 240px 1fr; gap: 12px; min-height: 320px; } .ck-list { display: flex; flex-direction: column; gap: 2px; overflow: auto; max-height: 60vh; } .ck-ed { display: flex; flex-direction: column; gap: 8px; }
@media (max-width: 700px) { .ck-wrap { grid-template-columns: 1fr; } }`,
  };
};
