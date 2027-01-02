// "AI v práci": four small helpers on top of the local AI (module "ai", Settings → AI) – a morning summary on Today, a question to the project,
// meeting notes → proposed tasks, a weekly report. Optional (nothing appears when the AI is off), local, and it never changes anything by itself:
// answers are text, proposed tasks are created only after a click. Pure parts (facts, prompts, checks) are in logic.js (tests/aiwork.test.js).
import { SUM_MIN, SUM_MAX_PARTS, direction, hashText, plainLen, pruneSums, sumState, summarize, translate, warnCount } from "./text.js";
import { ALL, sideProject, followUp, pushTurn, turnText } from "./side.js";
import { buildFacts, pickFacts, askPrompt, parseAsk, dayFacts, briefPrompt, cleanText, groundBrief, chunkText, findDates, tasksPrompt, parseTasks, dedupeTasks, isMine, reportData, reportMarkdown, reportPrompt, vetReport, isoOf, tidyChunk, tableHeader, checkTidy, notifyText } from "./logic.js";

export default sdk => {
  const { html, useState, useEffect, useMemo, useRef, api, t, util, services } = sdk;
  const { todayIso, fmtDate } = util;
  const lang = () => (sdk.getLang() === "en" ? "en" : "sk");

  const askAi = o => { if (!services.aiAsk) throw new Error(t("awNoAi")); return services.aiAsk(o); };
  const json = text => { try { return JSON.parse(text); } catch { const i = String(text).search(/[{[]/); if (i < 0) return null; for (let e = String(text).length; e > i; e--) { try { return JSON.parse(String(text).slice(i, e)); } catch { /* shorter */ } } return null; } };
  const loadChanges = async () => { try { return (await api.sys.getData(["changes"], [])).changes || []; } catch { return []; } };
  const loadNotes = async (data, projectId) => {
    const list = (data.notes || []).filter(n => !projectId || n.projectId === projectId).sort((a, b) => (b.updated || 0) - (a.updated || 0)).slice(0, 12);
    return Promise.all(list.map(async n => ({ id: n.id, projectId: n.projectId, title: n.title, text: String(await api.readFile("notes", n.id, "md").catch(() => "") || "").slice(0, 6000) })));
  };
  const errMsg = e => String(e?.message || e || "");

  function useReady() {
    const [r, setR] = useState(null);
    useEffect(() => {
      let live = true;
      Promise.resolve(services.aiReady ? services.aiReady() : false).then(v => live && setR(!!v)).catch(() => live && setR(false));
      return () => { live = false; };
    }, []);
    return r;
  }
  const Off = () => html`<p className="muted aw-off">✨ ${t("awOff")}</p>`;
  const Busy = ({ text }) => html`<p className="muted aw-busy"><span className="aw-dot"></span>${text}</p>`;

  // ---------- Today: morning summary ----------
  // One generator for the card on Today and for the morning notification (core/reminders.js → morningAsync), so the model runs once a day.
  // Automatic (Settings → AI at work, on by default; only when the AI is on and downloaded): the first time Today opens in a day, and at the
  // morning-summary hour of the reminders (the app can sit in the tray). The result is saved for the day; ↻ makes it again.
  let mem = null, inflight = null, autoFailed = "";
  const autoOn = data => data?.settings?.aiBriefAuto !== false;
  const briefOf = (data, today) => { const b = mem?.date === today ? mem : data?.docs?.aiwork?.brief; return b?.date === today ? b : null; };
  function makeBrief(data) {
    if (inflight) return inflight;
    inflight = (async () => {
      const today = todayIso();
      const sections = dayFacts(data, { today, changes: await loadChanges(), lang: lang() });
      // the model only keeps the sentences the facts support; nothing left = no brief (the plain morning line on Today stays)
      const text = sections.length ? groundBrief(cleanText(await askAi({ ...briefPrompt(sections, { lang: lang(), today, name: data.settings?.userName }), maxTokens: 320 })), sections, { today, lang: lang() }) : t("awNothing");
      if (!text) throw Object.assign(new Error(t("awBriefNone")), { none: true });
      const brief = { date: today, text, at: Date.now(), facts: sections };
      mem = brief;
      try { await api.writeDoc("aiwork", { ...(data.docs?.aiwork || {}), brief }); } catch { /* shown anyway, only not kept */ }
      dispatchEvent(new CustomEvent("aiwork-brief", { detail: brief }));
      return brief;
    })().finally(() => { inflight = null; });
    return inflight;
  }
  /** text for the morning notification: the saved / freshly made brief of today, null = the plain morning lines go out */
  async function morningBrief(data) {
    const today = todayIso();
    if (!autoOn(data) || !(await Promise.resolve(services.aiReady?.()).catch(() => false))) return null;
    let b = briefOf(data, today);
    if (!b) {
      if (autoFailed === today) return null;
      try { b = await makeBrief(data); } catch { autoFailed = today; return null; }
    }
    return b.facts && !b.facts.length ? null : notifyText(b.text);
  }

  function Brief({ data, actions }) {
    const ready = useReady();
    const today = todayIso();
    const saved = briefOf(data, today);
    const [cur, setCur] = useState(saved), [busy, setBusy] = useState(!!inflight), [err, setErr] = useState(""), [facts, setFacts] = useState(saved?.facts || null);
    const tried = useRef(false);
    useEffect(() => { if (saved) { setCur(saved); setFacts(saved.facts || null); } }, [saved?.at]);
    useEffect(() => { const f = e => { setCur(e.detail); setFacts(e.detail.facts || null); }; addEventListener("aiwork-brief", f); return () => removeEventListener("aiwork-brief", f); }, []);
    const run = async auto => {
      setBusy(true); setErr("");
      try { await makeBrief(data); } catch (e) { if (auto) autoFailed = today; setErr(e?.none ? e.message : t("aiErr", { msg: errMsg(e) })); }
      setBusy(false);
    };
    // first open of the day → make the summary by itself (once per opening; a failure is not repeated, ↻ stays)
    useEffect(() => {
      if (ready && !cur && !tried.current && autoOn(data) && autoFailed !== today) { tried.current = true; run(true); }
    }, [ready, !!cur]);
    if (!ready) return null;
    return html`<section className="panel aw-card">
      <h2>🗞 ${t("awBriefT")}<span className="sp"></span>
        ${cur && !busy && html`<button className="ghost sm" title=${t("awAgain")} onClick=${() => run(false)}>↻</button>`}
        <button className="ghost sm" title=${t("awAskT")} onClick=${() => actions.go({ view: "aiwork" })}>↗</button></h2>
      ${busy ? html`<${Busy} text=${t("awBriefBusy")} />`
        : cur ? html`<p className="aw-text">${cur.text}</p>
            <small className="muted">${t("awBy")} · ${new Date(cur.at).toLocaleTimeString(sdk.loc(), { hour: "2-digit", minute: "2-digit" })}</small>
            ${facts && html`<details className="aw-src"><summary>${t("awWhy")}</summary>${facts.map(s => html`<div key=${s.key}><b>${s.title}</b><ul>${s.lines.map((l, i) => html`<li key=${i}>${l}</li>`)}</ul></div>`)}</details>`}`
        : html`<p className="muted">${t("awBriefHelp")}</p><button className="primary" onClick=${() => run(false)}>✨ ${t("awBriefBtn")}</button>`}
      ${err && html`<p className="late">${err}</p>`}
    </section>`;
  }

  function AutoSettings({ data, actions }) {
    const on = autoOn(data);
    return html`<section className="panel"><h2>✨ ${t("awTitle")}</h2>
      <label className="check"><input type="checkbox" checked=${on} onChange=${async e => { await window.pm.saveSettings({ aiBriefAuto: e.target.checked }); await actions.refresh(); }} /> ${t("awAutoOn")}</label>
      <p className="muted">${t("awAutoHelp")}</p></section>`;
  }

  // ---------- ask the project ----------
  const TAB = { input: "inputs", comment: "comments", note: "notes", rfi: "", sticky: "", milestone: "", hours: "", project: "", meeting: "", deadline: "", mail: "" };
  const ICON = { task: "☑", input: "📥", comment: "💬", rfi: "❓", mail: "✉", meeting: "📅", milestone: "◆", note: "📝", sticky: "📌", change: "🕘", hours: "⏱", project: "📁", deadline: "⏰" };

  /** one question about the data (the page and the side panel share it): { picked, none } | { picked, ans, err } */
  async function runAsk({ data, projectId, question, ready }) {
    const [notes, changes] = await Promise.all([loadNotes(data, projectId), loadChanges()]);
    const facts = buildFacts(data, { projectId, notes, changes, today: todayIso(), lang: lang() });
    const picked = pickFacts(question, facts, sdk.text);
    if (!picked.length) return { picked, none: true };
    let ans = null, err = "";
    if (ready) {
      try {
        const p = askPrompt(question, picked, { lang: lang(), project: data.projects.find(x => x.id === projectId)?.name || "" });
        ans = parseAsk(await askAi({ ...p, maxTokens: 360 }), picked, json);
        if (!ans) err = t("awNoAnswer");
      } catch (e) { err = t("aiErr", { msg: errMsg(e) }); }
    }
    return { picked, ans, err };
  }
  const openFact = (f, data, actions) => {
    const tk = f.kind === "task" || f.kind === "change" ? (data.tasks || []).find(x => x.id === f.id) : null;
    if (tk) return actions.editTask(tk);
    if (f.pid) actions.go({ view: "project", projectId: f.pid, ...(TAB[f.kind] ? { tab: TAB[f.kind] } : {}) });
  };

  function Ask({ data, actions, projectId, ready }) {
    const [q, setQ] = useState("");
    const [busy, setBusy] = useState(false), [res, setRes] = useState(null);
    const go = async text => {
      const question = (text ?? q).trim();
      if (!question || busy) return;
      setQ(question); setBusy(true); setRes(null);
      try { setRes(await runAsk({ data, projectId, question, ready })); } catch (e) { setRes({ picked: [], err: t("aiErr", { msg: errMsg(e) }) }); }
      setBusy(false);
    };
    const open = f => openFact(f, data, actions);
    const shown = res ? (res.ans?.sources?.length ? res.ans.sources.map(n => res.picked.find(f => f.n === n)).filter(Boolean) : res.picked.slice(0, 6)) : [];
    const examples = [t("awEx1"), t("awEx2"), t("awEx3"), t("awEx4")];
    return html`<div className="aw-ask">
      <form className="inline aw-q" onSubmit=${e => { e.preventDefault(); go(); }}>
        <input className="grow" autoFocus value=${q} placeholder=${t("awQPh")} onChange=${e => setQ(e.target.value)} />
        <button className="primary" disabled=${busy || !q.trim()}>${ready ? "✨ " + t("awAskBtn") : "🔎 " + t("awFind")}</button>
      </form>
      ${!res && !busy && html`<div className="aw-ex">${examples.map(x => html`<button key=${x} className="chip" onClick=${() => go(x)}>${x}</button>`)}</div>`}
      ${ready === false && html`<${Off} />`}
      ${busy && html`<${Busy} text=${t("awThinking")} />`}
      ${res && !busy && html`<div className="aw-res">
        ${res.none && html`<p className="muted">${t("awNoFacts")}</p>`}
        ${res.ans && html`<div className=${"aw-answer" + (res.ans.found ? "" : " nf")}><p className="aw-text">${res.ans.answer}</p><small className="muted">${t("awNote")}</small></div>`}
        ${res.err && html`<p className="late">${res.err}</p>`}
        ${shown.length > 0 && html`<h3>${res.ans ? t("awSources") : t("awFound")}</h3>
          <div className="rows">${shown.map(f => html`<div key=${f.n} className=${"row aw-fact" + (f.pid || f.kind === "task" ? " click" : "")} onClick=${() => open(f)}>
            <span className="aw-ic">${ICON[f.kind] || "•"}</span><div className="row-tx"><span className="aw-ft">${f.text}</span></div></div>`)}</div>`}
      </div>`}
    </div>`;
  }

  // ---------- meeting notes → tasks ----------
  function Minutes({ data, actions, projectId, ready }) {
    const projects = data.projects.filter(p => p.status !== "done");
    const [pid, setPid] = useState(projectId || projects[0]?.id || "");
    const [text, setText] = useState("");
    const [busy, setBusy] = useState(""), [items, setItems] = useState(null), [err, setErr] = useState("");
    useEffect(() => { if (projectId) setPid(projectId); }, [projectId]);
    const notes = (data.notes || []).filter(n => n.projectId === pid).sort((a, b) => (b.updated || 0) - (a.updated || 0)).slice(0, 15);
    const me = data.settings?.userName || "";
    const run = async () => {
      const chunks = chunkText(text, 400);   // small parts: the model stops after one or two tasks in a long part (measured)
      if (!chunks.length) return;
      setErr(""); setItems(null);
      const all = [];
      try {
        for (let i = 0; i < chunks.length; i++) {
          setBusy(t("awPart", { i: i + 1, n: chunks.length }));
          const dates = findDates(chunks[i], todayIso());
          const p = tasksPrompt(chunks[i], dates, { lang: lang(), today: todayIso() });
          const r = parseTasks(await askAi({ system: p.system, user: p.user, schema: p.schema, maxTokens: 420 }), chunks[i], dates, json);
          if (r) all.push(...r);
        }
        setItems(dedupeTasks(all).map((x, i) => ({ ...x, id: i, mine: isMine(x.who, me), on: isMine(x.who, me) })));
      } catch (e) { setErr(t("aiErr", { msg: errMsg(e) })); }
      setBusy("");
    };
    const set = (id, o) => setItems(l => l.map(x => (x.id === id ? { ...x, ...o } : x)));
    const chosen = (items || []).filter(x => x.on && x.title.trim());
    const create = async () => {
      let k = 0;
      for (const x of chosen) {
        const title = !x.mine && x.who && !x.title.toLowerCase().startsWith(x.who.toLowerCase()) ? `${x.who}: ${x.title.trim()}` : x.title.trim();
        await actions.saveTask({ title, projectId: pid, due: x.due || "", status: x.mine ? "todo" : "waiting", priority: 2, notes: x.quote ? t("awFromNotes") + ": " + x.quote : "", order: Date.now() + k++ });
      }
      actions.toast("✓ " + t("awCreated", { n: chosen.length }));
      setItems(null); setText("");
    };
    return html`<div className="aw-min">
      <p className="muted">${t("awMinHelp")}</p>
      <div className="inline">
        ${!projectId && html`<label className="aw-lab">${t("project")}<select value=${pid} onChange=${e => setPid(e.target.value)}>${projects.map(p => html`<option key=${p.id} value=${p.id}>${p.name}</option>`)}</select></label>`}
        ${notes.length > 0 && html`<label className="aw-lab">${t("awPickNote")}<select value="" onChange=${async e => { const id = e.target.value; if (id) setText(String(await api.readFile("notes", id, "md").catch(() => "")).slice(0, 12000)); }}>
          <option value="">–</option>${notes.map(n => html`<option key=${n.id} value=${n.id}>${n.title}</option>`)}</select></label>`}
      </div>
      <textarea rows="9" value=${text} placeholder=${t("awMinPh")} onChange=${e => { setText(e.target.value); setItems(null); }}></textarea>
      <div className="inline"><button className="primary" disabled=${!ready || !!busy || !text.trim() || !pid} onClick=${run}>✨ ${t("awMinBtn")}</button>
        ${ready === false && html`<${Off} />`}${busy && html`<${Busy} text=${busy} />`}</div>
      ${err && html`<p className="late">${err}</p>`}
      ${items && html`<div className="aw-items">
        ${!items.length && html`<p className="muted">${t("awNoTasks")}</p>`}
        ${items.map(x => html`<div key=${x.id} className=${"aw-item" + (x.on ? "" : " off")}>
          <input type="checkbox" checked=${x.on} onChange=${e => set(x.id, { on: e.target.checked })} />
          <div className="aw-item-b">
            <input value=${x.title} onChange=${e => set(x.id, { title: e.target.value })} />
            <div className="inline">${x.who && html`<span className=${"badge" + (x.mine ? "" : " warn")}>${x.who}${x.mine ? "" : " · " + t("awOthers")}</span>`}
              <input type="date" value=${x.due} onChange=${e => set(x.id, { due: e.target.value })} />
              ${x.quote && html`<small className="muted aw-quote" title=${x.quote}>“${x.quote}”</small>`}</div>
          </div></div>`)}
        ${items.length > 0 && html`<div className="inline"><button className="primary" disabled=${!chosen.length} onClick=${create}>＋ ${t("awCreate", { n: chosen.length })}</button><small className="muted">${t("awMinNote")}</small></div>`}
      </div>`}
    </div>`;
  }

  // ---------- weekly report ----------
  const monday = iso => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return isoOf(d.getTime()); };
  const shift = (iso, n) => isoOf(Date.parse(iso + "T12:00:00") + n * 864e5);
  const range = (k, today) => k === "last" ? { from: shift(monday(today), -7), to: shift(monday(today), -1) } : k === "week" ? { from: monday(today), to: today } : k === "30" ? { from: shift(today, -29), to: today } : { from: shift(today, -6), to: today };

  function Report({ data, actions, projectId, ready }) {
    const [pid, setPid] = useState(projectId || "");
    const [rk, setRk] = useState("7");
    const [md, setMd] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState("");
    const rd = useRef(null);
    useEffect(() => { if (projectId) setPid(projectId); }, [projectId]);
    const fmt = x => fmtDate(x);
    const make = async withAi => {
      setErr("");
      const today = todayIso(), r = range(rk, today);
      const d = reportData(data, { ...r, projectId: pid, changes: await loadChanges(), today });
      rd.current = d;
      setMd(reportMarkdown(d, { lang: lang(), fmt }));
      if (!withAi || !d.rows.length) return;
      setBusy(true);
      try {
        const sum = vetReport(await askAi({ ...reportPrompt(d, { lang: lang() }), maxTokens: 320 }), d, { lang: lang() });
        if (sum) setMd(reportMarkdown(d, { lang: lang(), summary: sum, fmt })); else setErr(t("awRepNoSum"));
      } catch (e) { setErr(t("aiErr", { msg: errMsg(e) })); }
      setBusy(false);
    };
    const name = `${t("awRepFile")}-${(rd.current?.to || todayIso())}`;
    return html`<div className="aw-rep">
      <p className="muted">${t("awRepHelp")}</p>
      <div className="inline">
        <label className="aw-lab">${t("awPeriod")}<select value=${rk} onChange=${e => setRk(e.target.value)}>${[["7", "awR7"], ["week", "awRWeek"], ["last", "awRLast"], ["30", "awR30"]].map(([k, l]) => html`<option key=${k} value=${k}>${t(l)}</option>`)}</select></label>
        ${!projectId && html`<label className="aw-lab">${t("project")}<select value=${pid} onChange=${e => setPid(e.target.value)}><option value="">${t("awAllActive")}</option>${data.projects.filter(p => p.status !== "done").map(p => html`<option key=${p.id} value=${p.id}>${p.name}</option>`)}</select></label>`}
        <button className="primary" disabled=${busy} onClick=${() => make(!!ready)}>${ready ? "✨ " : "📋 "}${t("awRepBtn")}</button>
        ${ready === false && html`<small className="muted">${t("awRepNoAi")}</small>`}
      </div>
      ${busy && html`<${Busy} text=${t("awRepBusy")} />`}
      ${err && html`<p className="late">${err}</p>`}
      ${md && html`<textarea className="aw-md" rows="16" value=${md} onChange=${e => setMd(e.target.value)}></textarea>
        <div className="inline">
          <button onClick=${async () => { try { await navigator.clipboard.writeText(md); actions.toast("✓ " + t("awCopied")); } catch { actions.toast(t("awCopyFail")); } }}>⧉ ${t("awCopy")}</button>
          <button onClick=${async () => { const p = await sdk.saveText(name, "md", md); if (p) actions.toast("✓ " + p); }}>💾 ${t("awSave")}</button>
          <button onClick=${() => sdk.composeMail(actions, { to: [], subject: `${t("awRepTitle")} ${fmt(rd.current?.from)} – ${fmt(rd.current?.to)}`, body: md.replace(/^#+\s*/gm, "").replace(/\*\*/g, "") })}>✉ ${t("awMail")}</button>
          ${ready && rd.current?.rows.length > 0 && html`<button className="ghost" disabled=${busy} onClick=${() => make(true)}>↻ ${t("awAgain")}</button>`}
          <small className="muted">${t("awMdNote")}</small></div>`}
    </div>`;
  }

  // ---------- tidy up a note ----------
  function Tidy({ data, actions, projectId, ready }) {
    const projects = data.projects.filter(p => p.status !== "done");
    const [pid, setPid] = useState(projectId || "");
    const [nid, setNid] = useState("");
    const [text, setText] = useState("");
    const [mode, setMode] = useState("auto");
    const [busy, setBusy] = useState(""), [out, setOut] = useState(null), [err, setErr] = useState("");
    useEffect(() => { if (projectId) setPid(projectId); }, [projectId]);
    const notes = (data.notes || []).filter(n => !pid || n.projectId === pid).sort((a, b) => (b.updated || 0) - (a.updated || 0)).slice(0, 40);
    const note = (data.notes || []).find(n => n.id === nid);
    const pick = async id => { setNid(id); setOut(null); setText(id ? String(await api.readFile("notes", id, "md").catch(() => "")).slice(0, 12000) : ""); };
    const run = async () => {
      const chunks = chunkText(text);
      if (!chunks.length) return;
      setErr(""); setOut(null);
      const parts = [];
      let header = "";
      try {
        for (let i = 0; i < chunks.length; i++) {
          setBusy(chunks.length > 1 ? t("awPart", { i: i + 1, n: chunks.length }) : t("awTidyBusy"));
          const { md } = await tidyChunk(askAi, chunks[i], { mode, header, lang: lang() });
          if (md) parts.push(md);
          if (mode === "table" && !header) header = tableHeader(md);
        }
        if (!parts.length) { setErr(t("awTidyNone")); setBusy(""); return; }
        const md = mode === "table" && header ? [parts[0], ...parts.slice(1).map(x => x.split("\n").filter(l => l.trim() !== header && !/^\|[\s:|-]+\|$/.test(l.trim())).join("\n"))].join("\n") : parts.join("\n\n");
        setOut({ md, warn: checkTidy(text, md) });
      } catch (e) { setErr(t("aiErr", { msg: errMsg(e) })); }
      setBusy("");
    };
    const replace = async () => {
      if (!note || !(await sdk.dialog.ask(t("awTidyReplaceQ", { n: note.title })))) return;
      await api.writeFile("notes", note.id, "md", out.md);
      await api.save("notes", { id: note.id, updated: Date.now() });
      actions.toast("✓ " + t("awTidyDone"));
      setOut(null); setText(out.md);
    };
    const asNew = async () => {
      const rec = await api.save("notes", { projectId: pid || note?.projectId || "", title: `${note?.title || t("awTidyNew")} (${t("awTidyTidy")})`, updated: Date.now() });
      await api.writeFile("notes", rec.id, "md", out.md);
      await actions.refresh?.();
      actions.toast("✓ " + t("awTidyNewDone"));
      setOut(null);
    };
    return html`<div className="aw-tidy">
      <p className="muted">${t("awTidyHelp")}</p>
      <div className="inline">
        ${!projectId && html`<label className="aw-lab">${t("project")}<select value=${pid} onChange=${e => { setPid(e.target.value); setNid(""); }}><option value="">${t("awAllProjects")}</option>${projects.map(p => html`<option key=${p.id} value=${p.id}>${p.name}</option>`)}</select></label>`}
        <label className="aw-lab">${t("awPickNote")}<select value=${nid} onChange=${e => pick(e.target.value)}><option value="">${t("awPasteOwn")}</option>${notes.map(n => html`<option key=${n.id} value=${n.id}>${n.title}</option>`)}</select></label>
        <label className="aw-lab">${t("awTidyAs")}<select value=${mode} onChange=${e => setMode(e.target.value)}>${["auto", "list", "table"].map(m => html`<option key=${m} value=${m}>${t("awTidy_" + m)}</option>`)}</select></label>
      </div>
      <textarea rows="9" value=${text} placeholder=${t("awTidyPh")} onChange=${e => { setText(e.target.value); setNid(""); setOut(null); }}></textarea>
      <div className="inline"><button className="primary" disabled=${!ready || !!busy || !text.trim()} onClick=${run}>✨ ${t("awTidyBtn")}</button>
        ${ready === false && html`<${Off} />`}${busy && html`<${Busy} text=${busy} />`}</div>
      ${err && html`<p className="late">${err}</p>`}
      ${out && html`<div className="aw-answer"><h3>${t("awTidyProposal")}</h3>
        ${(out.warn.missing.length > 0 || out.warn.added.length > 0) && html`<p className="late aw-warn">⚠ ${out.warn.missing.length > 0 ? t("awTidyMissing", { n: out.warn.missing.join(", ") }) : ""} ${out.warn.added.length > 0 ? t("awTidyAdded", { n: out.warn.added.join(", ") }) : ""}</p>`}
        <textarea className="aw-md" rows="12" value=${out.md} onChange=${e => setOut({ ...out, md: e.target.value })}></textarea>
        <div className="inline">
          ${note && html`<button className="primary" onClick=${replace}>✓ ${t("awTidyReplace")}</button>`}
          <button className=${note ? "" : "primary"} onClick=${asNew}>＋ ${t("awTidyNewBtn")}</button>
          <button onClick=${async () => { try { await navigator.clipboard.writeText(out.md); actions.toast("✓ " + t("awCopied")); } catch { actions.toast(t("awCopyFail")); } }}>⧉ ${t("awCopy")}</button>
          <button className="ghost" onClick=${() => setOut(null)}>${t("awDiscard")}</button><small className="muted">${t("awTidyNote")}</small></div></div>`}
    </div>`;
  }

  // ---------- under a note / an e-mail: translation + automatic summary ----------
  // The original is never touched: the summary and the translation are shown next to it. Summaries of notes are kept (doc "aiwork-sums", per note and text hash) so a
  // note is summarised once; the text of an e-mail lives only in its dialog, so its summary is not stored at all.
  let userOps = 0; // manual requests that run now – an automatic summary steps aside at the next chunk
  const sumWrite = (() => { let p = Promise.resolve(); return fn => (p = p.then(fn, fn)); })();
  const AUTO_PARTS = 3;

  function TextTools({ kind, id, title, text, projectId, data, actions }) {
    const ready = useReady();
    const { usePref } = sdk.ui;
    const [autoOn] = usePref("aiwork-sum-auto", true);
    const [minLen] = usePref("aiwork-sum-min", SUM_MIN);
    const [open, setOpen] = usePref("aiwork-sum-open", true);
    const L = lang();
    const min = kind === "mail" ? Math.round(minLen / 2) : minLen;
    const hash = useMemo(() => hashText(text), [text]);
    const len = plainLen(text);
    const live = useRef(true);
    useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);

    // summary
    const [cached, setCached] = useState(kind === "note" && id ? undefined : null); // undefined = still reading the saved ones
    const [sBusy, setSBusy] = useState(false), [sProg, setSProg] = useState(""), [sErr, setSErr] = useState("");
    const runId = useRef(0), skip = useRef("");
    useEffect(() => {
      if (kind !== "note" || !id) return undefined;
      let on = true;
      Promise.resolve(api.readDoc("aiwork-sums")).then(d => on && setCached(d?.[id] || null)).catch(() => on && setCached(null));
      return () => { on = false; };
    }, [kind, id]);
    const st = cached === undefined ? "loading" : sumState(text, cached, min);
    const runSum = async manual => {
      const my = ++runId.current, h0 = hash, l0 = len;
      setSBusy(true); setSErr(""); setSProg("");
      if (manual) userOps++;
      try {
        const r = await summarize(askAi, text, { lang: L, kind: kind === "mail" ? "mail" : "text", maxParts: manual ? SUM_MAX_PARTS : AUTO_PARTS,
          onPart: (i, n) => live.current && my === runId.current && setSProg(n > 1 ? t("awPart", { i, n }) : ""),
          shouldStop: () => !live.current || my !== runId.current || (!manual && userOps > 0) });
        if (!r) { skip.current = h0; return; }
        if (!r.text) { skip.current = h0; setSErr(t("awSumNone")); return; }
        const entry = { h: h0, len: l0, text: r.text, at: Date.now(), lang: L, cut: r.cut, dropped: r.dropped };
        setCached(entry);
        if (kind === "note" && id) {
          const ids = (data.notes || []).map(n => n.id);
          sumWrite(async () => { const cur = (await api.readDoc("aiwork-sums").catch(() => null)) || {}; await api.writeDoc("aiwork-sums", pruneSums({ ...cur, [id]: entry }, ids)); }).catch(() => {});
        }
      } catch (e) { skip.current = h0; if (live.current) setSErr(t("aiErr", { msg: errMsg(e) })); }
      finally { if (manual) userOps--; if (live.current && my === runId.current) { setSBusy(false); setSProg(""); } }
    };
    useEffect(() => {
      if (!ready || !autoOn || kind === "free" || sBusy || (st !== "none" && st !== "major") || skip.current === hash) return undefined;
      const tm = setTimeout(() => runSum(false), kind === "mail" ? 800 : 5000); // a note: wait until the typing / pasting stops
      return () => clearTimeout(tm);
    }, [ready, autoOn, kind, st, hash, sBusy]); // eslint-disable-line

    // translation
    const dir = useMemo(() => direction(text, L), [hash, L]); // eslint-disable-line
    const [rev, setRev] = useState(false);
    const d = rev ? { from: dir.to, to: dir.from } : dir;
    const [tr, setTr] = useState(null); // { busy, prog, err, out: { text, warn, from, to } }
    const trId = useRef(0);
    const runTr = async () => {
      const my = ++trId.current;
      setTr({ busy: true, prog: "" });
      userOps++;
      try {
        const r = await translate(askAi, text, { ...d, onPart: (i, n) => live.current && my === trId.current && setTr(x => (x && x.busy ? { ...x, prog: n > 1 ? t("awPart", { i, n }) : "" } : x)), shouldStop: () => !live.current || my !== trId.current });
        if (r && my === trId.current && live.current) setTr({ out: r });
      } catch (e) { if (live.current && my === trId.current) setTr({ err: t("aiErr", { msg: errMsg(e) }) }); }
      finally { userOps--; }
    };
    const copy = async x => { try { await navigator.clipboard.writeText(x); actions.toast("✓ " + t("awCopied")); } catch { actions.toast(t("awCopyFail")); } };
    const asNote = async () => {
      const o = tr.out;
      const rec = await api.save("notes", { projectId: projectId || "", title: `${title || t("awTidyNew")} (${o.to.toUpperCase()})`, updated: Date.now() });
      await api.writeFile("notes", rec.id, "md", o.text);
      await actions.refresh?.();
      actions.toast("✓ " + t("awTidyNewDone"));
    };

    if (!ready || len < 20) return null;
    const stale = cached && st !== "fresh" && st !== "loading";
    return html`<div className=${"tt tt-" + kind}>
      <div className="tt-bar">
        <span className="tt-lab">✨ ${t("awTtLab")}</span>
        <button className="ghost sm" disabled=${!!tr?.busy} title=${t("awTrHint")} onClick=${runTr}>🌐 ${t("awTr")} ${d.from.toUpperCase()} → ${d.to.toUpperCase()}</button>
        <button className="ghost sm tt-rev" title=${t("awTrRev")} onClick=${() => { setRev(!rev); setTr(null); }}>⇄</button>
        ${!cached && len >= 200 && html`<button className="ghost sm" disabled=${sBusy} onClick=${() => runSum(true)}>📝 ${t("awSumBtn")}</button>`}
        ${sBusy && html`<span className="muted tt-busy"><span className="aw-dot"></span>${t("awSumBusy")} ${sProg}</span>`}
        ${tr?.busy && html`<span className="muted tt-busy"><span className="aw-dot"></span>${t("awTrBusy")} ${tr.prog || ""}</span>`}
      </div>
      ${sErr && html`<p className="late tt-err">${sErr}</p>`}
      ${cached?.text && html`<div className=${"aw-answer tt-sum" + (stale ? " stale" : "")}>
        <div className="tt-h"><b>📝 ${t("awSumT")}</b>
          ${stale && html`<small className="muted">${t("awSumStale")}</small>`}<span className="sp"></span>
          <button className="ghost sm" disabled=${sBusy} title=${t("awAgain")} onClick=${() => runSum(true)}>↻</button>
          <button className="ghost sm" title=${t("awCopy")} onClick=${() => copy(cached.text)}>⧉</button>
          <button className="ghost sm" onClick=${() => setOpen(!open)}>${open ? "▴" : "▾"}</button></div>
        ${open && html`<p className="aw-text">${cached.text}</p>
          <small className="muted">${t("awSumNote")}${cached.cut ? " " + t("awSumCut") : ""}${cached.dropped ? " " + t("awSumDropped", { n: cached.dropped }) : ""}</small>`}
      </div>`}
      ${tr?.err && html`<p className="late tt-err">${tr.err}</p>`}
      ${tr?.out && html`<div className="aw-answer tt-tr">
        <div className="tt-h"><b>🌐 ${t("awTrT", { a: tr.out.from.toUpperCase(), b: tr.out.to.toUpperCase() })}</b><span className="sp"></span>
          <button className="ghost sm" onClick=${() => copy(tr.out.text)}>⧉ ${t("awCopy")}</button>
          ${kind !== "mail" && html`<button className="ghost sm" onClick=${asNote}>＋ ${t("awTrNote")}</button>`}
          <button className="ghost sm" onClick=${() => setTr(null)}>✕</button></div>
        ${warnCount(tr.out.warn) > 0 && html`<p className="late aw-warn">⚠ ${[
          tr.out.warn.missing.length ? t("awTrMissing", { n: tr.out.warn.missing.join(", ") }) : "", tr.out.warn.added.length ? t("awTrAdded", { n: tr.out.warn.added.join(", ") }) : "",
          tr.out.warn.unchanged ? t("awTrSame") : "", tr.out.warn.size ? t("awTrSize") : "", tr.out.warn.repeated ? t("awTrRepeat") : ""].filter(Boolean).join(" ")}</p>`}
        <textarea className="aw-md tt-out" rows=${Math.min(12, Math.max(4, tr.out.text.split("\n").length + 1))} value=${tr.out.text} onChange=${e => setTr({ out: { ...tr.out, text: e.target.value } })}></textarea>
        <small className="muted">${t("awTrNote2")}</small>
      </div>`}
    </div>`;
  }

  // free text (a tab of the page): paste anything, translate / summarise it
  function TextTab({ data, actions }) {
    const [text, setText] = useState("");
    return html`<div className="aw-tr">
      <p className="muted">${t("awTrHelp")}</p>
      <textarea rows="9" value=${text} placeholder=${t("awTrPh")} onChange=${e => setText(e.target.value)}></textarea>
      <${TextTools} kind="free" id="" title="" text=${text} projectId="" data=${data} actions=${actions} />
    </div>`;
  }

  function TextSettings() {
    const { usePref } = sdk.ui;
    const [auto, setAuto] = usePref("aiwork-sum-auto", true);
    const [min, setMin] = usePref("aiwork-sum-min", SUM_MIN);
    const [v, setV] = useState(String(min));
    useEffect(() => setV(String(min)), [min]);
    const commit = () => { const n = Math.min(8000, Math.max(500, Math.round(Number(v) / 100) * 100 || SUM_MIN)); setMin(n); setV(String(n)); };
    return html`<section className="panel"><h2>✨ ${t("awSetT")}</h2>
      <label className="check"><input type="checkbox" checked=${auto} onChange=${e => setAuto(e.target.checked)} /> ${t("awSetAuto")}</label>
      <label className="aw-lab">${t("awSetMin")}<input type="number" style=${{ maxWidth: 140 }} min="500" max="8000" step="100" value=${v} disabled=${!auto} onChange=${e => setV(e.target.value)} onBlur=${commit} /></label>
      <small className="muted">${t("awSetHelp")}</small></section>`;
  }

  // ---------- side panel: ask about the open project from any page ----------
  // Docked on the right (like the task panel) in a wide window, floating over the page in a narrow one. Follows the project page that is open
  // (or the last one seen; a pin in the header keeps one project / all projects). Same facts, same checks and same limits as the page "Ask".
  const turns = new Map(); // project id ("" = all) → [{ q, answer, found, sources: [text], facts: [fact], err }] – kept while the app runs, not saved
  let lastProject = "";
  const SIDE_KEY = "aiwork-side";
  const sideToggle = v => dispatchEvent(new CustomEvent("aiwork-side", { detail: v }));
  const sideWide = () => typeof innerWidth === "number" && innerWidth >= 1280 && !document.documentElement.classList.contains("has-ix");

  function SidePanel({ data, actions }) {
    const { usePref } = sdk.ui;
    const [open, setOpen] = usePref(SIDE_KEY, false);
    const [pin, setPin] = useState("");
    const [q, setQ] = useState(""), [busy, setBusy] = useState(false);
    const [, bump] = useState(0);
    const [wide, setWide] = useState(sideWide());
    const ready = useReady();
    const end = useRef(null), input = useRef(null);
    const route = actions.route?.() || {};
    if (route.view === "project" && data.projects.some(p => p.id === route.projectId)) lastProject = route.projectId;
    const cur = sideProject(route, data.projects, { pin, last: lastProject });
    const list = turns.get(cur.id) || [];
    const project = data.projects.find(p => p.id === cur.id);

    useEffect(() => { const f = e => setOpen(e.detail === undefined || e.detail === "toggle" ? !open : !!e.detail); addEventListener("aiwork-side", f); return () => removeEventListener("aiwork-side", f); }, [open]);
    useEffect(() => {
      const r = () => setWide(sideWide());
      addEventListener("resize", r);
      const mo = new MutationObserver(r); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
      return () => { removeEventListener("resize", r); mo.disconnect(); };
    }, []);
    // makes room for the other floating widgets (calculator, cat, reminders) while docked
    useEffect(() => { document.documentElement.classList.toggle("has-aiside", open && wide); return () => document.documentElement.classList.remove("has-aiside"); }, [open, wide]);
    useEffect(() => { if (open) { input.current?.focus(); } }, [open, cur.id]);
    useEffect(() => { end.current?.scrollIntoView?.({ block: "end" }); }, [list.length, busy, open]);
    useEffect(() => {
      if (!open) return;
      const k = e => { if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector(".overlay, .menu-pop, .dlg") && !document.querySelector(".inspector")) setOpen(false); };
      addEventListener("keydown", k);
      return () => removeEventListener("keydown", k);
    }, [open]);

    const ask = async text => {
      const question = (text ?? q).trim();
      if (!question || busy) return;
      const id = cur.id;
      const prev = (turns.get(id) || []).slice(-1)[0]?.q || "";
      setQ(""); setBusy(true);
      let turn;
      try {
        const r = await runAsk({ data, projectId: id, question: followUp(question, prev), ready });
        const shown = r.ans?.sources?.length ? r.ans.sources.map(n => r.picked.find(f => f.n === n)).filter(Boolean) : r.picked.slice(0, 5);
        turn = { q: question, answer: r.ans?.answer || "", found: r.ans ? r.ans.found : true, none: !!r.none, err: r.err || "", facts: shown, sources: shown.map(f => f.text), grounded: !!r.ans };
      } catch (e) { turn = { q: question, answer: "", found: true, err: t("aiErr", { msg: errMsg(e) }), facts: [], sources: [] }; }
      turns.set(id, pushTurn(turns.get(id) || [], turn));
      setBusy(false); bump(n => n + 1);
    };
    const clear = () => { turns.delete(cur.id); bump(n => n + 1); };
    const copy = async turn => { try { await navigator.clipboard.writeText(turnText(turn, lang())); actions.toast("✓ " + t("awCopied")); } catch { actions.toast(t("awCopyFail")); } };

    if (!open) return html`<button className="aw-side-tab" title=${t("awSideOpen") + " (Ctrl+Shift+A)"} aria-label=${t("awSideOpen")} onClick=${() => setOpen(true)}><span>✨</span></button>`;
    const examples = [t("awEx1"), t("awEx2"), t("awEx3"), t("awEx4")];
    return html`<aside className=${"aw-side" + (wide ? "" : " float")} aria-label=${t("awSideT")}>
      <header className="aw-side-h">
        <b>✨ ${t("awSideT")}</b><span className="sp"></span>
        ${list.length > 0 && html`<button className="ghost sm" title=${t("awSideClear")} onClick=${clear}>🧹</button>`}
        <button className="ghost sm" title=${t("close") + " (Esc)"} onClick=${() => setOpen(false)}>✕</button>
      </header>
      <div className="aw-side-ctx">
        <label className="aw-lab">${t("awSideAbout")}
          <select value=${pin === ALL ? ALL : pin || ""} onChange=${e => setPin(e.target.value)}>
            <option value="">${cur.follow ? t("awSideFollow") + (project ? ": " + project.name : "") : t("awSideFollow")}</option>
            <option value=${ALL}>${t("awAllProjects")}</option>
            ${data.projects.filter(p => p.status !== "done").map(p => html`<option key=${p.id} value=${p.id}>${p.name}</option>`)}
          </select></label>
      </div>
      <div className="aw-side-log">
        ${!list.length && !busy && html`<div className="aw-side-empty">
          <p className="muted">${project ? t("awSideHelpP", { n: project.name }) : t("awSideHelpAll")}</p>
          <div className="aw-ex">${examples.map(x => html`<button key=${x} className="chip" onClick=${() => ask(x)}>${x}</button>`)}</div>
          ${ready === false && html`<${Off} />`}</div>`}
        ${list.map((turn, i) => html`<div key=${i} className="aw-turn">
          <p className="aw-me">${turn.q}</p>
          ${turn.none ? html`<p className="muted">${t("awNoFacts")}</p>`
            : turn.answer ? html`<div className=${"aw-answer" + (turn.found ? "" : " nf")}><p className="aw-text">${turn.answer}</p><small className="muted">${t("awNote")}</small></div>` : null}
          ${turn.err && html`<p className="late">${turn.err}</p>`}
          ${turn.facts.length > 0 && html`<details className="aw-src" open=${!turn.grounded}><summary>${turn.grounded ? t("awSources") : t("awFound")} (${turn.facts.length})</summary>
            <div className="rows">${turn.facts.map(f => html`<div key=${f.n} className=${"row aw-fact" + (f.pid || f.kind === "task" ? " click" : "")} onClick=${() => openFact(f, data, actions)}>
              <span className="aw-ic">${ICON[f.kind] || "•"}</span><div className="row-tx"><span className="aw-ft">${f.text}</span></div></div>`)}</div></details>`}
          ${(turn.answer || turn.facts.length > 0) && html`<div className="aw-side-act"><button className="ghost sm" onClick=${() => copy(turn)}>⧉ ${t("awCopy")}</button></div>`}
        </div>`)}
        ${busy && html`<${Busy} text=${t("awThinking")} />`}
        <div ref=${end}></div>
      </div>
      <form className="aw-side-f" onSubmit=${e => { e.preventDefault(); ask(); }}>
        <textarea ref=${input} rows="2" value=${q} placeholder=${t("awQPh")} disabled=${busy}
          onChange=${e => setQ(e.target.value)} onKeyDown=${e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); ask(); } }}></textarea>
        <button className="primary" disabled=${busy || !q.trim()}>${ready ? "✨ " + t("awAskBtn") : "🔎 " + t("awFind")}</button>
      </form>
    </aside>`;
  }

  // ---------- the page (also a project tab) ----------
  let wantTab = null;
  const TABS = [["ask", "awTabAsk"], ["min", "awTabMin"], ["rep", "awTabRep"], ["tidy", "awTabTidy"], ["tr", "awTabTr"]];
  function Workspace({ data, actions, project }) {
    const ready = useReady();
    const [tab, setTab] = useState(() => { const w = wantTab; wantTab = null; return w || "ask"; });
    const [pid, setPid] = useState(project?.id || "");
    useEffect(() => { const f = e => setTab(e.detail); addEventListener("aiwork-tab", f); return () => removeEventListener("aiwork-tab", f); }, []);
    const projectId = project?.id || pid;
    const body = tab === "ask" ? html`<${Ask} key=${projectId} data=${data} actions=${actions} projectId=${projectId} ready=${ready} />`
      : tab === "min" ? html`<${Minutes} data=${data} actions=${actions} projectId=${project?.id || ""} ready=${ready} />`
      : tab === "tidy" ? html`<${Tidy} data=${data} actions=${actions} projectId=${project?.id || ""} ready=${ready} />`
      : tab === "tr" ? html`<${TextTab} data=${data} actions=${actions} />`
      : html`<${Report} data=${data} actions=${actions} projectId=${project?.id || ""} ready=${ready} />`;
    return html`<div className=${project ? "aw-ws" : "page aw-ws"}>
      ${!project && html`<div className="page-head"><h1>${t("awTitle")}</h1><span className="sp"></span>
        ${tab === "ask" && html`<label className="aw-lab inline">${t("project")}<select value=${pid} onChange=${e => setPid(e.target.value)}><option value="">${t("awAllProjects")}</option>${data.projects.filter(p => p.status !== "done").map(p => html`<option key=${p.id} value=${p.id}>${p.name}</option>`)}</select></label>`}</div>`}
      <div className="aw-tabs">${TABS.map(([k, l]) => html`<button key=${k} className=${tab === k ? "on" : ""} onClick=${() => setTab(k)}>${t(l)}</button>`)}</div>
      <section className="panel aw-body">${body}</section>
    </div>`;
  }

  const open = tab => a => { wantTab = tab; dispatchEvent(new CustomEvent("aiwork-tab", { detail: tab })); a.go({ view: "aiwork" }); };
  const ICON_NAV = "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 16l.7 1.8 1.8.7-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7z";

  return {
    id: "aiwork",
    order: 58,
    requires: ["ai"],
    docs: ["aiwork", "aiwork-sums"],
    nav: { section: "tools", order: 45, icon: ICON_NAV, label: "awTitle", desc: "awDesc", view: Workspace },
    projectTab: { order: 62, more: true, id: "aiwork", label: () => "✨ " + t("awTabAsk"), view: ({ data, actions, project }) => html`<${Workspace} data=${data} actions=${actions} project=${project} />` },
    today: [{ order: 3, view: Brief }],
    floating: [{ order: 30, view: SidePanel }],
    keys: [{ key: "a", ctrl: true, shift: true, label: "awSideT", run: () => sideToggle("toggle") }],
    textTools: [{ order: 20, slot: "note", view: TextTools }, { order: 20, slot: "mail", view: TextTools }],
    settings: [{ order: 97, view: AutoSettings }, { order: 98, view: TextSettings }],
    morningAsync: morningBrief,
    commands: a => [
      { id: "aw-side", icon: "✨", label: t("awCmdSide"), keys: "ai side panel assistant ask project panel asistent bočný panel opýtať sa", run: () => sideToggle("toggle") },
      { id: "aw-ask", icon: "✨", label: t("awCmdAsk"), keys: "ai ask question project otázka opýtať sa spýtaj sa projekt asistent", run: () => open("ask")(a) },
      { id: "aw-min", icon: "📝", label: t("awCmdMin"), keys: "ai meeting notes minutes tasks zápis porada úlohy", run: () => open("min")(a) },
      { id: "aw-tidy", icon: "🧹", label: t("awCmdTidy"), keys: "ai tidy note poznámka upratať zoznam tabuľka clean", run: () => open("tidy")(a) },
      { id: "aw-tr", icon: "🌐", label: t("awCmdTr"), keys: "ai translate translation preklad preložiť slovensky anglicky english slovak zhrnutie summary", run: () => open("tr")(a) },
      { id: "aw-rep", icon: "📋", label: t("awCmdRep"), keys: "ai weekly report týždenný report hodiny", run: () => open("rep")(a) },
    ],
    i18n: {
      sk: { awSideT: "AI asistent", awSideOpen: "Opýtať sa AI na projekt", awSideClear: "Vymazať rozhovor", awSideAbout: "Pýtaš sa na", awSideFollow: "Otvorený projekt", awCmdSide: "AI asistent – bočný panel (Ctrl+Shift+A)",
        awSideHelpP: "Opýtaj sa čokoľvek o projekte „{n}“ – nemusíš prepínať stránky. Panel číta úlohy, vstupy, komentáre, poznámky a históriu zmien.", awSideHelpAll: "Opýtaj sa čokoľvek o svojich projektoch – nemusíš prepínať stránky. Vyber projekt hore, ak chceš pýtať len jeden.",
        awTitle: "AI v práci", awDesc: "Opýtaj sa projektu, zápis z porady na úlohy, týždenný report, upratanie poznámky", awTabAsk: "Spýtaj sa", awCmdTidy: "Upratať poznámku (AI)", awTabTidy: "Upratať poznámku", awPasteOwn: "– vlastný text –", awTidyAs: "Spraviť z toho", awTidy_auto: "Prehľadný text", awTidy_list: "Zoznam", awTidy_table: "Tabuľku", awTidyPh: "Chaotická poznámka…", awTidyBtn: "Upratať", awTidyBusy: "AI upratuje poznámku…", awRepNoSum: "AI nenapísala použiteľné zhrnutie (vety mimo faktov boli vyradené). Report z pravidiel je hotový aj bez neho.", awTidyNone: "AI poznámku neupratala (vrátila ju nezmenenú). Skús iný spôsob (Zoznam) alebo kratší text.",
        awTidyHelp: "AI zo zle čitateľnej poznámky spraví prehľadný zoznam alebo tabuľku. Dostaneš návrh – poznámka sa zmení až po tvojom kliku a stará verzia ostane v Histórii zmien.", awTidyProposal: "Návrh", awTidyMissing: "V návrhu chýbajú čísla z originálu: {n}.", awTidyAdded: "Pribudli čísla, ktoré v origináli nie sú: {n}.",
        awTidyReplace: "Nahradiť poznámku", awTidyReplaceQ: "Nahradiť text poznámky „{n}“ návrhom? Pôvodný text ostane v Histórii zmien.", awTidyDone: "Poznámka upratená", awTidyNewBtn: "Uložiť ako novú poznámku", awTidyNewDone: "Nová poznámka uložená", awTidyNew: "Poznámka", awTidyTidy: "upratané", awTidyNote: "Návrh môžeš ešte upraviť.", awDiscard: "Zahodiť", awTabMin: "Zápis → úlohy", awTabRep: "Týždenný report", awAllProjects: "Všetky projekty", awAllActive: "Všetky aktívne",
        awCmdAsk: "Spýtaj sa projektu (AI)", awCmdMin: "Úlohy zo zápisu z porady (AI)", awCmdRep: "Týždenný report (AI)",
        awOff: "AI je vypnutá alebo nestiahnutá – Nastavenia → AI. Dovtedy ukážem aspoň nájdené záznamy.", awNoAi: "AI nie je dostupná", awBriefNone: "AI nevedela z tvojich údajov zostaviť spoľahlivý súhrn – použi riadok Ranný súhrn vyššie.", awNoAnswer: "AI nevedela odpovedať – pozri nájdené záznamy nižšie.",
        awBriefT: "Ranný súhrn (AI)", awBriefHelp: "AI v pár vetách povie, čo horí, na čo čakáš a čo sa zmenilo. Číta len tvoje údaje v tomto PC.", awBriefBtn: "Zhrň môj deň", awBriefBusy: "AI číta tvoje úlohy a zmeny…", awAutoOn: "Ranný súhrn od AI sa urobí sám", awAutoHelp: "Pri prvom otvorení stránky Dnes v daný deň a v čase ranného prehľadu (Pripomienky → Ranný prehľad o) – vtedy ho dostaneš aj ako notifikáciu Windows. Funguje, len keď appka beží (aj skrytá v systémovej lište; Nastavenia → Aplikácia: Zavrieť do lišty, Spustiť pri štarte Windows) a AI je zapnutá a stiahnutá. Spustí sa model na tvojom PC, nič sa nikam neposiela.", awAgain: "Znova", awBy: "Zhrnutie malého lokálneho modelu", awWhy: "Z čoho vychádza", awNothing: "Dnes nič nehorí, nič nečaká po termíne ani na odpoveď.", awAskT: "Spýtaj sa projektu",
        awQPh: "Spýtaj sa napr. „aké vstupy nám ešte chýbajú od DNO?“", awAskBtn: "Spýtať sa", awFind: "Nájsť", awThinking: "AI číta poznámky, úlohy a históriu…", awNoFacts: "V údajoch som nič k tomu nenašiel.", awSources: "Z čoho odpoveď vychádza", awFound: "Nájdené záznamy", awNote: "Odpoveď malého lokálneho modelu – skontroluj ju v záznamoch nižšie.",
        awEx1: "Aké vstupy nám ešte chýbajú?", awEx2: "Čo je po termíne?", awEx3: "Na čo čakáme?", awEx4: "Čo sa tento týždeň zmenilo?",
        awMinHelp: "Vlož poznámky z porady – AI z nich vytiahne úlohy a termíny. Nič sa nevytvorí, kým nepotvrdíš.", awPickNote: "Vziať z poznámky", awMinPh: "Zápis z porady…", awMinBtn: "Nájsť úlohy", awPart: "Čítam časť {i} z {n}…", awNoTasks: "V zápise som nenašiel žiadnu úlohu.", awOthers: "pre niekoho iného", awMinNote: "Úlohy iných ľudí sú predvolene nezaškrtnuté (vzniknú ako „čaká“).", awCreate: "Vytvoriť úlohy ({n})", awCreated: "Vytvorené úlohy: {n}", awFromNotes: "Zo zápisu",
        awRepHelp: "Report z hodín, hotových úloh, vstupov a histórie zmien. Zostaví sa vždy; AI k nemu pridá krátke zhrnutie navrchu. Text si môžeš upraviť.", awPeriod: "Obdobie", awR7: "Posledných 7 dní", awRWeek: "Tento týždeň", awRLast: "Minulý týždeň", awR30: "Posledných 30 dní", awRepBtn: "Zostaviť report", awRepBusy: "AI píše zhrnutie…", awRepNoAi: "bez AI (zhrnutie sa nepridá)", awRepTitle: "Týždenný report", awRepFile: "tyzdenny-report",
        awCopy: "Kopírovať", awCopied: "Skopírované", awCopyFail: "Kopírovanie sa nepodarilo", awSave: "Uložiť .md", awMail: "E-mail", awMdNote: "Čistý text s Markdown značkami – vložíš ho do e-mailu, Teamsu alebo poznámky.",
        awTtLab: "AI", awTr: "Preložiť", awTrHint: "Preloží text medzi slovenčinou a angličtinou (lokálna AI). Originál sa nemení.", awTrRev: "Opačný smer", awTrBusy: "AI prekladá…", awTrT: "Preklad {a} → {b}", awTrNote: "Uložiť ako novú poznámku",
        awTrMissing: "V preklade chýbajú čísla z originálu: {n}.", awTrAdded: "Pribudli čísla, ktoré v origináli nie sú: {n}.", awTrSame: "Preklad vyzerá ako pôvodný jazyk – skontroluj ho.", awTrSize: "Preklad je výrazne kratší alebo dlhší než originál – mohla sa niečo stratiť.", awTrRepeat: "Niektorý riadok sa v preklade opakuje dvakrát – pozri, či nie je navyše.",
        awTrNote2: "Preklad malého lokálneho modelu – technické pojmy a čísla skontroluj. Môžeš ho upraviť pred kopírovaním.", awTabTr: "Preklad a zhrnutie", awCmdTr: "Preložiť alebo zhrnúť text (AI)",
        awTrHelp: "Vlož ľubovoľný text (e-mail, odsek z normy) – AI ho preloží medzi slovenčinou a angličtinou (jazyk spozná sama, ⇄ prehodí smer) alebo zhrnie. To isté tlačidlo je aj pod každou poznámkou a v okne e-mailu.", awTrPh: "Text na preklad alebo zhrnutie…",
        awSumT: "Zhrnutie (AI)", awSumBtn: "Zhrnúť", awSumBusy: "AI zhŕňa…", awSumNone: "AI nenapísala použiteľné zhrnutie – skús ↻.", awSumStale: "text sa zmenil – ↻ pre nové zhrnutie",
        awSumNote: "Zhrnutie malého lokálneho modelu – originál ostáva nezmenený, dôležité údaje si skontroluj.", awSumCut: "Zhrnutá je len prvá časť dlhého textu.", awSumDropped: "Vety s číslami, ktoré v texte nie sú, boli vynechané ({n}).",
        awSetT: "Preklad a zhrnutie (AI)", awSetAuto: "Dlhú poznámku alebo e-mail zhrnúť automaticky (do pár viet, pod textom)", awSetMin: "Automaticky od dĺžky (znakov; e-mail od polovice)", awSetHelp: "Zhrnutie sa vytvorí raz, keď prestaneš písať, a uloží sa k poznámke; pri väčšej zmene textu sa urobí nové. Beží lokálne, originál sa nemení. E-mail sa nikam neukladá." },
      en: { awSideT: "AI assistant", awSideOpen: "Ask the AI about the project", awSideClear: "Clear the conversation", awSideAbout: "Asking about", awSideFollow: "Open project", awCmdSide: "AI assistant – side panel (Ctrl+Shift+A)",
        awSideHelpP: "Ask anything about the project “{n}” – no need to switch pages. The panel reads tasks, inputs, comments, notes and the change history.", awSideHelpAll: "Ask anything about your projects – no need to switch pages. Pick a project above to ask about one only.",
        awTitle: "AI at work", awDesc: "Ask the project, meeting notes to tasks, weekly report, tidy a note", awTabAsk: "Ask", awCmdTidy: "Tidy up a note (AI)", awTabTidy: "Tidy a note", awPasteOwn: "– my own text –", awTidyAs: "Turn it into", awTidy_auto: "Clear text", awTidy_list: "A list", awTidy_table: "A table", awTidyPh: "A messy note…", awTidyBtn: "Tidy up", awTidyBusy: "The AI is tidying the note…", awRepNoSum: "The AI did not write a usable summary (sentences outside the facts were dropped). The report from the rules is complete without it.", awTidyNone: "The AI did not tidy the note (it handed it back unchanged). Try another form (A list) or a shorter text.",
        awTidyHelp: "The AI turns a hard-to-read note into a clear list or table. You get a proposal – the note changes only after your click and the old version stays in the Change history.", awTidyProposal: "Proposal", awTidyMissing: "Numbers of the original missing in the proposal: {n}.", awTidyAdded: "Numbers that are not in the original: {n}.",
        awTidyReplace: "Replace the note", awTidyReplaceQ: "Replace the text of the note “{n}” with the proposal? The original stays in the Change history.", awTidyDone: "Note tidied", awTidyNewBtn: "Save as a new note", awTidyNewDone: "New note saved", awTidyNew: "Note", awTidyTidy: "tidied", awTidyNote: "You can still edit the proposal.", awDiscard: "Discard", awTabMin: "Notes → tasks", awTabRep: "Weekly report", awAllProjects: "All projects", awAllActive: "All active",
        awCmdAsk: "Ask the project (AI)", awCmdMin: "Tasks from meeting notes (AI)", awCmdRep: "Weekly report (AI)",
        awOff: "AI is off or not downloaded – Settings → AI. Until then I only show the records found.", awNoAi: "AI is not available", awBriefNone: "The AI could not make a reliable summary of your data – use the morning line above.", awNoAnswer: "The AI could not answer – see the records found below.",
        awBriefT: "Morning summary (AI)", awBriefHelp: "In a few sentences the AI tells what is on fire, what you are waiting for and what changed. It reads only your data on this PC.", awBriefBtn: "Summarise my day", awBriefBusy: "The AI is reading your tasks and changes…", awAutoOn: "Make the AI morning summary by itself", awAutoHelp: "The first time the Today page opens in a day and at the morning-summary hour of the reminders (Reminders → Morning summary at) – then you also get it as a Windows notification. It works only while the app is running (also hidden in the tray; Settings → Application: Close to tray, Start with Windows) and the AI is on and downloaded. The model runs on your PC, nothing is sent anywhere.", awAgain: "Again", awBy: "Summary of a small local model", awWhy: "What it is based on", awNothing: "Nothing is on fire today, nothing is overdue or waiting for a reply.", awAskT: "Ask the project",
        awQPh: "Ask e.g. “which inputs are we still missing from the DNO?”", awAskBtn: "Ask", awFind: "Find", awThinking: "The AI is reading notes, tasks and history…", awNoFacts: "I found nothing about it in the data.", awSources: "What the answer is based on", awFound: "Records found", awNote: "Answer of a small local model – check it in the records below.",
        awEx1: "Which inputs are we still missing?", awEx2: "What is overdue?", awEx3: "What are we waiting for?", awEx4: "What changed this week?",
        awMinHelp: "Paste the notes of a meeting – the AI pulls out tasks and deadlines. Nothing is created until you confirm.", awPickNote: "Take from a note", awMinPh: "Meeting notes…", awMinBtn: "Find tasks", awPart: "Reading part {i} of {n}…", awNoTasks: "I found no task in the notes.", awOthers: "for someone else", awMinNote: "Other people’s tasks are unchecked by default (created as “waiting”).", awCreate: "Create tasks ({n})", awCreated: "Tasks created: {n}", awFromNotes: "From the meeting notes",
        awRepHelp: "A report from hours, finished tasks, inputs and the change history. It is always built; the AI adds a short summary on top. You can edit the text.", awPeriod: "Period", awR7: "Last 7 days", awRWeek: "This week", awRLast: "Last week", awR30: "Last 30 days", awRepBtn: "Build the report", awRepBusy: "The AI is writing the summary…", awRepNoAi: "without AI (no summary)", awRepTitle: "Weekly report", awRepFile: "weekly-report",
        awCopy: "Copy", awCopied: "Copied", awCopyFail: "Copy failed", awSave: "Save .md", awMail: "E-mail", awMdNote: "Plain text with Markdown marks – paste it into an e-mail, Teams or a note.",
        awTtLab: "AI", awTr: "Translate", awTrHint: "Translates the text between Slovak and English (local AI). The original is not changed.", awTrRev: "Other direction", awTrBusy: "The AI is translating…", awTrT: "Translation {a} → {b}", awTrNote: "Save as a new note",
        awTrMissing: "Numbers of the original missing in the translation: {n}.", awTrAdded: "Numbers that are not in the original: {n}.", awTrSame: "The result looks like the original language – check it.", awTrSize: "The translation is much shorter or longer than the original – something may be lost.", awTrRepeat: "A line appears twice in the translation – check whether it is extra.",
        awTrNote2: "Translation of a small local model – check technical terms and numbers. You can edit it before copying.", awTabTr: "Translate and summarise", awCmdTr: "Translate or summarise a text (AI)",
        awTrHelp: "Paste any text (an e-mail, a paragraph of a standard) – the AI translates it between Slovak and English (it recognises the language, ⇄ turns the direction round) or summarises it. The same button is under every note and in the e-mail window.", awTrPh: "Text to translate or summarise…",
        awSumT: "Summary (AI)", awSumBtn: "Summarise", awSumBusy: "The AI is summarising…", awSumNone: "The AI did not write a usable summary – try ↻.", awSumStale: "the text changed – ↻ for a new summary",
        awSumNote: "Summary of a small local model – the original is unchanged, check the important details.", awSumCut: "Only the first part of the long text is summarised.", awSumDropped: "Sentences with numbers that are not in the text were left out ({n}).",
        awSetT: "Translate and summarise (AI)", awSetAuto: "Summarise a long note or e-mail automatically (a few sentences, under the text)", awSetMin: "Automatically from a length of (characters; e-mails from half of it)", awSetHelp: "A summary is made once, when you stop typing, and kept with the note; a new one is made after a bigger change of the text. It runs locally, the original is not changed. An e-mail is never stored." },
    },
    css: `
.aw-card .aw-text, .aw-answer .aw-text { margin: 0 0 6px; white-space: pre-wrap; line-height: 1.5; }
.aw-src { margin-top: 8px; font-size: 12.5px; color: var(--muted); } .aw-src ul { margin: 2px 0 6px; padding-left: 18px; } .aw-src summary { cursor: pointer; }
.aw-busy { display: flex; align-items: center; gap: 8px; margin: 6px 0; } .aw-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); animation: awPulse 1s ease-in-out infinite; }
@keyframes awPulse { 50% { opacity: .25; transform: scale(.7); } } @media (prefers-reduced-motion: reduce) { .aw-dot { animation: none; } }
.aw-off { font-size: 12.5px; margin: 6px 0; }
.aw-tabs { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 12px; } .aw-tabs button { border-radius: 20px; } .aw-tabs .on { background: var(--accent); color: #fff; border-color: var(--accent); }
.aw-ws .aw-body { display: grid; gap: 10px; } .aw-lab { display: grid; gap: 3px; font-size: 12px; color: var(--muted); } .aw-lab.inline { display: flex; align-items: center; }
.aw-q { flex-wrap: nowrap; } .aw-q .grow { flex: 1; min-width: 0; max-width: none !important; }
.aw-ex { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px; } .aw-ex .chip { cursor: pointer; font-weight: 500; } .aw-ex .chip:hover { border-color: var(--accent); color: var(--accent-text); }
.aw-res { margin-top: 12px; display: grid; gap: 8px; } .aw-res h3 { margin: 4px 0 0; font-size: 12px; text-transform: uppercase; letter-spacing: .05em; color: var(--muted); }
.aw-answer { padding: 12px 14px; border-radius: 12px; background: color-mix(in srgb, var(--accent) 8%, var(--card)); border: 1px solid color-mix(in srgb, var(--accent) 22%, transparent); } .aw-answer.nf { background: var(--card-2); border-color: var(--border); }
.aw-fact { align-items: flex-start; } .aw-ic { width: 22px; text-align: center; flex: none; opacity: .8; } .aw-ft { display: block; white-space: normal; font-size: 13px; line-height: 1.4; }
.aw-min textarea, .aw-rep textarea, .aw-tidy textarea { width: 100%; } .aw-warn { margin: 0; font-size: 12.5px; }
.aw-min textarea, .aw-rep textarea { width: 100%; } .aw-md { font-family: ui-monospace, Consolas, monospace; font-size: 12.5px; line-height: 1.5; }
.aw-items { display: grid; gap: 8px; margin-top: 6px; } .aw-item { display: flex; gap: 10px; align-items: flex-start; padding: 8px 10px; border: 1px solid var(--border); border-radius: 12px; background: var(--card); } .aw-item.off { opacity: .55; }
.aw-item > input[type=checkbox] { margin-top: 9px; } .aw-item-b { flex: 1; min-width: 0; display: grid; gap: 6px; } .aw-item-b > input { width: 100%; }
.aw-quote { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%; flex: 1; min-width: 0; } .aw-item .badge.warn { background: color-mix(in srgb, var(--late) 15%, var(--card)); color: var(--late); }
.tt { flex: none; max-height: 58%; overflow: auto; padding: 8px 12px; border-bottom: 1px solid var(--border); display: grid; gap: 8px; background: color-mix(in srgb, var(--accent) 3%, var(--card)); }
.tt-mail .tt-out { max-height: 170px; } .tt-mail { max-height: none; overflow: visible; padding: 8px 10px; border: 1px solid var(--border); border-radius: 12px; }
.tt-bar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-width: 0; } .tt-lab { font-size: 12px; color: var(--muted); margin-right: 2px; } .tt-rev { padding-inline: 6px; }
.tt-busy { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; } .tt-err { margin: 0; font-size: 12.5px; }
.tt .aw-answer { margin: 0; padding: 9px 12px; } .tt-h { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; margin-bottom: 4px; } .tt-h .sp { flex: 1; }
.tt-sum.stale .aw-text { opacity: .65; } .tt .aw-text { margin: 0 0 4px; } .tt-out { width: 100%; max-height: 220px; box-sizing: border-box; margin: 4px 0; } .tt-tr small, .tt-sum small { display: block; }
.aw-tr textarea { width: 100%; } .aw-tr .tt { border: 0; padding: 0; background: none; max-height: none; overflow: visible; }
@media (max-width: 760px) { .aw-q { flex-wrap: wrap; } }
.aw-side-tab { position: fixed; right: 0; top: 46%; z-index: 58; width: 28px; height: 56px; padding: 0; border-radius: 12px 0 0 12px; background: var(--card); border: 1px solid var(--border); border-right: 0; box-shadow: 0 4px 14px rgba(0,0,0,.18); opacity: .55; transition: opacity .15s, width .15s; cursor: pointer; }
.aw-side-tab:hover, .aw-side-tab:focus-visible { opacity: 1; width: 36px; border-color: var(--accent); }
html.has-ix .aw-side-tab { margin-right: var(--ix-w); }
.aw-side { flex: 0 0 clamp(320px, 26vw, 400px); width: clamp(320px, 26vw, 400px); min-width: 0; min-height: 0; display: flex; flex-direction: column; background: var(--card); border-left: 1px solid var(--border); animation: ixIn .18s ease-out backwards; }
.aw-side.float { position: fixed; z-index: 60; right: 0; top: 0; bottom: 0; width: min(400px, 94vw); box-shadow: -12px 0 32px rgba(0,0,0,.28); }
@media (prefers-reduced-motion: reduce) { .aw-side { animation: none; } }
.aw-side-h { display: flex; align-items: center; gap: 6px; padding: 10px 12px; border-bottom: 1px solid var(--border); flex: none; } .aw-side-h .sp { flex: 1; }
.aw-side-ctx { padding: 8px 12px; border-bottom: 1px solid var(--border); flex: none; } .aw-side-ctx select { width: 100%; }
.aw-side-log { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 12px; display: grid; gap: 14px; align-content: start; }
.aw-turn { display: grid; gap: 8px; } .aw-me { margin: 0; justify-self: end; max-width: 92%; padding: 7px 11px; border-radius: 12px 12px 3px 12px; background: var(--accent); color: #fff; font-size: 13px; line-height: 1.4; white-space: pre-wrap; overflow-wrap: anywhere; }
.aw-side .aw-answer { overflow-wrap: anywhere; } .aw-side .aw-src { margin-top: 0; } .aw-side .aw-src summary { font-weight: 600; } .aw-side .rows { margin-top: 6px; }
.aw-side-act { display: flex; justify-content: flex-end; }
.aw-side-f { display: grid; gap: 6px; padding: 10px 12px; border-top: 1px solid var(--border); flex: none; } .aw-side-f textarea { width: 100%; box-sizing: border-box; resize: none; }
html.has-aiside .sticky-cat, html.has-aiside .clc-fab, html.has-aiside .rem-stack { margin-right: clamp(320px, 26vw, 400px); }
html.has-aiside.has-ix .sticky-cat, html.has-aiside.has-ix .clc-fab, html.has-aiside.has-ix .rem-stack { margin-right: calc(var(--ix-w) + clamp(320px, 26vw, 400px)); }`,
  };
};
