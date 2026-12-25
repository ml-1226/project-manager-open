// Compliance checklist per project: grid-code requirements with status (open / OK / not met / simulation pending / n/a),
// reference to the standard + page (opens the PDF right there), note. Start from a template (RfG PPM, G99) or add your own.
import React, { useMemo, useRef, useState } from "react";
import { t, loc, getLang } from "../../core/i18n.js";
import { registry } from "../../core/registry.js";
import { combine, fitOptions } from "../../core/suggest.js";
import { SugChip, SugRun, useAiReady } from "../../core/suggest.jsx";
import { standardOf } from "../library/stdnames.js";
import { api } from "../../core/api.js";
import { ask } from "../../core/dialog.jsx";
import Menu from "../../core/Menu.jsx";
import { mainFile } from "../library/Library.jsx";
import { ExplainRef } from "../library/ExplainRef.jsx";

/** what is explained for a requirement: its reference ("RfG Art. 13(1)"), else its title */
const clauseText = x => String(x.ref || "").trim() || String(x.title || "").trim();
export const CST = ["open", "sim", "ok", "nok", "na"];
const sk = () => loc() === "sk-SK";
const G = k => ({ f: sk() ? "Frekvencia" : "Frequency", r: "FRT", v: sk() ? "Napätie a jalový výkon" : "Voltage and reactive power", o: sk() ? "Ostatné" : "Other" })[k];
// templates: [group, code, title, reference]
const TPL = {
  rfg: () => [
    [G("f"), "F1", sk() ? "Frekvenčné rozsahy a doba prevádzky" : "Frequency ranges and operating times", "RfG Art. 13(1)"],
    [G("f"), "F2", "ROCOF withstand", "RfG Art. 13(1)(b)"],
    [G("f"), "F3", "LFSM-O", "RfG Art. 13(2)"],
    [G("f"), "F4", sk() ? "Konštantný výkon pri zmene frekvencie" : "Constant output at frequency change", "RfG Art. 13(3)"],
    [G("f"), "F5", "LFSM-U (Type C/D)", "RfG Art. 15(2)(c)"],
    [G("f"), "F6", "FSM (Type C/D)", "RfG Art. 15(2)(d)"],
    [G("r"), "R1", "Fault ride through (LVRT)", "RfG Art. 14(3)"],
    [G("r"), "R2", sk() ? "Obnova činného výkonu po poruche" : "Post-fault active power recovery", "RfG Art. 20(3)"],
    [G("r"), "R3", sk() ? "Rýchly prúd do poruchy" : "Fast fault current injection", "RfG Art. 20(2)(b)"],
    [G("v"), "V1", sk() ? "Napäťové rozsahy" : "Voltage ranges", "RfG Art. 16(2) / NC"],
    [G("v"), "V2", sk() ? "Jalový výkon – P-Q / U-Q diagram" : "Reactive capability – P-Q / U-Q", "RfG Art. 21(3)"],
    [G("v"), "V3", sk() ? "Režimy riadenia: Q(U), PF, Q setpoint" : "Control modes: Q(U), PF, Q setpoint", "RfG Art. 21(3)(d)"],
    [G("o"), "O1", sk() ? "Diaľkové obmedzenie činného výkonu" : "Remote active power reduction", "RfG Art. 14(2)"],
    [G("o"), "O2", sk() ? "Modely (RMS / EMT) a ich validácia" : "Models (RMS / EMT) and validation", "RfG Art. 15(6)(c)"],
    [G("o"), "O3", sk() ? "Kvalita napätia / harmonické" : "Power quality / harmonics", "NC / IEC 61000-3-6"],
  ],
  g99: () => [
    [G("f"), "F1", "Frequency range and ROCOF withstand", "G99 – PGM"],
    [G("f"), "F2", "LFSM-O", "G99 – PGM Type B–D"],
    [G("f"), "F3", "LFSM-U, FSM (Type C/D)", "G99 – PGM Type C–D"],
    [G("r"), "R1", "Fault ride through", "G99 – PGM Type B–D"],
    [G("r"), "R2", "Fast fault current injection", "G99 – PPM"],
    [G("v"), "V1", "Reactive capability (P-Q)", "G99 – PPM Type B–D"],
    [G("v"), "V2", "Voltage control Q(U) / PF / Q setpoint", "G99 – PPM"],
    [G("v"), "V3", "Voltage step change / flicker", "G99 / P28"],
    [G("o"), "O1", "Harmonics", "G5/5"],
    [G("o"), "O2", "Protection settings (LoM, over/under V & f)", "G99 – Protection"],
    [G("o"), "O3", "Simulation studies & models", "G99 – Compliance"],
    [G("o"), "O4", "Compliance tests / commissioning", "G99 – Compliance"],
  ],
};

