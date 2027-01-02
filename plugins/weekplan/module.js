// "Week on one page": tasks, deadlines, milestones, meetings, events and logged hours of one week in columns, with the load of
// every day. Tasks, milestones and own events move with the mouse (drag to another day); tasks without a date wait in a tray
// on the right. Reads the same data as the calendar / tasks / hours pages and saves through their actions. Pure parts: logic.js.
import { buildWeek, leaveSet, mondayOf, addDays, fmtH, dropTask } from "./logic.js";
import { weekSheet } from "./print.js";

export default sdk => {
  const { html, useState, useEffect, useMemo, t, ui, util, services, registry } = sdk;
  const { isoDay, todayIso } = util;
  const lang = () => (sdk.getLang() === "en" ? "en" : "sk");
  const H = h => fmtH(h, lang());
  const dayName = (iso, o) => new Date(iso + "T12:00").toLocaleDateString(sdk.loc(), o);
  const KEY = "text/wp-item";

  function Week({ data, actions }) {
    const today = todayIso();
    const [monday, setMonday] = useState(() => mondayOf(today));
    const [pf, setPf] = ui.usePref("wp-project", "");
    const [we, setWe] = ui.usePref("wp-weekend", false);
    const [tray, setTray] = ui.usePref("wp-tray", true);
    const [over, setOver] = useState("");
    const [quick, setQuick] = useState({});
    const go = n => setMonday(m => addDays(m, 7 * n));
    useEffect(() => {
      const k = e => {
        if (e.target.closest?.("input, textarea, select, [contenteditable]") || !e.altKey) return;
        if (e.key === "ArrowLeft") go(-1);
        if (e.key === "ArrowRight") go(1);
      };
      addEventListener("keydown", k);
      return () => removeEventListener("keydown", k);
    }, []);

    const sunday = addDays(monday, 6);
    const holidays = useMemo(() => {
      const y = Number(monday.slice(0, 4));
      return Object.fromEntries([...(services.holidays?.(y) || []), ...(services.holidays?.(y + 1) || [])].map(h => [h.date, h]));
    }, [monday.slice(0, 4)]);
    const leave = useMemo(() => (services.rangeDays ? leaveSet(data.leave, services.rangeDays) : new Set()), [data.leave]);
    const w = useMemo(() => buildWeek(data, { monday, today, dayHours: data.settings?.dayHours, projectId: pf, holidays, leave, weekend: we }), [data, monday, today, pf, holidays, leave, we]);
    const pcol = id => data.projects.find(p => p.id === id)?.color || "transparent";
    const pname = id => data.projects.find(p => p.id === id)?.name || "";

    // everything else with a date (milestones, deadlines, events, meetings, inputs …) from the timeline of all modules
    const others = useMemo(() => {
      const out = {};
      const add = (d, it) => (out[d] ||= []).push(it);
      for (const it of registry.timeline(data)) {
        if (it.k === "task" || it.k === "leave") continue;
        if (pf && it.projectId !== pf) continue;
        const d = it.date || (it.at ? isoDay(it.at) : "");
        if (d >= monday && d <= sunday) add(d, it);
      }
      if (!pf) for (const x of data.mirror?.meetings || []) if (!x.project) { const d = isoDay(x.start); if (d >= monday && d <= sunday) add(d, { k: "meet", at: x.start, title: `${new Date(x.start).toLocaleTimeString(sdk.loc(), { hour: "2-digit", minute: "2-digit" })} ${x.summary}` }); }
      for (const l of Object.values(out)) l.sort((a, b) => (a.at || 0) - (b.at || 0) || String(a.title).localeCompare(String(b.title)));
      return out;
    }, [data, monday, pf]);
    const kinds = registry.timelineKinds;
    const taskById = id => (data.tasks || []).find(x => x.id === id);

    const moved = (iso, undo) => actions.toast("📅 " + t("wpMoved", { d: dayName(iso, { weekday: "long", day: "numeric", month: "numeric" }) }), { label: t("wpUndo"), fn: undo });
    const drop = async (e, iso) => {
      e.preventDefault();
      setOver("");
      let p;
      try { p = JSON.parse(e.dataTransfer.getData(KEY)); } catch { return; }
      if (p.task) {
        const x = taskById(p.task);
        if (!x || (x.due || "") === iso) return;
        const before = x.due || "";
        await actions.saveTask(dropTask(x, iso));
        if (iso) moved(iso, () => actions.saveTask(dropTask(taskById(x.id) || x, before)));
        else actions.toast("📅 " + t("wpCleared"), { label: t("wpUndo"), fn: () => actions.saveTask(dropTask(taskById(x.id) || x, before)) });
      } else if (iso) {
        const it = (others[p.iso] || [])[p.i];
        if (it?.move && p.iso !== iso) { await it.move(iso, actions); moved(iso, () => it.move(p.iso, actions)); }
      }
    };
    const dnd = iso => ({
      onDragOver: e => { e.preventDefault(); setOver(iso || "tray"); },
      onDragLeave: () => setOver(""),
      onDrop: e => drop(e, iso),
    });
    const dragTask = x => ({ draggable: true, onDragStart: e => { e.stopPropagation(); e.dataTransfer.setData(KEY, JSON.stringify({ task: x.id })); } });

    const TaskRow = x => {
      const done = x.status === "done";
      return html`<div key=${x.id} className=${"wp-it wp-task" + (done ? " done" : "") + (x.status === "doing" ? " doing" : "") + (x.status === "waiting" ? " wait" : "")} style=${{ "--pc": pcol(x.projectId) }} ...${dragTask(x)}
        title=${[x.title, pname(x.projectId), t("wpDragHint")].filter(Boolean).join("\n")} onClick=${e => { e.stopPropagation(); actions.editTask(x); }}>
        <input type="checkbox" checked=${done} title=${t("wpDone")} onClick=${e => e.stopPropagation()} onChange=${e => actions.saveTask({ ...x, status: e.target.checked ? "done" : "todo" })} />
        <span className="wp-t">${x.title}</span>
        ${(x.priority ?? 1) >= 3 && !done && html`<b className="wp-hi" title=${t("wpHigh")}>!</b>`}
        ${ui_est(x)}
      </div>`;
    };
    const ui_est = x => (Number(String(x.est ?? "").replace(",", ".")) > 0 ? html`<small className="wp-est">${H(Number(String(x.est).replace(",", ".")))} h</small>` : null);
    const addQuick = async (iso, title) => {
      setQuick(q => ({ ...q, [iso]: "" }));
      if (!title.trim()) return;
      await actions.saveTask({ title: title.trim(), status: "todo", priority: 1, projectId: pf || "", due: iso, notes: "", order: Date.now() });
    };

    // print / PDF / Excel of the shown week (the export window: preview, 🖨 Print, save)
    const printWeek = async () => {
      const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
      const range = `${dayName(monday, { day: "numeric", month: "numeric" })} – ${dayName(sunday, { day: "numeric", month: "numeric", year: "numeric" })}`;
      const title = `${t("weekplan")} ${range}${pf ? " · " + pname(pf) : ""}`;
      const T = w.totals;
      const sheet = weekSheet(w, others, {
        title, sheetName: t("weekplan"), sub: `${H(T.logged)} h ${t("wpLogged")} · ${H(T.est)} h ${t("wpPlanned")} · ${H(T.free)} h ${t("wpFree")}`,
        dayTitle: iso => cap(dayName(iso, { weekday: "long", day: "numeric", month: "numeric" })), H, pname, dueLabel: iso => dayName(iso, { day: "numeric", month: "numeric" }),
        kindLabel: k => (kinds[k]?.label ? t(kinds[k].label) : ""), statusLabel: s => t("s_" + s),
        L: { status: t("wpColStatus"), item: t("wpColItem"), project: t("wpColProject"), hours: t("wpColHours"), hoursKind: t("wpColHours"), late: t("wpLate"), leave: t("calLeave"), logged: t("wpLogged"), plan: t("wpPPlan"), free: t("wpPFree"), h: "h" },
      });
      try {
        const p = await sdk.xlsx(`${t("weekplan")}_${monday}`, [sheet], { format: "pdf", title });
        if (p) actions.toast("✓ " + p, { label: t("open"), fn: () => window.pm.openPath(p) });
      } catch (e) { actions.toast("⚠ " + e); }
    };
    const tot = w.totals;
    const pctOf = (h, d) => (d > 0 ? Math.min(100, (100 * h) / d) : h > 0 ? 100 : 0) + "%";
    return html`<div className="page page-full wp-page">
      <div className="page-head">
        <h1>${dayName(monday, { day: "numeric", month: "short" })} – ${dayName(sunday, { day: "numeric", month: "short", year: "numeric" })}</h1>
        <button className="ghost" onClick=${() => go(-1)} title="Alt+←">‹</button>
        <button className="ghost" onClick=${() => setMonday(mondayOf(today))}>${t("wpThisWeek")}</button>
        <button className="ghost" onClick=${() => go(1)} title="Alt+→">›</button>
        <span className="sp"></span>
        <div className="ph-end">
          <select value=${pf} onChange=${e => setPf(e.target.value)}>
            <option value="">${t("all_projects")}</option>
            ${data.projects.filter(p => p.status !== "done").map(p => html`<option key=${p.id} value=${p.id}>${p.name}</option>`)}
          </select>
          <button className=${"ghost" + (we ? " on" : "")} onClick=${() => setWe(!we)} title=${t("wpWeekendHint")}>${t("wpWeekend")}</button>
          <button className="ghost" onClick=${printWeek} title=${t("wpPrintHint")}>🖨 <span className="hide-sm">${t("wpPrint")}</span></button>
          <button className=${"ghost" + (tray ? " on" : "")} onClick=${() => setTray(!tray)}>${t("wpTray")}${w.late.length + w.nodate.length ? " (" + (w.late.length + w.nodate.length) + ")" : ""}</button>
        </div>
      </div>
      <div className="wp-sum">
        <span><b>${H(tot.logged)} h</b> ${t("wpLogged")}</span>
        <span><b>${H(tot.est)} h</b> ${t("wpPlanned")}</span>
        <span><b>${H(tot.free)} h</b> ${t("wpFree")}</span>
        ${tot.over.length > 0 && html`<span className="wp-warn">⚠ ${t("wpOver", { n: tot.over.length })}</span>`}
        <small className="muted">${t("wpHint")}</small>
      </div>
      <div className=${"wp-body" + (tray ? " with-tray" : "")}>
        <div className="wp-days" style=${{ "--n": w.days.length }}>
          ${w.days.map(d => {
            const its = others[d.iso] || [];
            const cls = ["wp-day", d.iso === today && "today", d.off && "off", d.over && "over", over === d.iso && "drop", d.iso < today && "past"].filter(Boolean).join(" ");
            return html`<section key=${d.iso} className=${cls} ...${dnd(d.iso)}>
              <header>
                <div className="wp-dn"><b>${dayName(d.iso, { weekday: "short" })}</b><span>${dayName(d.iso, { day: "numeric", month: "numeric" })}</span></div>
                ${d.leave && html`<small className="wp-lv" title=${t("calLeave")}>🏖</small>`}
                <span className="sp"></span>
                <button className="ghost sm" title=${t("hrAdd")} onClick=${() => actions.logTime?.({ date: d.iso, projectId: pf })}>⏱</button>
              </header>
              ${d.holiday && html`<small className="wp-hol" title=${d.holiday}>${d.holiday}</small>`}
              <div className="wp-load" title=${t("wpLoadTitle", { l: H(d.logged), p: H(d.est), f: H(d.free) })}>
                <div className="wp-bar"><i className="lg" style=${{ width: pctOf(d.logged, d.free) }}></i><i className="pl" style=${{ width: pctOf(d.logged + d.est, d.free), zIndex: 0 }}></i></div>
                <small>${d.off && !d.est && !d.logged ? t("calOff") : html`${d.logged > 0 ? html`<b>${H(d.logged)}</b> / ` : ""}${H(d.est)} ${t("wpPlanShort")} · ${H(d.free)} h${d.meet ? " (" + t("wpMeet", { h: H(d.meet) }) + ")" : ""}`}</small>
              </div>
              <div className="wp-list">
                ${its.map((it, i) => html`<div key=${"o" + i} className=${"wp-it wp-" + it.k + (it.done ? " done" : "") + (it.move ? " movable" : "")} style=${{ "--pc": pcol(it.projectId) }}
                  draggable=${!!it.move} onDragStart=${e => { e.stopPropagation(); e.dataTransfer.setData(KEY, JSON.stringify({ iso: d.iso, i })); }}
                  title=${it.title + (it.move ? "\n" + t("wpDragHint") : "")} onClick=${e => { e.stopPropagation(); it.run ? it.run(actions) : it.route && actions.go(it.route); }}>
                  <span className="wp-sym">${kinds[it.k]?.sym || "•"}</span><span className="wp-t">${it.title}</span></div>`)}
                ${d.tasks.map(x => TaskRow(x))}
                ${d.time.length > 0 && html`<div className="wp-hours">${d.time.map(x => html`<div key=${x.id} className="wp-h" style=${{ "--pc": pcol(x.projectId) }} title=${[pname(x.projectId), x.note].filter(Boolean).join(" · ")} onClick=${e => { e.stopPropagation(); actions.open("timeEdit", { entry: x }); }}>
                  <span>⏱</span><span className="wp-t">${x.note || pname(x.projectId) || t("hrTitle")}</span><b>${H(Number(x.hours) || 0)} h</b></div>`)}</div>`}
              </div>
              <input className="wp-add" placeholder=${"＋ " + t("newTask")} value=${quick[d.iso] || ""} onChange=${e => setQuick(q => ({ ...q, [d.iso]: e.target.value }))}
                onKeyDown=${e => { if (e.key === "Enter") addQuick(d.iso, e.target.value); }} />
            </section>`;
          })}
        </div>
        ${tray && html`<aside className=${"wp-tray" + (over === "tray" ? " drop" : "")} ...${dnd("")}>
          ${w.late.length > 0 && html`<h3 className="late">⚠ ${t("wpLate")} (${w.late.length})</h3><div className="wp-list">${w.late.map(x => html`<div key=${x.id} className="wp-trow">${TaskRow(x)}<small className="muted">${t("wpWas", { d: dayName(x.due, { day: "numeric", month: "numeric" }) })}</small></div>`)}</div>`}
          <h3>${t("wpNoDate")} (${w.nodate.length})</h3>
          <p className="muted wp-tip">${t("wpTrayTip")}</p>
          <div className="wp-list">${w.nodate.slice(0, 60).map(x => TaskRow(x))}</div>
          ${w.nodate.length > 60 && html`<small className="muted">${t("calMore", { n: w.nodate.length - 60 })}</small>`}
        </aside>`}
      </div>
    </div>`;
  }

  return {
    id: "weekplan",
    order: 41,
    requires: ["tasks"],
    i18n: {
      sk: { weekplan: "Týždeň", wpThisWeek: "Tento týždeň", wpWeekend: "Víkend", wpWeekendHint: "Vždy ukázať sobotu a nedeľu (inak len ak v nich niečo je)", wpTray: "Bez termínu", wpLogged: "zapísané", wpPlanned: "plán (zostáva)", wpFree: "voľná kapacita",
        wpOver: "{n} dní je preplnených", wpHint: "Úlohy, míľniky a vlastné udalosti presuň ťahaním na iný deň.", wpMoved: "Presunuté na {d}", wpCleared: "Termín úlohy zrušený", wpUndo: "Späť", wpDragHint: "Ťahaj na iný deň", wpDone: "Hotovo", wpHigh: "Vysoká priorita",
        wpPlanShort: "h plán", wpMeet: "stretnutia {h} h", wpLoadTitle: "Zapísané {l} h · plán {p} h · voľná kapacita dňa {f} h", wpLate: "Po termíne", wpWas: "bolo {d}", wpNoDate: "Bez termínu", wpTrayTip: "Potiahni úlohu na deň, alebo sem späť, aby stratila termín.",
        wpPrint: "Tlač", wpPrintHint: "Týždeň na A4: PDF, tlač alebo Excel", wpColStatus: "Stav", wpColItem: "Položka", wpColProject: "Projekt", wpColHours: "Hodiny", wpPPlan: "plán", wpPFree: "voľných" },
      en: { weekplan: "Week", wpThisWeek: "This week", wpWeekend: "Weekend", wpWeekendHint: "Always show Saturday and Sunday (otherwise only when something is there)", wpTray: "No date", wpLogged: "logged", wpPlanned: "planned (remaining)", wpFree: "free capacity",
        wpOver: "{n} days are overbooked", wpHint: "Drag tasks, milestones and own events to another day.", wpMoved: "Moved to {d}", wpCleared: "Task date removed", wpUndo: "Undo", wpDragHint: "Drag to another day", wpDone: "Done", wpHigh: "High priority",
        wpPlanShort: "h planned", wpMeet: "meetings {h} h", wpLoadTitle: "Logged {l} h · planned {p} h · free capacity of the day {f} h", wpLate: "Overdue", wpWas: "was {d}", wpNoDate: "No date", wpTrayTip: "Drag a task onto a day, or back here to remove its date.",
        wpPrint: "Print", wpPrintHint: "The week on A4: PDF, print or Excel", wpColStatus: "Status", wpColItem: "Item", wpColProject: "Project", wpColHours: "Hours", wpPPlan: "planned", wpPFree: "free" },
    },
    nav: { hub: "plan", order: 41, icon: "M3 5h18v14H3zM9 5v14M15 5v14", label: "weekplan", view: Week, full: true },
    commands: a => [{ id: "week-page", icon: "🗓", label: t("weekplan"), keys: "week týždeň plan plán weekly prehľad", run: () => a.go({ view: "weekplan" }) }],
    css: `
.wp-page { display: flex; flex-direction: column; min-height: 0; }
.wp-sum { display: flex; gap: 6px 18px; align-items: baseline; flex-wrap: wrap; margin: -2px 0 12px; font-size: 13px; }
.wp-sum b { font-weight: 650; } .wp-warn { color: var(--late); font-weight: 600; } .wp-sum small { margin-left: auto; }
.wp-body { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto; gap: 12px; align-items: stretch; }
.wp-days { display: grid; grid-template-columns: repeat(var(--n), minmax(126px, 1fr)); gap: 8px; min-height: 420px; overflow-x: auto; padding-bottom: 2px; }
.wp-day { display: flex; flex-direction: column; gap: 6px; min-width: 0; padding: 8px; border-radius: 12px; background: var(--card); border: 1px solid var(--border); transition: border-color .15s, background .15s; }
.wp-day.today { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent) inset; }
.wp-day.off { background: color-mix(in srgb, var(--muted) 6%, var(--card)); }
.wp-day.past:not(.today) { opacity: .82; }
.wp-day.over { border-color: var(--late); }
.wp-day.drop, .wp-tray.drop { background: color-mix(in srgb, var(--accent) 10%, var(--card)); border-color: var(--accent); }
.wp-day header { display: flex; align-items: center; gap: 6px; min-width: 0; }
.wp-dn { display: flex; align-items: baseline; gap: 6px; } .wp-dn b { text-transform: capitalize; font-size: 13px; } .wp-dn span { color: var(--muted); font-size: 12px; }
.wp-day.today .wp-dn b { color: var(--accent-text, var(--accent)); }
.wp-hol { color: var(--late); font-size: 10.5px; line-height: 1.2; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.wp-load small { display: block; margin-top: 3px; font-size: 11px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .wp-load small b { color: var(--text); }
.wp-bar { position: relative; height: 6px; border-radius: 4px; background: var(--card-2); overflow: hidden; }
.wp-bar i { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 4px; }
.wp-bar .pl { background: color-mix(in srgb, var(--accent) 35%, transparent); } .wp-bar .lg { background: var(--accent); z-index: 1; }
.wp-day.over .wp-bar .pl { background: color-mix(in srgb, var(--late) 55%, transparent); }
.wp-list { display: flex; flex-direction: column; gap: 3px; flex: 1; min-height: 40px; overflow-y: auto; }
.wp-it { display: flex; align-items: center; gap: 5px; min-width: 0; padding: 4px 6px 4px 5px; border-radius: 7px; border-left: 3px solid var(--pc); background: var(--card-2); font-size: 12px; line-height: 1.3; cursor: pointer; }
.wp-it:hover { background: color-mix(in srgb, var(--accent) 12%, var(--card-2)); }
.wp-it[draggable="true"] { cursor: grab; }
.wp-it input[type=checkbox] { flex: none; margin: 0; width: 14px; height: 14px; }
.wp-t { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wp-it.done { opacity: .5; } .wp-it.done .wp-t { text-decoration: line-through; }
.wp-it.doing { box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 50%, transparent); } .wp-it.wait { opacity: .75; font-style: italic; }
.wp-it.wp-ms, .wp-it.wp-dl, .wp-it.wp-inp { background: color-mix(in srgb, var(--late) 10%, var(--card-2)); }
.wp-it.wp-meet { background: color-mix(in srgb, #0ea5e9 14%, var(--card-2)); } .wp-it.wp-event { background: color-mix(in srgb, #a855f7 14%, var(--card-2)); }
.wp-sym { flex: none; font-size: 10px; opacity: .8; } .wp-est, .wp-hi { flex: none; } .wp-est { color: var(--muted); font-size: 10.5px; } .wp-hi { color: var(--late); }
.wp-hours { display: flex; flex-direction: column; gap: 2px; margin-top: 4px; padding-top: 5px; border-top: 1px dashed var(--border); }
.wp-h { display: flex; gap: 5px; align-items: center; font-size: 11px; color: var(--muted); padding: 1px 4px; border-radius: 5px; cursor: pointer; border-left: 2px solid var(--pc); } .wp-h:hover { background: var(--card-2); } .wp-h b { flex: none; color: var(--text); font-weight: 600; }
.wp-add { width: 100%; font-size: 12px; padding: 5px 8px; background: transparent; border-style: dashed; opacity: .7; } .wp-add:focus { opacity: 1; }
.wp-tray { display: flex; flex-direction: column; gap: 6px; padding: 10px; border-radius: 12px; background: var(--card); border: 1px dashed var(--border); min-height: 0; overflow-y: auto; }
.wp-tray h3 { margin: 2px 0 0; font-size: 13px; } .wp-tray .wp-tip { margin: 0 0 4px; font-size: 11.5px; }
.wp-trow { display: flex; flex-direction: column; gap: 1px; } .wp-trow small { padding-left: 8px; font-size: 10.5px; }
.wp-tray { max-height: 230px; } .wp-tray .wp-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 3px 8px; flex: none; overflow: visible; min-height: 0; } .wp-tray .wp-tip { display: none; }
@media (min-width: 1750px) { .wp-body.with-tray { grid-template-columns: minmax(0, 1fr) 248px; grid-template-rows: auto; } .wp-tray { max-height: none; } .wp-tray .wp-list { display: flex; flex-direction: column; gap: 3px; } .wp-tray .wp-tip { display: block; } }
@media (max-width: 1100px) { .wp-sum small { margin-left: 0; width: 100%; } }
@media (max-width: 760px) { .wp-body { grid-template-rows: auto auto; } .wp-days { grid-template-columns: minmax(0, 1fr); min-height: 0; overflow: visible; } .wp-list { max-height: 260px; } }`,
  };
};
