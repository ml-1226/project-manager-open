// "Odhad a ďalší krok": two hints that learn from your own history and never act by themselves –
//  1. in the task form: how many hours to plan (from similar FINISHED tasks: their logged hours, else their estimate) – "Use 4 h" or ignore;
//  2. on the project overview: the typical next step (what other projects / study templates of the same framework did after the point this project has reached).
// Rules do the work (plugins/aiplan/logic.js, tests/aiplan.test.js); the optional local AI (Settings → AI) only judges a short numbered list on a click:
// which past tasks are really the same kind of work, which candidate step fits the state of the project now. It never writes a number of hours or a step.
import { historyOf, similarTasks, estimateOf, samePrompt, parseSame, nextSteps, stateFacts, pickPrompt, parsePick, estH, fh } from "./logic.js";

export default sdk => {
  const { html, useState, useEffect, useMemo, api, t, util } = sdk;
  const lang = () => (sdk.getLang() === "en" ? "en" : "sk");
  const errMsg = e => String(e?.message || e || "");
  const json = text => { try { return JSON.parse(text); } catch { const i = String(text).search(/[{[]/); if (i < 0) return null; for (let e = String(text).length; e > i; e--) { try { return JSON.parse(String(text).slice(i, e)); } catch { /* shorter */ } } return null; } };

  function useReady() {
    const [r, setR] = useState(false);
    useEffect(() => {
      let live = true;
      Promise.resolve(sdk.services.aiReady ? sdk.services.aiReady() : false).then(v => live && setR(!!v)).catch(() => live && setR(false));
      return () => { live = false; };
    }, []);
    return r;
  }
  const askAi = o => { if (!sdk.services.aiAsk) throw new Error(t("apNoAi")); return sdk.services.aiAsk(o); };

  // ---------- task form: suggested hours ----------
  function EstimateHint({ f, set, data }) {
    const ready = useReady();
    const [title, setTitle] = useState(f.title || "");
    const [hide, setHide] = useState("");
    const [ai, setAi] = useState(null); // { busy } | { picked: [similar tasks] } | { err }
    useEffect(() => { const h = setTimeout(() => setTitle(f.title || ""), 450); return () => clearTimeout(h); }, [f.title]);
    useEffect(() => { setAi(null); }, [title, f.id, f.projectId]);
    const hist = useMemo(() => historyOf(data, { skipId: f.id }), [data.tasks, data.time, f.id]);
    const similar = useMemo(() => similarTasks({ title, tags: f.tags, projectId: f.projectId }, hist, sdk.text), [title, f.tags, f.projectId, hist]);
    const picked = ai?.picked && ai.picked.length ? ai.picked : null;
    const used = picked || similar;
    const est = useMemo(() => estimateOf(used), [used]);
    const mine = estH(f.est);
    if (!est || hide === title) return null;
    const noneOk = ai?.picked && !ai.picked.length;
    const level = noneOk ? "weak" : est.level;
    // an estimate is already there: only a warning when it is far from what similar tasks took
    const far = mine > 0 && (mine < est.hours * 0.5 || mine > est.hours * 2);
    if (mine > 0 && (!far || level === "weak")) return null;
    const pn = id => data.projects.find(p => p.id === id)?.name || "";
    const check = async () => {
      setAi({ busy: true });
      try {
        const list = similar.map(x => ({ ...x, project: pn(x.projectId) }));
        const p = samePrompt({ title, notes: f.notes }, list, { lang: lang() });
        const r = parseSame(await askAi({ ...p, maxTokens: 80 }), similar, json);
        setAi(r ? { picked: r } : { err: t("apNoAnswer") });
      } catch (e) { setAi({ err: t("aiErr", { msg: errMsg(e) }) }); }
    };
    const rangeTxt = est.n > 1 && est.low !== est.high ? ` (${fh(est.low)}–${fh(est.high)} h)` : "";
    return html`<div className=${"ap-est lv-" + level}>
      <div className="ap-line">
        <span className="ap-ic" aria-hidden="true">⏱</span>
        <span className="ap-txt">${mine > 0 ? t("apFar", { y: fh(mine), x: fh(est.hours) }) : html`<b>${t("apAbout")} ${fh(est.hours)} h</b>${rangeTxt}`}
          <small className="muted"> · ${t("apFrom", { n: est.n })}${picked ? " · ✨ " + t("apAiPicked", { k: picked.length, n: similar.length }) : ""}${level === "weak" ? " · " + t("apWeak") : ""}</small></span>
        <span className="sp"></span>
        <button type="button" className="primary sm" onClick=${() => { set("est", String(est.hours)); setHide(title); }}>${t("apUse", { h: fh(est.hours) })}</button>
        ${ready && similar.length > 1 && !ai?.picked && html`<button type="button" className="ghost sm" disabled=${!!ai?.busy} title=${t("apCheckT")} onClick=${check}>${ai?.busy ? "…" : "✨ " + t("apCheck")}</button>`}
        <button type="button" className="ghost sm" title=${t("apIgnore")} onClick=${() => setHide(title)}>✕</button>
      </div>
      ${noneOk && html`<small className="muted">✨ ${t("apAiNone")}</small>`}
      ${ai?.err && html`<small className="late">${ai.err}</small>`}
      <details className="ap-why"><summary>${t("apWhy")}</summary>
        <ul>${similar.map(x => html`<li key=${x.id} className=${picked && !picked.some(p => p.id === x.id) ? "off" : ""}><span className="ap-t">${x.title}</span><span className="muted">${pn(x.projectId) ? pn(x.projectId) + " · " : ""}${fh(x.hours)} h ${x.src === "est" ? "(" + t("apEstSrc") + ")" : ""}</span></li>`)}</ul>
        <small className="muted">${t("apRule")}</small></details>
    </div>`;
  }

  // ---------- project overview: typical next step ----------
  function NextStep({ data, actions, project }) {
    const ready = useReady();
    const today = util.todayIso();
    const dismissed = data.docs?.aiplan?.dismissed?.[project.id] || [];
    const [gone, setGone] = useState(dismissed);
    const [ai, setAi] = useState(null); // { busy } | { picks, reason } | { err }
    const [all, setAll] = useState(false);
    useEffect(() => { setGone(data.docs?.aiplan?.dismissed?.[project.id] || []); setAi(null); setAll(false); }, [project.id]);
    const templates = useMemo(() => (sdk.services.studyTemplates ? sdk.services.studyTemplates(data) : data.docs?.["project-templates"] || []), [data.docs]);
    const res = useMemo(() => nextSteps(data, project, sdk.text, { templates, today, dismissed: gone, max: 8, lang: lang() }), [data.tasks, data.projects, data.inputs, project, templates, gone]);
    const hist = useMemo(() => historyOf(data), [data.tasks, data.time]);
    if (project.status === "done") return null;
    const facts = () => stateFacts(data, project, { lang: lang() });
    const hoursOf = title => estimateOf(similarTasks({ title, projectId: project.id }, hist, sdk.text));
    const picks = ai?.picks || [];
    const ordered = [...picks.map(p => ({ ...p, ai: true })), ...res.items.filter(x => !picks.some(p => p.id === x.id))];
    const shown = all ? ordered : ordered.slice(0, 4);
    const firstNext = shown.find(x => x.kind === "next")?.id; // "after …" is said once, on the first step
    const run = async () => {
      setAi({ busy: true });
      try {
        const f = facts(), p = pickPrompt(f, res.items, { lang: lang() });
        const r = parsePick(await askAi({ ...p, maxTokens: 140 }), res.items, f, json);
        setAi(r ? { picks: r.picks, reason: r.reason, none: !r.picks.length } : { err: t("apNoAnswer") });
      } catch (e) { setAi({ err: t("aiErr", { msg: errMsg(e) }) }); }
    };
    const save = async list => { setGone(list); try { await api.writeDoc("aiplan", { ...(data.docs?.aiplan || {}), dismissed: { ...(data.docs?.aiplan?.dismissed || {}), [project.id]: list } }); } catch { /* the local state still works */ } };
    const add = async x => {
      const e = x.kind === "input" ? null : hoursOf(x.title);
      await actions.saveTask({ title: x.title, projectId: project.id, status: "todo", priority: 1, due: "", est: e && e.n >= 2 ? String(e.hours) : "", notes: x.kind === "input" ? "" : t("apTaskNote", { n: x.support, of: x.of }), order: Date.now() });
      actions.toast("✓ " + t("apAdded"));
      save([...gone, x.id]);
    };
    const why = x => x.kind === "input" ? t("apWhyInput", { n: x.late > 0 ? x.late : x.wait, who: x.provider || "—" })
      : x.kind === "gap" ? t("apWhyGap", { n: x.support, of: x.of }) : t("apWhyNext", { n: x.support, of: x.of }) + (x.after && x.id === firstNext ? " · " + t("apAfter", { s: x.after }) : "");
    return html`<section className="panel ap-next">
      <h2>🧭 ${t("apNextT")}<span className="sp"></span>
        ${ready && res.items.length > 1 && html`<button className="ghost sm" disabled=${!!ai?.busy} title=${t("apPickT")} onClick=${run}>${ai?.busy ? "…" : "✨ " + t("apPick")}</button>`}</h2>
      ${!project.framework && html`<p className="muted">${t("apNoFw")}</p>`}
      ${project.framework && !res.sources && !res.items.length && html`<p className="muted">${t("apNoSrc", { fw: project.framework })}</p>`}
      ${(res.sources > 0 || res.items.length > 0) && !shown.length && html`<p className="muted">✓ ${t("apAllDone")}</p>`}
      ${ai?.err && html`<p className="late">${ai.err}</p>`}
      ${ai?.picks && html`<p className="ap-ai">✨ ${ai.none ? t("apAiNoneStep") : ai.reason || t("apAiFits")}<small className="muted"> · ${t("apAiNote")}</small></p>`}
      <div className="rows">${shown.map(x => {
        const e = x.kind === "input" ? null : hoursOf(x.title);
        return html`<div key=${x.id} className=${"row ap-step k-" + x.kind + (x.ai ? " ai" : "")}>
          <span className="ap-k" title=${t("apK_" + x.kind)}>${x.kind === "input" ? "⏳" : x.kind === "gap" ? "↩" : "→"}</span>
          <div className="row-tx"><span className="ap-st">${x.title}${e ? html`<span className="chip ap-h" title=${t("apHoursT", { n: e.n })}>≈ ${fh(e.hours)} h</span>` : ""}</span>
            <small className="muted" title=${(x.from || []).join(", ")}>${x.ai ? "✨ " : ""}${why(x)}</small></div>
          <button className="sm" title=${t("apAddT")} onClick=${() => add(x)}>＋ ${t("apAdd")}</button>
          <button className="ghost sm" title=${t("apNotNow")} onClick=${() => save([...gone, x.id])}>✕</button>
        </div>`;
      })}</div>
      <div className="inline ap-foot">
        ${ordered.length > 4 && html`<button className="ghost sm" onClick=${() => setAll(!all)}>${all ? t("apLess") : t("apMore", { n: ordered.length - 4 })}</button>`}
        ${res.hidden > 0 && html`<button className="ghost sm" onClick=${() => save([])}>↺ ${t("apHidden", { n: res.hidden })}</button>`}
        ${res.sources > 0 && html`<small className="muted">${t("apBasis", { n: res.sources })}</small>`}
      </div>
    </section>`;
  }

  return {
    id: "aiplan",
    order: 59,
    docs: ["aiplan"],
    taskFields: [{ order: 20, view: EstimateHint }],
    overview: [{ order: 12, view: NextStep }],
    i18n: {
      sk: { apNoAi: "AI nie je dostupná", apNoAnswer: "AI nevedela odpovedať – ostáva poradie z pravidiel.",
        apAbout: "Odhad", apFrom: "z {n} podobných hotových úloh", apWeak: "málo údajov", apUse: "Použiť {h} h", apCheck: "AI skontrolovať", apCheckT: "AI vyberie, ktoré z podobných úloh sú naozaj ten istý druh práce", apIgnore: "Ignorovať", apWhy: "Z čoho vychádza", apEstSrc: "odhad",
        apRule: "Medián skutočných hodín (zapísané hodiny, inak odhad hotovej úlohy). Podobnosť názvov ráta rovnaký systém ako Ctrl+K – slovenské tvary a SK/EN synonymá.",
        apAiPicked: "AI: {k} z {n} je to isté", apAiNone: "AI nenašla medzi podobnými úlohami porovnateľnú – číslo ber s rezervou.", apFar: "Podobné úlohy trvali ≈ {x} h, ty si zadal {y} h.",
        apNextT: "Ďalší krok", apPick: "Čo sedí teraz", apPickT: "AI vyberie z kandidátov krok, ktorý najlepšie sedí na aktuálny stav projektu", apAdd: "Úloha", apAddT: "Vytvoriť z toho úlohu", apNotNow: "Teraz nie", apAdded: "Úloha pridaná", apMore: "Ďalšie ({n})", apLess: "Menej", apHidden: "{n} skrytých – ukázať", apBasis: "podľa {n} podobných projektov a šablón",
        apNoFw: "Vyplň Framework v informáciách o projekte (napr. G99) – podľa neho nájdem podobné projekty a šablóny.", apNoSrc: "Nemám s čím porovnať: žiadny iný projekt (aspoň 3 úlohy) ani šablóna s frameworkom „{fw}“.", apAllDone: "Všetko, čo mali podobné projekty, tu už je.",
        apWhyNext: "{n} z {of} podobných to robilo ďalej", apAfter: "po „{s}“", apWhyGap: "{n} z {of} podobných to robilo skôr – chýba tu?", apWhyInput: "čaká sa {n} d na {who}",
        apK_next: "Typicky nasleduje", apK_gap: "Býva skôr – možno zabudnuté", apK_input: "Čaká sa na vstup", apHoursT: "z {n} podobných hotových úloh", apTaskNote: "Návrh: {n} z {of} podobných projektov / šablón má tento krok.",
        apAiFits: "Podľa stavu projektu sedí najlepšie toto.", apAiNoneStep: "AI nevidí lepšie poradie než to dole.", apAiNote: "Odpoveď malého lokálneho modelu, vyberá len z tohto zoznamu." },
      en: { apNoAi: "AI is not available", apNoAnswer: "The AI could not answer – the order of the rules stays.",
        apAbout: "About", apFrom: "from {n} similar finished tasks", apWeak: "little data", apUse: "Use {h} h", apCheck: "AI check", apCheckT: "The AI picks which of the similar tasks are really the same kind of work", apIgnore: "Ignore", apWhy: "What it is based on", apEstSrc: "estimate",
        apRule: "Median of the real hours (logged hours, else the estimate of a finished task). Title similarity uses the Ctrl+K rules – Slovak forms and SK/EN synonyms.",
        apAiPicked: "AI: {k} of {n} are the same", apAiNone: "The AI found no comparable task among the similar ones – take the number with a grain of salt.", apFar: "Similar tasks took ≈ {x} h, you entered {y} h.",
        apNextT: "Next step", apPick: "What fits now", apPickT: "The AI picks the candidate that fits the current state of the project best", apAdd: "Task", apAddT: "Create a task from it", apNotNow: "Not now", apAdded: "Task added", apMore: "More ({n})", apLess: "Less", apHidden: "{n} hidden – show", apBasis: "based on {n} similar projects and templates",
        apNoFw: "Fill in the Framework in the project info (e.g. G99) – it is used to find similar projects and templates.", apNoSrc: "Nothing to compare with: no other project (at least 3 tasks) or template with the framework “{fw}”.", apAllDone: "Everything similar projects had is already here.",
        apWhyNext: "{n} of {of} similar ones did this next", apAfter: "after “{s}”", apWhyGap: "{n} of {of} similar ones did this earlier – missing here?", apWhyInput: "waiting {n} d for {who}",
        apK_next: "Typically comes next", apK_gap: "Usually earlier – maybe forgotten", apK_input: "Waiting for an input", apHoursT: "from {n} similar finished tasks", apTaskNote: "Suggestion: {n} of {of} similar projects / templates have this step.",
        apAiFits: "Given the state of the project this fits best.", apAiNoneStep: "The AI sees no better order than the one below.", apAiNote: "Answer of a small local model, it only picks from this list." },
    },
    css: `
.ap-est { margin: 8px 0; padding: 8px 10px; border-radius: 12px; border: 1px dashed color-mix(in srgb, var(--accent) 45%, var(--border)); background: color-mix(in srgb, var(--accent) 6%, var(--card)); display: grid; gap: 4px; }
.ap-est.lv-weak { border-color: var(--border); background: var(--card-2); }
.ap-line { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; } .ap-ic { flex: none; } .ap-txt { min-width: 0; flex: 1 1 180px; }
.ap-why summary { cursor: pointer; font-size: 12px; color: var(--muted); } .ap-why ul { list-style: none; margin: 4px 0; padding: 0; display: grid; gap: 2px; font-size: 12.5px; }
.ap-why li { display: flex; gap: 8px; justify-content: space-between; } .ap-why li.off { opacity: .45; text-decoration: line-through; } .ap-t { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ap-next .ap-ai { margin: 0 0 8px; padding: 8px 10px; border-radius: 10px; background: color-mix(in srgb, var(--accent) 8%, var(--card)); font-size: 13px; line-height: 1.45; }
.ap-step { align-items: flex-start; gap: 8px; } .ap-step.ai { box-shadow: inset 3px 0 0 var(--accent); } .ap-k { width: 20px; flex: none; text-align: center; opacity: .75; margin-top: 2px; }
.ap-st { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-weight: 600; } .ap-h { font-weight: 500; font-size: 11.5px; } .ap-step small { display: block; white-space: normal; line-height: 1.35; }
.ap-step.k-gap .ap-st { font-weight: 500; } .ap-foot { margin-top: 6px; align-items: center; flex-wrap: wrap; gap: 8px; }`,
  };
};
