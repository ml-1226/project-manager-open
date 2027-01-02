// First-launch guide: opens once on the very first start (manifest key `firstRun`, replaces the plain welcome tour) and from
// Ctrl+K → "Initial setup". Three short steps – data folder, look, first project – then a hint where things are.
// It only uses what the app already does: moveDataDir (switching, never copying), the settings and saveProject.
import { THEME_CHOICES, LAYOUT_CHOICES, STEPS, folderKind, firstProject, cleanName } from "./logic.js";

export default sdk => {
  const { html, useState, useEffect, t, util, api, registry } = sdk;

  function Welcome({ data, actions, close }) {
    const [i, setI] = useState(0);
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState("");
    const [f, setF] = useState({ name: "", client: "", task: "", due: "" });
    const [made, setMade] = useState(null); // the project created in this guide
    const step = STEPS[i], last = i === STEPS.length - 1, s = data.settings || {};
    const n = (data.projects || []).length;
    const shut = () => close();
    useEffect(() => { const k = e => e.key === "Escape" && shut(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); });

    const save = async obj => { await window.pm.saveSettings(obj); await actions.refresh(); };
    const pickFolder = async () => {
      setMsg("");
      const d = await window.pm.pickFolder(data.dataDir);
      if (!d) return;
      setBusy(true);
      try {
        const r = await window.pm.moveDataDir(d, false);
        await actions.refresh();
        setMsg("✓ " + t("wzSwitched", { dir: r?.dataDir || d }));
      } catch (e) { setMsg("⚠ " + String(e?.message || e)); } finally { setBusy(false); }
    };
    const create = async () => {
      const plan = firstProject(f, n, util.COLORS);
      if (!plan) return true;
      setBusy(true);
      try {
        const p = await actions.saveProject(plan.project);
        if (plan.tasks.length) await api.upsert("tasks", plan.tasks.map(x => ({ ...x, projectId: p.id })));
        await actions.refresh();
        setMade(p);
        return true;
      } catch (e) { setMsg("⚠ " + String(e?.message || e)); return false; } finally { setBusy(false); }
    };
    const next = async () => { setMsg(""); if (step === "project" && !made && !(await create())) return; setI(i + 1); };
    const template = registry.overlays.newProject ? () => { close(); actions.newProject(); } : null;

    const kind = folderKind(data.dataDir);
    const body = {
      data: () => html`<div className="wz-body">
        <h2>💾 ${t("wzDataT")}</h2>
        <p>${t("wzData")}</p>
        <code className="path wz-path">${data.dataDir}</code>
        <p className="muted wz-note">${t("wzKind_" + kind)}</p>
        <div className="inline"><button disabled=${busy} onClick=${pickFolder}>📂 ${t("wzChoose")}</button>${n > 0 && html`<span className="muted">${t("wzFound", { n })}</span>`}</div>
        ${msg && html`<p className="wz-msg">${msg}</p>`}
        <p className="muted wz-note">${t("wzDataHint")}</p>
      </div>`,
      look: () => html`<div className="wz-body">
        <h2>🎨 ${t("wzLookT")}</h2>
        <p>${t("wzLook")}</p>
        <div className="wz-row"><span className="muted">${t("wzLang")}</span>
          <div className="seg">${[["sk", "Slovensky"], ["en", "English"]].map(([k, l]) => html`<button key=${k} className=${(s.lang || "sk") === k ? "on" : ""} onClick=${() => save({ lang: k })}>${l}</button>`)}</div></div>
        <div className="wz-row"><span className="muted">${t("wzMode")}</span>
          <div className="seg">${["auto", "light", "dark"].map(x => html`<button key=${x} className=${(s.theme || "auto") === x ? "on" : ""} onClick=${() => save({ theme: x })}>${t(x)}</button>`)}</div></div>
        <div className="wz-row"><span className="muted">${t("wzColour")}</span>
          <div className="wz-sw" role="radiogroup">${THEME_CHOICES.map(([id, ac]) => html`<button key=${id} role="radio" aria-checked=${(s.palette || "default") === id} title=${t("thm_" + id)} className=${(s.palette || "default") === id ? "on" : ""} style=${{ background: ac }} onClick=${() => save({ palette: id, accent: ac })}><span>${t("thm_" + id)}</span></button>`)}</div></div>
        <div className="wz-row"><span className="muted">${t("layoutTitle")}</span>
          <div className="seg">${LAYOUT_CHOICES.map(l => html`<button key=${l} className=${(s.layout || "classic") === l ? "on" : ""} onClick=${() => save({ layout: l })}>${t("layout_" + l)}</button>`)}</div></div>
        <p className="muted wz-note">${t("wzLookHint")}</p>
      </div>`,
      project: () => made ? html`<div className="wz-body"><h2>📁 ${t("wzProjT")}</h2><p className="wz-ok">✓ ${t("wzMade", { p: made.name })}</p><p className="muted">${t("wzMadeHint")}</p></div>` : html`<div className="wz-body">
        <h2>📁 ${t("wzProjT")}</h2>
        <p>${n > 0 ? t("wzProjHave", { n }) : t("wzProj")}</p>
        <label className="wz-f">${t("wzName")}<input autoFocus value=${f.name} placeholder=${t("wzNamePh")} onChange=${e => setF({ ...f, name: e.target.value })} onKeyDown=${e => e.key === "Enter" && next()} /></label>
        <label className="wz-f">${t("wzClient")}<input value=${f.client} onChange=${e => setF({ ...f, client: e.target.value })} /></label>
        <div className="wz-two">
          <label className="wz-f">${t("wzTask")}<input value=${f.task} placeholder=${t("wzTaskPh")} onChange=${e => setF({ ...f, task: e.target.value })} /></label>
          <label className="wz-f">${t("wzDue")}<input type="date" value=${f.due} onChange=${e => setF({ ...f, due: e.target.value })} /></label>
        </div>
        ${msg && html`<p className="wz-msg">${msg}</p>`}
        <p className="muted wz-note">${t("wzProjSkip")}${template ? " " : ""}${template && html`<a href="#" onClick=${e => { e.preventDefault(); template(); }}>${t("wzTemplate")}</a>`}</p>
      </div>`,
      done: () => html`<div className="wz-body">
        <h2>🎉 ${t("wzDoneT")}</h2>
        <ul className="wz-tips">
          <li><kbd>Ctrl</kbd>+<kbd>K</kbd> – ${t("wzTipK")}</li>
          <li><kbd>?</kbd> – ${t("wzTipKeys")}</li>
          <li>⚙ ${t("wzTipSet")}</li>
          <li>✨ ${t("wzTipAgain")}</li>
        </ul>
        <div className="inline"><button onClick=${() => { close(); actions.tour(); }}>👋 ${t("wzTour")}</button></div>
      </div>`,
    }[step]();

    return html`<div className="overlay" onMouseDown=${shut}><div className="modal dlg wz-dlg" role="dialog" aria-label=${t("wzTitle")} onMouseDown=${e => e.stopPropagation()}>
      <div className="wz-head"><span className="muted">${t("wzStep", { i: i + 1, n: STEPS.length })}</span>
        <div className="wz-dots">${STEPS.map((_, j) => html`<i key=${j} className=${j === i ? "on" : j < i ? "past" : ""} />`)}</div></div>
      ${body}
      <div className="modal-foot">
        ${!last && html`<button className="ghost" onClick=${shut}>${t("tourSkip")}</button>`}
        <span className="sp" />
        ${i > 0 && !last && html`<button disabled=${busy} onClick=${() => { setMsg(""); setI(i - 1); }}>‹ ${t("tourBack")}</button>`}
        ${last ? html`<button className="primary" autoFocus onClick=${() => { close(); if (made) actions.go({ view: "project", projectId: made.id, tab: "overview" }); }}>${made ? t("wzOpen") : t("wzFinish")}</button>`
          : html`<button className="primary" disabled=${busy} onClick=${next}>${step === "project" && !made && cleanName(f.name) ? t("wzCreate") : t("tourNext")} ›</button>`}
      </div>
    </div></div>`;
  }

  return {
    id: "welcome",
    order: 5,
    firstRun: "welcome",
    overlays: { welcome: Welcome },
    commands: a => [{ id: "welcome", icon: "🧭", label: t("wzCmd"), keys: "nastavenie uvodne prve spustenie setup first start priecinok vzhlad", run: () => a.open("welcome", {}) }],
    i18n: {
      sk: { wzCmd: "Úvodné nastavenie", wzTitle: "Sprievodca prvým spustením", wzStep: "Krok {i} z {n}",
        wzDataT: "Kde budú tvoje dáta?", wzData: "Projekty, úlohy a poznámky sa ukladajú ako súbory do jedného priečinka na tomto počítači. Nič sa neposiela na internet.",
        wzKind_local: "Priečinok je len na tomto počítači. Ak chceš mať dáta na viacerých PC, vyber priečinok vo OneDrive.", wzKind_onedrive: "Priečinok je vo OneDrive – dáta sa synchronizujú medzi tvojimi počítačmi.", wzKind_cloud: "Priečinok sa synchronizuje cez cloud – dáta uvidíš aj na ostatných počítačoch.",
        wzChoose: "Vybrať iný priečinok…", wzSwitched: "Priečinok dát: {dir}", wzFound: "V priečinku je už {n} projektov.",
        wzDataHint: "Máš dáta z iného počítača? Vyber ich priečinok – nič sa nekopíruje ani neprepisuje, program ich len otvorí. Zmeniť to vieš aj neskôr v Nastaveniach.",
        wzLookT: "Vzhľad", wzMode: "Režim", wzLook: "Vyber si jazyk a farby. Všetko vidíš hneď v programe za týmto oknom.", wzLang: "Jazyk", wzColour: "Farebná téma", wzLookHint: "Všetko sa dá zmeniť v Nastaveniach → Vzhľad (aj hustotu, zväčšenie a ďalšie témy).",
        wzProjT: "Prvý projekt", wzProj: "Založ prvý projekt – stačí názov. Zvyšok doplníš neskôr.", wzProjHave: "Máš už {n} projektov. Môžeš pridať ďalší, alebo tento krok preskočiť.", wzName: "Názov projektu", wzNamePh: "napr. Hill Wind Farm", wzClient: "Klient (nepovinné)", wzTask: "Prvá úloha (nepovinné)", wzTaskPh: "napr. Zbierať vstupné dáta", wzDue: "Termín",
        wzProjSkip: "Bez názvu sa krok preskočí.", wzTemplate: "Radšej z šablóny štúdie…", wzCreate: "Vytvoriť projekt", wzMade: "Projekt „{p}“ je vytvorený.", wzMadeHint: "Úlohy, termíny, poznámky a súbory doplníš v jeho karte.",
        wzDoneT: "Hotovo – môžeš začať", wzTipK: "hľadanie a príkazy (nová úloha, zálohy, …)", wzTipKeys: "všetky klávesové skratky", wzTipSet: "Nastavenia (vľavo dole): vzhľad, moduly, zálohy, AI", wzTipAgain: "Tento sprievodca: Ctrl+K → Úvodné nastavenie",
        wzTour: "Krátka prehliadka programu", wzOpen: "Otvoriť projekt", wzFinish: "Hotovo" },
      en: { wzCmd: "Initial setup", wzTitle: "First-launch guide", wzStep: "Step {i} of {n}",
        wzDataT: "Where will your data live?", wzData: "Projects, tasks and notes are saved as files in one folder on this computer. Nothing is sent to the internet.",
        wzKind_local: "The folder is only on this computer. To have the data on several PCs choose a folder in OneDrive.", wzKind_onedrive: "The folder is in OneDrive – the data is synchronised between your computers.", wzKind_cloud: "The folder is synchronised by a cloud service – you see the data on your other computers too.",
        wzChoose: "Choose another folder…", wzSwitched: "Data folder: {dir}", wzFound: "The folder already holds {n} projects.",
        wzDataHint: "Have data from another computer? Choose its folder – nothing is copied or overwritten, the program just opens it. You can change it later in Settings.",
        wzLookT: "Look", wzMode: "Mode", wzLook: "Pick a language and colours. You see everything at once in the program behind this window.", wzLang: "Language", wzColour: "Colour theme", wzLookHint: "Everything can be changed in Settings → Appearance (also density, zoom and more themes).",
        wzProjT: "First project", wzProj: "Create your first project – a name is enough. You add the rest later.", wzProjHave: "You already have {n} projects. You can add another or skip this step.", wzName: "Project name", wzNamePh: "e.g. Hill Wind Farm", wzClient: "Client (optional)", wzTask: "First task (optional)", wzTaskPh: "e.g. Collect the input data", wzDue: "Due date",
        wzProjSkip: "Without a name the step is skipped.", wzTemplate: "Or start from a study template…", wzCreate: "Create project", wzMade: "Project “{p}” is created.", wzMadeHint: "You add tasks, deadlines, notes and files in its page.",
        wzDoneT: "Done – you can start", wzTipK: "search and commands (new task, backups, …)", wzTipKeys: "all keyboard shortcuts", wzTipSet: "Settings (bottom left): look, modules, backups, AI", wzTipAgain: "This guide: Ctrl+K → Initial setup",
        wzTour: "Short tour of the program", wzOpen: "Open the project", wzFinish: "Done" },
    },
    css: `.wz-dlg { width: min(560px, 94vw); max-width: 94vw; min-height: min(480px, 88vh); max-height: 88vh; display: flex; flex-direction: column; gap: 10px; } .wz-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
      .wz-dots { display: flex; gap: 6px; } .wz-dots i { width: 8px; height: 8px; border-radius: 50%; background: var(--border); } .wz-dots i.past { background: color-mix(in srgb, var(--accent) 45%, var(--border)); } .wz-dots i.on { background: var(--accent); }
      .wz-body { display: flex; flex-direction: column; gap: 10px; overflow: auto; min-height: 0; flex: 1 1 auto; padding: 2px; } .wz-body h2 { margin: 0; } .wz-body p { margin: 0; line-height: 1.45; }
      .wz-path { display: block; overflow-wrap: anywhere; } .wz-note { font-size: 12.5px; } .wz-msg { color: var(--muted); overflow-wrap: anywhere; } .wz-ok { color: var(--ok); font-weight: 600; }
      .wz-row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; } .wz-row > .muted { width: 110px; flex: none; }
      .wz-sw { display: flex; gap: 8px; flex-wrap: wrap; } .wz-sw button { width: 28px; height: 28px; min-width: 0; padding: 0; border-radius: 50%; border: 2px solid transparent; position: relative; } .wz-sw button.on { outline: 2px solid var(--accent); outline-offset: 2px; }
      .wz-sw button span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
      .wz-f { display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; color: var(--muted); } .wz-f input { font-size: 14px; } .wz-two { display: grid; grid-template-columns: 1fr 160px; gap: 10px; }
      .wz-tips { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 6px; line-height: 1.4; }
      @media (max-width: 520px) { .wz-two { grid-template-columns: 1fr; } .wz-row > .muted { width: 100%; } }`,
  };
};
