// Trackers: every open input and every open DNO / TSO comment of all projects on one page – who owes what, for how long,
// what to chase. Works on the data of the Inputs and Comments modules (nothing is stored here).
import { inputRows, inputSummary, commentRows, commentSummary, groupByProject, inputPatch, requestGroups, emptyFilter, IN_ALL, CM_ALL, CHASE_DAYS } from "./logic.js";

export default sdk => {
  const { html, useState, useMemo, api, t, ui, util, dialog } = sdk;
  const { todayIso, fmtDate, dueLabel } = util;
  const ICON = { missing: "○", requested: "✉", partial: "◐", received: "●", na: "–" };

  const Tile = ({ n, label, cls, on, onClick }) => html`<button className=${"trk-tile " + (cls || "") + (on ? " on" : "")} onClick=${onClick} disabled=${!onClick}><b>${n}</b><span>${label}</span></button>`;
  const Chip = ({ on, onClick, children, cls }) => html`<button className=${"trk-chip " + (cls || "") + (on ? " on" : "")} onClick=${onClick}>${children}</button>`;

  function Head({ g, tab, actions, sum }) {
    const p = g.project;
    return html`<div className="trk-ghead"><i style=${{ background: p.color }}></i><b>${p.name}</b><small className="muted">${sum}</small><span className="sp"></span>
      <button className="ghost sm" onClick=${() => actions.go({ view: "project", projectId: p.id, tab })}>${t("trkOpenProject")} ↗</button></div>`;
  }

  // ---------- inputs ----------
  function Inputs({ data, actions, f, setF }) {
    const today = todayIso();
    const [pick, setPick] = useState(() => new Set());
    const all = useMemo(() => inputRows(data, { ...emptyFilter(), openOnly: false, project: f.project }, today), [data.inputs, data.projects, f.project]);
    const rows = useMemo(() => inputRows(data, f, today), [data.inputs, data.projects, f]);
    const sum = inputSummary(all);
    const providers = [...new Set(all.map(r => r.provider).filter(Boolean))].sort();
    const set = o => setF({ ...f, ...o });
    const save = (r, o) => api.save("inputs", { id: r.id, ...o });
    const chosen = rows.filter(r => pick.has(r.id));
    const toggle = id => setPick(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
    const request = async () => {
      const groups = requestGroups(chosen);
      if (!groups.length) return actions.toast(t("inNoMissing"));
      let sent = 0;
      for (const g of groups) {
        const body = [t("trkMailHello"), "", t("trkMailIntro", { project: g.project.name }), "", ...g.rows.map((i, n) => `${n + 1}. ${i.name}${i.description ? " – " + i.description : ""}${i.status === "partial" && i.notes ? ` (${i.notes})` : ""}`), "", t("trkMailBye")].join("\n");
        const ok = await sdk.composeMail(actions, { to: g.provider.includes("@") ? [g.provider] : [], subject: t("trkMailSubject", { project: g.project.name }), body });
        if (ok) { sent++; await api.upsert("inputs", g.rows.filter(i => i.status === "missing").map(i => ({ id: i.id, status: "requested", requested: i.requested || today }))); }
      }
      if (sent) actions.toast("✓ " + t("trkMarked", { n: sent }));
      setPick(new Set());
    };
    const exportX = async () => {
      const H = { bold: true, border: true, bg: "1F3B73", color: "FFFFFF", align: "center", wrap: true }, c = { border: true, wrap: true, valign: "top" };
      const heads = [t("project"), t("trkGroup"), t("trkInput"), t("trkProvider"), t("status"), t("trkRequested"), t("due"), t("trkWaitingH"), t("notes") || "Notes"];
      const cells = [{ r: 1, c: 1, v: `${t("trkInputs")} – ${fmtDate(today)}`, fmt: { bold: true, size: 14 } }, ...heads.map((h, i) => ({ r: 3, c: i + 1, v: h, fmt: H }))];
      rows.forEach((x, i) => [x.project.name, x.category || "", x.name, x.provider || "", t("in_" + x.status), x.requested || "", x.due || "", x.waiting || "", x.notes || ""].forEach((v, j) => cells.push({ r: 4 + i, c: j + 1, v, fmt: c })));
      const p = await sdk.xlsx(`${t("trkInputs")} ${today}`, [{ name: t("trkInputs").slice(0, 28), cols: [22, 18, 44, 20, 12, 12, 12, 10, 40], cells, freeze: [3, 0] }]);
      if (p) actions.toast("✓ " + p, { label: t("open"), fn: () => window.pm.openPath(p) });
    };
    return html`<div>
      <div className="trk-tiles">
        <${Tile} n=${sum.open} label=${t("trkOpen")} on=${f.openOnly && !f.late && !f.chase && !f.status} onClick=${() => set({ openOnly: true, late: false, chase: false, status: "" })} />
        <${Tile} n=${sum.late} label=${t("trkLate")} cls=${sum.late ? "late" : ""} on=${f.late} onClick=${() => set({ late: !f.late, chase: false, status: "" })} />
        <${Tile} n=${sum.chase} label=${t("trkChase", { n: CHASE_DAYS })} cls=${sum.chase ? "soon" : ""} on=${f.chase} onClick=${() => set({ chase: !f.chase, late: false, status: "" })} />
        <${Tile} n=${Math.round(sum.pct * 100) + " %"} label=${t("trkReceived", { a: sum.received, b: sum.total })} />
        <${Tile} n=${sum.oldest ? t("trkDays", { n: sum.oldest }) : "—"} label=${t("trkOldest")} />
      </div>
      <div className="trk-bar">
        <input type="search" className="trk-q" placeholder=${"🔍 " + t("trkSearch")} value=${f.q} onChange=${e => set({ q: e.target.value })} />
        <select value=${f.provider} onChange=${e => set({ provider: e.target.value })}><option value="">${t("trkAllProviders")}</option>${providers.map(p => html`<option key=${p} value=${p}>${p}</option>`)}</select>
        <select value=${f.status} onChange=${e => set({ status: e.target.value })}><option value="">${t("trkOnlyOpen")}</option>${IN_ALL.map(s => html`<option key=${s} value=${s}>${ICON[s]} ${t("in_" + s)}</option>`)}</select>
        <span className="sp"></span>
        <button disabled=${!chosen.length} onClick=${request}>✉ ${t("trkRequest")} (${chosen.length})</button>
        <button className="ghost" onClick=${exportX}>⬇ Excel</button>
      </div>
      ${rows.length === 0 ? html`<p className="muted trk-empty">${t("trkNone")}</p>` : groupByProject(rows).map(g => html`<section key=${g.project.id} className="trk-group">
        <${Head} g=${g} tab="inputs" actions=${actions} sum=${inputSummary(all.filter(r => r.projectId === g.project.id)).received + "/" + inputSummary(all.filter(r => r.projectId === g.project.id)).total} />
        ${g.rows.map(r => { const d = r.status === "received" || r.status === "na" ? { text: r.due ? fmtDate(r.due) : "", cls: "" } : dueLabel(r.due); return html`<div key=${r.id} className=${"trk-row in st-" + r.status}>
          <input type="checkbox" checked=${pick.has(r.id)} disabled=${!r.open} onChange=${() => toggle(r.id)} />
          <select className=${"in-st st-" + r.status} value=${r.status} onChange=${e => save(r, inputPatch(r, e.target.value, today))}>${IN_ALL.map(s => html`<option key=${s} value=${s}>${ICON[s]} ${t("in_" + s)}</option>`)}</select>
          <div className="trk-main"><b title=${r.description || ""}>${r.name || "—"}</b><small className="muted">${r.category || ""}</small></div>
          <span className="trk-prov">${r.provider || "—"}</span>
          <span className=${"trk-wait" + (r.chase ? " soon" : "")}>${r.status === "requested" && r.requested ? t("trkWaiting", { n: r.waiting }) : ""}</span>
          <label className=${"trk-due " + d.cls}>📅<input type="date" value=${r.due || ""} onChange=${e => save(r, { due: e.target.value })} /></label>
          <small className=${"trk-dl " + d.cls}>${d.text}</small>
        </div>`; })}
      </section>`)}
    </div>`;
  }

  // ---------- comments ----------
  function Comments({ data, actions, f, setF }) {
    const all = useMemo(() => commentRows(data, { ...emptyFilter(), openOnly: false, project: f.project }), [data.comments, data.projects, f.project]);
    const rows = useMemo(() => commentRows(data, f), [data.comments, data.projects, f]);
    const sum = commentSummary(all);
    const rounds = [...new Set(all.map(r => r.round))].sort((a, b) => a - b);
    const set = o => setF({ ...f, ...o });
    const save = (r, o) => api.save("comments", { id: r.id, ...o });
    const exportX = async () => {
      const H = { bold: true, border: true, bg: "1F3B73", color: "FFFFFF", align: "center", wrap: true }, c = { border: true, wrap: true, valign: "top" };
      const heads = [t("project"), t("cmtRound"), t("cmtRef"), t("cmtClause"), t("cmtBy"), t("cmtComment"), t("cmtResp"), t("status"), t("trkAge")];
      const cells = [{ r: 1, c: 1, v: `${t("trkComments")} – ${fmtDate(todayIso())}`, fmt: { bold: true, size: 14 } }, ...heads.map((h, i) => ({ r: 3, c: i + 1, v: h, fmt: H }))];
      rows.forEach((x, i) => [x.project.name, x.round, x.ref || "", x.clause || "", x.by || "", x.comment, x.response || "", t("cmt_" + x.status), x.age].forEach((v, j) => cells.push({ r: 4 + i, c: j + 1, v, fmt: c })));
      const p = await sdk.xlsx(`${t("trkComments")} ${todayIso()}`, [{ name: t("trkComments").slice(0, 28), cols: [22, 8, 10, 14, 14, 60, 60, 14, 8], cells, freeze: [3, 0] }]);
      if (p) actions.toast("✓ " + p, { label: t("open"), fn: () => window.pm.openPath(p) });
    };
    return html`<div>
      <div className="trk-tiles">
        <${Tile} n=${sum.open} label=${t("cmt_open")} cls=${sum.open ? "soon" : ""} on=${f.status === "open"} onClick=${() => set({ status: f.status === "open" ? "" : "open", openOnly: true })} />
        <${Tile} n=${sum.work} label=${t("cmt_work")} on=${f.status === "work"} onClick=${() => set({ status: f.status === "work" ? "" : "work", openOnly: true })} />
        <${Tile} n=${sum.answered} label=${t("cmt_answered")} on=${f.status === "answered"} onClick=${() => set({ status: f.status === "answered" ? "" : "answered" })} />
        <${Tile} n=${Math.round(sum.pct * 100) + " %"} label=${t("trkAnswered", { a: sum.answered + sum.closed, b: sum.total })} />
        <${Tile} n=${sum.oldest ? t("trkDays", { n: sum.oldest }) : "—"} label=${t("trkOldestOpen")} />
      </div>
      <div className="trk-bar">
        <input type="search" className="trk-q" placeholder=${"🔍 " + t("trkSearch")} value=${f.q} onChange=${e => set({ q: e.target.value })} />
        <select value=${f.round} onChange=${e => set({ round: e.target.value })}><option value="">${t("trkAllRounds")}</option>${rounds.map(r => html`<option key=${r} value=${r}>${t("cmtRound")} ${r}</option>`)}</select>
        <select value=${f.status} onChange=${e => set({ status: e.target.value })}><option value="">${t("trkOnlyOpen")}</option>${CM_ALL.map(s => html`<option key=${s} value=${s}>${t("cmt_" + s)}</option>`)}</select>
        <span className="sp"></span>
        <button className="ghost" onClick=${exportX}>⬇ Excel</button>
      </div>
      ${rows.length === 0 ? html`<p className="muted trk-empty">${t("trkNone")}</p>` : groupByProject(rows).map(g => html`<section key=${g.project.id} className="trk-group">
        <${Head} g=${g} tab="comments" actions=${actions} sum=${t("trkOpenN", { n: g.rows.filter(r => r.open).length })} />
        ${g.rows.map(r => html`<div key=${r.id} className=${"trk-row cm cms-" + r.status}>
          <select value=${r.status} onChange=${e => save(r, { status: e.target.value })}>${CM_ALL.map(s => html`<option key=${s} value=${s}>${t("cmt_" + s)}</option>`)}</select>
          <div className="trk-main"><b>${r.ref || "—"}</b><small className="muted">${t("cmtRound")} ${r.round}${r.clause ? " · " + r.clause : ""}${r.by ? " · " + r.by : ""}</small></div>
          <div className="trk-txt" onClick=${() => actions.go({ view: "project", projectId: r.projectId, tab: "comments" })} title=${r.comment}>
            <p>${r.comment}</p>
            ${r.response ? html`<p className="trk-resp">↳ ${r.response}</p>` : r.open ? html`<p className="trk-resp late">${t("trkNoAnswer")}</p>` : null}
          </div>
          <span className=${"trk-wait" + (r.open && r.age >= 14 ? " soon" : "")}>${r.age ? t("trkDays", { n: r.age }) : ""}</span>
        </div>`)}
      </section>`)}
    </div>`;
  }

  function Trackers({ data, actions }) {
    const has = { inputs: !!data.inputs, comments: !!data.comments };
    const [tab, setTab] = ui.usePref("trk-tab", "inputs");
    const [fi, setFi] = useState(emptyFilter), [fc, setFc] = useState(emptyFilter);
    const cur = has[tab] ? tab : has.inputs ? "inputs" : "comments";
    const f = cur === "inputs" ? fi : fc, setF = cur === "inputs" ? setFi : setFc;
    const projects = data.projects.filter(p => p.status !== "done");
    return html`<div className="page trk">
      <div className="page-head"><h1>${t("trkTitle")}</h1>
        <div className="seg">
          ${has.inputs && html`<button className=${cur === "inputs" ? "on" : ""} onClick=${() => setTab("inputs")}>📥 ${t("trkInputs")}</button>`}
          ${has.comments && html`<button className=${cur === "comments" ? "on" : ""} onClick=${() => setTab("comments")}>💬 ${t("trkComments")}</button>`}
        </div>
        <select value=${f.project} onChange=${e => setF({ ...f, project: e.target.value })}><option value="">${t("all_projects")}</option>${projects.map(p => html`<option key=${p.id} value=${p.id}>${p.name}</option>`)}</select>
      </div>
      ${!has.inputs && !has.comments ? html`<p className="muted">${t("trkNoModules")}</p>`
        : cur === "inputs" ? html`<${Inputs} data=${data} actions=${actions} f=${f} setF=${setF} />` : html`<${Comments} data=${data} actions=${actions} f=${f} setF=${setF} />`}
    </div>`;
  }

  // the menu badge is asked on every render of the app: recount only when the inputs, projects or the day changed
  let memo = null;
  const open = d => {
    const day = new Date().toDateString();
    if (!memo || memo.inputs !== d.inputs || memo.projects !== d.projects || memo.day !== day) memo = { inputs: d.inputs, projects: d.projects, day, n: inputRows(d, emptyFilter()).filter(r => r.late).length };
    return memo.n;
  };
  return {
    id: "trackers",
    order: 44,
    i18n: {
      sk: { trkTitle: "Trackery", trkInputs: "Vstupy", trkComments: "Pripomienky", trkOpenProject: "Otvoriť projekt", trkOpen: "otvorené vstupy", trkLate: "po termíne", trkChase: "čaká ≥ {n} dní", trkReceived: "prijaté ({a} z {b})", trkOldest: "najdlhšie čakáme", trkDays: "{n} d",
        trkWaiting: "čaká {n} d", trkSearch: "Hľadať…", trkAllProviders: "Všetci poskytovatelia", trkOnlyOpen: "Len otvorené", trkRequest: "Vyžiadať vybrané", trkNone: "Nič na zobrazenie – skús zmeniť filter.", trkNoModules: "Zapni moduly Vstupy alebo Pripomienky v Nastaveniach → Moduly.",
        trkGroup: "Skupina", trkInput: "Vstup", trkProvider: "Poskytne", trkRequested: "Vyžiadané", trkWaitingH: "Čaká (dni)", trkMailSubject: "{project} – chýbajúce vstupy", trkMailHello: "Dobrý deň,", trkMailIntro: "pre projekt {project} nám ešte chýbajú tieto vstupy:", trkMailBye: "Vopred ďakujem.",
        trkMarked: "Vyžiadané e-mailom: {n} (stav „vyžiadané“)", trkAllRounds: "Všetky kolá", trkAnswered: "zodpovedané ({a} z {b})", trkOldestOpen: "najstaršia otvorená", trkAge: "Vek (dni)", trkOpenN: "otvorené: {n}", trkNoAnswer: "bez odpovede" },
      en: { trkTitle: "Trackers", trkInputs: "Inputs", trkComments: "Comments", trkOpenProject: "Open project", trkOpen: "open inputs", trkLate: "overdue", trkChase: "waiting ≥ {n} days", trkReceived: "received ({a} of {b})", trkOldest: "longest wait", trkDays: "{n} d",
        trkWaiting: "waiting {n} d", trkSearch: "Search…", trkAllProviders: "All providers", trkOnlyOpen: "Open only", trkRequest: "Request selected", trkNone: "Nothing to show – try another filter.", trkNoModules: "Switch on the Inputs or Comments module in Settings → Modules.",
        trkGroup: "Group", trkInput: "Input", trkProvider: "Provided by", trkRequested: "Requested", trkWaitingH: "Waiting (days)", trkMailSubject: "{project} – missing inputs", trkMailHello: "Hello,", trkMailIntro: "for the project {project} we still miss these inputs:", trkMailBye: "Thank you in advance.",
        trkMarked: "Requested by e-mail: {n} (status “requested”)", trkAllRounds: "All rounds", trkAnswered: "answered ({a} of {b})", trkOldestOpen: "oldest open", trkAge: "Age (days)", trkOpenN: "open: {n}", trkNoAnswer: "no answer yet" },
    },
    nav: { hub: "plan", rare: true, order: 44, icon: "M4 20h16M7 16V9M12 16V5M17 16v-4", label: "trkTitle", view: Trackers, badge: d => open(d) || 0 },
    commands: a => [{ id: "trk-open", icon: "📊", label: t("trkTitle"), keys: "tracker vstupy pripomienky inputs comments overview prehľad", run: () => a.go({ view: "trackers" }) }],
    css: `
.trk-tiles { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
.trk-tile { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; min-width: 120px; padding: 8px 14px; border-radius: 12px; background: var(--card); border: 1px solid var(--border); text-align: left; }
.trk-tile b { font-size: 20px; line-height: 1.1; } .trk-tile span { font-size: 12px; color: var(--muted); white-space: normal; }
.trk-tile.on { border-color: var(--accent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 25%, transparent); } .trk-tile.late b { color: var(--late); } .trk-tile.soon b { color: var(--soon, #d97706); }
.trk-tile:disabled { cursor: default; opacity: 1; }
.trk-bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 12px; } .trk-bar .sp { flex: 1; } .trk-q { flex: 1 1 200px; max-width: 320px; min-width: 150px; }
.trk-group { margin-bottom: 14px; border: 1px solid var(--border); border-radius: 14px; background: var(--card); overflow: hidden; }
.trk-ghead { display: flex; align-items: center; gap: 8px; padding: 8px 12px; background: var(--card-2); border-bottom: 1px solid var(--border); } .trk-ghead i { width: 10px; height: 10px; border-radius: 50%; } .trk-ghead .sp { flex: 1; }
.trk-row { display: grid; align-items: center; gap: 10px; padding: 7px 12px; border-bottom: 1px solid var(--border); } .trk-row:last-child { border-bottom: 0; }
.trk-row.in { grid-template-columns: 22px 130px minmax(0, 1fr) minmax(70px, 150px) 90px 160px minmax(70px, 140px); }
.trk-row.cm { grid-template-columns: 130px minmax(90px, 170px) minmax(0, 1fr) 56px; align-items: start; border-left: 4px solid var(--sc, var(--border)); }
.trk-main { display: flex; flex-direction: column; min-width: 0; } .trk-main b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .trk-main small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.trk-prov { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; }
.trk-wait { font-size: 12px; color: var(--muted); white-space: nowrap; } .trk-wait.soon, .trk-dl.soon { color: var(--soon, #d97706); font-weight: 600; } .trk-dl.late, .trk-due.late { color: var(--late); }
.trk-due { display: inline-flex; gap: 4px; align-items: center; } .trk-due input { width: 140px; } .trk-dl { font-size: 11.5px; }
.trk-txt { cursor: pointer; min-width: 0; } .trk-txt p { margin: 0; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; line-height: 1.4; }
.trk-resp { color: var(--muted); margin-top: 3px !important; } .trk-resp.late { color: var(--late); }
.trk-empty { padding: 24px 4px; }
.cms-open { --sc: #f59e0b; } .cms-work { --sc: #0ea5e9; } .cms-answered { --sc: var(--ok); } .cms-closed { --sc: var(--muted); }
@container main (max-width: 1000px) { .trk-row.in { grid-template-columns: 22px 120px minmax(0, 1fr) auto; } .trk-row.in .trk-due { grid-column: 3 / -1; justify-self: start; } .trk-due input { width: 150px; min-width: 0; } .trk-row.in .trk-prov, .trk-row.in .trk-dl { display: none; } .trk-row.cm { grid-template-columns: 120px minmax(0, 1fr) 50px; } .trk-row.cm .trk-main { display: none; } }`,
  };
};
