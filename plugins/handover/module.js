// "Project handover": one click on a project → a short overview for a colleague who takes it over (status, open tasks, missing inputs,
// open comments, key dates, hours, contacts). The overview is built by rules from the data; the local AI (module "ai") may add a short
// "in a nutshell" paragraph (numbers checked, see logic.js). The text is editable, can be copied, saved, mailed or kept as a project note.
import { handoverData, handoverMarkdown, handoverPrompt, handoverFacts, vetSummary, isoOf } from "./logic.js";

export default sdk => {
  const { html, useState, useEffect, useRef, api, t, services, util } = sdk;
  const lang = () => (sdk.getLang() === "en" ? "en" : "sk");
  const loadChanges = async () => { try { return (await api.sys.getData(["changes"], [])).changes || []; } catch { return []; } };
  const fmt = x => (x && /^\d{4}-\d{2}-\d{2}$/.test(x) ? util.fmtDate(x) + " " + x.slice(0, 4) : x);

  function useReady() {
    const [r, setR] = useState(null);
    useEffect(() => {
      let live = true;
      Promise.resolve(services.aiReady ? services.aiReady() : false).then(v => live && setR(!!v)).catch(() => live && setR(false));
      return () => { live = false; };
    }, []);
    return r;
  }

  function Handover({ data, actions, project }) {
    const ready = useReady();
    const [md, setMd] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [dirty, setDirty] = useState(false);
    const dref = useRef(null);
    const build = async (summary = "") => {
      const d = handoverData(data, { projectId: project.id, today: util.todayIso(), changes: await loadChanges() });
      dref.current = d;
      setMd(handoverMarkdown(d, { lang: lang(), fmt, summary }));
      setDirty(false);
      return d;
    };
    useEffect(() => { build(); }, [project.id]); // eslint-disable-line
    const withAi = async () => {
      if (dirty && !(await sdk.dialog.ask(t("hoRebuildQ")))) return;
      setBusy(true); setErr("");
      try {
        const d = await build();
        const raw = await services.aiAsk({ ...handoverPrompt(d, { lang: lang() }), maxTokens: 320 });
        const sum = vetSummary(raw, handoverFacts(d, { lang: lang() }), 900, lang());
        if (sum) setMd(handoverMarkdown(d, { lang: lang(), fmt, summary: sum })); else setErr(t("hoNoSummary"));
      } catch (e) { setErr(t("aiErr", { msg: String(e?.message || e) })); }
      setBusy(false);
    };
    const name = `${t("hoFile")}-${(project.name || "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "")}`;
    const copy = async () => { try { await navigator.clipboard.writeText(md); actions.toast("✓ " + t("awCopied")); } catch { actions.toast(t("awCopyFail")); } };
    const asNote = async () => {
      const rec = await api.save("notes", { projectId: project.id, title: `${t("hoNoteTitle")} ${isoOf(Date.now())}`, updated: Date.now() });
      await api.writeFile("notes", rec.id, "md", md);
      await actions.refresh();
      actions.toast("✓ " + t("hoNoteSaved"));
    };
    return html`<div className="ho">
      <section className="panel">
        <h2>📤 ${t("hoTitle")}</h2>
        <p className="muted">${t("hoHelp")}</p>
        <div className="inline">
          <button className="primary" disabled=${busy || !ready} title=${ready ? "" : t("hoNeedAi")} onClick=${withAi}>✨ ${t("hoAi")}</button>
          <button className="ghost" disabled=${busy} onClick=${async () => { if (dirty && !(await sdk.dialog.ask(t("hoRebuildQ")))) return; build(); }}>↻ ${t("hoRebuild")}</button>
          ${busy && html`<span className="muted ho-busy"><span className="ho-dot"></span>${t("hoBusy")}</span>`}
          ${ready === false && html`<small className="muted">${t("hoNoAi")}</small>`}
        </div>
        ${err && html`<p className="late">${err}</p>`}
        <textarea className="ho-md" rows="22" value=${md} onChange=${e => { setMd(e.target.value); setDirty(true); }}></textarea>
        <div className="inline">
          <button onClick=${copy}>⧉ ${t("awCopy")}</button>
          <button onClick=${async () => { const p = await sdk.saveText(name, "md", md); if (p) actions.toast("✓ " + p); }}>💾 ${t("awSave")}</button>
          <button onClick=${() => sdk.composeMail(actions, { to: [], subject: `${t("hoTitle")}: ${project.name}`, body: md.replace(/^#+\s*/gm, "").replace(/\*\*/g, "").replace(/^_(.*)_$/gm, "$1") })}>✉ ${t("awMail")}</button>
          <button onClick=${asNote}>📝 ${t("hoAsNote")}</button>
          <small className="muted">${t("hoNote")}</small>
        </div>
      </section>
    </div>`;
  }

  return {
    id: "handover",
    order: 63,
    docs: [],
    projectTab: { order: 63, more: true, id: "handover", label: () => "📤 " + t("hoTab"), view: Handover },
    projectExports: [{ order: 30, icon: "📤", label: "hoTab", hint: "hoHint", run: (project, data, actions) => actions.go({ view: "project", projectId: project.id, tab: "handover" }) }],
    commands: a => [{ id: "ho-open", icon: "📤", label: t("hoCmd"), keys: "handover odovzdanie projektu prehľad kolega summary takeover prevziať", run: () => { const r = a.route(); if (r.view === "project") a.go({ view: "project", projectId: r.projectId, tab: "handover" }); else a.toast(t("hoPickProject")); } }],
    i18n: {
      sk: { hoTab: "Odovzdanie", hoHint: "Prehľad projektu pre kolegu, ktorý ho preberá", hoTitle: "Odovzdanie projektu", hoHelp: "Krátky prehľad pre kolegu, ktorý projekt preberá: stav, otvorené úlohy, chýbajúce vstupy, pripomienky, termíny a kontakty. Zostaví sa z tvojich údajov; AI môže navrch pridať zhrnutie. Text si uprav a pošli.",
        hoAi: "Pridať zhrnutie od AI", hoRebuild: "Zostaviť znova", hoBusy: "AI píše zhrnutie…", hoNoAi: "AI nie je zapnutá – prehľad sa zostaví aj bez nej (Nastavenia → AI).", hoNeedAi: "Zapni AI v Nastaveniach", hoNoSummary: "AI nenapísala použiteľné zhrnutie (alebo v ňom boli čísla, ktoré v údajoch nie sú) – prehľad ostáva bez neho.",
        hoRebuildQ: "Prehľad máš upravený. Zostaviť ho znova a prepísať úpravy?", hoAsNote: "Uložiť ako poznámku", hoNoteTitle: "Odovzdanie", hoNoteSaved: "Poznámka uložená v projekte", hoNote: "Čistý text s Markdown značkami.", hoFile: "odovzdanie", hoCmd: "Odovzdanie projektu (prehľad pre kolegu)", hoPickProject: "Otvor najprv projekt" },
      en: { hoTab: "Handover", hoHint: "Overview of the project for a colleague taking it over", hoTitle: "Project handover", hoHelp: "A short overview for a colleague who takes the project over: status, open tasks, missing inputs, comments, dates and contacts. It is built from your data; the AI can add a summary on top. Edit the text and send it.",
        hoAi: "Add an AI summary", hoRebuild: "Build again", hoBusy: "The AI is writing the summary…", hoNoAi: "The AI is off – the overview is built without it (Settings → AI).", hoNeedAi: "Switch the AI on in Settings", hoNoSummary: "The AI did not write a usable summary (or it had numbers that are not in the data) – the overview stays without it.",
        hoRebuildQ: "You edited the overview. Build it again and overwrite your edits?", hoAsNote: "Save as a note", hoNoteTitle: "Handover", hoNoteSaved: "Note saved in the project", hoNote: "Plain text with Markdown marks.", hoFile: "handover", hoCmd: "Project handover (overview for a colleague)", hoPickProject: "Open a project first" },
    },
    css: `
.ho .ho-md { width: 100%; margin: 10px 0; font-family: ui-monospace, Consolas, monospace; font-size: 12.5px; line-height: 1.5; }
.ho-busy { display: inline-flex; align-items: center; gap: 8px; } .ho-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); animation: hoPulse 1s ease-in-out infinite; }
@keyframes hoPulse { 50% { opacity: .25; transform: scale(.7); } } @media (prefers-reduced-motion: reduce) { .ho-dot { animation: none; } }`,
  };
};
