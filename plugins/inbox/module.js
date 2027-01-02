// Inbox: capture anything in a second (global shortcut, also outside the app) – sort it later into a task, note,
// question to the client or a finding. Today shows what is waiting.
export default sdk => {
  const { html, useState, useEffect, useRef, t, api, dialog } = sdk;
  const DEF_KEY = "CommandOrControl+Alt+I";

  function Capture({ actions, close, data }) {
    const [v, setV] = useState("");
    const ref = useRef(null);
    useEffect(() => { ref.current?.focus(); const k = e => e.key === "Escape" && close(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [close]);
    const r = actions.route();
    const save = async () => {
      if (!v.trim()) return close();
      await api.save("inbox", { text: v.trim(), at: Date.now(), projectId: r.view === "project" ? r.projectId : "" });
      actions.toast("📥 " + t("ibSaved"));
      close();
    };
    return html`<div className="overlay dlg-overlay" onMouseDown=${close}>
      <div className="modal dlg ib-cap" onMouseDown=${e => e.stopPropagation()}>
        <b>📥 ${t("ibTitle")}</b>
        <textarea ref=${ref} rows="3" value=${v} placeholder=${t("ibPh")} onChange=${e => setV(e.target.value)} onKeyDown=${e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); save(); } }}></textarea>
        <small className="muted">${t("ibHint")} · ${(data.inbox || []).length} ${t("ibWaiting")}</small>
      </div>
    </div>`;
  }

  function Inbox({ data, actions }) {
    const list = (data.inbox || []).slice().sort((a, b) => a.at - b.at);
    const svc = sdk.registry.services;
    const [ai, setAi] = useState(false);
    const [sg, setSg] = useState({});
    const [busy, setBusy] = useState(0);
    useEffect(() => { svc.aiReady?.().then(r => setAi(!!r)).catch(() => {}); }, []);
    if (!list.length) return null;
    const done = x => api.remove("inbox", x.id);
    const to = async (x, kind) => {
      const first = x.text.split("\n")[0].slice(0, 120), pid = x.projectId || "";
      if (kind === "task") await api.save("tasks", { title: first, notes: x.text.includes("\n") ? x.text : "", status: "todo", priority: 1, projectId: pid, order: Date.now() });
      if (kind === "note") { const n = await api.save("notes", { projectId: pid, title: first }); await api.writeFile("notes", n.id, "md", x.text); }
      if (kind === "rfi") await api.save("rfi", { question: x.text, projectId: pid, asked: sdk.util.todayIso(), status: "open", to: "" });
      if (kind === "kb") await api.save("kb", { title: first, body: x.text, tags: "", projectId: pid });
      await api.discard("inbox", x.id); // moved, not deleted: no trash entry, no "Deleted" message
      actions.toast("✓ " + t("ibMoved_" + kind));
    };
    const has = c => sdk.registry.collections.includes(c);
    // optional local AI: suggests WHAT it is (task / note / question / finding) and the project; one click accepts, nothing happens by itself
    const kinds = ["task", "note", ...(has("rfi") ? ["rfi"] : []), ...(has("kb") ? ["kb"] : [])];
    const projects = data.projects.filter(p => p.status !== "done");
    const suggest = async x => {
      setBusy(x.id);
      try {
        const r = await svc.aiSortOne({
          task: "Decide what kind of item a quick note of an engineer is and which project it belongs to. A note that asks the client or a colleague for something is a question; a thing to do is a task; a fact learned is a finding; the rest is a note.",
          fields: [{ key: "kind", title: "kind of item", options: kinds.map(k => ({ id: k, label: t("ibKind_" + k) })) }, { key: "project", title: "project", options: projects.map(p => ({ id: p.id, label: p.name, hint: p.client })) }],
          lang: sdk.getLang(), item: { kind: "note", fields: { text: x.text } },
        });
        const low = x.text.toLowerCase();
        const rule = projects.find(p => p.name.length >= 3 && low.includes(p.name.toLowerCase()));      // the project is named in the text
        const pr = svc.sugCombine({ id: rule?.id, score: 2 }, r?.values.project != null ? { id: r.values.project, certainty: r.certainty } : null);
        const kind = r?.values.kind || "";
        const kc = r && kind ? (r.certainty === "low" ? "low" : "medium") : "";                          // the kind comes from the model alone: at most "medium"
        const order = ["low", "medium", "high"];
        const conf = !kind ? "" : pr?.conf ? order[Math.min(order.indexOf(kc), order.indexOf(pr.conf))] : kc;
        setSg(m => ({ ...m, [x.id]: kind ? { kind, projectId: x.projectId || pr?.id || "", conf, src: pr?.src } : { none: true } }));
      } catch (e) { actions.toast("⚠ " + (e?.message || e)); }
      setBusy(0);
    };
    const accept = async x => {
      const g = sg[x.id]; if (!g?.kind) return;
      await api.save("inbox", { id: x.id, projectId: g.projectId });
      setSg(m => { const n = { ...m }; delete n[x.id]; return n; });
      await to({ ...x, projectId: g.projectId }, g.kind);
    };
    const dots = { high: "●●●", medium: "●●○", low: "●○○" };
    return html`<section className="panel">
      <h2>📥 ${t("ibTitle")} <em>${list.length}</em><span className="sp"></span><button className="ghost sm" onClick=${() => actions.open("capture", {})}>＋</button></h2>
      <div className="ib-list">${list.map(x => html`<div key=${x.id} className="ib-row">
        <div className="ib-main"><span className="ib-tx">${x.text}${x.projectId && html`<small className="muted"> · ${data.projects.find(p => p.id === x.projectId)?.name || ""}</small>`}</span>
          ${sg[x.id]?.kind && html`<div className="ib-sug"><span className=${"sug conf-" + sg[x.id].conf} title=${t("sgConf_" + sg[x.id].conf)}>
            <button className="sug-ok" onClick=${() => accept(x)}>✨ ${t("ibKind_" + sg[x.id].kind)}${sg[x.id].projectId ? " · " + (data.projects.find(p => p.id === sg[x.id].projectId)?.name || "") : ""}</button><i className="sug-dots">${dots[sg[x.id].conf]}</i></span></div>`}
          ${sg[x.id]?.none && html`<div className="ib-sug muted">✨ ${t("ibNoSug")}</div>`}
        </div>
        <div className="ib-act">
          ${ai && html`<button className="sm ghost" title=${t("ibSuggest")} disabled=${busy === x.id} onClick=${() => suggest(x)}>${busy === x.id ? "⏳" : "✨"}</button>`}
          <select value=${x.projectId || ""} title=${t("project")} onChange=${e => api.save("inbox", { id: x.id, projectId: e.target.value })}><option value="">—</option>${data.projects.filter(p => p.status !== "done").map(p => html`<option key=${p.id} value=${p.id}>${p.name}</option>`)}</select>
          <button className="sm" title=${t("ibToTask")} onClick=${() => to(x, "task")}>☑</button>
          <button className="sm ghost" title=${t("ibToNote")} onClick=${() => to(x, "note")}>📝</button>
          ${has("rfi") && html`<button className="sm ghost" title=${t("ibToRfi")} onClick=${() => to(x, "rfi")}>❓</button>`}
          ${has("kb") && html`<button className="sm ghost" title=${t("ibToKb")} onClick=${() => to(x, "kb")}>💡</button>`}
          <button className="sm ghost danger" title=${t("delete")} onClick=${() => done(x)}>✕</button>
        </div>
      </div>`)}</div>
    </section>`;
  }

  function Settings() {
    const [k, setK] = useState("");
    const [msg, setMsg] = useState("");
    useEffect(() => { window.pm.appOptions?.().then(o => setK(o.extraShortcuts?.inbox ?? DEF_KEY)); }, []);
    if (!window.pm.native) return null;
    const save = async v => { try { await window.pm.setAppOptions({ extraShortcuts: { inbox: v } }); setMsg("✓"); } catch (e) { setMsg("⚠ " + e); } setTimeout(() => setMsg(""), 2500); };
    return html`<section className="panel"><h2>📥 ${t("ibTitle")} ${msg && html`<small className="ok-msg">${msg}</small>`}</h2>
      <div className="inline"><input className="sc-input" value=${k} onChange=${e => setK(e.target.value)} onKeyDown=${e => e.key === "Enter" && save(k)} /><button onClick=${() => save(k)}>${t("save")}</button></div>
      <p className="muted">${t("ibKeyHelp")}</p></section>`;
  }

  return {
    id: "inbox",
    order: 6,
    collections: ["inbox"],
    i18n: {
      sk: { ibTitle: "Inbox", ibPh: "Čokoľvek – úloha, nápad, otázka, odkaz…", ibHint: "Enter = uložiť, Shift+Enter = nový riadok, roztriediš neskôr na Dnes", ibWaiting: "čaká", ibSaved: "Uložené do Inboxu",
        ibSuggest: "AI navrhne, čo to je a do ktorého projektu patrí", ibNoSug: "AI nevie určiť – roztrieď ručne", ibKind_task: "Úloha", ibKind_note: "Poznámka", ibKind_rfi: "Otázka na klienta", ibKind_kb: "Poznatok", ibToTask: "Urobiť úlohu", ibToNote: "Urobiť poznámku", ibToRfi: "Otázka na klienta", ibToKb: "Poznatok", ibMoved_task: "Úloha vytvorená", ibMoved_note: "Poznámka vytvorená", ibMoved_rfi: "Otázka vytvorená", ibMoved_kb: "Poznatok uložený",
        ibKeyHelp: "Globálna skratka – rýchly zápis aj keď je aplikácia schovaná (predvolene Ctrl+Alt+I). V aplikácii aj Ctrl+Shift+I. Prázdne = vypnuté.", ibMorning: "v Inboxe čaká: {n}" },
      en: { ibTitle: "Inbox", ibPh: "Anything – a task, an idea, a question, a link…", ibHint: "Enter = save, Shift+Enter = new line, sort it later on Today", ibWaiting: "waiting", ibSaved: "Saved to the Inbox",
        ibSuggest: "AI suggests what it is and which project it belongs to", ibNoSug: "The AI cannot tell – sort it by hand", ibKind_task: "Task", ibKind_note: "Note", ibKind_rfi: "Question to the client", ibKind_kb: "Finding", ibToTask: "Make a task", ibToNote: "Make a note", ibToRfi: "Question to the client", ibToKb: "Finding", ibMoved_task: "Task created", ibMoved_note: "Note created", ibMoved_rfi: "Question created", ibMoved_kb: "Finding saved",
        ibKeyHelp: "Global shortcut – quick capture even when the app is hidden (default Ctrl+Alt+I). In the app also Ctrl+Shift+I. Empty = off.", ibMorning: "waiting in the Inbox: {n}" },
    },
    overlays: { capture: Capture },
    today: [{ order: 2, view: Inbox }],
    settings: [{ order: 30, view: Settings }],
    keys: [{ key: "i", ctrl: true, shift: true, label: "ibTitle", run: a => a.open("capture", {}) }],
    events: { "global-shortcut": (a, p) => p?.name === "inbox" && a.open("capture", {}) },
    commands: a => [{ id: "ib", icon: "📥", label: t("ibTitle"), keys: "inbox capture zápis rýchly quick note", run: () => a.open("capture", {}) }],
    morning: d => ((d.inbox || []).length ? [t("ibMorning", { n: d.inbox.length })] : []),
    // first start: register the default global shortcut once
    init: () => { if (window.pm.native) window.pm.appOptions?.().then(o => { if (!o.extraShortcuts || !("inbox" in o.extraShortcuts)) window.pm.setAppOptions({ extraShortcuts: { inbox: DEF_KEY } }).catch(() => {}); }); },
    css: `
.ib-cap { width: min(520px, 94vw); } .ib-cap textarea { font-size: 15px; }
.ib-list { display: flex; flex-direction: column; gap: 4px; }
.ib-row { display: flex; flex-wrap: wrap; gap: 4px 8px; align-items: flex-start; padding: 6px 8px; border-radius: 8px; background: var(--card-2); }
.ib-main { flex: 1 1 180px; min-width: 0; } .ib-tx { white-space: pre-wrap; overflow-wrap: anywhere; font-size: 13px; } .ib-sug { margin-top: 4px; font-size: 12px; }
.ib-act { display: flex; flex-wrap: wrap; gap: 3px; align-items: center; flex: 0 1 auto; max-width: 100%; } .ib-act select { max-width: 110px; min-width: 0; font-size: 12px; }
/* the five icon buttons stay quiet until the row is hovered or focused (the project select stays visible) */
.ib-act button { opacity: .38; transition: opacity .12s; } .ib-row:hover .ib-act button, .ib-row:focus-within .ib-act button { opacity: 1; }`,
  };
};
