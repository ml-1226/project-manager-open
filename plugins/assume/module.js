// Assumptions and decisions: what the study rests on, and who confirmed it. Per project: quick add (Enter), status
// open → confirmed → rejected (who / when / source), export for the report appendix (Markdown, Excel, clipboard) and an e-mail
// that asks the client / DNO to confirm the open ones (opens as a draft – never sent by itself). Pure parts: logic.js.
import { forProject, counts, kindOf, statusOf, nextStatus, statusPatch, filterRows, toMarkdown, askMail, sheetOf, KINDS } from "./logic.js";
import { chunkText, extractPrompt, parseItems, dedupe, isKnown } from "./ai.js";

export default sdk => {
  const { html, useState, useEffect, api, t, util, dialog } = sdk;
  const lang = () => (sdk.getLang() === "en" ? "en" : "sk");
  const COL = "assumptions";
  const fmt = x => (x && /^\d{4}-\d{2}-\d{2}$/.test(x) ? util.fmtDate(x) + " " + x.slice(0, 4) : x || "");
  const ICON = { open: "○", confirmed: "✓", rejected: "✕" };

  const add = async (projectId, text, kind = "assumption") => {
    const s = String(text || "").trim();
    if (!s) return null;
    return api.save(COL, { projectId, kind, text: s, status: "open", created: Date.now(), source: "", by: "", on: "", note: "" });
  };

  function Row({ r, actions }) {
    const [more, setMore] = useState(false);
    const st = statusOf(r);
    const patch = o => api.save(COL, { id: r.id, ...o });
    return html`<div className=${"as-row as-" + st}>
      <button className=${"as-chip as-chip-" + st} title=${t("asNext")} onClick=${() => patch(statusPatch(r, nextStatus(st), util.todayIso()))}>${ICON[st]} ${t("as_" + st)}</button>
      <div className="as-main">
        <textarea className="as-text" rows="1" defaultValue=${r.text} key=${r.id + ":" + r.text}
          ref=${el => { if (el) { el.style.height = "0"; el.style.height = el.scrollHeight + "px"; } }}
          onBlur=${e => { const v = e.target.value.trim(); if (v && v !== r.text) patch({ text: v }); }}></textarea>
        <small className="muted">${t("as_" + kindOf(r))}${r.by ? " · " + r.by : ""}${r.on ? " · " + fmt(r.on) : ""}${r.source ? " · " + r.source : ""}${r.note && !more ? " · 📝" : ""}</small>
        ${more && html`<div className="as-edit">
          <label>${t("asBy")}<input defaultValue=${r.by} onBlur=${e => e.target.value !== (r.by || "") && patch({ by: e.target.value.trim() })} /></label>
          <label>${t("asOn")}<input type="date" defaultValue=${r.on} onBlur=${e => e.target.value !== (r.on || "") && patch({ on: e.target.value })} /></label>
          <label>${t("asKind")}<select value=${kindOf(r)} onChange=${e => patch({ kind: e.target.value })}>${KINDS.map(k => html`<option key=${k} value=${k}>${t("as_" + k)}</option>`)}</select></label>
          <label className="as-wide">${t("asSource")}<input defaultValue=${r.source} placeholder=${t("asSourcePh")} onBlur=${e => e.target.value !== (r.source || "") && patch({ source: e.target.value.trim() })} /></label>
          <label className="as-wide">${t("asNote")}<textarea rows="2" defaultValue=${r.note} onBlur=${e => e.target.value !== (r.note || "") && patch({ note: e.target.value })}></textarea></label>
        </div>`}
      </div>
      <span className="as-btns">
        <button className="ghost sm" title=${t("asDetail")} onClick=${() => setMore(!more)}>${more ? "▴" : "▾"}</button>
        <button className="ghost sm danger" title=${t("delete")} onClick=${async () => { if (await dialog.ask(t("deleteConfirm"))) { await api.remove(COL, r.id); await actions.refresh(); } }}>🗑</button>
      </span>
    </div>`;
  }

  function Assume({ data, actions, project }) {
    const [text, setText] = useState(""), [kind, setKind] = useState("assumption"), [f, setF] = useState("all");
    const all = forProject(data[COL], project.id), c = counts(data[COL], project.id);
    const rows = filterRows(all, f);
    const submit = async () => { if (await add(project.id, text, kind)) { setText(""); await actions.refresh(); } };
    const L = lang();
    const ctx = { lang: L, project: project.name, fmt };
    const md = () => toMarkdown(rows, ctx);
    const ask = () => {
      const m = askMail(all, { ...ctx, name: data.settings?.userName || "" });
      if (!m) return actions.toast(t("asNothingOpen"));
      sdk.composeMail(actions, { to: [], subject: m.subject, body: m.body });
    };
    const safe = project.name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
    return html`<div className="as">
      <section className="panel">
        <h2>📌 ${t("asTitle")} <em>${c.total}</em></h2>
        <p className="muted" style=${{ margin: "0 0 8px" }}>${t("asHelp")}</p>
        <div className="as-new">
          <textarea rows="2" value=${text} placeholder=${t("asNewPh")} onChange=${e => setText(e.target.value)}
            onKeyDown=${e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }}></textarea>
          <select value=${kind} onChange=${e => setKind(e.target.value)}>${KINDS.map(k => html`<option key=${k} value=${k}>${t("as_" + k)}</option>`)}</select>
          <button className="primary" disabled=${!text.trim()} onClick=${submit}>＋ ${t("asAdd")}</button>
        </div>
        <div className="as-bar">
          ${["all", "open", "confirmed", "rejected", "decision"].map(k => html`<button key=${k} className=${"chip" + (f === k ? " on" : "")} onClick=${() => setF(k)}>
            ${t("asF_" + k)}${k === "all" ? ` ${c.total}` : k === "decision" ? "" : ` ${c[k]}`}</button>`)}
          <span className="sp"></span>
          <button className="ghost sm" disabled=${!c.open} onClick=${ask}>✉ ${t("asAsk")}</button>
          <${sdk.ui.Menu} label=${"⬇ " + t("asExport")} items=${() => [
            { label: "⧉ " + t("asCopy"), onClick: async () => { try { await navigator.clipboard.writeText(md()); actions.toast("✓ " + t("asCopied")); } catch { actions.toast("⚠ " + t("asCopyFail")); } } },
            { label: "📄 Markdown", onClick: async () => { const p = await sdk.saveText(`${t("asFile")}-${safe}`, "md", md()); if (p) actions.toast("✓ " + p); } },
            { label: "📊 Excel", onClick: async () => { const p = await sdk.xlsx(`${t("asFile")}_${safe}`, [sheetOf(rows, ctx)]); if (p) actions.toast("✓ " + p, { label: t("open"), fn: () => window.pm.openPath(p) }); } },
          ]} />
        </div>
        ${!rows.length && html`<div className="empty">${all.length ? t("asNoneHere") : t("asEmpty")}</div>`}
        <div className="as-list">${rows.map(r => html`<${Row} key=${r.id} r=${r} actions=${actions} />`)}</div>
      </section>
    </div>`;
  }

  // project overview: only when something waits for confirmation
  function Panel({ data, actions, project }) {
    const c = counts(data[COL], project.id);
    if (!c.open) return null;
    return html`<section className="panel"><h2>📌 ${t("asTitle")} <em>${c.open}</em><span className="sp"></span>
      <button className="ghost sm" onClick=${() => actions.go({ view: "project", projectId: project.id, tab: "assume" })}>${t("asOpenTab")}</button></h2>
      <p className="muted" style=${{ margin: 0 }}>${t("asOverview", { n: c.open, m: c.confirmed })}</p></section>`;
  }

  const quick = async a => {
    const r = a.route();
    if (r.view !== "project") return a.toast(t("asPickProject"));
    const s = await dialog.askText(t("asQuickQ"), "");
    if (s && (await add(r.projectId, s))) { await a.refresh(); a.toast("✓ " + t("asSaved")); }
  };

  // ✨ under a note / an e-mail: find the assumptions and decisions written in the text (local AI, proposals only – you tick what goes into the register)
  const json = text => { try { return JSON.parse(text); } catch { const i = String(text).search(/[{[]/); if (i < 0) return null; for (let e = String(text).length; e > i; e--) { try { return JSON.parse(String(text).slice(i, e)); } catch { /* shorter */ } } return null; } };
  function AiFind({ kind, title, text, projectId, data, actions }) {
    const [ready, setReady] = useState(false);
    useEffect(() => { let on = true; Promise.resolve(sdk.services.aiReady?.()).then(v => on && setReady(!!v)).catch(() => on && setReady(false)); return () => { on = false; }; }, []);
    const [pid, setPid] = useState(projectId || "");
    const [busy, setBusy] = useState(""), [items, setItems] = useState(null), [err, setErr] = useState("");
    useEffect(() => { setItems(null); setErr(""); }, [text]);
    useEffect(() => { if (projectId) setPid(projectId); }, [projectId]);
    if (!ready || String(text || "").trim().length < 80) return null;
    const projects = (data.projects || []).filter(p => p.status !== "done");
    const run = async () => {
      setErr(""); setItems(null);
      const chunks = chunkText(text).slice(0, 6), all = [];
      try {
        for (let i = 0; i < chunks.length; i++) {
          setBusy(t("asAiPart", { i: i + 1, n: chunks.length }));
          const p = extractPrompt(chunks[i], { lang: lang() });
          const r = parseItems(await sdk.services.aiAsk({ system: p.system, user: p.user, schema: p.schema, maxTokens: 500 }), chunks[i], json);
          if (r) all.push(...r);
        }
        setItems(dedupe(all).map((x, i) => ({ ...x, id: i, on: true })));
      } catch (e) { setErr(t("aiErr", { msg: String(e?.message || e) })); }
      setBusy("");
    };
    const known = x => isKnown(x.text, (data[COL] || []).filter(r => r.projectId === pid));
    const set = (id, o) => setItems(l => l.map(x => (x.id === id ? { ...x, ...o } : x)));
    const chosen = (items || []).filter(x => x.on && x.text.trim() && !known(x));
    const create = async () => {
      const src = `${kind === "mail" ? t("asAiMail") : t("asAiNote")}: ${title || ""}`.trim().slice(0, 120);
      let k = 0;
      for (const x of chosen) await api.save(COL, { projectId: pid, kind: x.kind, text: x.text.trim(), status: "open", created: Date.now() + k++, source: src, by: "", on: "", note: x.quote ? "“" + x.quote + "”" : "" });
      await actions.refresh();
      actions.toast("✓ " + t("asAiAdded", { n: chosen.length }));
      setItems(null);
    };
    return html`<div className="as-tt">
      <div className="inline">
        <button className="ghost sm" disabled=${!!busy || !pid} onClick=${run}>✨ 📌 ${t("asAiBtn")}</button>
        ${!projectId && html`<select value=${pid} onChange=${e => setPid(e.target.value)}><option value="">— ${t("project")} —</option>${projects.map(p => html`<option key=${p.id} value=${p.id}>${p.name}</option>`)}</select>`}
        ${busy && html`<small className="muted">⏳ ${busy}</small>`}
      </div>
      ${err && html`<p className="late" style=${{ margin: "4px 0 0" }}>${err}</p>`}
      ${items && html`<div className="as-ai">
        ${!items.length && html`<p className="muted" style=${{ margin: 0 }}>${t("asAiNone")}</p>`}
        ${items.map(x => { const dup = known(x); return html`<div key=${x.id} className=${"as-ai-row" + (x.on && !dup ? "" : " off")}>
          <input type="checkbox" checked=${x.on && !dup} disabled=${dup} onChange=${e => set(x.id, { on: e.target.checked })} />
          <div className="as-ai-b">
            <input value=${x.text} onChange=${e => set(x.id, { text: e.target.value })} />
            <div className="inline"><select value=${x.kind} onChange=${e => set(x.id, { kind: e.target.value })}>${KINDS.map(k => html`<option key=${k} value=${k}>${t("as_" + k)}</option>`)}</select>
              ${dup && html`<small className="muted">${t("asAiKnown")}</small>`}${x.quote && html`<small className="muted as-ai-q" title=${x.quote}>“${x.quote}”</small>`}</div>
          </div></div>`; })}
        ${items.length > 0 && html`<div className="inline"><button className="primary sm" disabled=${!chosen.length || !pid} onClick=${create}>＋ ${t("asAiCreate", { n: chosen.length })}</button><button className="ghost sm" onClick=${() => setItems(null)}>✕</button><small className="muted">${t("asAiNote2")}</small></div>`}
      </div>`}
    </div>`;
  }

  return {
    id: "assume",
    order: 46,
    collections: [COL],
    projectTab: { order: 46, more: true, id: "assume", label: (d, p) => { const c = counts(d[COL], p.id); return `${t("asTab")} ${c.open || ""}`; }, view: Assume },
    overview: [{ order: 14, view: Panel }],
    textTools: [{ order: 30, slot: "note", view: AiFind }, { order: 30, slot: "mail", view: AiFind }],
    onProjectDelete: pid => api.where(COL, "projectId", pid),
    commands: a => [{ id: "as-new", icon: "📌", label: t("asCmd"), keys: "predpoklad rozhodnutie assumption decision potvrdiť confirm", run: () => quick(a) }],
    morning: d => { const n = (d[COL] || []).filter(r => statusOf(r) === "open" && (d.projects || []).some(p => p.id === r.projectId && p.status === "active")).length; return n ? [t("asMorning", { n })] : []; },
    i18n: {
      sk: { asTab: "Predpoklady", asTitle: "Predpoklady a rozhodnutia", asHelp: "Na čom štúdia stojí: predpoklady (čo sme zobrali, lebo to nikto nedodal) a rozhodnutia (čo sa dohodlo). Kliknutím na stav ho zmeníš: na potvrdenie → potvrdené → zamietnuté. Hodí sa do prílohy reportu.",
        asNewPh: "Nový predpoklad alebo rozhodnutie… (Enter uloží, Shift+Enter nový riadok)", asAdd: "Pridať", as_assumption: "Predpoklad", as_decision: "Rozhodnutie", as_open: "na potvrdenie", as_confirmed: "potvrdené", as_rejected: "zamietnuté",
        asF_all: "Všetko", asF_open: "Na potvrdenie", asF_confirmed: "Potvrdené", asF_rejected: "Zamietnuté", asF_decision: "Rozhodnutia", asNext: "Zmeniť stav", asDetail: "Podrobnosti", asBy: "Potvrdil", asOn: "Dňa", asSource: "Zdroj", asSourcePh: "mail, dokument, stretnutie…", asNote: "Poznámka", asKind: "Druh",
        asAsk: "Požiadať o potvrdenie", asNothingOpen: "Nič nečaká na potvrdenie.", asExport: "Export", asCopy: "Kopírovať ako tabuľku", asCopied: "Tabuľka skopírovaná", asCopyFail: "Kopírovanie zlyhalo", asFile: "predpoklady",
        asEmpty: "Zatiaľ nič. Zapíš prvý predpoklad – napr. „Menovitý výkon meniča 4,2 MVA podľa katalógu, dátový list čakáme.“", asNoneHere: "V tomto filtri nič nie je.", asOpenTab: "Otvoriť", asOverview: "Na potvrdenie: {n}, potvrdené: {m}.", asMorning: "predpoklady na potvrdenie: {n}",
        asAiBtn: "Nájsť predpoklady a rozhodnutia", asAiPart: "časť {i} z {n}", asAiNone: "V texte som nenašiel nič, čo by vyzeralo ako predpoklad alebo rozhodnutie.", asAiKnown: "už je v zozname", asAiCreate: "Pridať do predpokladov ({n})", asAiAdded: "Pridané predpoklady: {n}", asAiMail: "E-mail", asAiNote: "Poznámka", asAiNote2: "Návrh modelu – skontroluj čísla; pridané budú „na potvrdenie“.",
        asCmd: "Nový predpoklad / rozhodnutie", asQuickQ: "Predpoklad alebo rozhodnutie:", asPickProject: "Otvor najprv projekt", asSaved: "Predpoklad uložený" },
      en: { asTab: "Assumptions", asTitle: "Assumptions and decisions", asHelp: "What the study rests on: assumptions (what we took because nobody supplied it) and decisions (what was agreed). Click the state to change it: to be confirmed → confirmed → rejected. Handy for the report appendix.",
        asNewPh: "New assumption or decision… (Enter saves, Shift+Enter new line)", asAdd: "Add", as_assumption: "Assumption", as_decision: "Decision", as_open: "to be confirmed", as_confirmed: "confirmed", as_rejected: "rejected",
        asF_all: "All", asF_open: "To confirm", asF_confirmed: "Confirmed", asF_rejected: "Rejected", asF_decision: "Decisions", asNext: "Change state", asDetail: "Details", asBy: "Confirmed by", asOn: "On", asSource: "Source", asSourcePh: "mail, document, meeting…", asNote: "Note", asKind: "Type",
        asAsk: "Ask for confirmation", asNothingOpen: "Nothing waits for confirmation.", asExport: "Export", asCopy: "Copy as a table", asCopied: "Table copied", asCopyFail: "Copy failed", asFile: "assumptions",
        asEmpty: "Nothing yet. Write the first assumption – e.g. “Inverter rated power 4.2 MVA from the catalogue, data sheet awaited.”", asNoneHere: "Nothing in this filter.", asOpenTab: "Open", asOverview: "To confirm: {n}, confirmed: {m}.", asMorning: "assumptions to confirm: {n}",
        asAiBtn: "Find assumptions and decisions", asAiPart: "part {i} of {n}", asAiNone: "I found nothing in the text that looks like an assumption or a decision.", asAiKnown: "already in the list", asAiCreate: "Add to assumptions ({n})", asAiAdded: "Assumptions added: {n}", asAiMail: "E-mail", asAiNote: "Note", asAiNote2: "The model only proposes – check the numbers; they are added as “to be confirmed”.",
        asCmd: "New assumption / decision", asQuickQ: "Assumption or decision:", asPickProject: "Open a project first", asSaved: "Assumption saved" },
    },
    css: `.as-new { display: grid; grid-template-columns: 1fr auto auto; gap: 8px; align-items: start; margin-bottom: 10px; } .as-new textarea { width: 100%; resize: vertical; font-family: inherit; }
.as-bar { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-bottom: 8px; } .as-bar .chip { cursor: pointer; border: 0; } .as-bar .chip.on { background: var(--accent); color: #fff; }
.as-list { display: flex; flex-direction: column; gap: 6px; } .as-row { display: grid; grid-template-columns: auto 1fr auto; gap: 10px; align-items: start; padding: 8px 10px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); }
.as-main { min-width: 0; display: flex; flex-direction: column; gap: 2px; } .as-text { width: 100%; border: 0; background: transparent; resize: none; font: inherit; padding: 2px 0; overflow: hidden; color: inherit; }
.as-text:focus { outline: 1px solid var(--accent); border-radius: 4px; } .as-rejected .as-text { text-decoration: line-through; opacity: .65; }
.as-chip { border: 0; border-radius: 999px; padding: 3px 10px; font-size: 12px; cursor: pointer; white-space: nowrap; background: var(--card-2); color: var(--muted); } .as-chip-confirmed { color: var(--ok); } .as-chip-open { color: var(--accent); } .as-chip-rejected { color: var(--late); }
.as-btns { display: flex; gap: 2px; } .as-edit { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-top: 6px; } .as-edit label { display: flex; flex-direction: column; gap: 3px; font-size: 12px; color: var(--muted); min-width: 0; } .as-edit .as-wide { grid-column: 1 / -1; }
.as-tt { padding: 8px 12px; border-bottom: 1px solid var(--border); display: grid; gap: 6px; } .as-ai { display: grid; gap: 6px; } .as-ai-row { display: flex; gap: 10px; align-items: flex-start; padding: 6px 8px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); } .as-ai-row.off { opacity: .55; }
.as-ai-b { flex: 1; min-width: 0; display: grid; gap: 4px; } .as-ai-b > input { width: 100%; } .as-ai-q { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; min-width: 0; }
@media (max-width: 700px) { .as-new { grid-template-columns: 1fr; } .as-row { grid-template-columns: 1fr auto; } .as-chip { grid-column: 1 / -1; justify-self: start; } .as-edit { grid-template-columns: 1fr 1fr; } }`,
  };
};
