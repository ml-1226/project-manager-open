// "Day plan": a Today card with the proposed order of today's tasks. The base order comes from rules (deadlines, priority, in progress),
// the local AI (module "ai") may re-order it and says one sentence – checked in logic.js. Nothing changes before the click on "Accept"
// (then the tasks go to "My day"). Without the AI the rule-based plan is still shown. Pure parts: logic.js (tests/dayplan.test.js).
import { candidates, capacity, planPrompt, parsePlan, fit, idsOf, whyText, reasons, fh } from "./logic.js";

export default sdk => {
  const { html, useState, useEffect, useRef, useMemo, api, t, services, util } = sdk;
  const lang = () => (sdk.getLang() === "en" ? "en" : "sk");
  const json = text => { try { return JSON.parse(text); } catch { const i = String(text).search(/[{[]/); if (i < 0) return null; for (let e = String(text).length; e > i; e--) { try { return JSON.parse(String(text).slice(i, e)); } catch { /* shorter */ } } return null; } };
  const DOC = "dayplan";

  function useReady() {
    const [r, setR] = useState(null);
    useEffect(() => {
      let live = true;
      Promise.resolve(services.aiReady ? services.aiReady() : false).then(v => live && setR(!!v)).catch(() => live && setR(false));
      return () => { live = false; };
    }, []);
    return r;
  }

  function DayPlan({ data, actions }) {
    const today = util.todayIso();
    const ready = useReady();
    const s = data.settings || {};
    const saved = data.docs?.[DOC];
    const plan = saved?.date === today ? saved : null;
    const [busy, setBusy] = useState(false), [err, setErr] = useState("");
    const started = useRef(false);
    // rule-based plan: once per change of the data it depends on (not on every render of Today)
    const { cap, cands } = useMemo(() => ({ cap: capacity(data, { today, dayHours: s.dayHours }), cands: candidates(data, { today }) }),
      [data.tasks, data.projects, data.time, data.mirror, s.dayHours, today]); // eslint-disable-line react-hooks/exhaustive-deps
    const write = o => api.writeDoc(DOC, { ...(plan || { date: today, ids: [] }), ...o, date: today });

    const askAi = async () => {
      if (!cands.length || busy) return;
      setBusy(true); setErr("");
      try {
        const p = planPrompt(cands, { lang: lang(), today, cap });
        const r = parsePlan(await services.aiAsk({ ...p, maxTokens: 220 }), cands, json, lang());
        if (r) await write({ ids: idsOf(cands, r.order), note: r.note, ai: true, accepted: false });
        else setErr(t("dpNoAnswer"));
      } catch (e) { setErr(t("aiErr", { msg: String(e?.message || e) })); }
      setBusy(false);
    };

    // first open of the day: the rule-based plan is saved at once, the AI re-orders it once (when it is ready and not switched off)
    useEffect(() => {
      if (plan || !cands.length) return;
      write({ ids: idsOf(cands), note: "", ai: false, accepted: false, auto: false });
    }, [!!plan, cands.length > 0]); // eslint-disable-line
    useEffect(() => {
      if (!plan || started.current || plan.auto || plan.ai || !ready || s.aiPlanAuto === false || !cands.length) return;
      started.current = true;
      write({ auto: true }).then(askAi);
    }, [ready, plan?.date, plan?.auto]); // eslint-disable-line

    if (!plan || !plan.ids?.length) return null;
    const f = fit(plan.ids, data, cap);
    const rows = f.rows;
    const open = rows.filter(r => !r.done);
    if (!rows.length || (!open.length && !rows.some(r => r.done))) return null;
    const move = (i, d) => { const ids = [...plan.ids]; const a = ids.indexOf(rows[i].id), b = ids.indexOf(rows[i + d]?.id); if (a < 0 || b < 0) return; [ids[a], ids[b]] = [ids[b], ids[a]]; write({ ids, accepted: false }); };
    const todo = open.filter(r => !r.over && r.task.myDay !== today);
    const accept = async () => {
      for (const r of todo) await actions.saveTask({ ...r.task, myDay: today });
      await write({ accepted: true });
      actions.toast("✓ " + t("dpAccepted", { n: todo.length }));
    };
    const lw = lang();
    const where = x => data.projects.find(p => p.id === x.projectId);
    return html`<section className="panel dp-card">
      <h2>🗓 ${t("dpTitle")}<span className="sp"></span>
        ${ready && html`<button className="ghost sm" disabled=${busy} title=${t("dpAgain")} onClick=${askAi}>✨ ↻</button>`}</h2>
      ${busy && html`<p className="muted dp-busy"><span className="dp-dot"></span>${t("dpBusy")}</p>`}
      ${plan.note && !busy && html`<p className="dp-note">${plan.note} <small className="muted">· ${t("dpAiBy")}</small></p>`}
      <div className="dp-list">${rows.map((r, i) => {
        const p = where(r.task);
        const first = rows.findIndex(x => x.over);
        return html`<div key=${r.id}>
          ${r.over && i === first && html`<div className="dp-cut"><span>${t("dpCut", { h: fh(f.free) })}</span></div>`}
          <div className=${"dp-row" + (r.done ? " done" : "") + (r.over ? " over" : "")}>
            <input type="checkbox" checked=${r.done} onChange=${e => actions.saveTask({ ...r.task, status: e.target.checked ? "done" : "todo" })} />
            <span className="dp-n">${i + 1}</span>
            <div className="dp-tx"><span className="dp-t" onClick=${() => actions.editTask(r.task)}>${r.task.title}</span>
              <small className="muted">${p ? html`<i className="dp-p" style=${{ background: p.color }}></i>${p.name} · ` : ""}${whyText({ why: reasons(r.task, today) }, lw).join(" · ")}</small></div>
            <span className="dp-h" title=${r.guess ? t("dpGuess") : ""}>${r.done ? "" : (r.guess ? "~" : "") + fh(r.h) + " h"}</span>
            <span className="dp-btns">
              ${!r.done && html`<button className="ghost sm" title=${t("hrTimerTask")} onClick=${() => actions.startTimer({ projectId: r.task.projectId, taskId: r.id, note: r.task.title })}>▶</button>`}
              <button className="ghost sm" disabled=${i === 0} onClick=${() => move(i, -1)}>↑</button>
              <button className="ghost sm" disabled=${i === rows.length - 1} onClick=${() => move(i, 1)}>↓</button>
            </span>
          </div></div>`;
      })}</div>
      <div className="inline dp-foot">
        <small className="muted">${t("dpCap", { f: fh(cap.free), d: fh(cap.day), m: fh(cap.meet), p: fh(f.total) })}</small><span className="sp"></span>
        ${todo.length > 0 && html`<button className="primary sm" onClick=${accept}>☀ ${t("dpAccept", { n: todo.length })}</button>`}
        ${todo.length === 0 && open.length > 0 && plan.accepted && html`<small className="muted">✓ ${t("dpInMyDay")}</small>`}
      </div>
      ${err && html`<p className="late">${err}</p>`}
    </section>`;
  }

  function Settings({ data, actions }) {
    const s = data.settings || {};
    const save = async o => { await window.pm.saveSettings(o); await actions.refresh(); };
    return html`<section className="panel"><h2>🗓 ${t("dpSetTitle")}</h2>
      <label className="check"><input type="checkbox" checked=${s.aiPlanAuto !== false} onChange=${e => save({ aiPlanAuto: e.target.checked })} /> ${t("dpSetAuto")}</label>
      <label className="inline">${t("dpSetHours")} <input style=${{ width: 70 }} inputMode="decimal" defaultValue=${s.dayHours ?? 7} onBlur=${e => { const n = parseFloat(String(e.target.value).replace(",", ".")); if (n > 0 && n <= 16) save({ dayHours: n }); }} /> h</label>
      <small className="muted">${t("dpSetHelp")}</small></section>`;
  }

  return {
    id: "dayplan",
    order: 59,
    requires: ["tasks"],
    docs: [DOC],
    today: [{ order: 4, view: DayPlan }],
    settings: [{ order: 97, view: Settings }],
    commands: a => [{ id: "dp-plan", icon: "🗓", label: t("dpCmd"), keys: "plan day plán dňa poradie úloh dnes priority order today", run: () => a.go({ view: "today" }) }],
    i18n: {
      sk: { dpTitle: "Plán dňa", dpAgain: "Nechať AI zoradiť znova", dpBusy: "AI zoraďuje úlohy…", dpAiBy: "návrh malého lokálneho modelu", dpNoAnswer: "AI nevedela zoradiť – ostáva poradie podľa termínov a priorít.", dpGuess: "Bez odhadu – počítam 1 h", dpCut: "Zvyšok sa dnes nezmestí (voľných ~{h} h)",
        dpCap: "Voľných ~{f} h ({d} h práce − {m} h stretnutia) · plán {p} h", dpAccept: "Prijať plán – do Môjho dňa ({n})", dpAccepted: "Do Môjho dňa pridané: {n}", dpInMyDay: "Úlohy sú v Mojom dni",
        dpSetTitle: "Plán dňa", dpSetAuto: "Pri prvom otvorení Dnes za deň nechať AI zoradiť úlohy", dpSetHours: "Pracovných hodín na úlohy denne:", dpSetHelp: "Základné poradie dávajú pravidlá (termín, priorita, rieši sa). AI ho môže len preusporiadať; úlohy po termíne nikdy nepredbehne úloha bez termínu. Nič sa nezmení, kým neklikneš na Prijať.", dpCmd: "Plán dňa" },
      en: { dpTitle: "Day plan", dpAgain: "Let the AI order again", dpBusy: "The AI is ordering the tasks…", dpAiBy: "proposal of a small local model", dpNoAnswer: "The AI could not order them – the order by deadlines and priorities stays.", dpGuess: "No estimate – counted as 1 h", dpCut: "The rest does not fit today (~{h} h free)",
        dpCap: "~{f} h free ({d} h of work − {m} h of meetings) · plan {p} h", dpAccept: "Accept the plan – to My day ({n})", dpAccepted: "Added to My day: {n}", dpInMyDay: "The tasks are in My day",
        dpSetTitle: "Day plan", dpSetAuto: "On the first open of Today each day let the AI order the tasks", dpSetHours: "Working hours for tasks per day:", dpSetHelp: "The base order comes from rules (deadline, priority, in progress). The AI can only re-order it; an overdue task is never put behind one without a deadline. Nothing changes until you click Accept.", dpCmd: "Day plan" },
    },
    css: `
.dp-card .dp-note { margin: 0 0 8px; line-height: 1.45; }
.dp-busy { display: flex; align-items: center; gap: 8px; margin: 4px 0; } .dp-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); animation: dpPulse 1s ease-in-out infinite; }
@keyframes dpPulse { 50% { opacity: .25; transform: scale(.7); } } @media (prefers-reduced-motion: reduce) { .dp-dot { animation: none; } }
.dp-list { display: grid; gap: 2px; } .dp-row { display: flex; align-items: center; gap: 8px; padding: 6px 4px; border-radius: 10px; } .dp-row:hover { background: var(--card-2); }
.dp-row.done .dp-t { text-decoration: line-through; opacity: .5; } .dp-row.over { opacity: .6; }
.dp-n { width: 18px; text-align: center; font-size: 12px; color: var(--muted); flex: none; } .dp-tx { flex: 1; min-width: 0; display: grid; }
.dp-t { cursor: pointer; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .dp-tx small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dp-p { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 5px; } .dp-h { font-size: 12.5px; color: var(--muted); flex: none; min-width: 42px; text-align: right; }
.dp-btns { display: flex; gap: 2px; flex: none; opacity: .35; transition: opacity .12s; } .dp-row:hover .dp-btns, .dp-row:focus-within .dp-btns { opacity: 1; }
.dp-cut { display: flex; align-items: center; gap: 8px; margin: 6px 0; font-size: 11.5px; color: var(--muted); } .dp-cut::before, .dp-cut::after { content: ""; flex: 1; border-top: 1px dashed var(--border); }
.dp-foot { margin-top: 10px; flex-wrap: wrap; }
/* narrow box (3 columns on Today): titles wrap to two lines instead of "Upravi…", the buttons get tighter */
.dp-card { container: dpc / inline-size; }
@container dpc (max-width: 420px) {
  .dp-t { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
  .dp-tx small { white-space: normal; display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; }
  .dp-row { gap: 6px; padding-inline: 2px; }
  .dp-btns { gap: 0; } .dp-btns button { padding-inline: 6px; min-width: 0; }
  .dp-h { min-width: 0; }
}`,
  };
};
