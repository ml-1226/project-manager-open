// ⏱ Scheduler of scripts (overlay "scriptJobs"): jobs that run a script daily or when a file appears / changes in a folder.
import { dtf } from "../../core/util.js";
import React, { useEffect, useMemo, useState } from "react";
import { t, loc } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { ask } from "../../core/dialog.jsx";
import PathField from "../../core/PathField.jsx";
import { Form } from "./Scripts.jsx";
import { listScripts, valuesOf } from "./runner.js";
import { bindOf } from "./bind.js";
import { JOBS, STATE, runJob } from "./scheduler.js";
import "./jobs.css";

const WHEN = { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" };
const when = ms => (ms ? dtf(WHEN).format(new Date(ms)) : "—");
const blank = () => ({ id: "j" + Math.random().toString(36).slice(2, 8), name: "", script: "", kind: "daily", time: "07:30", weekdays: true, folder: "", pattern: "*.csv", project: "", vals: {}, on: true });

export default function Jobs({ data, actions, close }) {
  const [jobs, setJobs] = useState(null);
  const [state, setState] = useState({});
  const [scripts, setScripts] = useState([]);
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState({});
  const load = async () => {
    setJobs((await api.readDoc(JOBS).catch(() => null))?.jobs || []);
    setState((await api.readDoc(STATE).catch(() => null)) || {});
  };
  useEffect(() => { load(); listScripts().then(l => setScripts(l.filter(s => !/^pf$/.test(s.parsed.meta.runtime?.a || "")))).catch(() => {}); const h = setInterval(load, 5000); return () => clearInterval(h); }, []); // eslint-disable-line
  useEffect(() => { const k = e => e.key === "Escape" && !edit && close(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [close, edit]);
  const save = async list => { setJobs(list); await api.writeDoc(JOBS, { jobs: list }); };
  const nameOf = id => scripts.find(s => s.id === id)?.parsed.meta.name || id || "—";
  const runNow = async j => { setBusy(b => ({ ...b, [j.id]: true })); await runJob(j, actions, data); setBusy(b => ({ ...b, [j.id]: false })); load(); };
  const remove = async j => { if (await ask(t("jbDelQ", { name: j.name || nameOf(j.script) }), { danger: true })) save(jobs.filter(x => x.id !== j.id)); };
  const desc = j => (j.kind === "watch" ? `📂 ${j.pattern || "*"} → ${j.folder || "?"}` : `🕒 ${j.time}${j.weekdays ? " · " + t("jbWeekdays") : ""}`);

  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal jb" onMouseDown={e => e.stopPropagation()}>
        <div className="inline"><h2 style={{ margin: 0 }}>⏱ {t("jbTitle")}</h2><span className="sp" /><button className="ghost" onClick={close}>✕</button></div>
        <p className="muted jb-note">{t("jbNote")}</p>
        {edit ? <JobEditor init={edit} scripts={scripts} data={data} onCancel={() => setEdit(null)} onSave={async j => { await save(jobs.some(x => x.id === j.id) ? jobs.map(x => (x.id === j.id ? j : x)) : [...jobs, j]); setEdit(null); }} /> : (
          <>
            {jobs && !jobs.length && <p className="muted">{t("jbNone")}</p>}
            <div className="jb-list">
              {(jobs || []).map(j => {
                const st = state[j.id]?.last;
                return (
                  <div key={j.id} className={"jb-row" + (j.on === false ? " off" : "")}>
                    <label className="check jb-on" title={t("jbOn")}><input type="checkbox" checked={j.on !== false} onChange={e => save(jobs.map(x => (x.id === j.id ? { ...x, on: e.target.checked } : x)))} /></label>
                    <div className="jb-main">
                      <b>{j.name || nameOf(j.script)}</b>
                      <small className="muted">{nameOf(j.script)} · {desc(j)}{j.project ? " · 📁 " + (data.projects.find(p => p.id === j.project)?.name || "") : ""}</small>
                      {st && <small className={st.ok ? "jb-ok" : "jb-bad"} title={st.msg}>{st.ok ? "✓" : "⚠"} {when(st.at)} – {st.msg}</small>}
                    </div>
                    <button className="sm" disabled={busy[j.id]} title={t("jbRunNow")} onClick={() => runNow(j)}>{busy[j.id] ? "⏳" : "▶"}</button>
                    <button className="ghost sm" title={t("edit")} onClick={() => setEdit(j)}>✎</button>
                    <button className="ghost sm danger" title={t("delete")} onClick={() => remove(j)}>🗑</button>
                  </div>
                );
              })}
            </div>
            <div className="inline"><button className="primary" onClick={() => setEdit(blank())}>＋ {t("jbNew")}</button></div>
          </>
        )}
      </div>
    </div>
  );
}

function JobEditor({ init, scripts, data, onSave, onCancel }) {
  const [j, setJ] = useState(init);
  const set = p => setJ(x => ({ ...x, ...p }));
  const s = scripts.find(x => x.id === j.script);
  const form = useMemo(() => {
    if (!s) return null;
    const bound = j.project ? bindOf(data, j.project, s.id)?.vals : null;
    return valuesOf(s.content, s.file, { ...(bound || {}), ...j.vals });
  }, [s?.id, j.project, j.vals]); // eslint-disable-line
  const ok = j.script && (j.kind === "daily" ? /^\d{1,2}:\d{2}$/.test(j.time) : !!j.folder);
  return (
    <div className="jb-edit">
      <label>{t("jbName")}<input value={j.name} placeholder={s?.parsed.meta.name || ""} onChange={e => set({ name: e.target.value })} /></label>
      <label>{t("jbScript")}
        <select value={j.script} onChange={e => set({ script: e.target.value, vals: {} })}>
          <option value="">{t("bkPick")}</option>
          {scripts.map(x => <option key={x.id} value={x.id}>{x.parsed.meta.icon} {x.parsed.meta.name}</option>)}
        </select>
      </label>
      <div className="jb-kind">
        <label className="check"><input type="radio" checked={j.kind === "daily"} onChange={() => set({ kind: "daily" })} /> 🕒 {t("jbDaily")}</label>
        <label className="check"><input type="radio" checked={j.kind === "watch"} onChange={() => set({ kind: "watch" })} /> 📂 {t("jbWatch")}</label>
      </div>
      {j.kind === "daily" ? (
        <div className="inline">
          <label className="inl">{t("jbTime")}<input type="time" value={j.time} onChange={e => set({ time: e.target.value })} /></label>
          <label className="check"><input type="checkbox" checked={!!j.weekdays} onChange={e => set({ weekdays: e.target.checked })} /> {t("jbWeekdays")}</label>
          <small className="muted">{t("jbMissed")}</small>
        </div>
      ) : (
        <div className="jb-watch">
          <label>{t("jbFolder")}<PathField type="folder" value={j.folder} onChange={v => set({ folder: v })} /></label>
          <label>{t("jbPattern")}<input value={j.pattern} onChange={e => set({ pattern: e.target.value })} /></label>
          <small className="muted">{t("jbWatchNote")}</small>
        </div>
      )}
      {data.projects.length > 0 && (
        <label>📁 {t("jbProject")}
          <select value={j.project} onChange={e => set({ project: e.target.value })}>
            <option value="">{t("scNoProject")}</option>
            {data.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <small className="muted">{t("jbProjectNote")}</small>
        </label>
      )}
      {form && form.params.length > 0 && (
        <details open={!j.project}>
          <summary>🎛 {t("jbValues")}</summary>
          <Form params={form.params} v={form.v} setV={p => set({ vals: { ...j.vals, ...p } })} />
        </details>
      )}
      <div className="inline jb-foot"><span className="sp" /><button className="ghost" onClick={onCancel}>{t("cancel")}</button><button className="primary" disabled={!ok} onClick={() => onSave(j)}>{t("save")}</button></div>
    </div>
  );
}
