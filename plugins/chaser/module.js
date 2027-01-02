// "Input reminders": inputs that DNO / TSO / a client owe us and that are overdue by a few days get a reminder e-mail DRAFT, ready on Today
// (one per project + provider). The draft is a template (the tone gets firmer with every reminder), the optional local AI may reword the
// opening – the list of inputs is always written by the app. The draft is opened in Thunderbird (or copied) and the user sends it: the app never
// sends anything. Taking a draft marks the inputs (date + count) so they are not chased again for a while; Undo restores them.
import { options, overdueInputs, groups, draft, introPrompt, parseIntro, chasePatch, chaseUndo, snoozePatch, DEFAULTS } from "./logic.js";

export default sdk => {
  const { html, useState, useEffect, useRef, api, t, util, services } = sdk;
  const { todayIso, fmtDate } = util;
  const lang = () => (sdk.getLang() === "en" ? "en" : "sk");
  const todo = d => groups(overdueInputs(d, options(d.settings), todayIso()));

  // ---------- Today: what is ready to be chased ----------
  function Chase({ data, actions }) {
    const list = todo(data);
    if (!list.length) return null;
    const n = list.reduce((s, g) => s + g.rows.length, 0);
    const snooze = async g => {
      await api.upsert("inputs", snoozePatch(g.rows, todayIso()));
      actions.refresh();
      actions.toast("💤 " + t("chSnoozed", { n: DEFAULTS.snooze }));
    };
    return html`<section className="panel ch-card">
      <h2>✉ ${t("chTitle")} <em>${n}</em></h2>
      <p className="muted ch-help">${t("chHelp")}</p>
      <div className="rows">${list.slice(0, 8).map(g => html`<div className="row" key=${g.key}>
        <span className="bar" style=${{ background: g.project.color }}></span>
        <div className="row-tx"><b>${g.provider || "—"}</b> · ${g.project.name}
          <small>${g.rows.slice(0, 3).map(r => r.name).join(", ")}${g.rows.length > 3 ? " +" + (g.rows.length - 3) : ""} · <span className="late">${t("chLate", { n: g.late })}</span>${g.level ? " · " + t("chLevel", { n: g.level }) : ""}</small></div>
        <button className="sm primary" onClick=${() => actions.open("chaseDraft", { groupKey: g.key })}>✉ ${t("chPrepare")}</button>
        <button className="sm ghost" title=${t("chSnoozeHint", { n: DEFAULTS.snooze })} onClick=${() => snooze(g)}>💤</button>
      </div>`)}</div>
    </section>`;
  }

  // ---------- the draft (opens from Today) ----------
  function Draft({ data, actions, close, groupKey }) {
    const o = options(data.settings);
    const g0 = useRef(null);
    if (!g0.current) g0.current = todo(data).find(g => g.key === groupKey) || null;
    const g = g0.current;
    const fmt = x => fmtDate(x);
    const name = data.settings?.userName || "";
    const [m, setM] = useState(() => (g ? draft(g, { lang: lang(), fmt, name }) : null));
    const [to, setTo] = useState(m?.to.join("; ") || "");
    const [ai, setAi] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState("");
    const edited = useRef(false);
    useEffect(() => { const k = e => e.key === "Escape" && close(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [close]);
    useEffect(() => {
      let live = true;
      Promise.resolve(services.aiReady ? services.aiReady() : false).then(v => live && setAi(!!v)).catch(() => live && setAi(false));
      return () => { live = false; };
    }, []);
    if (!g || !m) return html`<div className="overlay dlg-overlay" onMouseDown=${close}><div className="modal dlg" onMouseDown=${e => e.stopPropagation()}><p>${t("chGone")}</p><button onClick=${close}>${t("close") || "OK"}</button></div></div>`;
    const set = o2 => { edited.current = true; setM(v => ({ ...v, ...o2 })); };
    const reword = async () => {
      if (edited.current && !(await sdk.dialog.ask(t("chAiQ"))))
        return;
      setBusy(true); setErr("");
      try {
        const p = introPrompt(g, lang());
        const intro = parseIntro(await services.aiAsk({ ...p, maxTokens: 200 }), { lang: lang(), source: draft(g, { lang: lang(), fmt, name }).body });
        if (!intro) throw new Error(t("chAiNone"));
        edited.current = false;
        setM(draft(g, { lang: lang(), fmt, name, intro }));
      } catch (e) { setErr(t("aiErr", { msg: String(e?.message || e) })); }
      setBusy(false);
    };
    const take = async () => {
      const addr = to.split(/[;,\s]+/).filter(x => x.includes("@"));
      await sdk.composeMail(actions, { to: addr, subject: m.subject, body: m.body });
      const rows = g.rows;
      await api.upsert("inputs", chasePatch(rows, todayIso()));
      await actions.refresh();
      actions.toast("✓ " + t("chDone", { n: rows.length, d: o.every }), { label: "↶ " + t("chUndo"), fn: async () => { await api.upsert("inputs", chaseUndo(rows)); actions.refresh(); } });
      close();
    };
    return html`<div className="overlay dlg-overlay" onMouseDown=${close}>
      <div className="modal dlg ch-dlg" onMouseDown=${e => e.stopPropagation()}>
        <b>✉ ${t("chDraftT")} – ${g.project.name}</b>
        <small className="muted">${g.rows.length} ${t("chInputs")} · ${t("chLate", { n: g.late })}${g.level ? " · " + t("chLevel", { n: g.level }) : ""}</small>
        <label className="ch-f">${t("chTo")}<input value=${to} placeholder="name@example.com" onChange=${e => setTo(e.target.value)} /></label>
        <label className="ch-f">${t("chSubject")}<input value=${m.subject} onChange=${e => set({ subject: e.target.value })} /></label>
        <textarea rows="14" value=${m.body} onChange=${e => set({ body: e.target.value })}></textarea>
        ${err && html`<p className="late">${err}</p>`}
        <div className="inline">
          <button className="primary" onClick=${take}>✉ ${t("chOpen")}</button>
          ${ai && html`<button className="ghost" disabled=${busy} onClick=${reword}>${busy ? "⏳" : "✨"} ${t("chAi")}</button>`}
          <span className="sp"></span>
          <button className="ghost" onClick=${close}>${t("cancel") || "✕"}</button>
        </div>
        <small className="muted">${t("chNever")}</small>
      </div>
    </div>`;
  }

  // ---------- Settings ----------
  function Settings({ data }) {
    const s = data.settings || {};
    const o = options(s);
    const [p, setP] = useState(s.chaseProviders || "");
    const save = v => window.pm.saveSettings(v);
    const num = (key, val, min, max) => html`<input type="number" min=${min} max=${max} style=${{ width: 70 }} value=${val} onChange=${e => save({ [key]: Math.max(min, Math.min(max, Number(e.target.value) || min)) })} />`;
    return html`<section className="panel"><h2>✉ ${t("chSetT")}</h2>
      <p className="muted" style=${{ margin: 0 }}>${t("chSetHelp")}</p>
      <div className="inline"><label className="inl">${t("chSetDays")} ${num("chaseDays", o.days, 1, 90)}</label>
        <label className="inl">${t("chSetEvery")} ${num("chaseEvery", o.every, 1, 90)}</label></div>
      <label className="inl">${t("chSetProv")}
        <input className="grow" value=${p} placeholder="DNO, TSO" onChange=${e => setP(e.target.value)} onBlur=${() => p !== (s.chaseProviders || "") && save({ chaseProviders: p })} /></label>
      <small className="muted">${t("chSetProvHelp")}</small>
    </section>`;
  }

  return {
    id: "chaser",
    order: 41,
    requires: ["inputs"],
    i18n: {
      sk: { chTitle: "Treba pripomenúť vstupy", chHelp: "Vstupy po termíne – návrh pripomienky je pripravený, ty ho len skontroluješ a odošleš.", chLate: "o {n} d po termíne", chLevel: "{n}× pripomenuté", chPrepare: "Pripraviť mail", chSnoozeHint: "Neriešiť {n} dni", chSnoozed: "Odložené o {n} dni",
        chDraftT: "Pripomienka vstupov", chInputs: "vstupov", chTo: "Komu", chSubject: "Predmet", chOpen: "Otvoriť v Thunderbirde / skopírovať", chAi: "Prepísať úvod (AI)", chAiQ: "Úvod prepíše AI a stratíš svoje úpravy textu. Pokračovať?", chAiNone: "AI nevrátila použiteľný text", chNever: "Mail sa nikdy neodošle sám – otvorí sa ako koncept (alebo sa skopíruje) a odošleš ho ty. Vstupy sa označia ako pripomenuté.", chGone: "Tieto vstupy už nie sú po termíne.", chDone: "Pripomenuté vstupy: {n} (ďalšie pripomenutie najskôr o {d} d)", chUndo: "Späť",
        chSetT: "Urgovanie vstupov", chSetHelp: "Kedy sa vstup, ktorý niekto dlhuje, ukáže na Dnes s pripraveným návrhom pripomienky. Ranný súhrn to spomenie tiež.", chSetDays: "Po termíne aspoň (dní)", chSetEvery: "Znovu pripomenúť po (dní)", chSetProv: "Len od poskytovateľov", chSetProvHelp: "Čiarkou oddelené slová z poľa Poskytovateľ vstupu (napr. DNO, TSO). Prázdne = všetci. Vstup bez termínu sa neurguje.", chMorning: "vstupy na pripomenutie: {n}" },
      en: { chTitle: "Inputs to chase", chHelp: "Overdue inputs – the reminder draft is ready, you only check and send it.", chLate: "{n} d overdue", chLevel: "reminded {n}×", chPrepare: "Prepare e-mail", chSnoozeHint: "Leave it for {n} days", chSnoozed: "Snoozed for {n} days",
        chDraftT: "Input reminder", chInputs: "inputs", chTo: "To", chSubject: "Subject", chOpen: "Open in Thunderbird / copy", chAi: "Reword the opening (AI)", chAiQ: "The AI rewrites the opening and your edits of the text are lost. Continue?", chAiNone: "The AI returned no usable text", chNever: "The e-mail is never sent by itself – it opens as a draft (or is copied) and you send it. The inputs are marked as reminded.", chGone: "These inputs are no longer overdue.", chDone: "Inputs reminded: {n} (next reminder in {d} d at the earliest)", chUndo: "Undo",
        chSetT: "Input reminders", chSetHelp: "When an input somebody owes you shows up on Today with a prepared reminder draft. The morning summary mentions it too.", chSetDays: "Overdue by at least (days)", chSetEvery: "Remind again after (days)", chSetProv: "Only from providers", chSetProvHelp: "Comma-separated words from the input's Provider field (e.g. DNO, TSO). Empty = everyone. An input without a due date is not chased.", chMorning: "inputs to chase: {n}" },
    },
    today: [{ order: 41, view: Chase }],
    settings: [{ order: 36, view: Settings }],
    overlays: { chaseDraft: Draft },
    morning: d => { const n = todo(d).reduce((s, g) => s + g.rows.length, 0); return n ? [t("chMorning", { n })] : []; },
    css: `.ch-help { margin: 0 0 6px; } .ch-dlg { width: min(640px, 94vw); display: flex; flex-direction: column; gap: 8px; } .ch-dlg textarea { width: 100%; resize: vertical; font-family: inherit; } .ch-f { display: flex; flex-direction: column; gap: 3px; font-size: 12px; color: var(--muted); } .ch-f input { font-size: 14px; color: var(--fg, inherit); }`,
  };
};
