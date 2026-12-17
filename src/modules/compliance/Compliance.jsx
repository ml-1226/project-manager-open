// Compliance checklist per project: grid-code requirements with status (open / OK / not met / simulation pending / n/a),
// reference to the standard + page (opens the PDF right there), note. Start from a template (RfG PPM, G99) or add your own.
import React, { useMemo, useState } from "react";
import { t, loc } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { ask } from "../../core/dialog.jsx";
import Menu from "../../core/Menu.jsx";
import { mainFile } from "../library/Library.jsx";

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
  const groups = [...new Set(shown.map(x => x.group || ""))];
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
  const openRef = x => {
    const s = (data.standards || []).find(y => y.id === x.stdId);
    const f = s && mainFile(s);
    if (f) actions.open("pdfAt", { path: f.path, page: Number(x.page) || 1, title: `${s.code} – ${x.title}` });
  };
  return (
    <div className="cp">
      <div className="cp-head">
        <div className="cp-prog"><b>{done}/{list.length}</b><div className="prog"><i style={{ width: `${list.length ? (100 * done) / list.length : 0}%` }} /></div></div>
        <div className="seg">
          <button className={!sf ? "on" : ""} onClick={() => setSf("")}>{t("all")}</button>
          {CST.map(s => <button key={s} className={sf === s ? "on" : ""} onClick={() => setSf(sf === s ? "" : s)}>{t("cs_" + s)} {cnt(s) || ""}</button>)}
        </div>
        <span className="sp" />
        <Menu className="ghost" label={"📋 " + t("csTpl") + " ▾"} items={() => [{ label: "NC RfG – PPM (Type B–D)", onClick: () => addTpl("rfg") }, { label: "G99 – PPM (Type B–D)", onClick: () => addTpl("g99") }]} align="right" />
        <button className="primary" onClick={() => add("")}>＋ {t("csAdd")}</button>
      </div>
      {!list.length && <div className="empty big"><p>{t("csEmpty")}</p></div>}
      {groups.map(g => (
        <section key={g} className="panel cp-group">
          <h2>{g || "—"} <em>{shown.filter(x => (x.group || "") === g).length}</em><span className="sp" /><button className="ghost sm" onClick={() => add(g)}>＋</button></h2>
          {shown.filter(x => (x.group || "") === g).map(x => (
            <div key={x.id} className={"cp-row cs-" + (x.status || "open")}>
              <select className="cp-st" value={x.status || "open"} onChange={e => save(x, { status: e.target.value })}>{CST.map(s => <option key={s} value={s}>{t("cs_" + s)}</option>)}</select>
              <input className="cp-code" defaultValue={x.code} placeholder="#" onBlur={e => e.target.value !== x.code && save(x, { code: e.target.value })} />
              <input className="cp-title" defaultValue={x.title} placeholder={t("csReq")} onBlur={e => e.target.value !== x.title && save(x, { title: e.target.value })} />
              <input className="cp-ref" defaultValue={x.ref} placeholder={t("csRef")} onBlur={e => e.target.value !== x.ref && save(x, { ref: e.target.value })} />
              <select className="cp-std" value={x.stdId || ""} title={t("csStd")} onChange={e => save(x, { stdId: e.target.value })}>
                <option value="">📚 —</option>{stds.map(s => <option key={s.id} value={s.id}>{s.code || s.title}</option>)}
              </select>
              <input className="cp-page" defaultValue={x.page || ""} placeholder={t("csPage")} inputMode="numeric" onBlur={e => e.target.value !== (x.page || "") && save(x, { page: e.target.value })} />
              <button className="ghost sm" disabled={!x.stdId} title={t("csOpen")} onClick={() => openRef(x)}>📖</button>
              <input className="cp-note" defaultValue={x.note} placeholder={t("csNote")} onBlur={e => e.target.value !== x.note && save(x, { note: e.target.value })} />
              <button className="ghost sm danger" title={t("delete")} onClick={async () => { if (await ask(t("deleteConfirm"))) { await api.remove("compliance", x.id); actions.refresh(); } }}>✕</button>
            </div>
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
