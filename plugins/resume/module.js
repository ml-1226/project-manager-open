// End of day + "where I stopped": in the evening one sentence per project (where I am, what is the first step), unfinished "My day" tasks
// can move to the next working day. The notes come back on Today in the morning, on the project overview and in the morning summary.
// Nothing happens by itself – the window only proposes, you decide. Pure parts: logic.js (tests/resume.test.js).
import { latestByProject, touchedToday, carryOver, hoursOn, nextWorkday, stopFor, ageLabel, morningLines } from "./logic.js";

export default sdk => {
  const { html, useState, useEffect, api, t, util } = sdk;
  const lang = () => (sdk.getLang() === "en" ? "en" : "sk");
  const COL = "stops";
  const fh = h => (Math.round(h * 100) / 100).toLocaleString(sdk.loc());

  const saveStop = async (projectId, date, text, stops) => {
    const cur = stopFor(stops, projectId, date), s = String(text || "").trim();
    if (cur && !s) return api.remove(COL, cur.id);
    if (!s || (cur && cur.text === s)) return null;
    return api.save(COL, cur ? { id: cur.id, text: s } : { projectId, date, text: s, created: Date.now() });
  };

  function EndDay({ data, actions, close }) {
    const today = util.todayIso();
    const route = actions.route();
    const ids = touchedToday(data, today, { openProjectId: route.view === "project" ? route.projectId : "" });
    const [extra, setExtra] = useState([]);
    const all = [...ids, ...extra];
    const [txt, setTxt] = useState(() => Object.fromEntries(all.map(id => [id, stopFor(data[COL], id, today)?.text || ""])));
    const carry = carryOver(data.tasks, today), next = nextWorkday(today);
    const [move, setMove] = useState(() => Object.fromEntries(carry.map(x => [x.id, true])));
    const hrs = hoursOn(data.time, today);
    useEffect(() => { const k = e => e.key === "Escape" && close(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [close]);
    const others = (data.projects || []).filter(p => p.status !== "done" && !all.includes(p.id));
    const name = id => (data.projects || []).find(p => p.id === id)?.name || "?";
    const prev = id => latestByProject(data[COL], data.projects, today).find(x => x.project.id === id && x.days > 0);
    const done = async () => {
      let n = 0;
      for (const id of all) { if (await saveStop(id, today, txt[id], data[COL])) n++; }
      const mv = carry.filter(x => move[x.id]);
      for (const x of mv) await actions.saveTask({ ...x, myDay: next });
      await actions.refresh();
      actions.toast("🌙 " + t("rsDone", { n, m: mv.length }));
      close();
    };
    return html`<div className="overlay" onMouseDown=${close}>
      <div className="modal rs-modal" onMouseDown=${e => e.stopPropagation()}>
        <div className="inline"><h2 style=${{ margin: 0 }}>🌙 ${t("rsEnd")}</h2><span className="sp"></span><button className="ghost" onClick=${close}>✕</button></div>
        <p className="muted" style=${{ margin: "4px 0 10px" }}>${t("rsHelp")}</p>
        ${all.map(id => html`<label key=${id} className="rs-f"><b>${name(id)}</b>
          <textarea rows="2" value=${txt[id] ?? ""} placeholder=${prev(id) ? t("rsBefore", { s: prev(id).stop.text.slice(0, 80) }) : t("rsPh")} onChange=${e => setTxt({ ...txt, [id]: e.target.value })}></textarea></label>`)}
        ${!all.length && html`<p className="muted">${t("rsNoProject")}</p>`}
        ${others.length > 0 && html`<select value="" onChange=${e => { const id = e.target.value; if (id) { setExtra([...extra, id]); setTxt({ ...txt, [id]: stopFor(data[COL], id, today)?.text || "" }); } }}>
          <option value="">＋ ${t("rsOther")}</option>${others.map(p => html`<option key=${p.id} value=${p.id}>${p.name}</option>`)}</select>`}
        ${carry.length > 0 && html`<div className="rs-carry"><b>${t("rsCarry", { n: carry.length, d: util.fmtDate(next) })}</b>
          ${carry.map(x => html`<label key=${x.id} className="check"><input type="checkbox" checked=${!!move[x.id]} onChange=${e => setMove({ ...move, [x.id]: e.target.checked })} /> ${x.title}</label>`)}</div>`}
        <div className="inline" style=${{ marginTop: 10 }}>
          <small className="muted">${hrs > 0 ? t("rsHours", { h: fh(hrs) }) : t("rsNoHours")}</small>
          ${actions.logTime && html`<button className="ghost sm" onClick=${() => actions.logTime({ date: today })}>⏱ ${t("rsLog")}</button>`}
          <span className="sp"></span><button className="ghost" onClick=${close}>${t("cancel")}</button><button className="primary" onClick=${done}>${t("rsSave")}</button>
        </div>
      </div>
    </div>`;
  }

  function Card({ data, actions }) {
    const today = util.todayIso();
    const rows = latestByProject(data[COL], data.projects, today);
    const late = new Date().getHours() >= 15 && !(data[COL] || []).some(s => s.date === today);
    if (!rows.length && !late) return null;
    const L = lang();
    return html`<section className="panel rs-card">
      <h2>↩ ${t("rsTitle")}${rows.length ? html` <em>${rows.length}</em>` : ""}<span className="sp"></span>
        <button className=${late ? "primary sm" : "ghost sm"} onClick=${() => actions.open("endday", {})}>🌙 ${t("rsEnd")}</button></h2>
      ${rows.slice(0, 6).map(({ stop, project, days }) => html`<div key=${stop.id} className="rs-row">
        <i className="rs-dot" style=${{ background: project.color || "var(--accent)" }}></i>
        <div className="rs-tx"><button className="linklike" onClick=${() => actions.go({ view: "project", projectId: project.id })}><b>${project.name}</b></button> <small className="muted">${ageLabel(days, L)}</small>
          <div>${stop.text}</div></div>
        <button className="ghost sm" title=${t("rsDismiss")} onClick=${async () => { await api.remove(COL, stop.id); await actions.refresh(); }}>✕</button>
      </div>`)}
      ${!rows.length && html`<p className="muted" style=${{ margin: 0 }}>${t("rsLate")}</p>`}
    </section>`;
  }

  function Panel({ data, actions, project }) {
    const r = latestByProject(data[COL], [project], util.todayIso(), { maxAge: 60 })[0];
    if (!r) return null;
    return html`<section className="panel"><h2>↩ ${t("rsTitle")} <small className="muted">${ageLabel(r.days, lang())}</small><span className="sp"></span>
      <button className="ghost sm" onClick=${() => actions.open("endday", {})}>🌙</button></h2><p style=${{ margin: 0 }}>${r.stop.text}</p></section>`;
  }

  return {
    id: "resume",
    order: 5,
    collections: [COL],
    today: [{ order: 5, view: Card }],
    overview: [{ order: 3, view: Panel }],
    overlays: { endday: EndDay },
    onProjectDelete: pid => api.where(COL, "projectId", pid),
    commands: a => [
      { id: "rs-end", icon: "🌙", label: t("rsEnd"), keys: "koniec dňa end of day kde som skončil večer wrap up resume", run: () => a.open("endday", {}) },
    ],
    morning: d => morningLines(d[COL], d.projects, util.todayIso()),
    i18n: {
      sk: { rsTitle: "Kde som skončil", rsEnd: "Koniec dňa", rsHelp: "Jedna veta na projekt: kde si skončil a čo je prvý krok. Ráno ju nájdeš na Dnes – nemusíš si nič pamätať.", rsPh: "Skončil som pri… Ráno začni…", rsBefore: "Naposledy: {s}", rsNoProject: "Dnes nie je zapísaná práca na žiadnom projekte – pridaj projekt nižšie.", rsOther: "Iný projekt", rsCarry: "Nedokončené z Môjho dňa ({n}) – presunúť na {d}:", rsHours: "Dnes zapísané: {h} h", rsNoHours: "Dnes nie sú zapísané hodiny.", rsLog: "Zapísať hodiny", rsSave: "Uložiť a skončiť", rsDone: "Uložené poznámky: {n}, presunuté úlohy: {m}", rsDismiss: "Hotovo, skryť", rsLate: "Večer? Zapíš, kde si skončil – ráno to tu nájdeš." },
      en: { rsTitle: "Where I stopped", rsEnd: "End of day", rsHelp: "One sentence per project: where you stopped and what the first step is. You find it on Today in the morning – nothing to remember.", rsPh: "I stopped at… Start tomorrow with…", rsBefore: "Last time: {s}", rsNoProject: "No work is logged on any project today – add a project below.", rsOther: "Another project", rsCarry: "Unfinished from My day ({n}) – move to {d}:", rsHours: "Logged today: {h} h", rsNoHours: "No hours logged today.", rsLog: "Log hours", rsSave: "Save and finish", rsDone: "Notes saved: {n}, tasks moved: {m}", rsDismiss: "Done, hide", rsLate: "Evening? Write down where you stopped – you will find it here in the morning." },
    },
    css: `.rs-modal { width: min(640px, 96vw); display: flex; flex-direction: column; gap: 8px; max-height: 90vh; overflow: auto; } .rs-f { display: flex; flex-direction: column; gap: 3px; } .rs-f textarea { width: 100%; resize: vertical; font-family: inherit; } .rs-modal select { min-height: 38px; }
.rs-carry { display: flex; flex-direction: column; gap: 4px; margin-top: 4px; } .rs-row { display: grid; grid-template-columns: 10px 1fr auto; gap: 10px; align-items: start; padding: 6px 0; } .rs-row + .rs-row { border-top: 1px solid var(--border); }
.rs-dot { width: 8px; height: 8px; border-radius: 50%; margin-top: 7px; } .rs-tx { min-width: 0; overflow-wrap: anywhere; } .rs-card .linklike { background: none; border: 0; padding: 0; color: inherit; cursor: pointer; font: inherit; }`,
  };
};
