// "AI v práci": four small helpers on top of the local AI (module "ai", Settings → AI) – a morning summary on Today, a question to the project,
// meeting notes → proposed tasks, a weekly report. Optional (nothing appears when the AI is off), local, and it never changes anything by itself:
// answers are text, proposed tasks are created only after a click. Pure parts (facts, prompts, checks) are in logic.js (tests/aiwork.test.js).
import { buildFacts, pickFacts, askPrompt, parseAsk, dayFacts, briefPrompt, cleanText, chunkText, findDates, tasksPrompt, parseTasks, dedupeTasks, isMine, reportData, reportMarkdown, reportPrompt, isoOf, tidyPrompt, cleanTidy, tableHeader, checkTidy, notifyText } from "./logic.js";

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
      const text = sections.length ? cleanText(await askAi({ ...briefPrompt(sections, { lang: lang(), today, name: data.settings?.userName }), maxTokens: 320 })) : t("awNothing");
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
      try { await makeBrief(data); } catch (e) { if (auto) autoFailed = today; setErr(t("aiErr", { msg: errMsg(e) })); }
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

  function Ask({ data, actions, projectId, ready }) {
    const [q, setQ] = useState("");
    const [busy, setBusy] = useState(false), [res, setRes] = useState(null);
    const go = async text => {
      const question = (text ?? q).trim();
      if (!question || busy) return;
      setQ(question); setBusy(true); setRes(null);
      try {
        const [notes, changes] = await Promise.all([loadNotes(data, projectId), loadChanges()]);
        const facts = buildFacts(data, { projectId, notes, changes, today: todayIso(), lang: lang() });
        const picked = pickFacts(question, facts, sdk.text);
        if (!picked.length) { setRes({ picked, none: true }); setBusy(false); return; }
        let ans = null, err = "";
        if (ready) {
          try {
            const p = askPrompt(question, picked, { lang: lang(), project: data.projects.find(x => x.id === projectId)?.name || "" });
            ans = parseAsk(await askAi({ ...p, maxTokens: 360 }), picked, json);
            if (!ans) err = t("awNoAnswer");
          } catch (e) { err = t("aiErr", { msg: errMsg(e) }); }
        }
        setRes({ picked, ans, err });
      } catch (e) { setRes({ picked: [], err: t("aiErr", { msg: errMsg(e) }) }); }
      setBusy(false);
    };
    const open = f => {
      const tk = f.kind === "task" || f.kind === "change" ? (data.tasks || []).find(x => x.id === f.id) : null;
      if (tk) return actions.editTask(tk);
      if (f.pid) actions.go({ view: "project", projectId: f.pid, ...(TAB[f.kind] ? { tab: TAB[f.kind] } : {}) });
    };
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
      const chunks = chunkText(text);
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
        const sum = cleanText(await askAi({ ...reportPrompt(d, { lang: lang() }), maxTokens: 320 }));
        if (sum) setMd(reportMarkdown(d, { lang: lang(), summary: sum, fmt }));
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
          const p = tidyPrompt(chunks[i], { mode, header, lang: lang() });
          const md = cleanTidy(await askAi({ system: p.system, user: p.user, maxTokens: 700 }));
          if (md) parts.push(md);
          if (mode === "table" && !header) header = tableHeader(md);
        }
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

  // ---------- the page (also a project tab) ----------
  let wantTab = null;
  const TABS = [["ask", "awTabAsk"], ["min", "awTabMin"], ["rep", "awTabRep"], ["tidy", "awTabTidy"]];
  function Workspace({ data, actions, project }) {
    const ready = useReady();
    const [tab, setTab] = useState(() => { const w = wantTab; wantTab = null; return w || "ask"; });
    const [pid, setPid] = useState(project?.id || "");
    useEffect(() => { const f = e => setTab(e.detail); addEventListener("aiwork-tab", f); return () => removeEventListener("aiwork-tab", f); }, []);
    const projectId = project?.id || pid;
    const body = tab === "ask" ? html`<${Ask} key=${projectId} data=${data} actions=${actions} projectId=${projectId} ready=${ready} />`
      : tab === "min" ? html`<${Minutes} data=${data} actions=${actions} projectId=${project?.id || ""} ready=${ready} />`
      : tab === "tidy" ? html`<${Tidy} data=${data} actions=${actions} projectId=${project?.id || ""} ready=${ready} />`
      : html`<${Report} data=${data} actions=${actions} projectId=${project?.id || ""} ready=${ready} />`;
    return html`<div className=${project ? "aw-ws" : "page aw-ws"}>
      ${!project && html`<div className="page-head"><h1>✨ ${t("awTitle")}</h1><span className="sp"></span>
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
    docs: ["aiwork"],
    nav: { section: "tools", order: 45, icon: ICON_NAV, label: "awTitle", desc: "awDesc", view: Workspace },
    projectTab: { order: 62, more: true, id: "aiwork", label: () => "✨ " + t("awTabAsk"), view: ({ data, actions, project }) => html`<${Workspace} data=${data} actions=${actions} project=${project} />` },
    today: [{ order: 3, view: Brief }],
    settings: [{ order: 97, view: AutoSettings }],
    morningAsync: morningBrief,
    commands: a => [
      { id: "aw-ask", icon: "✨", label: t("awCmdAsk"), keys: "ai ask question project otázka opýtať sa spýtaj sa projekt asistent", run: () => open("ask")(a) },
      { id: "aw-min", icon: "📝", label: t("awCmdMin"), keys: "ai meeting notes minutes tasks zápis porada úlohy", run: () => open("min")(a) },
      { id: "aw-tidy", icon: "🧹", label: t("awCmdTidy"), keys: "ai tidy note poznámka upratať zoznam tabuľka clean", run: () => open("tidy")(a) },
      { id: "aw-rep", icon: "📋", label: t("awCmdRep"), keys: "ai weekly report týždenný report hodiny", run: () => open("rep")(a) },
    ],
    i18n: {
      sk: { awTitle: "AI v práci", awDesc: "Opýtaj sa projektu, zápis z porady na úlohy, týždenný report, upratanie poznámky", awTabAsk: "Spýtaj sa", awCmdTidy: "Upratať poznámku (AI)", awTabTidy: "Upratať poznámku", awPasteOwn: "– vlastný text –", awTidyAs: "Spraviť z toho", awTidy_auto: "Prehľadný text", awTidy_list: "Zoznam", awTidy_table: "Tabuľku", awTidyPh: "Chaotická poznámka…", awTidyBtn: "Upratať", awTidyBusy: "AI upratuje poznámku…",
        awTidyHelp: "AI zo zle čitateľnej poznámky spraví prehľadný zoznam alebo tabuľku. Dostaneš návrh – poznámka sa zmení až po tvojom kliku a stará verzia ostane v Histórii zmien.", awTidyProposal: "Návrh", awTidyMissing: "V návrhu chýbajú čísla z originálu: {n}.", awTidyAdded: "Pribudli čísla, ktoré v origináli nie sú: {n}.",
        awTidyReplace: "Nahradiť poznámku", awTidyReplaceQ: "Nahradiť text poznámky „{n}“ návrhom? Pôvodný text ostane v Histórii zmien.", awTidyDone: "Poznámka upratená", awTidyNewBtn: "Uložiť ako novú poznámku", awTidyNewDone: "Nová poznámka uložená", awTidyNew: "Poznámka", awTidyTidy: "upratané", awTidyNote: "Návrh môžeš ešte upraviť.", awDiscard: "Zahodiť", awTabMin: "Zápis → úlohy", awTabRep: "Týždenný report", awAllProjects: "Všetky projekty", awAllActive: "Všetky aktívne",
        awCmdAsk: "Spýtaj sa projektu (AI)", awCmdMin: "Úlohy zo zápisu z porady (AI)", awCmdRep: "Týždenný report (AI)",
        awOff: "AI je vypnutá alebo nestiahnutá – Nastavenia → AI. Dovtedy ukážem aspoň nájdené záznamy.", awNoAi: "AI nie je dostupná", awNoAnswer: "AI nevedela odpovedať – pozri nájdené záznamy nižšie.",
        awBriefT: "Ranný súhrn (AI)", awBriefHelp: "AI v pár vetách povie, čo horí, na čo čakáš a čo sa zmenilo. Číta len tvoje údaje v tomto PC.", awBriefBtn: "Zhrň môj deň", awBriefBusy: "AI číta tvoje úlohy a zmeny…", awAutoOn: "Ranný súhrn od AI sa urobí sám", awAutoHelp: "Pri prvom otvorení stránky Dnes v daný deň a v čase ranného prehľadu (Pripomienky → Ranný prehľad o) – vtedy ho dostaneš aj ako notifikáciu Windows. Funguje, len keď appka beží (aj skrytá v systémovej lište; Nastavenia → Aplikácia: Zavrieť do lišty, Spustiť pri štarte Windows) a AI je zapnutá a stiahnutá. Spustí sa model na tvojom PC, nič sa nikam neposiela.", awAgain: "Znova", awBy: "Zhrnutie malého lokálneho modelu", awWhy: "Z čoho vychádza", awNothing: "Dnes nič nehorí, nič nečaká po termíne ani na odpoveď.", awAskT: "Spýtaj sa projektu",
        awQPh: "Spýtaj sa napr. „aké vstupy nám ešte chýbajú od DNO?“", awAskBtn: "Spýtať sa", awFind: "Nájsť", awThinking: "AI číta poznámky, úlohy a históriu…", awNoFacts: "V údajoch som nič k tomu nenašiel.", awSources: "Z čoho odpoveď vychádza", awFound: "Nájdené záznamy", awNote: "Odpoveď malého lokálneho modelu – skontroluj ju v záznamoch nižšie.",
        awEx1: "Aké vstupy nám ešte chýbajú?", awEx2: "Čo je po termíne?", awEx3: "Na čo čakáme?", awEx4: "Čo sa tento týždeň zmenilo?",
        awMinHelp: "Vlož poznámky z porady – AI z nich vytiahne úlohy a termíny. Nič sa nevytvorí, kým nepotvrdíš.", awPickNote: "Vziať z poznámky", awMinPh: "Zápis z porady…", awMinBtn: "Nájsť úlohy", awPart: "Čítam časť {i} z {n}…", awNoTasks: "V zápise som nenašiel žiadnu úlohu.", awOthers: "pre niekoho iného", awMinNote: "Úlohy iných ľudí sú predvolene nezaškrtnuté (vzniknú ako „čaká“).", awCreate: "Vytvoriť úlohy ({n})", awCreated: "Vytvorené úlohy: {n}", awFromNotes: "Zo zápisu",
        awRepHelp: "Report z hodín, hotových úloh, vstupov a histórie zmien. Zostaví sa vždy; AI k nemu pridá krátke zhrnutie navrchu. Text si môžeš upraviť.", awPeriod: "Obdobie", awR7: "Posledných 7 dní", awRWeek: "Tento týždeň", awRLast: "Minulý týždeň", awR30: "Posledných 30 dní", awRepBtn: "Zostaviť report", awRepBusy: "AI píše zhrnutie…", awRepNoAi: "bez AI (zhrnutie sa nepridá)", awRepTitle: "Týždenný report", awRepFile: "tyzdenny-report",
        awCopy: "Kopírovať", awCopied: "Skopírované", awCopyFail: "Kopírovanie sa nepodarilo", awSave: "Uložiť .md", awMail: "E-mail", awMdNote: "Čistý text s Markdown značkami – vložíš ho do e-mailu, Teamsu alebo poznámky." },
      en: { awTitle: "AI at work", awDesc: "Ask the project, meeting notes to tasks, weekly report, tidy a note", awTabAsk: "Ask", awCmdTidy: "Tidy up a note (AI)", awTabTidy: "Tidy a note", awPasteOwn: "– my own text –", awTidyAs: "Turn it into", awTidy_auto: "Clear text", awTidy_list: "A list", awTidy_table: "A table", awTidyPh: "A messy note…", awTidyBtn: "Tidy up", awTidyBusy: "The AI is tidying the note…",
        awTidyHelp: "The AI turns a hard-to-read note into a clear list or table. You get a proposal – the note changes only after your click and the old version stays in the Change history.", awTidyProposal: "Proposal", awTidyMissing: "Numbers of the original missing in the proposal: {n}.", awTidyAdded: "Numbers that are not in the original: {n}.",
        awTidyReplace: "Replace the note", awTidyReplaceQ: "Replace the text of the note “{n}” with the proposal? The original stays in the Change history.", awTidyDone: "Note tidied", awTidyNewBtn: "Save as a new note", awTidyNewDone: "New note saved", awTidyNew: "Note", awTidyTidy: "tidied", awTidyNote: "You can still edit the proposal.", awDiscard: "Discard", awTabMin: "Notes → tasks", awTabRep: "Weekly report", awAllProjects: "All projects", awAllActive: "All active",
        awCmdAsk: "Ask the project (AI)", awCmdMin: "Tasks from meeting notes (AI)", awCmdRep: "Weekly report (AI)",
        awOff: "AI is off or not downloaded – Settings → AI. Until then I only show the records found.", awNoAi: "AI is not available", awNoAnswer: "The AI could not answer – see the records found below.",
        awBriefT: "Morning summary (AI)", awBriefHelp: "In a few sentences the AI tells what is on fire, what you are waiting for and what changed. It reads only your data on this PC.", awBriefBtn: "Summarise my day", awBriefBusy: "The AI is reading your tasks and changes…", awAutoOn: "Make the AI morning summary by itself", awAutoHelp: "The first time the Today page opens in a day and at the morning-summary hour of the reminders (Reminders → Morning summary at) – then you also get it as a Windows notification. It works only while the app is running (also hidden in the tray; Settings → Application: Close to tray, Start with Windows) and the AI is on and downloaded. The model runs on your PC, nothing is sent anywhere.", awAgain: "Again", awBy: "Summary of a small local model", awWhy: "What it is based on", awNothing: "Nothing is on fire today, nothing is overdue or waiting for a reply.", awAskT: "Ask the project",
        awQPh: "Ask e.g. “which inputs are we still missing from the DNO?”", awAskBtn: "Ask", awFind: "Find", awThinking: "The AI is reading notes, tasks and history…", awNoFacts: "I found nothing about it in the data.", awSources: "What the answer is based on", awFound: "Records found", awNote: "Answer of a small local model – check it in the records below.",
        awEx1: "Which inputs are we still missing?", awEx2: "What is overdue?", awEx3: "What are we waiting for?", awEx4: "What changed this week?",
        awMinHelp: "Paste the notes of a meeting – the AI pulls out tasks and deadlines. Nothing is created until you confirm.", awPickNote: "Take from a note", awMinPh: "Meeting notes…", awMinBtn: "Find tasks", awPart: "Reading part {i} of {n}…", awNoTasks: "I found no task in the notes.", awOthers: "for someone else", awMinNote: "Other people’s tasks are unchecked by default (created as “waiting”).", awCreate: "Create tasks ({n})", awCreated: "Tasks created: {n}", awFromNotes: "From the meeting notes",
        awRepHelp: "A report from hours, finished tasks, inputs and the change history. It is always built; the AI adds a short summary on top. You can edit the text.", awPeriod: "Period", awR7: "Last 7 days", awRWeek: "This week", awRLast: "Last week", awR30: "Last 30 days", awRepBtn: "Build the report", awRepBusy: "The AI is writing the summary…", awRepNoAi: "without AI (no summary)", awRepTitle: "Weekly report", awRepFile: "weekly-report",
        awCopy: "Copy", awCopied: "Copied", awCopyFail: "Copy failed", awSave: "Save .md", awMail: "E-mail", awMdNote: "Plain text with Markdown marks – paste it into an e-mail, Teams or a note." },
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
@media (max-width: 760px) { .aw-q { flex-wrap: wrap; } }`,
  };
};
