// Contacts (client, TSO / DSO, inverter maker …) and questions to the client (RFI) – what you asked whom, since when
// you wait, reminder after N days, the answer. Both per project, contacts also as a page.
import { errText } from "../../core/errors.js";
import React, { useEffect, useState } from "react";
import { t, loc } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { todayIso, dtf } from "../../core/util.js";
import { ask } from "../../core/dialog.jsx";
import { composeMail } from "../../core/mail.js";
import { ProjectMark } from "../../core/ProjectMark.jsx";

const useEsc = close => useEffect(() => { const k = e => e.key === "Escape" && close(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [close]);
const FD = { day: "numeric", month: "numeric" };
const fd = iso => (iso ? dtf(FD).format(new Date(iso + "T12:00")) : "");
export const waitDays = r => (r.asked ? Math.floor((Date.now() - new Date(r.asked + "T12:00")) / 864e5) : 0);
export const RFI_DAYS = 7;
export const lateRfi = d => (d.rfi || []).filter(r => r.status !== "answered" && waitDays(r) >= (Number(d.settings?.rfiDays) || RFI_DAYS));

// ------------------------------------------------------------------------------------------- contacts
export function ContactEdit({ item, data, actions, close }) {
  useEsc(close);
  const [f, setF] = useState({ name: "", company: "", role: "", email: "", phone: "", note: "", projectIds: [], ...item });
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const save = async () => { if (!f.name.trim() && !f.email.trim()) return; await api.save("contacts", f); await actions.refresh(); close(); };
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal" onMouseDown={e => e.stopPropagation()}>
        <input className="modal-title" autoFocus placeholder={t("ctName")} value={f.name} onChange={e => set("name", e.target.value)} onKeyDown={e => e.key === "Enter" && save()} />
        <div className="form-grid">
          <label>{t("ctCompany")}<input value={f.company} onChange={e => set("company", e.target.value)} /></label>
          <label>{t("ctRole")}<input value={f.role} placeholder={t("ctRolePh")} onChange={e => set("role", e.target.value)} /></label>
          <label>E-mail<input type="email" value={f.email} onChange={e => set("email", e.target.value)} /></label>
          <label>{t("ctPhone")}<input value={f.phone} onChange={e => set("phone", e.target.value)} /></label>
        </div>
        <div className="ct-projs">
          <small className="muted">{t("projects")}:</small>
          {data.projects.filter(p => p.status !== "done" || f.projectIds.includes(p.id)).map(p => (
            <label key={p.id} className={"chip ct-pc" + (f.projectIds.includes(p.id) ? " on" : "")}>
              <input type="checkbox" checked={f.projectIds.includes(p.id)} onChange={e => set("projectIds", e.target.checked ? [...f.projectIds, p.id] : f.projectIds.filter(x => x !== p.id))} />
              <ProjectMark p={p} />{p.name}
            </label>
          ))}
        </div>
        <textarea rows={3} placeholder={t("ctNote")} value={f.note} onChange={e => set("note", e.target.value)} />
        <div className="modal-foot">
          {f.id && <button className="danger" onClick={async () => { if (await ask(t("deleteConfirm"))) { await api.remove("contacts", f.id); await actions.refresh(); close(); } }}>{t("delete")}</button>}
          <span className="sp" /><button onClick={close}>{t("cancel")}</button><button className="primary" onClick={save}>{t("save")}</button>
        </div>
      </div>
    </div>
  );
}

function ContactRow({ c, data, actions, project }) {
  // the number / address itself is the button that copies it
  const copy = value => (
    <button className="ghost sm ct-copy" title={t("ctCopy", { v: value })} onClick={async e => {
      e.stopPropagation();
      try { await navigator.clipboard.writeText(value); actions.toast("✓ " + t("ctCopied", { v: value })); } catch (err) { actions.toast("⚠ " + errText(err)); }
    }}><span>{value}</span> ⧉</button>
  );
  return (
    <div className="ct-row" onClick={() => actions.open("contactEdit", { item: c })}>
      <span className="ct-av">{(c.name || c.email || "?").trim().split(/\s+/).map(w => w[0]).slice(0, 2).join("").toUpperCase()}</span>
      <span className="ct-tx"><b>{c.name || c.email}</b><small>{[c.role, c.company].filter(Boolean).join(" · ")}</small></span>
      {c.phone && copy(c.phone)}
      {c.email && copy(c.email)}
      {c.phone && <a className="ct-call" href={"tel:" + c.phone.replace(/\s/g, "")} title={t("ctCall")} onClick={e => e.stopPropagation()}>📞</a>}
      {c.email && <button className="ghost sm" title={t("ctMail")} onClick={e => { e.stopPropagation(); composeMail(actions, { to: [c.email], subject: project ? project.name + " – " : "" }); }}>✉</button>}
    </div>
  );
}

export function ProjectContacts({ data, actions, project }) {
  const list = (data.contacts || []).filter(c => (c.projectIds || []).includes(project.id));
  return (
    <section className="panel">
      <h2>👥 {t("ctTitle")} <em>{list.length}</em><span className="sp" /><button className="ghost sm" onClick={() => actions.open("contactEdit", { item: { projectIds: [project.id] } })}>＋</button></h2>
      <div className="ct-list">{list.map(c => <ContactRow key={c.id} c={c} data={data} actions={actions} project={project} />)}</div>
      {!list.length && <p className="muted">{t("ctEmpty")}</p>}
    </section>
  );
}

export default function ContactsPage({ data, actions }) {
  const [q, setQ] = useState("");
  const list = (data.contacts || []).filter(c => !q || `${c.name} ${c.company} ${c.role} ${c.email} ${c.note}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => String(a.company || "").localeCompare(String(b.company || "")) || String(a.name).localeCompare(String(b.name)));
  const groups = list.reduce((a, c) => ((a[c.company || "—"] ||= []).push(c), a), {});
  return (
    <div className="page">
      <div className="page-head"><h1>{t("ctTitle")}</h1><input value={q} placeholder={t("search")} onChange={e => setQ(e.target.value)} /><span className="sp" />
        <button className="primary" onClick={() => actions.open("contactEdit", { item: {} })}>＋ {t("ctNew")}</button></div>
      {Object.entries(groups).map(([co, cs]) => (
        <section key={co} className="panel">
          <h2>{co} <em>{cs.length}</em></h2>
          <div className="ct-list">{cs.map(c => <ContactRow key={c.id} c={c} data={data} actions={actions} />)}</div>
        </section>
      ))}
      {!list.length && <div className="empty big"><img src="./cat.svg" alt="" /><p>{t("ctEmpty")}</p></div>}
    </div>
  );
}

// ------------------------------------------------------------------------------------------- RFI
export function RfiEdit({ item, data, actions, close }) {
  useEsc(close);
  const [f, setF] = useState({ question: "", to: "", asked: todayIso(), status: "open", answer: "", ...item });
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const contacts = (data.contacts || []).filter(c => !f.projectId || (c.projectIds || []).includes(f.projectId));
  const save = async () => { if (!f.question.trim()) return; await api.save("rfi", { ...f, answered: f.status === "answered" ? f.answered || todayIso() : "" }); await actions.refresh(); close(); };
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal" onMouseDown={e => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}>❓ {f.id ? t("rfiEdit") : t("rfiNew")}</h2>
        <textarea autoFocus rows={3} placeholder={t("rfiQ")} value={f.question} onChange={e => set("question", e.target.value)} />
        <div className="form-grid">
          <label>{t("project")}<select value={f.projectId || ""} onChange={e => set("projectId", e.target.value)}><option value="">{t("noProject")}</option>{data.projects.filter(p => p.status !== "done" || p.id === f.projectId).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label>{t("rfiTo")}<input list="rfi-to" value={f.to} onChange={e => set("to", e.target.value)} /><datalist id="rfi-to">{contacts.map(c => <option key={c.id} value={c.email || c.name}>{c.name}</option>)}</datalist></label>
          <label>{t("rfiAsked")}<input type="date" value={f.asked} onChange={e => set("asked", e.target.value)} /></label>
          <label>{t("status")}<select value={f.status} onChange={e => set("status", e.target.value)}><option value="open">{t("rfiOpen")}</option><option value="answered">{t("rfiAnswered")}</option></select></label>
        </div>
        {f.status === "answered" && <textarea rows={3} placeholder={t("rfiAnswer")} value={f.answer} onChange={e => set("answer", e.target.value)} />}
        <div className="modal-foot">
          {f.id && <button className="danger" onClick={async () => { if (await ask(t("deleteConfirm"))) { await api.remove("rfi", f.id); await actions.refresh(); close(); } }}>{t("delete")}</button>}
          {f.status !== "answered" && <button className="ghost" onClick={() => composeMail(actions, { to: /@/.test(f.to) ? [f.to] : [], subject: `${data.projects.find(p => p.id === f.projectId)?.name || ""} – ${t("rfiSubj")}`, body: f.question })}>✉ {t("rfiMail")}</button>}
          <span className="sp" /><button onClick={close}>{t("cancel")}</button><button className="primary" onClick={save}>{t("save")}</button>
        </div>
      </div>
    </div>
  );
}

function RfiRow({ r, data, actions, showProject }) {
  const p = data.projects.find(x => x.id === r.projectId);
  const w = waitDays(r);
  const late = r.status !== "answered" && w >= (Number(data.settings?.rfiDays) || RFI_DAYS);
  return (
    <div className={"rfi-row" + (r.status === "answered" ? " done" : "")} onClick={() => actions.open("rfiEdit", { item: r })}>
      <span className="rfi-st">{r.status === "answered" ? "✓" : "?"}</span>
      <span className="rfi-tx"><b>{r.question.split("\n")[0]}</b><small>{showProject && p ? p.name + " · " : ""}{r.to || "—"} · {fd(r.asked)}{r.status === "answered" ? " → " + fd(r.answered) : ""}</small></span>
      {r.status !== "answered" && <span className={"badge" + (late ? " rfi-late" : "")}>{t("rfiWait", { n: w })}</span>}
    </div>
  );
}

export function ProjectRfi({ data, actions, project }) {
  const all = (data.rfi || []).filter(r => r.projectId === project.id);
  const [showDone, setShowDone] = useState(false);
  const list = all.filter(r => showDone || r.status !== "answered").sort((a, b) => (a.status === "answered") - (b.status === "answered") || String(a.asked).localeCompare(String(b.asked)));
  const done = all.length - all.filter(r => r.status !== "answered").length;
  return (
    <section className="panel">
      <h2>❓ {t("rfiTitle")} <em>{all.length - done}</em><span className="sp" /><button className="ghost sm" onClick={() => actions.open("rfiEdit", { item: { projectId: project.id } })}>＋</button></h2>
      <div className="rfi-list">{list.map(r => <RfiRow key={r.id} r={r} data={data} actions={actions} />)}</div>
      {!all.length && <p className="muted">{t("rfiEmpty")}</p>}
      {done > 0 && <button className="ghost sm" onClick={() => setShowDone(s => !s)}>{showDone ? "▴" : "▾"} {t("rfiDone", { n: done })}</button>}
    </section>
  );
}

export function TodayRfi({ data, actions }) {
  const late = lateRfi(data);
  if (!late.length) return null;
  return (
    <section className="panel">
      <h2>❓ {t("rfiLateT")} <em>{late.length}</em></h2>
      <div className="rfi-list">{late.map(r => <RfiRow key={r.id} r={r} data={data} actions={actions} showProject />)}</div>
    </section>
  );
}
