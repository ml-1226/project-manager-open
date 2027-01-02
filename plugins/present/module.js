// Presentation mode: a project in full screen, clean and ready to show at a meeting. Reads the project (name, milestones, tasks,
// inputs, open assumptions, hours) and draws it as slides – it never changes any data. Pure parts: logic.js (tests/present.test.js).
import { buildSlides, keyAction, daysBetween } from "./logic.js";

export default sdk => {
  const { html, useState, useEffect, useRef, useMemo, t, util } = sdk;
  const fh = h => (Math.round(h * 10) / 10).toLocaleString(sdk.loc());
  const fd = d => util.fmtDate(d);

  // OS full screen: the Tauri window when it can (needs the permission in capabilities), else the browser's own full screen
  async function setFull(on) {
    const inv = window.__TAURI_INTERNALS__?.invoke;
    if (inv) {
      try { await inv("plugin:window|set_fullscreen", { label: window.pm?.label || "main", value: on }); return "win"; } catch { /* no permission → browser */ }
    }
    try {
      if (on) { await document.documentElement.requestFullscreen(); return "dom"; }
      if (document.fullscreenElement) await document.exitFullscreen();
    } catch { /* stays windowed – the slides still cover the whole window */ }
    return "";
  }

  const when = days => (days == null ? "" : days === 0 ? t("pzToday") : days > 0 ? t("pzIn", { n: days }) : t("pzAgo", { n: -days }));

  function Title({ project, data, slides }) {
    const h = sdk.services.healthOf?.(project, data);
    const tk = slides.find(s => s.id === "tasks")?.tasks, ms = slides.find(s => s.id === "milestones")?.items || [];
    const next = ms.find(m => m.state === "next") || ms.find(m => m.state === "late");
    const inp = slides.find(s => s.id === "inputs")?.inputs;
    const meta = [project.client, project.grid, project.framework].filter(x => x && x !== "—");
    return html`<div className="pz-title">
      <div className="pz-pills"><span className=${"pz-pill st-" + project.status}>${t("st_" + project.status)}</span>
        ${h && h.level !== "done" && html`<span className=${"pz-pill hl-" + h.level}>${t("hl_" + h.level)}</span>`}</div>
      <h1 style=${{ "--pc": project.color || "var(--accent)" }}><i className="pz-bar"></i>${project.name}</h1>
      ${project.phase && html`<div className="pz-phase">${project.phase}</div>`}
      ${meta.length > 0 && html`<div className="pz-meta">${meta.map((x, i) => html`<span key=${i}>${x}</span>`)}</div>`}
      ${project.description && html`<p className="pz-desc">${project.description}</p>`}
      <div className="pz-kpis">
        ${tk && html`<div className="pz-kpi"><b>${tk.open}</b><span>${t("pzOpenTasks")}</span>${tk.late.n > 0 && html`<em className="late">${t("pzLate", { n: tk.late.n })}</em>`}</div>`}
        ${next && html`<div className=${"pz-kpi" + (next.state === "late" ? " bad" : "")}><b>${next.date ? fd(next.date) : "—"}</b><span>${next.title}</span><em className=${next.state === "late" ? "late" : ""}>${when(next.days)}</em></div>`}
        ${inp && html`<div className="pz-kpi"><b>${inp.received}/${inp.total}</b><span>${t("pzInputsIn")}</span></div>`}
      </div>
    </div>`;
  }

  function Milestones({ items }) {
    return html`<div className="pz-slide"><h2>${t("milestones")}</h2>
      <ol className="pz-ms">${items.map((m, i) => html`<li key=${m.id || i} className=${"ms-" + m.state}>
        <i className="pz-dot"></i>
        <div className="pz-ms-t">${m.title}</div>
        <div className="pz-ms-d">${m.submitted ? "✓ " + t("pzSubmitted", { d: fd(m.submitted) }) : m.date ? fd(m.date) : t("pzNoDate")}${m.state === "done" || m.submitted ? "" : m.days != null ? " · " + when(m.days) : ""}</div>
      </li>`)}</ol></div>`;
  }

  function TaskCol({ title, cls, g }) {
    if (!g.n) return null;
    return html`<section className=${"pz-col " + cls}><h3>${title} <em>${g.n}</em></h3>
      ${g.rows.map(r => html`<div key=${r.id} className=${"pz-task" + (r.late ? " late" : "")}>
        <div className="pz-task-t">${r.title}</div>
        <div className="pz-task-m">${r.due ? html`<span>${fd(r.due)}</span>` : ""}${r.check ? html`<span>☑ ${r.check.done}/${r.check.total}</span>` : ""}</div>
      </div>`)}
      ${g.more > 0 && html`<div className="pz-more">${t("pzMore", { n: g.more })}</div>`}</section>`;
  }
  function Tasks({ tasks }) {
    return html`<div className="pz-slide"><h2>${t("pzTasks")}</h2>
      <div className="pz-prog"><div className="pz-prog-bar"><i style=${{ width: tasks.pct + "%" }}></i></div><span>${t("pzDoneOf", { a: tasks.done, b: tasks.total })} · ${tasks.pct} %</span></div>
      <div className="pz-cols">
        <${TaskCol} title=${t("pzLateCol")} cls="c-late" g=${tasks.late} />
        <${TaskCol} title=${t("pzDoing")} cls="c-doing" g=${tasks.doing} />
        <${TaskCol} title=${t("pzTodo")} cls="c-todo" g=${tasks.todo} />
        <${TaskCol} title=${t("pzWaiting")} cls="c-wait" g=${tasks.waiting} />
      </div>
      ${tasks.open === 0 && html`<p className="pz-empty">${t("pzAllDone")}</p>`}</div>`;
  }

  function Inputs({ inputs }) {
    return html`<div className="pz-slide"><h2>${t("pzInputs")}</h2>
      <div className="pz-prog"><div className="pz-prog-bar"><i style=${{ width: inputs.pct + "%" }}></i></div><span>${t("pzReceived", { a: inputs.received, b: inputs.total })} · ${inputs.pct} %</span></div>
      ${inputs.open.length > 0 ? html`<div className="pz-list">${inputs.open.map(x => html`<div key=${x.id} className=${"pz-row" + (x.late ? " late" : "")}>
        <b>${x.name}</b><span>${x.provider}</span><span>${x.due ? fd(x.due) : ""}</span></div>`)}
        ${inputs.more > 0 && html`<div className="pz-more">${t("pzMore", { n: inputs.more })}</div>`}</div>`
        : html`<p className="pz-empty">${t("pzAllIn")}</p>`}</div>`;
  }

  function Assume({ assume }) {
    return html`<div className="pz-slide"><h2>${t("pzAssume")}</h2>
      <div className="pz-list">${assume.rows.map(x => html`<div key=${x.id} className="pz-row one"><i>${x.kind === "decision" ? "⚖" : "📌"}</i><b>${x.text}</b></div>`)}
      ${assume.more > 0 && html`<div className="pz-more">${t("pzMore", { n: assume.more })}</div>`}</div></div>`;
  }

  function Hours({ hours }) {
    const max = Math.max(1, ...hours.bars.map(b => b.h));
    return html`<div className="pz-slide"><h2>${t("pzHours")}</h2>
      <div className="pz-hrs">
        <div className="pz-big"><b>${fh(hours.scope)}</b><span>${hours.budget ? t("pzOfBudget", { h: fh(hours.budget), p: hours.pct }) : t("pzHoursLogged")}</span>
          ${hours.budget > 0 && html`<div className="pz-prog-bar wide"><i className=${hours.pct >= 100 ? "bad" : hours.pct >= 80 ? "warn" : ""} style=${{ width: Math.min(100, hours.pct) + "%" }}></i></div>`}
          ${hours.extra > 0 && html`<small>${t("pzExtra", { h: fh(hours.extra) })}</small>`}</div>
        <div className="pz-chart" aria-label=${t("pzWeeks")}>${hours.bars.map((b, i) => html`<div key=${i} className="pz-chart-c"><i style=${{ height: Math.round((100 * b.h) / max) + "%" }}></i><b>${b.h ? fh(b.h) : ""}</b><span>${fd(b.from).replace(/\s?\d{4}$/, "")}</span></div>`)}</div>
      </div></div>`;
  }

  const LABEL = { title: "pzSTitle", milestones: "milestones", tasks: "pzTasks", inputs: "pzInputs", assume: "pzAssume", hours: "pzHours" };

  function Present({ data, actions, close, projectId }) {
    const project = data.projects.find(p => p.id === projectId);
    const today = util.todayIso();
    const [client, setClient] = useState(false);
    const [i, setI] = useState(0);
    const [dark, setDark] = useState(() => document.documentElement.dataset.theme !== "light");
    const [idle, setIdle] = useState(false);
    const [full, setFull_] = useState(false);
    const mode = useRef("");
    const slides = useMemo(() => buildSlides(data, project, today, { client }), [data, project, today, client]);
    const n = slides.length, cur = Math.min(i, n - 1);
    const slide = slides[cur];

    const toggleFull = async on => {
      const want = on ?? !full;
      mode.current = (await setFull(want)) || mode.current; setFull_(want && !!mode.current);
    };
    const exit = async () => { if (full || document.fullscreenElement) await setFull(false); close(); };
    const fire = a => {
      if (a === "next") setI(x => Math.min(x + 1, n - 1));
      else if (a === "prev") setI(x => Math.max(x - 1, 0));
      else if (a === "first") setI(0);
      else if (a === "last") setI(n - 1);
      else if (a === "exit") exit();
      else if (a === "full") toggleFull();
      else if (a === "client") setClient(c => !c);
      else if (a === "theme") setDark(d => !d);
      else if (typeof a === "number" && a < n) setI(a);
    };
    const fireRef = useRef(fire); fireRef.current = fire;
    useEffect(() => {
      toggleFull(true);
      const key = e => { const a = keyAction(e.key, e.ctrlKey || e.metaKey || e.altKey); if (a == null) return; e.preventDefault(); e.stopPropagation(); fireRef.current(a); };
      const fs = () => { if (mode.current === "dom" && !document.fullscreenElement) { mode.current = ""; close(); } };
      addEventListener("keydown", key, true); document.addEventListener("fullscreenchange", fs);
      return () => { removeEventListener("keydown", key, true); document.removeEventListener("fullscreenchange", fs); if (mode.current === "win") setFull(false); };
    }, []); // eslint-disable-line
    // controls and the mouse pointer fade out while nothing moves
    useEffect(() => {
      let tm; const wake = () => { setIdle(false); clearTimeout(tm); tm = setTimeout(() => setIdle(true), 2800); };
      wake(); addEventListener("mousemove", wake); addEventListener("keydown", wake);
      return () => { clearTimeout(tm); removeEventListener("mousemove", wake); removeEventListener("keydown", wake); };
    }, []);
    if (!project) return null;

    const body = !slide ? null : slide.id === "title" ? html`<${Title} project=${project} data=${data} slides=${slides} />`
      : slide.id === "milestones" ? html`<${Milestones} items=${slide.items} />`
      : slide.id === "tasks" ? html`<${Tasks} tasks=${slide.tasks} />`
      : slide.id === "inputs" ? html`<${Inputs} inputs=${slide.inputs} />`
      : slide.id === "assume" ? html`<${Assume} assume=${slide.assume} />`
      : html`<${Hours} hours=${slide.hours} />`;
    const stop = f => e => { e.stopPropagation(); f(); };

    return html`<div className=${"pz" + (idle ? " idle" : "")} data-theme=${dark ? "dark" : "light"} style=${{ "--pc": project.color || "var(--accent)" }} onClick=${() => fire("next")} role="dialog" aria-label=${t("pzTitle")}>
      <div className="pz-top"><span className="pz-proj">${project.name}</span><span className="pz-count">${cur + 1} / ${n}</span></div>
      <div className=${"pz-stage" + (["title", "milestones", "hours"].includes(slide?.id) ? " is-title" : "")} key=${(slide?.id || "") + cur}>${body}</div>
      <div className="pz-ctl" onClick=${e => e.stopPropagation()}>
        <button className="pz-b" title=${t("pzPrev") + " (←)"} disabled=${cur === 0} onClick=${stop(() => fire("prev"))}>‹</button>
        <div className="pz-dots">${slides.map((s, k) => html`<button key=${s.id} className=${"pz-d" + (k === cur ? " on" : "")} title=${t(LABEL[s.id]) + " (" + (k + 1) + ")"} onClick=${stop(() => setI(k))}><i></i><span>${t(LABEL[s.id])}</span></button>`)}</div>
        <button className="pz-b" title=${t("pzNext") + " (→)"} disabled=${cur >= n - 1} onClick=${stop(() => fire("next"))}>›</button>
        <span className="pz-sep"></span>
        <button className=${"pz-b wide" + (client ? " on" : "")} title=${t("pzClientHint") + " (C)"} onClick=${stop(() => fire("client"))}>${t("pzClient")}</button>
        <button className="pz-b" title=${t("pzTheme") + " (D)"} onClick=${stop(() => fire("theme"))}>${dark ? "☀" : "☾"}</button>
        <button className="pz-b" title=${t("pzFull") + " (F)"} onClick=${stop(() => fire("full"))}>⛶</button>
        <button className="pz-b wide" title=${t("pzExit") + " (Esc)"} onClick=${stop(() => fire("exit"))}>✕ ${t("pzExit")}</button>
      </div>
    </div>`;
  }

  function Btn({ project, actions }) {
    return html`<button className="ghost pz-open" title=${t("pzHint")} onClick=${() => actions.open("present", { projectId: project.id })}>▶ ${t("pzBtn")}</button>`;
  }

  return {
    id: "present",
    hotkeys: [{ keys: "→ / Space / Enter", label: "kbPzNext", group: "kbgPresent" }, { keys: "← / Backspace", label: "kbPzPrev", group: "kbgPresent" }, { keys: "Home / End", label: "kbPzEnds", group: "kbgPresent" }, { keys: "1 … 9", label: "kbPzJump", group: "kbgPresent" }, { keys: "F / C / D", label: "kbPzToggles", group: "kbgPresent" }, { keys: "Esc", label: "kbPzExit", group: "kbgPresent" }],
    order: 60,
    overlays: { present: Present },
    projectHeader: [{ order: 1.5, view: Btn }],
    commands: a => {
      const route = a.route?.() || {}, act = (a.data?.().projects || []).filter(p => p.status !== "done");
      const mk = p => ({ id: "pz-" + p.id, icon: "▶", label: t("pzCmd", { p: p.name }), keys: "prezentovať prezentácia celá obrazovka present presentation full screen meeting porada " + p.name, run: () => a.open("present", { projectId: p.id }) });
      const cur = route.view === "project" && route.projectId ? act.filter(p => p.id === route.projectId) : [];
      return [...cur, ...act.filter(p => !cur.includes(p))].map(mk);
    },
    i18n: {
      sk: { pzBtn: "Prezentovať", pzHint: "Projekt na celú obrazovku – čisto, na ukázanie na porade", pzTitle: "Prezentácia projektu", pzCmd: "Prezentovať projekt: {p}", pzSTitle: "Prehľad", pzTasks: "Úlohy", pzInputs: "Vstupy", pzAssume: "Čaká na potvrdenie", pzHours: "Hodiny", pzOpenTasks: "otvorených úloh", pzLate: "{n} po termíne", pzInputsIn: "vstupov dodaných", pzToday: "dnes", pzIn: "o {n} d", pzAgo: "{n} d po termíne", pzNoDate: "bez termínu", pzSubmitted: "odovzdané {d}", pzMore: "a ďalších {n}", pzDoneOf: "Hotovo {a} z {b}", pzLateCol: "Po termíne", pzDoing: "Rozpracované", pzTodo: "Na rade", pzWaiting: "Čaká", pzAllDone: "Všetky úlohy sú hotové.", pzReceived: "Dodané {a} z {b}", pzAllIn: "Všetky vstupy sú dodané.", pzOfBudget: "h z {h} h ({p} %)", pzHoursLogged: "hodín zapísaných", pzExtra: "+ {h} h extra práce", pzWeeks: "Hodiny po týždňoch", pzPrev: "Späť", pzNext: "Ďalej", pzClient: "Pre klienta", pzClientHint: "Skryje hodiny – na stretnutie s klientom", pzTheme: "Svetlý / tmavý", pzFull: "Celá obrazovka", pzExit: "Skončiť" },
      en: { pzBtn: "Present", pzHint: "The project in full screen – clean, to show at a meeting", pzTitle: "Project presentation", pzCmd: "Present project: {p}", pzSTitle: "Overview", pzTasks: "Tasks", pzInputs: "Inputs", pzAssume: "Waiting for confirmation", pzHours: "Hours", pzOpenTasks: "open tasks", pzLate: "{n} overdue", pzInputsIn: "inputs received", pzToday: "today", pzIn: "in {n} d", pzAgo: "{n} d overdue", pzNoDate: "no date", pzSubmitted: "submitted {d}", pzMore: "and {n} more", pzDoneOf: "{a} of {b} done", pzLateCol: "Overdue", pzDoing: "In progress", pzTodo: "Up next", pzWaiting: "Waiting", pzAllDone: "All tasks are done.", pzReceived: "{a} of {b} received", pzAllIn: "All inputs have been received.", pzOfBudget: "h of {h} h ({p} %)", pzHoursLogged: "hours logged", pzExtra: "+ {h} h extra work", pzWeeks: "Hours per week", pzPrev: "Previous", pzNext: "Next", pzClient: "Client view", pzClientHint: "Hides the hours – for a meeting with the client", pzTheme: "Light / dark", pzFull: "Full screen", pzExit: "Exit" },
    },
    css: `
.pz { position: fixed; inset: 0; z-index: 9500; display: flex; flex-direction: column; background: var(--bg); color: var(--text); font-size: clamp(13px, calc(.7vmin + .6vw + 3px), 34px); user-select: none; overflow: hidden; }
.pz[data-theme="light"] { --bg: #f4f5f9; --card: #ffffff; --card-2: #f7f8fb; --text: #111827; --muted: #596070; --border: rgba(15,23,42,.1); --late: #be123c; --soon: #b45309; --ok: #15803d; --soft: color-mix(in srgb, var(--accent) 12%, transparent); color-scheme: light; }
.pz.idle { cursor: none; }
.pz-top { display: flex; justify-content: space-between; padding: 1.1em 2.4em 0; color: var(--muted); font-weight: 600; font-size: .8em; letter-spacing: .02em; }
.pz-stage { flex: 1; min-height: 0; padding: 1em 2.4em 1.6em; display: flex; flex-direction: column; justify-content: flex-start; overflow: auto; }
.pz-stage > * { margin-block: auto; } .pz-stage:not(.is-title) > * { margin-block: 0 auto; padding-top: 1.2em; }
html[data-anim="on"] .pz-stage > * { animation: pzIn .42s var(--ease-out, ease-out) backwards; }
@keyframes pzIn { from { opacity: 0; transform: translateY(1.2em); } }
@media (prefers-reduced-motion: reduce) { html[data-anim="on"] .pz-stage > * { animation: none; } }
.pz h1 { font-size: 3.6em; line-height: 1.08; margin: .2em 0 .1em; letter-spacing: -.02em; font-weight: 800; display: flex; align-items: center; gap: .3em; text-wrap: balance; }
.pz-bar { width: .16em; align-self: stretch; border-radius: .1em; background: var(--pc); flex: none; }
.pz h2 { font-size: 2.2em; margin: 0 0 .5em; letter-spacing: -.01em; font-weight: 800; }
.pz-pills { display: flex; gap: .5em; } .pz-pill { padding: .25em .9em; border-radius: 99em; font-weight: 700; font-size: .9em; background: var(--soft); color: var(--accent-text); border: 1px solid var(--border); }
.pz-pill.hl-ok { color: var(--ok); } .pz-pill.hl-warn { color: var(--soon); } .pz-pill.hl-bad { color: var(--late); }
.pz-phase { font-size: 1.6em; color: var(--muted); font-weight: 600; margin-left: .5em; } .pz-title h1 { margin-left: 0; }
.pz-meta { display: flex; gap: .5em; flex-wrap: wrap; margin: .8em 0 0 .5em; } .pz-meta span { background: var(--card); border: 1px solid var(--border); padding: .3em .9em; border-radius: .6em; font-weight: 600; }
.pz-desc { font-size: 1.25em; max-width: 42em; color: var(--muted); margin: 1em 0 0 .4em; line-height: 1.5; }
.pz-kpis { display: flex; gap: 1.2em; margin-top: 2.2em; flex-wrap: wrap; }
.pz-kpi { background: var(--card); border: 1px solid var(--border); border-radius: 1em; padding: 1em 1.5em; min-width: 11em; max-width: 24em; display: flex; flex-direction: column; gap: .15em; box-shadow: var(--shadow); }
.pz-kpi b { font-size: 2.4em; line-height: 1.1; letter-spacing: -.02em; } .pz-kpi span { color: var(--muted); font-weight: 600; } .pz-kpi em { font-style: normal; font-weight: 700; color: var(--muted); } .pz-kpi em.late, .pz-kpi.bad b { color: var(--late); }
.pz-ms { list-style: none; margin: 0; padding: 0 0 0 1.6em; position: relative; display: flex; flex-direction: column; gap: 1.1em; }
.pz-ms::before { content: ""; position: absolute; left: .62em; top: .6em; bottom: .6em; width: 3px; background: var(--border); border-radius: 2px; }
.pz-ms li { position: relative; display: grid; grid-template-columns: 1fr auto; gap: 0 2em; align-items: baseline; }
.pz-dot { position: absolute; left: -1.55em; top: .45em; width: 1.05em; height: 1.05em; border-radius: 50%; background: var(--bg); border: 3px solid var(--muted); }
.pz-ms-t { font-size: 1.7em; font-weight: 700; } .pz-ms-d { font-size: 1.2em; color: var(--muted); font-weight: 600; white-space: nowrap; }
.ms-done .pz-dot { background: var(--ok); border-color: var(--ok); } .ms-done .pz-ms-t { color: var(--muted); text-decoration: line-through; text-decoration-thickness: 2px; }
.ms-late .pz-dot { background: var(--late); border-color: var(--late); } .ms-late .pz-ms-d { color: var(--late); }
.ms-next .pz-dot { border-color: var(--pc); background: var(--pc); box-shadow: 0 0 0 .35em color-mix(in srgb, var(--pc) 25%, transparent); } .ms-next .pz-ms-t { font-size: 2.1em; }
.pz-prog { display: flex; align-items: center; gap: 1.2em; margin-bottom: 1.4em; font-weight: 700; font-size: 1.15em; }
.pz-prog-bar { flex: 0 1 22em; height: .7em; background: var(--card-2); border: 1px solid var(--border); border-radius: 99em; overflow: hidden; } .pz-prog-bar.wide { flex: none; width: 100%; height: .9em; margin-top: 1em; }
.pz-prog-bar i { display: block; height: 100%; background: var(--ok); border-radius: 99em; transition: width .5s; } .pz-prog-bar i.warn { background: var(--soon); } .pz-prog-bar i.bad { background: var(--late); }
.pz-cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(16em, 1fr)); gap: 1.2em; min-height: 0; align-items: start; }
.pz-col { background: var(--card-2); border: 1px solid var(--border); border-radius: 1em; padding: 1em; display: flex; flex-direction: column; gap: .6em; min-width: 0; }
.pz-col h3 { margin: 0 0 .2em; font-size: 1.05em; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); display: flex; justify-content: space-between; } .pz-col h3 em { font-style: normal; color: var(--text); }
.c-late h3 { color: var(--late); } .c-doing h3 { color: var(--accent-text); }
.pz-task { background: var(--card); border: 1px solid var(--border); border-left: .3em solid var(--border); border-radius: .6em; padding: .65em .9em; } .pz-task.late { border-left-color: var(--late); } .c-doing .pz-task { border-left-color: var(--pc); }
.pz-task-t { font-weight: 650; font-size: 1.1em; line-height: 1.3; overflow-wrap: anywhere; } .pz-task-m { display: flex; gap: 1em; color: var(--muted); font-weight: 600; font-size: .85em; margin-top: .2em; } .pz-task.late .pz-task-m span:first-child { color: var(--late); }
.pz-more { color: var(--muted); font-weight: 600; padding: .3em .2em; } .pz-empty { font-size: 1.6em; color: var(--muted); font-weight: 600; margin-top: 1em; }
.pz-list { display: flex; flex-direction: column; gap: .5em; } .pz-row { display: grid; grid-template-columns: 1fr 12em 8em; gap: 1em; align-items: baseline; background: var(--card); border: 1px solid var(--border); border-radius: .7em; padding: .7em 1.1em; font-size: 1.2em; }
.pz-row b { overflow-wrap: anywhere; } .pz-row span { color: var(--muted); font-weight: 600; } .pz-row.late span:last-child { color: var(--late); } .pz-row.one { grid-template-columns: auto 1fr; } .pz-row.one i { font-style: normal; }
.pz-hrs { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr); gap: 3em; align-items: end; }
.pz-big { display: flex; flex-direction: column; } .pz-big b { font-size: 5.5em; line-height: 1.1; letter-spacing: -.03em; } .pz-big span { font-size: 1.3em; margin-top: .2em; color: var(--muted); font-weight: 600; } .pz-big small { margin-top: .8em; color: var(--muted); font-weight: 600; font-size: 1.1em; }
.pz-chart { display: flex; align-items: flex-end; gap: 1em; height: 16em; border-bottom: 2px solid var(--border); } .pz-chart-c { flex: 1; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; position: relative; padding-bottom: 1.6em; }
.pz-chart-c i { width: 100%; min-height: 2px; background: var(--pc); border-radius: .4em .4em 0 0; opacity: .9; } .pz-chart-c b { position: absolute; top: 0; } .pz-chart-c span { position: absolute; bottom: -1.9em; color: var(--muted); font-size: .8em; font-weight: 600; white-space: nowrap; }
.pz-chart-c b { position: static; order: -1; margin-bottom: .2em; font-size: .95em; }
.pz-ctl { position: absolute; left: 50%; bottom: 1.1em; transform: translateX(-50%); display: flex; align-items: center; gap: .4em; padding: .4em; background: color-mix(in srgb, var(--card) 88%, transparent); border: 1px solid var(--border); border-radius: 99em; box-shadow: var(--shadow); backdrop-filter: blur(10px); transition: opacity .35s, transform .35s; max-width: 96vw; }
.pz.idle .pz-ctl { opacity: 0; transform: translate(-50%, .8em); pointer-events: none; }
.pz-b { border: 0; background: transparent; color: var(--text); border-radius: 99em; min-width: 2.4em; height: 2.4em; padding: 0 .8em; font-size: 1em; font-weight: 700; cursor: pointer; } .pz-b:hover:not(:disabled) { background: var(--soft); } .pz-b:disabled { opacity: .35; cursor: default; } .pz-b.on { background: var(--soft); color: var(--accent-text); } .pz-b.wide { padding: 0 1em; }
.pz-sep { width: 1px; height: 1.6em; background: var(--border); margin: 0 .2em; }
.pz-dots { display: flex; gap: .15em; } .pz-d { border: 0; background: transparent; color: var(--muted); cursor: pointer; display: flex; align-items: center; gap: .45em; padding: .5em .8em; border-radius: 99em; font-weight: 600; font-size: .95em; } .pz-d i { width: .55em; height: .55em; border-radius: 50%; background: currentColor; opacity: .5; } .pz-d.on { color: var(--text); background: var(--soft); } .pz-d.on i { opacity: 1; background: var(--pc); }
@media (max-width: 900px) { .pz-d span { display: none; } .pz-stage { padding: .6em 1.2em 5em; } .pz h1 { font-size: 2.6em; } .pz-hrs { grid-template-columns: 1fr; gap: 1.4em; } .pz-row { grid-template-columns: 1fr; gap: .1em; } .pz-b.wide { padding: 0 .6em; } .pz-top { padding: .8em 1.2em 0; } }
@media (max-height: 620px) { .pz-stage { padding-bottom: 4.6em; } .pz h1 { font-size: 2.8em; } .pz-kpis { margin-top: 1.2em; } .pz-big b { font-size: 3.6em; } .pz-chart { height: 10em; } }
.pz-open { white-space: nowrap; }`,
  };
};
