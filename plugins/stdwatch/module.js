// Standards watch: a standard marked "superseded" in the library → the projects (and compliance requirements) that
// still use it. Shown on Today and in the morning summary until you switch the project to the new edition.
export default sdk => {
  const { html, t, api } = sdk;

  const hits = d => {
    const old = (d.standards || []).filter(s => s.status === "superseded");
    const open = new Set(d.projects.filter(p => p.status !== "done").map(p => p.id));
    const out = [];
    for (const s of old) {
      const projs = (s.projectIds || []).filter(id => open.has(id));
      const reqs = (d.compliance || []).filter(r => r.stdId === s.id && open.has(r.projectId));
      const pids = [...new Set([...projs, ...reqs.map(r => r.projectId)])];
      if (pids.length) out.push({ s, pids, reqs, next: (d.standards || []).find(n => n.id !== s.id && n.status === "current" && n.code && s.code && n.code.replace(/[:\s].*$/, "") === s.code.replace(/[:\s].*$/, "")) });
    }
    return out;
  };

  function Watch({ data, actions }) {
    const list = hits(data);
    if (!list.length) return null;
    const pname = id => data.projects.find(p => p.id === id)?.name || "?";
    // move the project links (and compliance references) from the old edition to the new one
    const switchTo = async h => {
      await api.upsert("standards", [{ id: h.s.id, projectIds: (h.s.projectIds || []).filter(id => !h.pids.includes(id)) }, { id: h.next.id, projectIds: [...new Set([...(h.next.projectIds || []), ...h.pids])] }]);
      if (h.reqs.length) await api.upsert("compliance", h.reqs.map(r => ({ id: r.id, stdId: h.next.id, page: "" })));
      actions.toast("✓ " + t("swSwitched", { n: h.next.code }));
    };
    return html`<section className="panel">
      <h2>📚 ${t("swTitle")} <em>${list.length}</em></h2>
      <div className="rows">${list.map(h => html`<div key=${h.s.id} className="row">
        <div className="row-tx"><b>${h.s.code} ${h.s.edition || h.s.year || ""}</b>
          <small>${t("swUsed")}: ${h.pids.map(pname).join(", ")}${h.reqs.length ? " · " + t("swReqs", { n: h.reqs.length }) : ""}</small></div>
        ${h.next ? html`<button className="sm" title=${t("swSwitchHint")} onClick=${() => switchTo(h)}>→ ${h.next.code} ${h.next.edition || h.next.year || ""}</button>`
          : html`<button className="sm ghost" onClick=${() => actions.go({ view: "library", stdId: h.s.id })}>↗</button>`}
      </div>`)}</div>
    </section>`;
  }

  return {
    id: "stdwatch",
    order: 56.5,
    requires: ["library"],
    i18n: {
      sk: { swTitle: "Nahradené normy v projektoch", swUsed: "používa", swReqs: "{n} požiadaviek compliance", swSwitchHint: "Presunúť projekty a odkazy compliance na nové vydanie", swSwitched: "Presunuté na {n}", swMorning: "projekty s nahradenou normou: {n}" },
      en: { swTitle: "Superseded standards in projects", swUsed: "used by", swReqs: "{n} compliance requirements", swSwitchHint: "Move the projects and compliance references to the new edition", swSwitched: "Moved to {n}", swMorning: "projects using a superseded standard: {n}" },
    },
    today: [{ order: 3, view: Watch }],
    morning: d => { const n = new Set(hits(d).flatMap(h => h.pids)).size; return n ? [t("swMorning", { n })] : []; },
  };
};
