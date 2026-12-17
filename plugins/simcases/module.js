// Simulation case register: FRT / LFSM / Q(U) … cases with result (pass / fail / pending), key value, note and the
// compliance requirement they prove. Results come from a CSV your PowerFactory script writes. When every case of a
// requirement passes, the requirement can be set to "met" with one click.
export default sdk => {
  const { html, useState, useMemo, api, t, dialog } = sdk;
  const RES = ["pending", "pass", "fail"];
  const TYPES = ["FRT", "LFSM-O", "LFSM-U", "FSM", "Q(U)", "PF", "Q", "P-Q", "Voltage step", "Harmonics", "Other"];

  function SimTab({ data, actions, project }) {
    const list = useMemo(() => (data.simcases || []).filter(x => x.projectId === project.id).sort((a, b) => (a.order || 0) - (b.order || 0)), [data.simcases, project.id]);
    const reqs = (data.compliance || []).filter(x => x.projectId === project.id);
    const [tf, setTf] = useState("");
    const shown = list.filter(x => !tf || x.type === tf);
    const save = (x, o) => api.save("simcases", { ...x, ...o });
    const add = () => api.save("simcases", { projectId: project.id, name: "", type: tf || "FRT", result: "pending", order: Date.now() });
    // CSV from a PF script: name;result;value;note  (result: pass / ok / 1 / fail / nok / 0)
    const importCsv = async () => {
      const f = await api.call("open_text", { exts: ["csv", "txt"] });
      if (!f?.text) return;
      const rows = f.text.replace(/^﻿/, "").replace(/\r/g, "").split("\n").filter(l => l.trim()).map(l => l.split(/[;\t,]/).map(c => c.trim().replace(/^"(.*)"$/, "$1")));
      if (rows.length && /name|case|názov|pripad/i.test(rows[0][0])) rows.shift();
      const norm = r => (/^(pass|ok|1|true|vyhovel|áno|yes)$/i.test(r) ? "pass" : /^(fail|nok|0|false|nevyhovel|nie|no)$/i.test(r) ? "fail" : "pending");
      let upd = 0, add = 0;
      const out = [];
      for (const [name, res, value, note] of rows) {
        if (!name) continue;
        const ex = list.find(x => x.name.trim().toLowerCase() === name.toLowerCase());
        if (ex) upd++; else add++;
        out.push({ ...(ex || { projectId: project.id, type: tf || "FRT", order: Date.now() + out.length }), name, result: norm(res || ""), value: value ?? ex?.value ?? "", note: note ?? ex?.note ?? "", runAt: Date.now() });
      }
      if (!out.length) return actions.toast("⚠ " + t("scNone"));
      await api.upsert("simcases", out);
      actions.toast("✓ " + t("scImported", { u: upd, a: add }));
    };
    // requirements whose cases all pass → met
    const ready = reqs.filter(r => { const cs = list.filter(x => x.reqId === r.id); return cs.length && cs.every(x => x.result === "pass") && r.status !== "ok"; });
    const markReady = async () => {
      if (!(await dialog.ask(t("scMarkQ", { n: ready.length })))) return;
      await api.upsert("compliance", ready.map(r => ({ id: r.id, status: "ok", note: (r.note ? r.note + " · " : "") + t("scByCases") })));
    };
    const cnt = r => list.filter(x => x.result === r).length;
    return html`<div className="cp">
      <div className="cp-head">
        <div className="cp-prog"><b>${cnt("pass")}/${list.length}</b><div className="prog"><i style=${{ width: (list.length ? (100 * cnt("pass")) / list.length : 0) + "%" }}></i></div>${cnt("fail") ? html`<small className="late">✗ ${cnt("fail")}</small>` : ""}</div>
        <select value=${tf} onChange=${e => setTf(e.target.value)}><option value="">${t("all")}</option>${TYPES.map(x => html`<option key=${x} value=${x}>${x}</option>`)}</select>
        <span className="sp"></span>
        ${ready.length > 0 && html`<button className="ghost" onClick=${markReady}>✅ ${t("scMark", { n: ready.length })}</button>`}
        <button className="ghost" title=${t("scCsvHint")} onClick=${importCsv}>📥 CSV</button>
        <button className="primary" onClick=${add}>＋ ${t("scAdd")}</button>
      </div>
      ${!list.length && html`<div className="empty big"><p>${t("scEmpty")}</p></div>`}
      <div className="sc-list">${shown.map(x => html`<div key=${x.id} className=${"sc-row scr-" + x.result}>
        <select value=${x.result} onChange=${e => save(x, { result: e.target.value })}>${RES.map(r => html`<option key=${r} value=${r}>${t("scr_" + r)}</option>`)}</select>
        <select value=${x.type} onChange=${e => save(x, { type: e.target.value })}>${TYPES.map(y => html`<option key=${y} value=${y}>${y}</option>`)}</select>
        <input defaultValue=${x.name} placeholder=${t("scName")} onBlur=${e => e.target.value !== x.name && save(x, { name: e.target.value })} />
        <input defaultValue=${x.value || ""} placeholder=${t("scValue")} onBlur=${e => e.target.value !== (x.value || "") && save(x, { value: e.target.value })} />
        <select value=${x.reqId || ""} title=${t("scReq")} onChange=${e => save(x, { reqId: e.target.value })}><option value="">✅ —</option>${reqs.map(r => html`<option key=${r.id} value=${r.id}>${[r.code, r.title].filter(Boolean).join(" ")}</option>`)}</select>
        <input defaultValue=${x.note || ""} placeholder=${t("scNote")} onBlur=${e => e.target.value !== (x.note || "") && save(x, { note: e.target.value })} />
        <button className="ghost sm danger" onClick=${async () => { if (await dialog.ask(t("deleteConfirm"))) await api.remove("simcases", x.id); }}>✕</button>
      </div>`)}</div>
    </div>`;
  }

  return {
    id: "simcases",
    order: 35,
    collections: ["simcases"],
    i18n: {
      sk: { scTab: "Simulácie", scAdd: "Prípad", scEmpty: "Zoznam simulačných prípadov (FRT, LFSM, Q(U)…) s výsledkom. Výsledky načítaš z CSV, ktoré zapíše tvoj PowerFactory skript (názov;výsledok;hodnota;poznámka). Prípad prepojíš s požiadavkou compliance – keď všetky prejdú, jedným klikom ju označíš ako splnenú.",
        scr_pending: "čaká", scr_pass: "vyhovel", scr_fail: "nevyhovel", scName: "Názov prípadu (napr. FRT 0,05 pu 150 ms)", scValue: "Hodnota / výsledok", scReq: "Dokazuje požiadavku", scNote: "Poznámka",
        scCsvHint: "Výsledky z CSV: názov;výsledok;hodnota;poznámka – rovnaký názov = aktualizácia", scImported: "Aktualizované {u}, nové {a}", scNone: "V súbore nie sú prípady", scMark: "Označiť splnené ({n})", scMarkQ: "Všetky prípady {n} požiadaviek vyhoveli – označiť ich v compliance ako splnené?", scByCases: "splnené podľa simulácií" },
      en: { scTab: "Simulations", scAdd: "Case", scEmpty: "List of simulation cases (FRT, LFSM, Q(U) …) with their result. Load the results from a CSV your PowerFactory script writes (name;result;value;note). Link a case to a compliance requirement – when all its cases pass, mark it as met with one click.",
        scr_pending: "pending", scr_pass: "pass", scr_fail: "fail", scName: "Case name (e.g. FRT 0.05 pu 150 ms)", scValue: "Value / result", scReq: "Proves the requirement", scNote: "Note",
        scCsvHint: "Results from a CSV: name;result;value;note – same name = update", scImported: "Updated {u}, new {a}", scNone: "No cases in the file", scMark: "Mark as met ({n})", scMarkQ: "All cases of {n} requirements passed – mark them as met in compliance?", scByCases: "met by simulations" },
    },
    projectTab: { order: 46, more: true, label: (d, p) => { const l = (d.simcases || []).filter(x => x.projectId === p.id); return `${t("scTab")} ${l.length ? l.filter(x => x.result === "pass").length + "/" + l.length : ""}`; }, view: SimTab },
    onProjectDelete: pid => api.where("simcases", "projectId", pid),
    css: `
.sc-list { display: flex; flex-direction: column; gap: 4px; }
.sc-row { display: grid; grid-template-columns: 110px 120px minmax(160px, 2fr) 1fr minmax(140px, 1.2fr) 1.2fr 28px; gap: 6px; align-items: center; padding: 4px 6px; border-radius: 8px; border-left: 3px solid var(--sc); content-visibility: auto; contain-intrinsic-size: auto 40px; }
.sc-row input, .sc-row select { min-width: 0; width: 100%; }
.scr-pending { --sc: var(--border); } .scr-pass { --sc: var(--ok); } .scr-fail { --sc: var(--late); }
@media (max-width: 1000px) { .sc-row { grid-template-columns: 1fr 1fr; padding: 8px; background: var(--card-2); } }`,
  };
};