export function ComplianceTab({ data, actions, project }) {
  const list = useMemo(() => (data.compliance || []).filter(x => x.projectId === project.id).sort((a, b) => (a.order || 0) - (b.order || 0)), [data.compliance, project.id]);
  const [sf, setSf] = useState("");
  const shown = list.filter(x => !sf || (x.status || "open") === sf);
    const cnt = s => list.filter(x => (x.status || "open") === s).length;
  const done = list.filter(x => ["ok", "na"].includes(x.status)).length;
  const save = (x, o) => api.save("compliance", { ...x, ...o });
  const addTpl = async k => {
    let order = Math.max(0, ...list.map(x => x.order || 0));
    await api.upsert("compliance", TPL[k]().map(([group, code, title, ref]) => ({ projectId: project.id, group, code, title, ref, status: "open", note: "", order: ++order })));
    actions.refresh();
  };
  const add = async group => { await api.save("compliance", { projectId: project.id, group: group || "", code: "", title: "", ref: "", status: "open", order: Date.now() }); actions.refresh(); };
  const stds = (data.standards || []).filter(s => (s.projectIds || []).includes(project.id) || true).sort((a, b) => String(a.code).localeCompare(String(b.code)));
  // ---- standard assignment: designation in the requirement text → library entry (rules); the local AI picks for the rest. Suggestions only. ----
  const aiOn = useAiReady();
  const libs = (data.standards || []).map(s => ({ id: s.id, code: s.code || s.title || "" }));
  const stdName = id => { const s = (data.standards || []).find(y => y.id === id); return s ? (s.code || s.title) : ""; };
  const [by, setBy] = useState("topic");           // grouping: topic | standard
  const [sug, setSug] = useState({});               // requirement id → { id (stdId), conf, src, label }
  const [run, setRun] = useState(null);
  const [aiErr, setAiErr] = useState("");
  const [xr, setXr] = useState(null);               // requirement id whose clause is explained (❔)
  const stop = useRef({ v: false });
  const textOf = x => `${x.code} ${x.title} ${x.ref}`;
  const open0 = list.filter(x => !x.stdId);
  const suggestStds = async () => {
    setAiErr("");
    const rules = Object.fromEntries(open0.map(x => { const r = standardOf(textOf(x), libs); return [x.id, r && { id: r.id, score: 2 }]; }));
    const first = {};
    for (const x of open0) { const c = combine(rules[x.id], null); if (c) first[x.id] = { ...c, label: stdName(c.id) }; }
    setSug(first);
    const rest = open0.filter(x => !first[x.id]);
    if (!aiOn || !rest.length || !libs.length) return;
    stop.current = { v: false }; setRun({ i: 0, n: rest.length });
    const mine = new Set((data.standards || []).filter(s => (s.projectIds || []).includes(project.id)).map(s => s.id));
    const ranked = [...libs.filter(l => mine.has(l.id)), ...libs.filter(l => !mine.has(l.id))].map(l => l.id);   // the project's own standards first when the list is cut
    const all = (data.standards || []).map(s => ({ id: s.id, label: s.code || s.title || "—", hint: s.code ? s.title : "" }));
    const { options } = fitOptions(all, ranked, 30);
    const lang = getLang();
    try {
      await registry.services.aiSortAll(rest, x => ({
        task: "Decide which standard / grid code from the list a compliance requirement of a grid-connection study comes from. Judge only by the designation or topic written in the requirement; if the requirement does not point to one of the listed standards, answer 0.",
        fields: [{ key: "standard", title: "standards of the project library", options }], lang,
        item: { kind: "requirement", fields: { group: x.group, code: x.code, requirement: x.title, reference: x.ref } },
      }), {
        stop: stop.current, onProgress: (i, n) => setRun({ i, n }),
        onResult: (x, r) => { const c = combine(null, r && r.values.standard !== null ? { id: r.values.standard, certainty: r.certainty } : null); setSug(m => ({ ...m, [x.id]: c && { ...c, label: stdName(c.id) } })); },
      });
    } catch (e) { setAiErr(String(e?.message || e)); }
    setRun(null);
  };
  const accept = async x => { await save(x, { stdId: sug[x.id].id }); setSug(m => { const n = { ...m }; delete n[x.id]; return n; }); };
  const nHigh = list.filter(x => !x.stdId && sug[x.id]?.conf === "high").length;
  const acceptHigh = async () => {
    const ups = list.filter(x => !x.stdId && sug[x.id]?.conf === "high").map(x => ({ id: x.id, stdId: sug[x.id].id }));
    if (ups.length) { await api.upsert("compliance", ups); actions.refresh(); setSug(m => Object.fromEntries(Object.entries(m).filter(([id]) => !ups.some(u => u.id === id)))); }
  };
  const openRef = x => {
    const s = (data.standards || []).find(y => y.id === x.stdId);
    const f = s && mainFile(s);
    if (f) actions.open("pdfAt", { path: f.path, page: Number(x.page) || 1, title: `${s.code} – ${x.title}` });
  };
  const gOf = x => (by === "std" ? (x.stdId ? stdName(x.stdId) : "") : x.group || "");
  const groups = [...new Set(shown.map(gOf))];
  return (
    <div className="cp">
      <div className="cp-head">
        <div className="cp-prog"><b>{done}/{list.length}</b><div className="prog"><i style={{ width: `${list.length ? (100 * done) / list.length : 0}%` }} /></div></div>
        <div className="seg">
          <button className={!sf ? "on" : ""} onClick={() => setSf("")}>{t("all")}</button>
          {CST.map(s => <button key={s} className={sf === s ? "on" : ""} onClick={() => setSf(sf === s ? "" : s)}>{t("cs_" + s)} {cnt(s) || ""}</button>)}
        </div>
        <span className="sp" />
        <div className="seg" title={t("csBy")}>
          <button className={by === "topic" ? "on" : ""} onClick={() => setBy("topic")}>{t("csByTopic")}</button>
          <button className={by === "std" ? "on" : ""} onClick={() => setBy("std")}>{t("csByStd")}</button>
        </div>
        {open0.length > 0 && !run && <button className="ghost" title={aiOn ? t("csSugAiHint") : t("csSugHint")} onClick={suggestStds}>{aiOn ? "✨" : "💡"} {t("csSug", { n: open0.length })}</button>}
        {nHigh > 0 && <button onClick={acceptHigh}>✓ {t("isAcceptHigh", { n: nHigh })}</button>}
        <SugRun run={run} onStop={() => (stop.current.v = true)} />
        <Menu className="ghost" label={"📋 " + t("csTpl") + " ▾"} items={() => [{ label: "NC RfG – PPM (Type B–D)", onClick: () => addTpl("rfg") }, { label: "G99 – PPM (Type B–D)", onClick: () => addTpl("g99") }]} align="right" />
        <button className="primary" onClick={() => add("")}>＋ {t("csAdd")}</button>
      </div>
      {aiErr && <p className="warn-note">⚠ {t("aiErr", { msg: aiErr })}</p>}
      {!list.length && <div className="empty big"><p>{t("csEmpty")}</p></div>}
      {groups.map(g => (
        <section key={g} className="panel cp-group">
          <h2>{g || (by === "std" ? t("csNoStd") : "—")} <em>{shown.filter(x => gOf(x) === g).length}</em><span className="sp" />{by === "topic" && <button className="ghost sm" onClick={() => add(g)}>＋</button>}</h2>
          {shown.filter(x => gOf(x) === g).map(x => (
            <React.Fragment key={x.id}>
            <div className={"cp-row cs-" + (x.status || "open")}>
              <select className="cp-st" value={x.status || "open"} onChange={e => save(x, { status: e.target.value })}>{CST.map(s => <option key={s} value={s}>{t("cs_" + s)}</option>)}</select>
              <input className="cp-code" defaultValue={x.code} placeholder="#" onBlur={e => e.target.value !== x.code && save(x, { code: e.target.value })} />
              <input className="cp-title" defaultValue={x.title} placeholder={t("csReq")} onBlur={e => e.target.value !== x.title && save(x, { title: e.target.value })} />
              <input className="cp-ref" defaultValue={x.ref} placeholder={t("csRef")} onBlur={e => e.target.value !== x.ref && save(x, { ref: e.target.value })} />
              <select className="cp-std" value={x.stdId || ""} title={t("csStd")} onChange={e => save(x, { stdId: e.target.value })}>
                <option value="">📚 —</option>{stds.map(s => <option key={s.id} value={s.id}>{s.code || s.title}</option>)}
              </select>
              <input className="cp-page" defaultValue={x.page || ""} placeholder={t("csPage")} inputMode="numeric" onBlur={e => e.target.value !== (x.page || "") && save(x, { page: e.target.value })} />
              <span className="cp-act">
                <button className="ghost sm" disabled={!x.stdId} title={t("csOpen")} onClick={() => openRef(x)}>📖</button>
                <button className={"ghost sm" + (xr === x.id ? " on" : "")} title={t("csExplain")} aria-label={t("csExplain")} aria-pressed={xr === x.id} onClick={() => setXr(xr === x.id ? null : x.id)}>❔</button>
              </span>
              <input className="cp-note" defaultValue={x.note} placeholder={t("csNote")} onBlur={e => e.target.value !== x.note && save(x, { note: e.target.value })} />
              <button className="ghost sm danger" title={t("delete")} onClick={async () => { if (await ask(t("deleteConfirm"))) { await api.remove("compliance", x.id); actions.refresh(); } }}>✕</button>
            </div>
            {xr === x.id && <div className="cp-xr"><ExplainRef key={x.id + (x.ref || "")} data={data} actions={actions} initial={clauseText(x)} stdId={x.stdId || ""} auto onClose={() => setXr(null)} /></div>}
            {!x.stdId && sug[x.id] && <div className="cp-sug"><span className="muted">📚 {t("csSugFor")}</span> <SugChip s={sug[x.id]} onAccept={() => accept(x)} /></div>}
            </React.Fragment>
          ))}
        </section>
      ))}
    </div>
  );
}

export function ComplianceCard({ data, project }) {
  const list = (data.compliance || []).filter(x => x.projectId === project.id);
  if (!list.length) return null;
  const ok = list.filter(x => ["ok", "na"].includes(x.status)).length, nok = list.filter(x => x.status === "nok").length;
  return <div className="pcard-stats"><span>✅ {t("csShort")} {ok}/{list.length}{nok ? <b className="late"> · {nok} {t("cs_nok")}</b> : ""}</span></div>;
}
