// Workload: the next weeks with the estimated hours of open tasks (by due date) against your capacity (hours per
// week minus leave and holidays), milestones per week – where weeks are overbooked and deadlines of projects collide.
export default sdk => {
  const { html, useState, t, ui, util, services } = sdk;
  const { isoDay, fmtDate } = util;

  const monday = d => { const x = new Date(d); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const add = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

  function Workload({ data, actions }) {
    const [weeks, setWeeks] = ui.usePref("wl-weeks", 8);
    const [cap, setCap] = ui.usePref("wl-cap", 37.5);
    const start = monday(Date.now());
    const leave = new Set((data.leave || []).flatMap(l => (services.rangeDays ? services.rangeDays(l.from, l.to || l.from) : []).filter(x => !(l.skip || []).includes(x.iso)).map(x => x.iso)));
    const rows = Array.from({ length: weeks }, (_, i) => {
      const a = add(start, 7 * i), b = add(a, 6), ai = isoDay(a), bi = isoDay(b);
      const work = (services.workDays ? services.workDays(ai, isoDay(add(a, 4))) : 5);
      const off = Array.from({ length: 5 }, (_, j) => isoDay(add(a, j))).filter(d => leave.has(d)).length;
      const capW = Math.max(0, (Number(cap) / 5) * (Number(work) - off));
      const tasks = (data.tasks || []).filter(x => x.status !== "done" && x.due && (i === 0 ? x.due <= bi : x.due >= ai && x.due <= bi));
      const est = tasks.reduce((s, x) => s + (Number(x.est) || 0), 0);
      const ms = data.projects.filter(p => p.status !== "done").flatMap(p => (p.milestones || []).filter(m => m.date >= ai && m.date <= bi && !m.done && !m.submitted).map(m => ({ p, m })));
      return { a, b, capW, est, tasks, ms, noEst: tasks.filter(x => !Number(x.est)).length, off };
    });
    const max = Math.max(1, ...rows.map(r => Math.max(r.capW, r.est)));
    const noDate = (data.tasks || []).filter(x => x.status !== "done" && !x.due && Number(x.est));
    return html`<div className="page">
      <div className="page-head"><h1>${t("workload")}</h1>
        <label className="inl">${t("wlCap")}<input className="tm-bin" inputMode="decimal" value=${cap} onChange=${e => setCap(e.target.value.replace(",", "."))} /> h</label>
        <select value=${weeks} onChange=${e => setWeeks(Number(e.target.value))}>${[4, 8, 12, 16].map(n => html`<option key=${n} value=${n}>${n} ${t("wlWeeks")}</option>`)}</select>
      </div>
      <p className="muted" style=${{ marginTop: 0 }}>${t("wlHelp")}</p>
      <p className="muted wl-legend"><i className="wl-k cap"></i>${t("wlLegCap")}<i className="wl-k est"></i>${t("wlLegEst")}</p>
      <div className="wl">${rows.map((r, i) => html`<div key=${i} className=${"wl-row" + (r.est > r.capW ? " over" : "") + (r.ms.length > 1 ? " clash" : "")}>
        <div className="wl-w"><b>${fmtDate(isoDay(r.a))} – ${fmtDate(isoDay(r.b))}</b><small className="muted">${t("wlCapShort", { h: Math.round(r.capW) })}${r.off ? " · 🏖 " + r.off : ""}</small></div>
        <div className="wl-bar"><i className="wl-cap" style=${{ width: (100 * r.capW) / max + "%" }}></i><i className="wl-est" style=${{ width: (100 * r.est) / max + "%" }}></i>
          <span>${Math.round(r.est * 10) / 10} h${r.noEst ? html` <small className="muted">(+${r.noEst} ${t("wlNoEst")})</small>` : ""}</span></div>
        <div className="wl-ms">${r.ms.map(({ p, m }) => html`<span key=${p.id + m.title} className="chip" onClick=${() => actions.go({ view: "project", projectId: p.id })}><i style=${{ background: p.color }}></i>◆ ${m.title}</span>`)}
          ${r.ms.length > 1 && html`<small className="late">⚠ ${t("wlClash")}</small>`}</div>
      </div>`)}</div>
      ${noDate.length > 0 && html`<p className="muted">${t("wlNoDate", { n: noDate.length, h: noDate.reduce((s, x) => s + Number(x.est), 0) })}</p>`}
    </div>`;
  }

  return {
    id: "workload",
    order: 57.5,
    requires: ["tasks"],
    i18n: {
      sk: { workload: "Vyťaženie", wlLegCap: "kapacita týždňa", wlLegEst: "odhad úloh", wlCap: "Kapacita / týždeň", wlWeeks: "týždňov", wlCapShort: "kapacita {h} h", wlNoEst: "bez odhadu", wlClash: "viac míľnikov v týždni", wlHelp: "Odhad hodín úloh (pole „Odhad“ v úlohe) podľa termínu oproti kapacite – dovolenka a sviatky sa odpočítajú. Prvý týždeň obsahuje aj úlohy po termíne.", wlNoDate: "{n} úloh s odhadom ({h} h) nemá termín." },
      en: { workload: "Workload", wlLegCap: "weekly capacity", wlLegEst: "task estimate", wlCap: "Capacity / week", wlWeeks: "weeks", wlCapShort: "capacity {h} h", wlNoEst: "without estimate", wlClash: "several milestones in the week", wlHelp: "Estimated hours of tasks (field “Estimate” in the task) by due date against your capacity – leave and holidays are subtracted. The first week also holds overdue tasks.", wlNoDate: "{n} tasks with an estimate ({h} h) have no due date." },
    },
    nav: { hub: "plan", rare: true, order: 42, icon: "M4 20V10M10 20V4M16 20v-7M22 20H2", label: "workload", view: Workload },
    css: `
.wl { display: flex; flex-direction: column; gap: 6px; }
.wl-row { display: grid; grid-template-columns: 170px 1fr minmax(160px, 1fr); gap: 12px; align-items: center; padding: 8px 10px; border-radius: 10px; background: var(--card); border: 1px solid var(--border); }
.wl-row.over { border-color: var(--late); } .wl-row.clash .wl-ms { color: var(--late); }
.wl-w { display: flex; flex-direction: column; }
.wl-legend { display: flex; align-items: center; gap: 6px; margin: -4px 0 10px; } .wl-k { display: inline-block; width: 18px; height: 8px; border-radius: 4px; margin-left: 8px; } .wl-k:first-child { margin-left: 0; } .wl-k.cap { background: color-mix(in srgb, var(--ok) 45%, transparent); } .wl-k.est { background: color-mix(in srgb, var(--accent) 70%, transparent); }
.wl-bar { position: relative; height: 22px; border-radius: 6px; background: var(--card-2); overflow: hidden; }
.wl-bar i { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 6px; }
.wl-cap { background: color-mix(in srgb, var(--ok) 25%, transparent); } .wl-est { background: color-mix(in srgb, var(--accent) 70%, transparent); height: 10px; top: 6px !important; }
.wl-row.over .wl-est { background: var(--late); }
.wl-bar span { position: absolute; right: 8px; top: 2px; font-size: 12px; font-weight: 600; }
.wl-ms { display: flex; gap: 4px; flex-wrap: wrap; } .wl-ms .chip { cursor: pointer; }
@media (max-width: 760px) { .wl-row { grid-template-columns: 1fr; } }`,
  };
};
