// Hours check: working days of the last two weeks with fewer hours logged than expected (no leave, no holiday) –
// on Today and in the morning summary, with a one-click "log hours" for that day.
export default sdk => {
  const { html, t, util, services } = sdk;

  const missing = d => {
    const per = Number(d.settings?.hcDay) || 7.5;
    const until = util.isoDay(Date.now() - 864e5), from = util.isoDay(Date.now() - 14 * 864e5);
    const days = services.rangeDays ? services.rangeDays(from, until).filter(x => x.work) : [];
    const leave = new Set((d.leave || []).flatMap(l => (services.rangeDays ? services.rangeDays(l.from, l.to || l.from) : []).map(x => x.iso)));
    const by = {};
    for (const x of d.time || []) by[x.date] = (by[x.date] || 0) + (Number(x.hours) || 0);
    return days.filter(x => !leave.has(x.iso) && (by[x.iso] || 0) < per * 0.75).map(x => ({ iso: x.iso, h: by[x.iso] || 0 }));
  };

  function Check({ data, actions }) {
    const list = missing(data);
    if (!list.length || !(data.time || []).length) return null;
    return html`<section className="panel">
      <h2>⏱ ${t("hcTitle")} <em>${list.length}</em></h2>
      <div className="hc-days">${list.map(x => html`<button key=${x.iso} className="chip" title=${t("hcLog")} onClick=${() => actions.logTime?.({ date: x.iso })}>
        ${new Date(x.iso + "T12:00").toLocaleDateString(sdk.loc(), { weekday: "short", day: "numeric", month: "numeric" })} · ${x.h} h ＋</button>`)}</div>
      <small className="muted">${t("hcHelp", { h: Number(data.settings?.hcDay) || 7.5 })}</small>
    </section>`;
  }

  return {
    id: "hourscheck",
    order: 26,
    requires: ["time"],
    i18n: {
      sk: { hcTitle: "Chýbajúce hodiny", hcLog: "Zapísať hodiny za tento deň", hcHelp: "Pracovné dni za posledné 2 týždne s menej ako 75 % z {h} h (bez dovolenky a sviatkov).", hcMorning: "dni bez zapísaných hodín: {n}" },
      en: { hcTitle: "Missing hours", hcLog: "Log hours for this day", hcHelp: "Working days of the last 2 weeks with less than 75 % of {h} h (without leave and holidays).", hcMorning: "days without logged hours: {n}" },
    },
    today: [{ order: 31, view: Check }],
    morning: d => { const n = (d.time || []).length ? missing(d).length : 0; return n ? [t("hcMorning", { n })] : []; },
    css: `.hc-days { display: flex; flex-wrap: wrap; gap: 6px; } .hc-days .chip { cursor: pointer; border: 0; }`,
  };
};
