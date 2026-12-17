// Project overview, always on the Projects page: sums on top, and for every project the next milestone,
// hours vs. budget, open questions and extra work waiting for approval.
export default sdk => {
  const { html, t, util, services } = sdk;
  const { todayIso, fmtDate } = util;

  const nextMs = p => (p.milestones || []).filter(m => m.date && !m.done && !m.submitted).sort((a, b) => a.date.localeCompare(b.date))[0];
  const hoursOf = (data, p) => (services.projectHours ? services.projectHours(data, p.id) : null);
  const extraOf = h => (h ? (h.byState.none || 0) + (h.byState.reported || 0) : 0);
  const rfiOf = (data, p) => (data.rfi || []).filter(r => r.projectId === p.id && r.status !== "answered").length;
  const fh = h => (services.fh ? services.fh(h) : h);
  const rank = (data, p) => ({ bad: 0, warn: 1, ok: 2, done: 3 })[services.healthOf ? services.healthOf(p, data).level : "ok"];

  const Columns = ({ data, project }) => {
    const ms = nextMs(project), h = hoursOf(data, project), rfi = rfiOf(data, project), extra = extraOf(h);
    return html`<div className="pcard-cols">
      ${ms && html`<div title=${ms?.title || ""}><small>${t("pfNextMs")}</small>${html`<span><span className="cut">${ms.title}</span><b className=${ms.date < todayIso() ? "late" : ""}>${fmtDate(ms.date)}</b></span>`}</div>`}
      ${h && (h.budget || h.scope > 0) && html`<div><small>${t("pfHours")}</small>${h.budget ? html`<span>${Math.round(h.scope)} / ${h.budget} h</span><span className=${"tm-bar" + (h.pct >= 1 ? " over" : h.pct >= 0.8 ? " warn" : "")}><i style=${{ width: Math.min(100, h.pct * 100) + "%" }}></i></span>` : html`<span>${Math.round(h.scope)} h</span>`}</div>`}
      ${rfi > 0 && html`<div><small>${t("pfRfi")}</small><span>${rfi}</span></div>`}
      ${extra > 0 && html`<div><small>${t("pfExtra")}</small><span className="pf-extra">${fh(extra)} h</span></div>`}
    </div>`;
  };

  const Summary = ({ data, projects }) => {
    const ids = new Set(projects.map(p => p.id));
    const late = (data.tasks || []).filter(x => ids.has(x.projectId) && x.status !== "done" && x.due && x.due < todayIso()).length;
    const burning = projects.filter(p => rank(data, p) === 0).length;
    const rfi = projects.reduce((a, p) => a + rfiOf(data, p), 0);
    const extra = projects.reduce((a, p) => a + extraOf(hoursOf(data, p)), 0);
    // only what needs attention – a row of zeros is just noise
    if (!burning && !late && !rfi && !extra) return null;
    return html`<div className="tm-sum">
      ${burning > 0 && html`<div className="tm-card"><small>${t("pfAtRisk")}</small><b className="late">${burning}</b></div>`}
      ${late > 0 && html`<div className="tm-card"><small>${t("pfLate")}</small><b className="late">${late}</b></div>`}
      ${rfi > 0 && html`<div className="tm-card"><small>${t("pfRfi")}</small><b>${rfi}</b></div>`}
      ${extra > 0 && html`<div className="tm-card x"><small>${t("pfExtra")}</small><b>${fh(extra)} h</b></div>`}
    </div>`;
  };

  return {
    id: "portfolio",
    order: 15,
    i18n: {
      sk: { pfAtRisk: "Horí", pfLate: "Úlohy po termíne", pfRfi: "Otázky", pfExtra: "Extra na schválenie", pfNextMs: "Najbližší míľnik", pfHours: "Hodiny / rozpočet", pfSortHealth: "Najprv horiace", pfSortHours: "Čerpanie rozpočtu" },
      en: { pfAtRisk: "At risk", pfLate: "Overdue tasks", pfRfi: "Questions", pfExtra: "Extra to approve", pfNextMs: "Next milestone", pfHours: "Hours / budget", pfSortHealth: "At risk first", pfSortHours: "Budget used" },
    },
    projectSummary: [{ order: 10, view: Summary }],
    projectColumns: [{ order: 10, view: Columns }],
    projectSorts: [
      { order: 10, id: "health", label: "pfSortHealth", cmp: data => (a, b) => rank(data, a) - rank(data, b) || String(nextMs(a)?.date || "9").localeCompare(String(nextMs(b)?.date || "9")) },
      { order: 20, id: "hours", label: "pfSortHours", cmp: data => (a, b) => (hoursOf(data, b)?.pct || 0) - (hoursOf(data, a)?.pct || 0) },
    ],
  };
};
