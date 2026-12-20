// "Task from an e-mail": a proposal made from the text Thunderbird just sent (rules at once, the optional local model a moment later).
// Nothing is created until the user clicks "Create task"; the mail text lives only in this dialog's state.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { t } from "../../core/i18n.js";
import { registry } from "../../core/registry.js";
import { fmtDate, todayIso } from "../../core/util.js";
import { normalizeMail, ruleMailTask, combineMailTask, aiMailTask } from "./mailtask.js";
import { projectState, detectLang, ruleReply, aiReply } from "./reply.js";

const SRC = { rules: "mtSrcRules", ai: "mtSrcAi", both: "mtSrcBoth", you: "mtSrcYou" };
const Src = ({ s }) => (s ? <small className={"mt-src " + s}>{s === "ai" ? "✨ " : s === "both" ? "✓ " : ""}{t(SRC[s])}</small> : null);

export function MailTask({ data, actions, close, ...payload }) {
  const mail = useMemo(() => normalizeMail(payload), []); // eslint-disable-line
  const projects = useMemo(() => data.projects.filter(p => p.status !== "done"), [data.projects]);
  const rule = useMemo(() => ruleMailTask(mail, data.projects), [mail, data.projects]);
  const [v, setV] = useState({ title: rule.title, projectId: rule.projectId, due: rule.due, summary: rule.summary });
  const [src, setSrc] = useState({ title: "rules", project: rule.projectId ? "rules" : "", due: rule.due ? "rules" : "", summary: "rules" });
  const [alt, setAlt] = useState("");
  const [ai, setAi] = useState({ st: "check" }); // check | busy | done | off | err
  const touched = useRef({});
  // reply draft (never sent – the user edits it and copies it into Thunderbird): { text, src, st: "busy"|"done"|"off"|"err", msg }
  const [mode, setMode] = useState(payload.mode === "reply" ? "reply" : "task");   // reply = only the reply draft is shown first, "task" button switches
  const [rep, setRep] = useState(null);
  const repEdited = useRef(false);
  const repRun = useRef(0);
  const set = (k, x) => { touched.current[k] = true; setV(s => ({ ...s, [k]: x })); setSrc(s => ({ ...s, [k === "projectId" ? "project" : k]: "you" })); };

  useEffect(() => {
    const f = e => e.key === "Escape" && close();
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, [close]);

  useEffect(() => {
    if (mode === "reply") return undefined;
    let live = true;
    (async () => {
      const ready = await registry.services.aiReady?.().catch(() => false);
      if (!live) return;
      if (!ready) return setAi({ st: "off" });
      setAi({ st: "busy" });
      try {
        const r = await aiMailTask(registry.services.aiAsk, mail, data.projects);
        if (!live) return;
        if (!r) return setAi({ st: "err", msg: t("mtAiNone") });
        const c = combineMailTask(rule, r);
        // the model only fills what the user has not touched yet
        setV(s => ({ title: touched.current.title ? s.title : c.title, summary: touched.current.summary ? s.summary : c.summary,
          projectId: touched.current.projectId ? s.projectId : c.projectId, due: touched.current.due ? s.due : c.due }));
        setSrc(s => ({ title: touched.current.title ? "you" : c.src.title, summary: touched.current.summary ? "you" : c.src.summary,
          project: touched.current.projectId ? "you" : c.src.project, due: touched.current.due ? "you" : c.src.due }));
        setAlt(c.altProjectId);
        setAi({ st: "done" });
      } catch (e) { if (live) setAi({ st: "err", msg: String(e?.message || e) }); }
    })();
    return () => { live = false; };
  }, [mode]); // eslint-disable-line

  const draft = async (pid = v.projectId) => {
    const run = ++repRun.current;
    const state = projectState(data, pid, todayIso());
    const lang = detectLang(mail.subject + " " + mail.text);
    repEdited.current = false;
    const ready = await registry.services.aiReady?.().catch(() => false);
    if (run !== repRun.current) return;
    setRep({ text: ruleReply(state, lang), src: "rules", st: ready ? "busy" : "off" });
    if (!ready) return;
    try {
      const text = await aiReply(registry.services.aiAsk, mail, state, lang);
      if (run !== repRun.current) return;
      if (!text) return setRep(r => ({ ...r, st: "err", msg: t("mtAiNone") }));
      setRep(r => (repEdited.current ? { ...r, st: "done" } : { text, src: "ai", st: "done" }));
    } catch (e) { if (run === repRun.current) setRep(r => ({ ...r, st: "err", msg: String(e?.message || e) })); }
  };
  useEffect(() => { if (payload.mode === "reply") draft(); }, []); // eslint-disable-line
  const copyReply = () => { navigator.clipboard?.writeText(rep.text); actions.toast("✓ " + t("mrCopied")); };

  const create = async () => {
    if (!v.title.trim()) return;
    await actions.saveTask({ title: v.title.trim(), projectId: v.projectId, due: v.due, status: "todo", priority: 2, notes: v.summary.trim(),
      mail: mail.hmid ? { hmid: mail.hmid, subject: mail.subject, from: mail.from } : null, order: Date.now() });
    actions.toast("✓ " + t("qaSaved") + ": " + v.title.trim());
    close();
  };
  const replyFirst = mode === "reply";
  const replyBlock = (
        <div className="mt-reply">
          {!rep ? <button className="ghost" onClick={() => draft()}>✉ {t("mrBtn")}</button> : <>
            <div className={"mt-ai " + (rep.st === "off" ? "off" : rep.st)}>
              {rep.st === "busy" && <>⏳ {t("mrBusy")}</>}
              {rep.st === "done" && <>✨ {t("mrDone")}</>}
              {rep.st === "off" && <>{t("mrOff")}</>}
              {rep.st === "err" && <>⚠ {t("aiErr", { msg: rep.msg || "" })} · {t("mrTemplate")}</>}
            </div>
            {replyFirst && (
              <label>{t("project")}
                <select value={v.projectId} onChange={e => { set("projectId", e.target.value); draft(e.target.value); }}>
                  <option value="">{t("noProject")}</option>
                  {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
            )}
            <label>{t("mrTitle")} <Src s={repEdited.current ? "you" : rep.src} />
              <textarea rows={8} value={rep.text} onChange={e => { repEdited.current = true; setRep(r => ({ ...r, text: e.target.value })); }} />
            </label>
            <div className="inline">
              <button className="primary sm" onClick={copyReply}>⧉ {t("mrCopy")}</button>
              <button className="ghost sm" disabled={rep.st === "busy"} title={t("mrAgainHint")} onClick={() => draft()}>↻ {t("mrAgain")}</button>
              <small className="muted">{t("mrNotSent")}</small>
            </div>
          </>}
        </div>
  );
  const altName = projects.find(p => p.id === alt)?.name;
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal mt-modal" onMouseDown={e => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}>{replyFirst ? <>✉️ {t("mrTitle")}</> : <>✉️ → ☑️ {t("mtTitle")}</>}</h2>
        <small className="muted mt-from">{mail.subject}{mail.from ? " · " + mail.from : ""}</small>
        {registry.textTools.filter(x => x.slot === "mail").map(x => (
          <x.view key={x.module + x.order} kind="mail" id="" title={mail.subject} text={mail.full || mail.text} projectId={v.projectId} data={data} actions={actions} />
        ))}
        {replyFirst && replyBlock}
        {!replyFirst && <>
        <div className={"mt-ai " + ai.st}>
          {ai.st === "busy" && <>⏳ {t("mtAiBusy")}</>}
          {ai.st === "done" && <>✨ {t("mtAiDone")}</>}
          {ai.st === "off" && <>{t("mtAiOff")}</>}
          {ai.st === "err" && <>⚠ {t("aiErr", { msg: ai.msg || "" })} · {t("mtRulesOnly")}</>}
        </div>
        <label>{t("mtTask")} <Src s={src.title} /><input autoFocus value={v.title} onChange={e => set("title", e.target.value)} onKeyDown={e => e.key === "Enter" && create()} /></label>
        <div className="form-grid">
          <label>{t("project")} <Src s={src.project} />
            <select value={v.projectId} onChange={e => set("projectId", e.target.value)}>
              <option value="">{t("noProject")}</option>
              {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            {altName && v.projectId !== alt && <small className="muted">{t("mtAiAlt", { p: altName })} <button className="ghost sm" onClick={() => set("projectId", alt)}>{t("mtUse")}</button></small>}
          </label>
          <label>{t("due")} <Src s={src.due} /><input type="date" value={v.due} onChange={e => set("due", e.target.value)} /></label>
        </div>
        {mail.dates.length > 0 && (
          <div className="mt-dates">
            <small className="muted">{t("mtDates")}</small>
            {mail.dates.map(d => <button key={d.date} className={"chip-btn" + (v.due === d.date ? " on" : "")} title={d.snippet} onClick={() => set("due", v.due === d.date ? "" : d.date)}>📅 {fmtDate(d.date)}</button>)}
          </div>
        )}
        <label>{t("mtSummary")} <Src s={src.summary} /><textarea rows={3} value={v.summary} onChange={e => set("summary", e.target.value)} /></label>
        </>}
        {!replyFirst && replyBlock}
        <small className="muted">{t("mtLocal")}</small>
        <div className="modal-foot">
          <span className="sp" />
          <button onClick={close}>{t("cancel")}</button>
          {replyFirst
            ? <button onClick={() => setMode("task")}>☑ {t("mrToTask")}</button>
            : <button className="primary" disabled={!v.title.trim()} onClick={create}>＋ {t("mtCreate")}</button>}
        </div>
      </div>
    </div>
  );
}
