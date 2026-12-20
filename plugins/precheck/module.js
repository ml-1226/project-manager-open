// Pre-submission completeness check: rule-based (no AI). Registers a gate – when a project is set to "done" or a milestone is
// submitted, the core shows what is still missing (inputs, tasks, comments, compliance, documents, outputs expected by the
// study template) and lets the user go back or continue. The overview panel shows the same list any time.
import { runCheck, summary, expectedOutputs } from "./logic.js";

export default sdk => {
  const { html, useState, t, util } = sdk;

  const text = f => t("pc_" + f.id.replace(/-/g, "_"), { n: f.n, names: f.names.join(", ") + (f.n > f.names.length ? ", …" : ""), late: f.late || 0 });
  const toGate = f => ({ level: f.level, text: text(f), tab: f.tab });

  function Panel({ data, actions, project: p, patch }) {
    const [add, setAdd] = useState("");
    const outs = expectedOutputs(p);
    const list = runCheck(data, p, { kind: "project-done", today: util.todayIso() });
    const s = summary(list);
    const setOuts = o => patch({ expect: { ...(p.expect || {}), outputs: o } });
    const addOut = () => { const v = add.trim(); if (v && !outs.includes(v)) setOuts([...outs, v]); setAdd(""); };
    return html`<section className="panel pc-panel">
      <h2>✅ ${t("pcTitle")} ${s.warn ? html`<em className="pc-bad">${s.warn}</em>` : html`<em className="pc-ok">✓</em>`}</h2>
      ${list.length === 0 ? html`<small className="muted">${t("pcAllOk")}</small>`
        : html`<ul className="pc-list">${list.map(f => html`<li key=${f.id} className=${"pc-" + f.level}>
            <button className="ghost" onClick=${() => actions.go({ view: "project", projectId: p.id, tab: f.tab })}>${text(f)}</button></li>`)}</ul>`}
      <details className="pc-exp" open=${outs.length > 0}>
        <summary>${t("pcExpected")} ${outs.length ? html`<em>${outs.length}</em>` : ""}</summary>
        <small className="muted">${p.expect?.tpl ? t("pcFromTpl", { n: p.expect.tpl }) + " " : ""}${t("pcExpectedHint")}</small>
        <div className="pc-outs">${outs.map(o => html`<span key=${o} className="pc-out">${o}<button className="ghost sm" title=${t("delete")} onClick=${() => setOuts(outs.filter(x => x !== o))}>✕</button></span>`)}</div>
        <div className="inline"><input value=${add} placeholder=${t("pcAddPh")} onChange=${e => setAdd(e.target.value)} onKeyDown=${e => e.key === "Enter" && addOut()} />
          <button onClick=${addOut} disabled=${!add.trim()}>＋</button></div>
      </details>
    </section>`;
  }

  return {
    id: "precheck",
    gates: [{ order: 10, run: ({ kind, project, milestone, data }) => runCheck(data, project, { kind, milestone, today: util.todayIso() }).map(toGate) }],
    overview: [{ order: 12, view: Panel }],
    i18n: {
      sk: { pcTitle: "Kontrola úplnosti", pcAllOk: "Nič nechýba – vstupy, úlohy, pripomienky, dokumenty a výstupy sú v poriadku. Kontrola sa spustí aj automaticky pri uzavretí projektu a odovzdaní míľnika.",
        pcExpected: "Očakávané výstupy", pcExpectedHint: "Dokumenty, ktoré musia byť v Document control (názov alebo označenie obsahuje tento text) a odovzdané, kým je projekt hotový.", pcFromTpl: "Zo šablóny „{n}“.", pcAddPh: "napr. Compliance report",
        pc_inputs_open: "Vstupy bez prijatia: {n} ({names})", pc_inputs_nofile: "Prijaté vstupy bez súboru a poznámky: {n} ({names})", pc_inputs_gone: "Vstupy zo šablóny, ktoré v projekte už nie sú: {names}",
        pc_tasks_open: "Otvorené úlohy: {n} ({names}) – po termíne: {late}", pc_ms_open: "Neodovzdané míľniky: {n} ({names})", pc_comments_open: "Nezodpovedané pripomienky DNO/TSO: {n} ({names})",
        pc_rfi_open: "Otázky na klienta bez odpovede: {n}", pc_compliance_open: "Požiadavky compliance, ktoré nie sú splnené ani irelevantné: {n} ({names})", pc_sim_open: "Simulačné prípady bez výsledku „pass“: {n} ({names})",
        pc_doc_norev: "Dokument bez revízie: {names}", pc_doc_unsigned: "Posledná revízia bez kontroly alebo schválenia: {names}", pc_doc_nofiles: "Posledná revízia dokumentu bez priložených súborov: {names}",
        pc_out_missing: "Očakávaný výstup nie je v Document control: {names}", pc_out_unsent: "Očakávaný výstup nebol odovzdaný: {names}" },
      en: { pcTitle: "Completeness check", pcAllOk: "Nothing missing – inputs, tasks, comments, documents and outputs are in order. The check also runs automatically when a project is closed or a milestone submitted.",
        pcExpected: "Expected outputs", pcExpectedHint: "Documents that must exist in Document control (title or number contains this text) and be submitted before the project is done.", pcFromTpl: "From the template “{n}”.", pcAddPh: "e.g. Compliance report",
        pc_inputs_open: "Inputs not received: {n} ({names})", pc_inputs_nofile: "Received inputs without a file or note: {n} ({names})", pc_inputs_gone: "Inputs from the template that are no longer in the project: {names}",
        pc_tasks_open: "Open tasks: {n} ({names}) – overdue: {late}", pc_ms_open: "Milestones not submitted: {n} ({names})", pc_comments_open: "Unanswered DNO/TSO comments: {n} ({names})",
        pc_rfi_open: "Questions to the client without an answer: {n}", pc_compliance_open: "Compliance requirements neither met nor not applicable: {n} ({names})", pc_sim_open: "Simulation cases without a “pass”: {n} ({names})",
        pc_doc_norev: "Document without a revision: {names}", pc_doc_unsigned: "Last revision not checked or not approved: {names}", pc_doc_nofiles: "Last revision of the document has no attached files: {names}",
        pc_out_missing: "Expected output is not in Document control: {names}", pc_out_unsent: "Expected output was not submitted: {names}" },
    },
    css: `
.pc-panel h2 em { font-style: normal; font-size: 12px; padding: 1px 8px; border-radius: 99px; margin-left: 6px; background: var(--card-2); }
.pc-panel h2 em.pc-bad { background: var(--late); color: #fff; } .pc-panel h2 em.pc-ok { color: var(--ok); }
.pc-list { list-style: none; margin: 0 0 10px; padding: 0; display: flex; flex-direction: column; gap: 3px; }
.pc-list li { border-left: 3px solid var(--muted); border-radius: 6px; background: var(--card-2); } .pc-list li.pc-warn { border-left-color: var(--late); }
.pc-list li button { all: unset; display: block; box-sizing: border-box; width: 100%; padding: 5px 10px; cursor: pointer; line-height: 1.35; } .pc-list li button:hover { text-decoration: underline; }
.pc-exp { margin-top: 6px; } .pc-exp summary { cursor: pointer; } .pc-exp small { display: block; margin: 4px 0 6px; }
.pc-outs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 6px; } .pc-out { display: inline-flex; align-items: center; gap: 2px; padding: 2px 4px 2px 10px; border-radius: 99px; background: var(--card-2); border: 1px solid var(--border); }
.pc-exp .inline input { flex: 1; min-width: 0; }
`,
  };
};
