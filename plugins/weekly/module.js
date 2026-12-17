// Friday weekly review: a short guide through the week – done, hours, open questions, next week, status e-mails.
export default sdk => {
  const { html, useState, t, util, services } = sdk;
  const { isoDay, todayIso, fmtDate } = util;

  function Weekly({ data, actions }) {
    const [step, setStep] = useState(0);
    const from = Date.now() - 7 * 864e5, today = todayIso(), next = isoDay(Date.now() + 7 * 864e5);
    const done = (data.tasks || []).filter(x => x.status === "done" && (x.updated || 0) >= from);
    const hours = (data.time || []).filter(x => x.date >= isoDay(from));
    const sum = hours.reduce((a, x) => a + (Number(x.hours) || 0), 0);
    const extra = (data.time || []).filter(x => x.kind === "extra" && (x.crState || "none") === "none");
    const rfi = (data.rfi || []).filter(r => r.status !== "answered");
    const late = (data.tasks || []).filter(x => x.status !== "done" && x.due && x.due < today);
    const nextW = (data.tasks || []).filter(x => x.status !== "done" && x.due && x.due >= today && x.due <= next).sort((a, b) => a.due.localeCompare(b.due));
    const ms = data.projects.flatMap(p => (p.milestones || []).filter(m => m.date >= today && m.date <= next && !m.done).map(m => ({ p, m })));
    const projs = data.projects.filter(p => p.status === "active");
    const pname = id => data.projects.find(p => p.id === id)?.name || "";
    const T = x => html`<div className="row click" onClick=${() => actions.editTask?.(x)}><div className="row-tx"><b>${x.title}</b><small>${pname(x.projectId)}${x.due ? " · " + fmtDate(x.due) : ""}</small></div></div>`;
    const steps = [
      { k: "wkDone", body: html`<p>${t("wkDoneN", { n: done.length })}</p><div className="rows">${done.slice(0, 30).map(T)}</div>` },
      { k: "wkHours", body: html`<p>${t("wkHoursN", { h: services.fh ? services.fh(sum) : sum })}</p>
          ${extra.length > 0 && html`<p className="late">➕ ${t("wkExtra", { n: extra.length })}</p>`}
          <div className="inline"><button onClick=${() => actions.go({ view: "time" })}>⏱ ${t("wkOpenHours")}</button><button className="ghost" onClick=${() => actions.logTime?.({})}>＋ ${t("wkLog")}</button></div>` },
      { k: "wkOpen", body: html`${late.length > 0 && html`<h3>${t("wkLate", { n: late.length })}</h3><div className="rows">${late.map(T)}</div>`}
          ${rfi.length > 0 && html`<h3>${t("wkRfi", { n: rfi.length })}</h3><div className="rows">${rfi.map(r => html`<div className="row click" onClick=${() => actions.open("rfiEdit", { item: r })}><div className="row-tx"><b>${r.question.split("\n")[0]}</b><small>${pname(r.projectId)} · ${r.to || ""}</small></div></div>`)}</div>`}
          ${!late.length && !rfi.length && html`<p>✓ ${t("wkNothing")}</p>`}` },
      { k: "wkNext", body: html`${ms.length > 0 && html`<h3>◆ ${t("milestones")}</h3><div className="rows">${ms.map(({ p, m }) => html`<div className="row"><div className="row-tx"><b>${m.title}</b><small>${p.name} · ${fmtDate(m.date)}</small></div></div>`)}</div>`}
          <h3>☑ ${t("wkNextTasks", { n: nextW.length })}</h3><div className="rows">${nextW.map(T)}</div>
          <button className="ghost" onClick=${() => actions.go({ view: "today" })}>☀ ${t("wkMyDay")}</button>` },
      { k: "wkMail", body: html`<p>${t("wkMailHelp")}</p><div className="rows">${projs.map(p => html`<div className="row"><div className="row-tx"><b>${p.name}</b><small>${p.client || ""}</small></div>
          ${services.sendStatusMail && html`<button className="sm" onClick=${() => services.sendStatusMail(p, data, actions)}>✉ ${t("smBtn")}</button>`}</div>`)}</div>` },
    ];
    const s = steps[step];
    return html`<div className="page">
      <div className="page-head"><h1>🗓 ${t("weekly")}</h1><span className="muted">${fmtDate(isoDay(from))} – ${fmtDate(today)}</span></div>
      <div className="wk-steps">${steps.map((x, i) => html`<button key=${x.k} className=${i === step ? "on" : i < step ? "done" : ""} onClick=${() => setStep(i)}>${i < step ? "✓" : i + 1}. ${t(x.k)}</button>`)}</div>
      <section className="panel wk-body" key=${step}><h2>${t(s.k)}</h2>${s.body}
        <div className="modal-foot">${step > 0 && html`<button onClick=${() => setStep(step - 1)}>‹ ${t("tourBack")}</button>`}<span className="sp"></span>
          ${step < steps.length - 1 ? html`<button className="primary" onClick=${() => setStep(step + 1)}>${t("tourNext")} ›</button>` : html`<button className="primary" onClick=${() => { sdk.api.writeDoc("weekly-review", { last: today }); actions.toast("✓ " + t("wkFinished")); actions.go({ view: "today" }); }}>✓ ${t("wkFinish")}</button>`}</div>
      </section>
    </div>`;
  }

  return {
    id: "weekly",
    order: 57.3,
    docs: ["weekly-review"],
    i18n: {
      sk: { weekly: "Týždenný prehľad", wkDone: "Hotové", wkHours: "Hodiny", wkOpen: "Otvorené veci", wkNext: "Budúci týždeň", wkMail: "Status klientom", wkDoneN: "Za posledných 7 dní: {n} hotových úloh.", wkHoursN: "Zapísané hodiny za týždeň: {h} h", wkExtra: "{n} záznamov extra práce ešte nie je nahlásených klientovi",
        wkOpenHours: "Otvoriť hodiny", wkLog: "Zapísať hodiny", wkLate: "Po termíne ({n})", wkRfi: "Čaká sa na odpoveď ({n})", wkNothing: "Nič nečaká.", wkNextTasks: "Úlohy na budúci týždeň ({n})", wkMyDay: "Naplánovať Môj deň", wkMailHelp: "Pošli klientom krátky stav (otvorí sa e-mail v Thunderbirde):", wkFinish: "Hotovo", wkFinished: "Týždeň uzavretý. Pekný víkend!", wkRemind: "piatok: týždenný prehľad" },
      en: { weekly: "Weekly review", wkDone: "Done", wkHours: "Hours", wkOpen: "Open items", wkNext: "Next week", wkMail: "Status to clients", wkDoneN: "In the last 7 days: {n} tasks done.", wkHoursN: "Hours logged this week: {h} h", wkExtra: "{n} extra-work entries are not reported to the client yet",
        wkOpenHours: "Open hours", wkLog: "Log hours", wkLate: "Overdue ({n})", wkRfi: "Waiting for an answer ({n})", wkNothing: "Nothing is waiting.", wkNextTasks: "Tasks next week ({n})", wkMyDay: "Plan My day", wkMailHelp: "Send clients a short status (opens an e-mail in Thunderbird):", wkFinish: "Done", wkFinished: "Week closed. Have a nice weekend!", wkRemind: "Friday: weekly review" },
    },
    nav: { hub: "hours", order: 51, icon: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 15l2 2 4-4", label: "weekly", view: Weekly },
    morning: d => (new Date().getDay() === 5 && d.docs?.["weekly-review"]?.last !== todayIso() ? [t("wkRemind")] : []),
    css: `
.wk-steps { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 12px; }
.wk-steps button { border-radius: 20px; } .wk-steps .on { background: var(--accent); color: #fff; } .wk-steps .done { color: var(--ok); }
.wk-body { animation: bxIn .3s ease backwards; } .wk-body h3 { margin: 10px 0 4px; }`,
  };
};
