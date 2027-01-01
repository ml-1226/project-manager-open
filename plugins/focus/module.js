// Focus: a block of focused work on one task. Countdown bar at the bottom of the window, "side thoughts" go to the Inbox without leaving
// the task, at the end one click logs the hours (time module), extends the block or starts a break. Finished blocks are kept per day
// (collection "focus") and listed on Today. Nothing is logged by itself. Pure parts: logic.js (tests/focus.test.js).
import { newSession, remaining, worked, isPaused, pause, resume, extend, progress, isOver, clock, hoursFor, counts, minutesOf, dayStats, fmtMinutes, taskChoices, PRESETS } from "./logic.js";

export default sdk => {
  const { html, useState, useEffect, useRef, api, t, util } = sdk;
  const DOC = "focus-session", COL = "focus";
  const lastMin = () => { try { return Number(localStorage.getItem("pm-focus-min")) || 25; } catch { return 25; } };
  const sessionOf = data => data.docs?.[DOC] || null;
  const lang = () => (sdk.getLang() === "en" ? "en" : "sk");

  const write = async (actions, s) => { await api.writeDoc(DOC, s); await actions.refresh(); };

  // ---------------------------------------------------------------------------------------------- start window
  function Start({ data, actions, close, taskId = "", projectId = "" }) {
    const today = util.todayIso();
    const route = actions.route();
    const open = projectId || (route.view === "project" ? route.projectId : "");
    const choices = taskChoices(data, today, open);
    const task0 = taskId && (data.tasks || []).find(x => x.id === taskId);
    const list = task0 && !choices.some(x => x.id === task0.id) ? [task0, ...choices] : choices;
    const [pick, setPick] = useState(task0 ? task0.id : "");
    const [free, setFree] = useState("");
    const [proj, setProj] = useState(open);
    const [min, setMin] = useState(lastMin());
    const ref = useRef(null);
    useEffect(() => { const k = e => e.key === "Escape" && close(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [close]);
    useEffect(() => { ref.current?.focus(); }, []);
    const name = id => (data.projects || []).find(p => p.id === id)?.name || "";
    const stats = dayStats(data[COL], today);
    const go = async () => {
      const task = pick && (data.tasks || []).find(x => x.id === pick);
      const s = newSession({ minutes: min, projectId: task ? task.projectId : proj, taskId: task ? task.id : "", title: task ? task.title : free.trim() });
      try { localStorage.setItem("pm-focus-min", String(s.minutes)); } catch { /* ignore */ }
      await write(actions, s);
      close();
    };
    return html`<div className="overlay" onMouseDown=${close}>
      <div className="modal fc-modal" onMouseDown=${e => e.stopPropagation()} onKeyDown=${e => { if (e.key === "Enter" && e.target.tagName !== "BUTTON" && e.target.tagName !== "SELECT") { e.preventDefault(); go(); } }}>
        <div className="inline"><h2 style=${{ margin: 0 }}>🎯 ${t("fcStartT")}</h2><span className="sp"></span><button className="ghost" onClick=${close}>✕</button></div>
        <p className="muted" style=${{ margin: "4px 0 6px" }}>${t("fcHelp")}</p>
        <div className="fc-list" role="radiogroup">
          ${list.map(x => html`<label key=${x.id} className=${"fc-opt" + (pick === x.id ? " on" : "")}>
            <input type="radio" name="fc-task" checked=${pick === x.id} onChange=${() => setPick(x.id)} />
            <span className="fc-ot">${x.title}</span>
            <small className="muted">${name(x.projectId)}${x.myDay === today ? " · ☀ " + t("fcMyDay") : ""}${x.status === "doing" ? " · ▶" : ""}${x.due && x.due < today ? " · ⚠ " + util.fmtDate(x.due) : ""}</small>
          </label>`)}
          <label className=${"fc-opt" + (!pick ? " on" : "")}>
            <input type="radio" name="fc-task" checked=${!pick} onChange=${() => { setPick(""); ref.current?.focus(); }} />
            <input ref=${ref} className="fc-free" value=${free} placeholder=${t("fcFree")} onFocus=${() => setPick("")} onChange=${e => setFree(e.target.value)} />
            <select value=${proj} onChange=${e => { setProj(e.target.value); setPick(""); }}><option value="">— ${t("project")} —</option>${(data.projects || []).filter(p => p.status !== "done").map(p => html`<option key=${p.id} value=${p.id}>${p.name}</option>`)}</select>
          </label>
        </div>
        <div className="inline fc-mins">
          ${PRESETS.map(m => html`<button key=${m} className=${min === m ? "primary" : "ghost"} onClick=${() => setMin(m)}>${m} min</button>`)}
          <input type="number" min="1" max="480" value=${min} onChange=${e => setMin(Number(e.target.value) || 0)} title=${t("fcMinutes")} /> <small className="muted">min</small>
          <span className="sp"></span><small className="muted">${stats.n ? t("fcToday", { n: stats.n, m: fmtMinutes(stats.minutes) }) : ""}</small>
        </div>
        <div className="inline" style=${{ marginTop: 8 }}><span className="sp"></span><button className="ghost" onClick=${close}>${t("cancel")}</button><button className="primary" disabled=${min < 1} onClick=${go}>▶ ${t("fcGo")}</button></div>
      </div>
    </div>`;
  }

  // ---------------------------------------------------------------------------------------------- the bar
  function Bar({ data, actions }) {
    const s = sessionOf(data);
    const [, tick] = useState(0);
    const [thought, setThought] = useState(null);      // null = closed, string = open
    const [ending, setEnding] = useState(false);
    const busy = useRef(false);
    useEffect(() => { if (!s || isPaused(s)) return; const i = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(i); }, [s?.started, s && isPaused(s)]);
    // time is up: one notification, the bar turns to "done"
    useEffect(() => {
      if (!s || s.over || isPaused(s) || !isOver(s) || busy.current) return;
      busy.current = true;
      (async () => {
        try {
          await api.writeDoc(DOC, { ...s, over: true });
          const msg = s.kind === "break" ? t("fcBreakOver") : t("fcOver", { m: s.minutes });
          if (window.pm?.native) window.pm.notify?.("🎯 " + t("fcTitle"), msg + (s.title ? " – " + s.title : ""));
          actions.toast("🎯 " + msg);
          await actions.refresh();
        } finally { busy.current = false; }
      })();
    });
    useEffect(() => {
      const k = e => { if (e.detail === "thought") setThought(x => (x == null ? "" : null)); };
      addEventListener("pm-focus", k); return () => removeEventListener("pm-focus", k);
    }, []);
    if (!s) return null;
    const now = Date.now();
    const left = remaining(s, now), w = worked(s, now), over = left <= 0, work = s.kind !== "break";
    const proj = (data.projects || []).find(p => p.id === s.projectId);
    const task = s.taskId && (data.tasks || []).find(x => x.id === s.taskId);
    const finish = async (mode) => {
      const day = util.todayIso();
      if (work && counts(w)) await api.save(COL, { date: day, kind: "work", minutes: minutesOf(w), projectId: s.projectId, taskId: s.taskId, title: s.title, at: Date.now() });
      await api.writeDoc(DOC, null);
      setEnding(false); setThought(null);
      if (mode === "log" && actions.logTime) actions.logTime({ date: day, projectId: s.projectId, taskId: s.taskId, note: s.title, hours: hoursFor(w) });
      if (mode === "break") await api.writeDoc(DOC, newSession({ minutes: 5, kind: "break", title: t("fcBreak") }));
      await actions.refresh();
    };
    const park = async () => {
      const text = (thought || "").trim();
      if (!text) return setThought(null);
      if (sdk.registry.collections.includes("inbox")) await api.save("inbox", { text, at: Date.now(), projectId: s.projectId || "" });
      else await api.save("tasks", { title: text, status: "todo", priority: 1, projectId: s.projectId || "", order: Date.now() });
      await api.writeDoc(DOC, { ...s, thoughts: (s.thoughts || 0) + 1 });
      setThought("");
      actions.toast("💭 " + t("fcParked"));
      await actions.refresh();
    };
    const done = async () => {
      if (task) await actions.saveTask({ ...task, status: "done" });
      setEnding(true);
    };
    const finishing = (over && work) || ending;
    return html`<div className=${"fc-bar" + (over ? " over" : "") + (!work ? " brk" : "") + (isPaused(s) ? " paused" : "")} role="timer">
      <i className="fc-prog" style=${{ width: Math.round(progress(s, now) * 100) + "%" }}></i>
      <div className="fc-main">
        <b className="fc-clock" title=${t("fcLeft")}>${clock(left)}</b>
        <div className="fc-tx">
          <span className="fc-title">${work ? "🎯" : "☕"} ${s.title || (work ? t("fcNoTitle") : t("fcBreak"))}</span>
          <small className="muted">${proj ? proj.name : ""}${s.thoughts ? `${proj ? " · " : ""}💭 ${s.thoughts}` : ""}${isPaused(s) ? ` · ⏸ ${t("fcPaused")}` : ""}</small>
        </div>
        <div className="fc-btn">
          ${!over && html`<button className="ghost sm" title=${isPaused(s) ? t("fcResume") : t("fcPause")} onClick=${() => write(actions, isPaused(s) ? resume(s) : pause(s))}>${isPaused(s) ? "▶" : "⏸"}</button>`}
          ${work && html`<button className="ghost sm" title=${t("fcThought") + " (Ctrl+Shift+F)"} onClick=${() => setThought(x => (x == null ? "" : null))}>💭</button>`}
          ${work && task && task.status !== "done" && html`<button className="ghost sm" title=${t("fcTaskDone")} onClick=${done}>✓</button>`}
          <button className="ghost sm" title=${t("fcPlus")} onClick=${() => { setEnding(false); write(actions, extend(s, 10)); }}>＋10</button>
          <button className=${finishing ? "ghost sm" : "sm"} title=${t("fcStop")} onClick=${() => (work ? setEnding(x => !x) : finish("none"))}>■</button>
        </div>
      </div>
      ${thought != null && html`<div className="fc-thought"><input autoFocus value=${thought} placeholder=${t("fcThoughtPh")} onChange=${e => setThought(e.target.value)}
        onKeyDown=${e => { if (e.key === "Enter") park(); if (e.key === "Escape") setThought(null); }} /><button className="sm" onClick=${park}>＋ ${t("fcPark")}</button></div>`}
      ${finishing && html`<div className="fc-end">
        <span>${t("fcWorked", { m: fmtMinutes(minutesOf(w)) })}</span>
        ${actions.logTime && counts(w) && html`<button className="sm primary" onClick=${() => finish("log")}>⏱ ${t("fcLog", { h: String(hoursFor(w)).replace(".", sdk.loc() === "sk-SK" ? "," : ".") })}</button>`}
        <button className="sm" onClick=${() => finish("break")}>☕ ${t("fcBreak5")}</button>
        <button className="sm ghost" onClick=${() => finish("none")}>${t("fcDone")}</button>
      </div>`}
      ${over && !work && html`<div className="fc-end"><span>${t("fcBreakOver")}</span><button className="sm primary" onClick=${() => { finish("none"); actions.open("focusStart", {}); }}>▶ ${t("fcNext")}</button><button className="sm ghost" onClick=${() => finish("none")}>${t("fcDone")}</button></div>`}
    </div>`;
  }

  // ---------------------------------------------------------------------------------------------- Today
  function Card({ data, actions }) {
    const today = util.todayIso();
    const mine = (data[COL] || []).filter(x => x.date === today).sort((a, b) => (a.at || 0) - (b.at || 0));
    const st = dayStats(data[COL], today);
    const active = !!sessionOf(data);
    const name = id => (data.projects || []).find(p => p.id === id)?.name || "";
    return html`<section className="panel fc-card">
      <h2>🎯 ${t("fcTitle")}${st.n ? html` <em>${fmtMinutes(st.minutes)}</em>` : ""}<span className="sp"></span>
        ${!active && html`<button className="primary sm" onClick=${() => actions.open("focusStart", {})}>▶ ${t("fcGo")}</button>`}</h2>
      ${!mine.length && html`<p className="muted" style=${{ margin: 0 }}>${t("fcEmpty")}</p>`}
      ${mine.map(x => html`<div key=${x.id} className="fc-row">
        <b className="fc-m">${x.minutes} min</b>
        <span className="fc-rt">${x.title || t("fcNoTitle")}${x.projectId ? html` <small className="muted">· ${name(x.projectId)}</small>` : ""}</span>
        <button className="ghost sm" title=${t("delete")} onClick=${async () => { await api.remove(COL, x.id); await actions.refresh(); }}>✕</button>
      </div>`)}
    </section>`;
  }

  // a button in the task panel (not in the task dialog: it would stay open below the window)
  function TaskButton({ f, data, actions, panel }) {
    if (!panel || !f?.id || f.status === "done" || sessionOf(data)) return null;
    return html`<div className="inline"><button className="ghost sm" onClick=${() => actions.open("focusStart", { taskId: f.id })}>🎯 ${t("fcOnTask")}</button></div>`;
  }

  return {
    id: "focus",
    order: 31,
    collections: [COL],
    docs: [DOC],
    overlays: { focusStart: Start },
    floating: [{ order: 30, view: Bar }],
    today: [{ order: 4, view: Card }],
    taskFields: [{ order: 30, view: TaskButton }],
    onProjectDelete: pid => api.where(COL, "projectId", pid),
    keys: [{ key: "f", ctrl: true, shift: true, label: "fcTitle", run: a => { if (sessionOf(a.data())) dispatchEvent(new CustomEvent("pm-focus", { detail: "thought" })); else a.open("focusStart", {}); } }],
    commands: a => [
      { id: "fc-go", icon: "🎯", label: t("fcStartT"), keys: "focus fokus sústredenie pomodoro blok začať start timer", run: () => (sessionOf(a.data()) ? a.toast("🎯 " + t("fcRunning")) : a.open("focusStart", {})) },
      { id: "fc-thought", icon: "💭", label: t("fcThought"), keys: "focus fokus odbočka thought parkovisko inbox", run: () => (sessionOf(a.data()) ? dispatchEvent(new CustomEvent("pm-focus", { detail: "thought" })) : a.toast(t("fcNone"))) },
    ],
    i18n: {
      sk: { fcTitle: "Fokus", fcStartT: "Začať blok fokusu", fcHelp: "Vyber jednu úlohu a čas. Dole v okne beží odpočítavanie; čo ťa napadne, odložíš do Inboxu a pracuješ ďalej.", fcMyDay: "Môj deň", fcFree: "Iná práca (napíš názov)…", fcMinutes: "Vlastný počet minút",
        fcToday: "dnes {n}× · {m}", fcGo: "Začať", fcEmpty: "Dnes zatiaľ žiadny blok. Jedna úloha, 25 minút, nič iné.", fcRunning: "Blok fokusu už beží", fcNone: "Fokus práve nebeží", fcNoTitle: "bez názvu",
        fcLeft: "Zostáva", fcPause: "Pozastaviť", fcResume: "Pokračovať", fcPaused: "pozastavené", fcThought: "Odbočka do Inboxu", fcThoughtPh: "Čo ťa napadlo? Enter = odložiť do Inboxu", fcPark: "Odložiť", fcParked: "Odložené do Inboxu – pracuj ďalej",
        fcTaskDone: "Úloha je hotová", fcPlus: "Ešte 10 minút", fcStop: "Skončiť blok", fcOver: "Čas ({m} min) vypršal", fcBreakOver: "Prestávka skončila", fcWorked: "Odpracované: {m}", fcLog: "Zapísať {h} h", fcBreak5: "Prestávka 5 min", fcBreak: "Prestávka", fcDone: "Hotovo", fcNext: "Ďalší blok", fcOnTask: "Fokus na túto úlohu" },
      en: { fcTitle: "Focus", fcStartT: "Start a focus block", fcHelp: "Pick one task and a time. The countdown runs at the bottom of the window; what comes to mind goes to the Inbox and you keep working.", fcMyDay: "My day", fcFree: "Other work (type a name)…", fcMinutes: "Own number of minutes",
        fcToday: "today {n}× · {m}", fcGo: "Start", fcEmpty: "No block yet today. One task, 25 minutes, nothing else.", fcRunning: "A focus block is already running", fcNone: "No focus block is running", fcNoTitle: "untitled",
        fcLeft: "Left", fcPause: "Pause", fcResume: "Resume", fcPaused: "paused", fcThought: "Side thought to the Inbox", fcThoughtPh: "What came to mind? Enter = park it in the Inbox", fcPark: "Park", fcParked: "Parked in the Inbox – keep working",
        fcTaskDone: "Task is done", fcPlus: "10 more minutes", fcStop: "End the block", fcOver: "Time ({m} min) is up", fcBreakOver: "Break is over", fcWorked: "Worked: {m}", fcLog: "Log {h} h", fcBreak5: "Break 5 min", fcBreak: "Break", fcDone: "Done", fcNext: "Next block", fcOnTask: "Focus on this task" },
    },
    css: `.fc-modal { width: min(560px, 96vw); display: flex; flex-direction: column; gap: 6px; max-height: 90vh; overflow: auto; }
.fc-list { display: flex; flex-direction: column; gap: 3px; max-height: 42vh; overflow: auto; }
.fc-opt { display: grid; grid-template-columns: auto 1fr auto; gap: 8px; align-items: center; padding: 6px 8px; border: 1px solid var(--border); border-radius: 8px; cursor: pointer; min-width: 0; }
.fc-opt.on { border-color: var(--accent); background: var(--card-2); } .fc-ot { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .fc-opt small { white-space: nowrap; max-width: 40vw; overflow: hidden; text-overflow: ellipsis; }
.fc-opt .fc-free { grid-column: 2; min-width: 0; } .fc-opt select { max-width: 150px; }
.fc-mins { flex-wrap: wrap; gap: 6px; margin-top: 6px; } .fc-mins input[type=number] { width: 70px; }
.fc-bar { position: fixed; left: 50%; bottom: 14px; transform: translateX(-50%); z-index: 115; width: min(540px, calc(100vw - 32px)); background: var(--card); border: 1px solid var(--border); border-left: 4px solid var(--accent); border-radius: 12px; box-shadow: 0 10px 30px rgba(0,0,0,.25); overflow: hidden; animation: bxIn .3s ease backwards; }
.fc-bar.over { border-left-color: var(--ok, #16a34a); } .fc-bar.brk { border-left-color: #f59e0b; } .fc-bar.paused .fc-clock { opacity: .55; }
.fc-prog { position: absolute; left: 0; bottom: 0; height: 3px; background: var(--accent); opacity: .7; transition: width 1s linear; } .fc-bar.over .fc-prog { background: var(--ok, #16a34a); }
.fc-main { display: flex; align-items: center; gap: 12px; padding: 10px 12px; flex-wrap: wrap; } .fc-clock { font-size: 24px; font-variant-numeric: tabular-nums; min-width: 72px; } .fc-bar.over .fc-clock { color: var(--ok, #16a34a); }
.fc-tx { flex: 1 1 140px; min-width: 0; display: flex; flex-direction: column; } .fc-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; } .fc-tx small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fc-btn { display: flex; gap: 4px; flex: none; }
.fc-thought, .fc-end { display: flex; gap: 8px; align-items: center; padding: 8px 12px 10px; border-top: 1px solid var(--border); flex-wrap: wrap; } .fc-thought input { flex: 1; min-width: 160px; } .fc-end span { flex: 1 1 100%; color: var(--muted); font-size: 13px; }
.fc-row { display: grid; grid-template-columns: 64px 1fr auto; gap: 8px; align-items: center; padding: 4px 0; } .fc-row + .fc-row { border-top: 1px solid var(--border); } .fc-m { font-variant-numeric: tabular-nums; } .fc-rt { min-width: 0; overflow-wrap: anywhere; }
html.has-ix .fc-bar { left: calc(50% - var(--ix-w, 0px) / 2); }`,
  };
};
