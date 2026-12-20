// "Auto hours": the app notes (locally, nothing leaves the PC) which project you work on – its page open with the window in front and the
// keyboard / mouse in use, plus the files of a project's folder opened from the app (they run in PowerFactory, Excel … outside it) – and the
// Today card proposes hour entries. NOTHING is logged by itself: you confirm (or edit, or dismiss) every proposal. Pure parts: logic.js.
import { TICK_S, decide, credit, mergeLedger, trimLedger, emptyLedger, projectOfPath, proposals, isoOf, fh, baseName } from "./logic.js";

export default sdk => {
  const { html, useState, useEffect, api, t, util, dialog } = sdk;
  const DOC = "autohours";
  const parseHours = v => { const s = String(v ?? "").trim().replace(",", "."); const m = s.match(/^(\d+):(\d{1,2})$/); const n = m ? Number(m[1]) + Number(m[2]) / 60 : Number(s); return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0; };

  // the record lives in memory (written every 5 minutes and when the window is hidden – not on every tick, the data folder may be on OneDrive)
  const st = { L: emptyLedger(), dirty: false, data: () => null };
  const flush = async () => {
    if (!st.dirty) return;
    st.dirty = false;
    st.L = trimLedger(mergeLedger(st.data()?.docs?.[DOC], st.L), util.todayIso());
    try { await api.writeDoc(DOC, st.L); } catch { st.dirty = true; }
  };
  const on = () => st.data()?.settings?.autoHours !== false;

  function init(ctx) {
    st.data = ctx.data;
    st.L = mergeLedger(null, ctx.data()?.docs?.[DOC]);
    let last = Date.now(), lastTick = Date.now(), ext = null;
    const seen = () => { last = Date.now(); };
    const evs = ["pointerdown", "keydown", "wheel", "mousemove"];
    evs.forEach(e => addEventListener(e, seen, { passive: true }));
    const tick = () => {
      const now = Date.now(), gap = now - lastTick;
      lastTick = now;
      const d = ctx.data();
      if (!d || !on()) return;
      if (gap > TICK_S * 3000) { ext = null; return; }                              // the PC slept / was locked: nothing is guessed about that time
      const r = decide({ focused: document.hasFocus() && !document.hidden, idleMs: now - last, route: ctx.route(), ext, now, timerOn: !!d.docs?.["time-timer"], projects: d.projects || [] });
      if (r) { credit(st.L, isoOf(now), r.pid, r.kind, TICK_S); st.dirty = true; }
    };
    const timer = setInterval(tick, TICK_S * 1000), saver = setInterval(flush, 5 * 60e3);
    const hide = () => document.hidden && flush();
    document.addEventListener("visibilitychange", hide); addEventListener("beforeunload", flush);
    // a file of a project's folder opened from the app → that project is being worked on outside the app
    const pm = window.pm, orig = pm?.openPath;
    const wrapped = async p => {
      try {
        const d = ctx.data(), proj = on() && /\.[a-z0-9]{1,8}$/i.test(baseName(p)) ? projectOfPath(p, d?.projects) : null;
        if (proj) { ext = { pid: proj.id, at: Date.now() }; credit(st.L, isoOf(Date.now()), proj.id, "", 0, p); st.dirty = true; }
      } catch { /* never in the way of opening */ }
      return orig.call(pm, p);
    };
    if (orig) pm.openPath = wrapped;
    return () => { clearInterval(timer); clearInterval(saver); evs.forEach(e => removeEventListener(e, seen)); document.removeEventListener("visibilitychange", hide); removeEventListener("beforeunload", flush); if (pm && pm.openPath === wrapped) pm.openPath = orig; flush(); };
  }

  const dayLabel = iso => { const d = util.todayIso(); return iso === d ? t("ahToday") : iso === isoOf(Date.parse(d + "T12:00:00") - 864e5) ? t("ahYesterday") : util.fmtDate(iso); };
  const hm = secs => { const m = Math.round(secs / 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`; };

  function Proposals({ data, actions }) {
    const [, tick] = useState(0);
    const [edit, setEdit] = useState({});
    useEffect(() => { const i = setInterval(() => tick(x => x + 1), 60e3); return () => clearInterval(i); }, []);
    if (data.settings?.autoHours === false) return null;
    const list = proposals(data, mergeLedger(data.docs?.[DOC], st.L), { today: util.todayIso() });
    if (!list.length) return null;
    const val = (p, k) => edit[p.key]?.[k] ?? (k === "hours" ? fh(p.hours) : p.note);
    const set = (p, o) => setEdit(e => ({ ...e, [p.key]: { ...e[p.key], ...o } }));
    const entry = p => ({ date: p.date, projectId: p.projectId, hours: parseHours(val(p, "hours")), note: val(p, "note"), kind: "scope", crState: "none", billable: true });
    const save = async p => {
      const e = entry(p);
      if (!e.hours) return actions.toast("⚠ " + t("hrNoHours"));
      await api.save("time", e);
      await actions.refresh();
      actions.toast("✓ " + t("ahLogged", { h: fh(e.hours) }));
    };
    const dismiss = async p => { st.L = mergeLedger(data.docs?.[DOC], st.L); st.L.dismissed[p.key] = 1; st.dirty = true; await flush(); await actions.refresh(); };
    const all = async () => { for (const p of list) if (parseHours(val(p, "hours"))) await api.save("time", entry(p)); await actions.refresh(); actions.toast("✓ " + t("ahLoggedN", { n: list.length })); };
    return html`<section className="panel ah-card">
      <h2>⏱ ${t("ahTitle")}<span className="sp"></span>${list.length > 1 && html`<button className="ghost sm" onClick=${all}>${t("ahAll", { n: list.length })}</button>`}</h2>
      <p className="muted ah-help">${t("ahHelp")}</p>
      ${list.map(p => {
        const pr = data.projects.find(x => x.id === p.projectId);
        return html`<div key=${p.key} className="ah-row">
          <div className="ah-top"><span className="ah-d">${dayLabel(p.date)}</span><i className="ah-p" style=${{ background: pr?.color }}></i><b>${pr?.name}</b>
            <small className="muted" title=${p.files.join("\n")}>${[p.app ? t("ahInApp", { t: hm(p.app) }) : "", p.ext ? t("ahFiles", { t: hm(p.ext) }) : "", p.logged ? t("ahAlready", { h: fh(p.logged) }) : ""].filter(Boolean).join(" · ")}</small></div>
          <div className="ah-edit">
            <input className="ah-h" inputMode="decimal" value=${val(p, "hours")} onChange=${e => set(p, { hours: e.target.value })} aria-label=${t("hrHours")} /><span className="muted">h</span>
            <input className="grow" value=${val(p, "note")} placeholder=${t("hrNotePh")} onChange=${e => set(p, { note: e.target.value })} />
            <button className="primary sm" onClick=${() => save(p)}>✓ ${t("ahLog")}</button>
            <button className="ghost sm" title=${t("ahEdit")} onClick=${() => actions.logTime(entry(p))}>✎</button>
            <button className="ghost sm" title=${t("ahDismiss")} onClick=${() => dismiss(p)}>✕</button>
          </div></div>`;
      })}
    </section>`;
  }

  function Settings({ data, actions }) {
    const s = data.settings || {};
    const save = async o => { await window.pm.saveSettings(o); await actions.refresh(); };
    const days = Object.keys(mergeLedger(data.docs?.[DOC], st.L).days).length;
    return html`<section className="panel"><h2>⏱ ${t("ahSetTitle")}</h2>
      <label className="check"><input type="checkbox" checked=${s.autoHours !== false} onChange=${e => save({ autoHours: e.target.checked })} /> ${t("ahSetOn")}</label>
      <small className="muted">${t("ahSetHelp")}</small>
      <div className="inline"><button disabled=${!days} onClick=${async () => { if (!(await dialog.ask(t("ahClearQ")))) return; st.L = emptyLedger(); st.dirty = false; await api.writeDoc(DOC, st.L); await actions.refresh(); actions.toast("✓ " + t("ahCleared")); }}>🗑 ${t("ahClear")}</button>
        <small className="muted">${t("ahDays", { n: days })}</small></div></section>`;
  }

  return {
    id: "autohours",
    order: 57,
    requires: ["time"],
    docs: [DOC],
    init,
    today: [{ order: 29, view: Proposals }],
    settings: [{ order: 98, view: Settings }],
    i18n: {
      sk: { ahTitle: "Navrhnuté hodiny", ahHelp: "Podľa toho, na ktorom projekte si v appke pracoval. Nič sa nezapíše bez tvojho kliku; sumu aj poznámku môžeš upraviť.", ahToday: "Dnes", ahYesterday: "Včera", ahInApp: "v appke {t} h", ahFiles: "súbory projektu {t} h", ahAlready: "už zapísané {h} h",
        ahLog: "Zapísať", ahEdit: "Otvoriť v editore", ahDismiss: "Zahodiť návrh", ahAll: "Zapísať všetko ({n})", ahLogged: "Zapísané {h} h", ahLoggedN: "Zapísané záznamy: {n}",
        ahSetTitle: "Auto-hodiny", ahSetOn: "Všímať si, na ktorom projekte pracujem, a navrhovať hodiny", ahSetHelp: "Zaznamenáva sa len: deň, projekt a počet sekúnd, keď bola otvorená stránka projektu a okno appky vpredu s používanou myšou / klávesnicou, a názvy súborov z priečinka projektu, ktoré otvoríš z appky (po otvorení sa 90 minút počíta čas, keď appka nie je vpredu – napr. PowerFactory). Žiadny obsah, žiadne snímky. Všetko ostáva v tvojom dátovom priečinku a trvá 45 dní. Bežiace stopky sa nerátajú dvakrát.",
        ahClear: "Vymazať zaznamenané", ahClearQ: "Vymazať všetko, čo si appka zaznamenala o tvojej práci (nie zapísané hodiny)?", ahCleared: "Zaznamenané vymazané", ahDays: "Zaznamenaných dní: {n}" },
      en: { ahTitle: "Proposed hours", ahHelp: "Based on the project you worked on in the app. Nothing is logged without your click; you can edit the amount and the note.", ahToday: "Today", ahYesterday: "Yesterday", ahInApp: "in the app {t} h", ahFiles: "project files {t} h", ahAlready: "already logged {h} h",
        ahLog: "Log", ahEdit: "Open in the editor", ahDismiss: "Dismiss the proposal", ahAll: "Log all ({n})", ahLogged: "Logged {h} h", ahLoggedN: "Entries logged: {n}",
        ahSetTitle: "Auto hours", ahSetOn: "Note which project I work on and propose hours", ahSetHelp: "Only this is recorded: the day, the project and the seconds while the project page was open with the app window in front and the mouse / keyboard in use, and the names of files from a project's folder that you open from the app (after opening, the time while the app is not in front counts for 90 minutes – e.g. PowerFactory). No content, no screenshots. Everything stays in your data folder and is kept for 45 days. A running stopwatch is not counted twice.",
        ahClear: "Delete what was recorded", ahClearQ: "Delete everything the app recorded about your work (not the logged hours)?", ahCleared: "Recorded data deleted", ahDays: "Recorded days: {n}" },
    },
    css: `
.ah-card .ah-help { margin: 0 0 8px; font-size: 12.5px; } .ah-row { padding: 8px 0; border-top: 1px solid var(--border); } .ah-row:first-of-type { border-top: 0; }
.ah-top { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 6px; } .ah-d { font-size: 12px; color: var(--muted); min-width: 56px; } .ah-p { width: 8px; height: 8px; border-radius: 50%; flex: none; }
.ah-edit { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; } .ah-edit .grow { flex: 1; min-width: 160px; } .ah-h { width: 64px; text-align: right; }`,
  };
};
