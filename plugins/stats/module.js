// Statistics from your own data: how long each DNO / TSO takes to answer, real hours of a study, how much extra
// work gets approved, on-time milestones.
export default sdk => {
  const { html, t, util } = sdk;
  const days = (a, b) => Math.round((new Date(b + "T12:00") - new Date(a + "T12:00")) / 864e5);
  const med = l => { const s = l.slice().sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
  const r1 = v => (v == null ? "—" : Math.round(v * 10) / 10);

  function Stats({ data }) {
    // answer time of questions per recipient (company from contacts, else the address / name)
    const company = to => (data.contacts || []).find(c => c.email && to && to.toLowerCase().includes(c.email.toLowerCase()))?.company || (to || "—").replace(/^.*@/, "");
    const rfi = {};
    for (const r of (data.rfi || []).filter(r => r.status === "answered" && r.asked && r.answered)) (rfi[company(r.to)] ||= []).push(days(r.asked, r.answered));
    const inputs = {};
    for (const i of (data.inputs || []).filter(i => i.requested && i.received)) (inputs[i.provider || "—"] ||= []).push(days(i.requested, i.received));
    // hours per project (in scope) + framework
    const hrs = data.projects.map(p => ({ p, h: (data.time || []).filter(x => x.projectId === p.id && x.kind !== "extra").reduce((a, x) => a + (Number(x.hours) || 0), 0), b: Number(p.hoursBudget) || 0 })).filter(x => x.h > 0);
    const ex = (data.time || []).filter(x => x.kind === "extra");
    const exH = st => ex.filter(x => (x.crState || "none") === st).reduce((a, x) => a + (Number(x.hours) || 0), 0);
    const decided = exH("approved") + exH("rejected");
    const ms = data.projects.flatMap(p => (p.milestones || []).filter(m => m.date && (m.submitted || m.done) && m.date <= util.todayIso()));
    const onTime = ms.filter(m => !m.submitted || m.submitted <= m.date).length;
    const table = (o, unit) => html`<table className="pf-table"><tbody>${Object.entries(o).sort((a, b) => med(a[1]) - med(b[1])).map(([k, l]) => html`<tr key=${k}><td><b>${k}</b></td><td>${t("stMedian")}: ${r1(med(l))} ${unit}</td><td className="muted">${t("stN", { n: l.length })} · max ${Math.max(...l)} ${unit}</td></tr>`)}</tbody></table>`;
    return html`<div className="page">
      <div className="page-head"><h1>📐 ${t("stats")}</h1></div>
      <div className="tm-sum">
        <div className="tm-card"><small>${t("stOnTime")}</small><b>${ms.length ? Math.round((100 * onTime) / ms.length) + " %" : "—"}</b><em>${onTime}/${ms.length}</em></div>
        <div className="tm-card x"><small>${t("stExtraOk")}</small><b>${decided ? Math.round((100 * exH("approved")) / decided) + " %" : "—"}</b><em>${r1(exH("approved"))} / ${r1(decided)} h</em></div>
        <div className="tm-card"><small>${t("stStudy")}</small><b>${r1(med(hrs.map(x => x.h)))} h</b><em>${t("stN", { n: hrs.length })}</em></div>
      </div>
      <section className="panel"><h2>❓ ${t("stRfi")}</h2>${Object.keys(rfi).length ? table(rfi, t("stDays")) : html`<p className="muted">${t("stNoData")}</p>`}</section>
      <section className="panel"><h2>📥 ${t("stInputs")}</h2>${Object.keys(inputs).length ? table(inputs, t("stDays")) : html`<p className="muted">${t("stNoData")}</p>`}</section>
      <section className="panel"><h2>⏱ ${t("stHours")}</h2>${hrs.length ? html`<table className="pf-table"><tbody>${hrs.sort((a, b) => b.h - a.h).map(x => html`<tr key=${x.p.id}><td><b>${x.p.name}</b><small className="muted">${x.p.framework || ""}</small></td><td>${r1(x.h)} h</td><td>${x.b ? html`<span className=${x.h > x.b ? "late" : ""}>${Math.round((100 * x.h) / x.b)} % ${t("stOfBudget")}</span>` : ""}</td></tr>`)}</tbody></table>` : html`<p className="muted">${t("stNoData")}</p>`}</section>
    </div>`;
  }

  return {
    id: "stats",
    order: 57.8,
    i18n: {
      sk: { stats: "Štatistiky", stOnTime: "Míľniky načas", stExtraOk: "Schválená extra práca", stStudy: "Medián hodín projektu", stRfi: "Ako rýchlo odpovedajú (otázky)", stInputs: "Ako rýchlo dodajú vstupy", stHours: "Hodiny na projektoch", stMedian: "medián", stN: "{n}×", stDays: "dní", stNoData: "Zatiaľ málo údajov.", stOfBudget: "rozpočtu" },
      en: { stats: "Statistics", stOnTime: "Milestones on time", stExtraOk: "Extra work approved", stStudy: "Median project hours", stRfi: "How fast they answer (questions)", stInputs: "How fast they deliver inputs", stHours: "Hours on projects", stMedian: "median", stN: "{n}×", stDays: "days", stNoData: "Not enough data yet.", stOfBudget: "of budget" },
    },
    nav: { hub: "hours", order: 53, icon: "M4 20h16M7 16V9M12 16V5M17 16v-4", label: "stats", view: Stats },
  };
};
