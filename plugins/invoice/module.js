// Invoice basis: hours of a month per client and project – in scope × project rate, approved extra work × its own rate
// (or the project rate). Excel per client in the company colours.
export default sdk => {
  const { html, useState, t, api, ui, util } = sdk;

  function Invoice({ data, actions }) {
    const [month, setMonth] = useState(() => util.todayIso().slice(0, 7));
    const [withPending, setPending] = ui.usePref("inv-pending", false);
    const list = (data.time || []).filter(x => x.date?.startsWith(month));
    const proj = id => data.projects.find(p => p.id === id) || { name: t("noProject"), client: "" };
    const rateOf = (x, p) => Number(String(x.rate ?? "").replace(",", ".")) || Number(p.rate) || 0;
    const billable = x => x.kind !== "extra" || (x.billable !== false && (x.crState === "approved" || (withPending && ["none", "reported"].includes(x.crState || "none"))));
    const groups = {};
    for (const x of list.filter(billable)) {
      const p = proj(x.projectId), c = (p.client || "").trim() || t("invNoClient");
      const g = (groups[c] ||= {}), r = (g[x.projectId || ""] ||= { p, scope: 0, extra: 0, sum: 0, items: [] });
      const h = Number(x.hours) || 0;
      r[x.kind === "extra" ? "extra" : "scope"] += h;
      r.sum += h * rateOf(x, p);
      r.items.push(x);
    }
    const setRate = (p, v) => api.save("projects", { id: p.id, rate: v.replace(",", ".") });
    const exportClient = async (c, rows) => {
      const H = { bold: true, border: true, bg: "1F3B73", color: "FFFFFF", align: "center" }, b = { border: true }, n2 = { border: true, num: "0.00" };
      const cells = [{ r: 1, c: 1, v: `${c} – ${month}`, fmt: { bold: true, size: 14 } }, ...[t("prDate"), t("project"), t("hrTask"), t("hrHours"), t("invRate"), t("invAmount"), t("prNote"), t("hrCr")].map((h, i) => ({ r: 3, c: i + 1, v: h, fmt: H }))];
      let r = 4, total = 0;
      for (const row of Object.values(rows)) for (const x of row.items.sort((a, b) => a.date.localeCompare(b.date))) {
        const rate = rateOf(x, row.p), amt = (Number(x.hours) || 0) * rate;
        total += amt;
        [x.date, row.p.name, (data.tasks || []).find(y => y.id === x.taskId)?.title || "", Number(x.hours) || 0, rate || "", amt || "", x.note || "", x.kind === "extra" ? (x.cr || t("hrExtra")) : ""]
          .forEach((v, j) => cells.push({ r, c: j + 1, v, fmt: [3, 4, 5].includes(j) ? n2 : b }));
        r++;
      }
      cells.push({ r, c: 5, v: t("hrTotal"), fmt: { bold: true, border: true } }, { r, c: 6, v: total, fmt: { ...n2, bold: true } });
      const p = await sdk.xlsx(`${t("invFile")}_${c}_${month}`.replace(/[\\/:*?"<>|]/g, "_"), [{ name: month, cols: [11, 24, 28, 8, 9, 11, 40, 14], cells, freeze: [3, 0] }]);
      if (p) actions.toast("✓ " + p, { label: t("open"), fn: () => window.pm.openPath(p) });
    };
    const fmt = v => (Math.round(v * 100) / 100).toLocaleString(sdk.loc(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return html`<div className="page">
      <div className="page-head"><h1>${t("invoice")}</h1>
        <input type="month" value=${month} onChange=${e => setMonth(e.target.value || month)} />
        <label className="check"><input type="checkbox" checked=${withPending} onChange=${e => setPending(e.target.checked)} /> ${t("invPending")}</label>
      </div>
      <p className="muted" style=${{ marginTop: 0 }}>${t("invHelp")}</p>
      ${!Object.keys(groups).length && html`<div className="empty">${t("invNone")}</div>`}
      ${Object.entries(groups).map(([c, rows]) => html`<section key=${c} className="panel">
        <h2>${c}<span className="sp"></span><button className="sm" onClick=${() => exportClient(c, rows)}>⬇ Export</button></h2>
        <table className="pf-table"><thead><tr><th>${t("project")}</th><th>${t("hrScope")}</th><th>${t("hrExtra")}</th><th>${t("invRate")}</th><th>${t("invAmount")}</th></tr></thead>
          <tbody>${Object.values(rows).map(r => html`<tr key=${r.p.id || "-"}><td><b>${r.p.name}</b></td><td>${r.scope} h</td><td>${r.extra ? r.extra + " h" : ""}</td>
            <td>${r.p.id ? html`<input className="tm-bin" inputMode="decimal" defaultValue=${r.p.rate || ""} placeholder="€/h" onBlur=${e => e.target.value !== (r.p.rate || "") && setRate(r.p, e.target.value)} />` : ""}</td>
            <td><b>${r.sum ? fmt(r.sum) : "—"}</b></td></tr>`)}</tbody></table>
      </section>`)}
    </div>`;
  }

  return {
    id: "invoice",
    order: 57.6,
    requires: ["time"],
    i18n: {
      sk: { invoice: "Podklad k faktúre", invPending: "Aj extra práca čakajúca na schválenie", invHelp: "Hodiny mesiaca po klientoch: práca v rozsahu × sadzba projektu, schválená extra práca × jej sadzba (alebo sadzba projektu). Sadzbu projektu zadáš v tabuľke.", invNone: "V tomto mesiaci nie sú fakturovateľné hodiny.", invRate: "Sadzba", invAmount: "Suma", invNoClient: "Bez klienta", invFile: "faktura" },
      en: { invoice: "Invoice basis", invPending: "Also extra work waiting for approval", invHelp: "Hours of the month per client: in-scope work × project rate, approved extra work × its rate (or the project rate). Enter the project rate in the table.", invNone: "No billable hours in this month.", invRate: "Rate", invAmount: "Amount", invNoClient: "No client", invFile: "invoice" },
    },
    nav: { hub: "hours", rare: true, order: 52, icon: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3", label: "invoice", view: Invoice },
  };
};
