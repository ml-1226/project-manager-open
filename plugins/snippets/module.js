// Text snippets: sentences you write again and again (e-mails, reports, SK / EN) with variables filled in for a
// project – {project} {client} {grid} {framework} {milestone} {date} {today} {name}. Ctrl+K → the snippet name → copied.
export default sdk => {
  const { html, useState, useEffect, t, api, dialog, util } = sdk;

  const fill = (text, p, data) => {
    const ms = p && (p.milestones || []).filter(m => m.date && !m.done && m.date >= util.todayIso()).sort((a, b) => a.date.localeCompare(b.date))[0];
    const v = { project: p?.name || "", client: p?.client || "", grid: p?.grid || "", framework: p?.framework || "", phase: p?.phase || "",
      milestone: ms?.title || "", date: ms ? new Date(ms.date + "T12:00").toLocaleDateString(sdk.loc()) : "", today: new Date().toLocaleDateString(sdk.loc()), name: data.settings?.userName || "" };
    return String(text).replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
  };
  const copy = async (s, data, actions) => {
    const r = actions.route();
    const p = r.view === "project" ? data.projects.find(x => x.id === r.projectId) : null;
    try { await navigator.clipboard.writeText(fill(s.text, p, data)); actions.toast("📋 " + t("snCopied", { n: s.name })); } catch (e) { actions.toast("⚠ " + sdk.errText(e)); }
  };

  function Manager({ data, actions, close }) {
    const list = (data.snippets || []).slice().sort((a, b) => String(a.name).localeCompare(String(b.name)));
    const [sel, setSel] = useState(list[0]?.id || "");
    const cur = list.find(x => x.id === sel);
    useEffect(() => { const k = e => e.key === "Escape" && close(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [close]);
    const add = async () => { const s = await api.save("snippets", { name: t("snNew"), text: "" }); setSel(s.id); };
    return html`<div className="overlay" onMouseDown=${close}>
      <div className="modal sn-modal" onMouseDown=${e => e.stopPropagation()}>
        <div className="inline"><h2 style=${{ margin: 0 }}>📝 ${t("snTitle")}</h2><span className="sp"></span><button className="primary sm" onClick=${add}>＋ ${t("snNew")}</button><button className="ghost" onClick=${close}>✕</button></div>
        <div className="sn-wrap">
          <div className="sn-list">${list.map(s => html`<button key=${s.id} className=${"note-item" + (s.id === sel ? " on" : "")} onClick=${() => setSel(s.id)}><b>${s.name}</b><small>${String(s.text).slice(0, 50)}</small></button>`)}
            ${!list.length && html`<p className="muted">${t("snEmpty")}</p>`}</div>
          ${cur && html`<div className="sn-ed" key=${cur.id}>
            <input defaultValue=${cur.name} onBlur=${e => api.save("snippets", { id: cur.id, name: e.target.value })} />
            <textarea rows="10" defaultValue=${cur.text} placeholder=${t("snPh")} onBlur=${e => api.save("snippets", { id: cur.id, text: e.target.value })}></textarea>
            <small className="muted">${t("snVars")}</small>
            <div className="inline"><button onClick=${() => copy(cur, data, actions)}>📋 ${t("snCopy")}</button><span className="sp"></span>
              <button className="ghost danger" onClick=${async () => { if (await dialog.ask(t("deleteConfirm"))) { await api.remove("snippets", cur.id); setSel(""); } }}>🗑</button></div>
          </div>`}
        </div>
      </div>
    </div>`;
  }

  return {
    id: "snippets",
    order: 58,
    collections: ["snippets"],
    i18n: {
      sk: { snTitle: "Textové šablóny", snNew: "Šablóna", snEmpty: "Zatiaľ žiadne šablóny.", snPh: "Dobrý deň,\n\nv prílohe posielam {project} pre {client}…", snVars: "Premenné: {project} {client} {grid} {framework} {phase} {milestone} {date} {today} {name} – doplnia sa z otvoreného projektu.", snCopy: "Kopírovať", snCopied: "Skopírované: {n}", snManage: "Textové šablóny – upraviť" },
      en: { snTitle: "Text snippets", snNew: "Snippet", snEmpty: "No snippets yet.", snPh: "Hello,\n\nplease find attached {project} for {client}…", snVars: "Variables: {project} {client} {grid} {framework} {phase} {milestone} {date} {today} {name} – filled from the open project.", snCopy: "Copy", snCopied: "Copied: {n}", snManage: "Text snippets – edit" },
    },
    overlays: { snippets: Manager },
    // every snippet is a Ctrl+K command: type its name → filled for the open project → clipboard
    commands: a => [
      { id: "sn-edit", icon: "📝", label: t("snManage"), keys: "snippet šablóna text template", run: () => a.open("snippets", {}) },
      ...(a.data()?.snippets || []).map(s => ({ id: "sn-" + s.id, icon: "📋", label: s.name, keys: "snippet text " + String(s.text).slice(0, 60), run: () => copy(s, a.data(), a) })),
    ],
    css: `.sn-modal { width: min(820px, 96vw); } .sn-wrap { display: grid; grid-template-columns: 220px 1fr; gap: 12px; min-height: 320px; }
.sn-list { display: flex; flex-direction: column; gap: 2px; overflow: auto; max-height: 60vh; } .sn-ed { display: flex; flex-direction: column; gap: 8px; }
@media (max-width: 700px) { .sn-wrap { grid-template-columns: 1fr; } }`,
  };
};
