// Settings of the Thunderbird add-on, edited here. The add-on sends its own form (same sections and labels
// as its options page) and the current values; changes go back as a command and Thunderbird saves them.
import React, { useEffect, useMemo, useState } from "react";
import { t } from "../../core/i18n.js";
import { ago } from "../../core/util.js";
import { Cog } from "../../core/ui.jsx";
import { ask } from "../../core/dialog.jsx";

export function AddonSettings({ data, actions, close }) {
  const s = data.docs?.["addon-settings"];
  const b = data.bridge || {};
  const connected = b.lastSeen && Date.now() - b.lastSeen < 90000;
  const [edit, setEdit] = useState({});
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    actions.tb({ type: "getSettings" }); // fresh copy from Thunderbird (arrives within a few seconds)
    const k = e => e.key === "Escape" && close();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, []); // eslint-disable-line
  useEffect(() => setBusy(false), [s?.received]);
  const val = k => (k in edit ? edit[k] : s?.values?.[k]);
  const set = (k, v) => setEdit(e => ({ ...e, [k]: v }));
  const dirty = Object.keys(edit).length > 0;
  const groups = useMemo(() => {
    const l = q.trim().toLowerCase();
    const txt = f => (f.parts ? f.parts.map(x => x.text || "").join(" ") : `${f.label} ${f.after || ""}`);
    return (s?.groups || []).map(g => ({ ...g, fields: g.fields.filter(f => !l || `${g.title} ${txt(f)}`.toLowerCase().includes(l)) })).filter(g => g.fields.length);
  }, [s, q]);
  const save = () => {
    setBusy(true);
    actions.tb({ type: "setSettings", values: edit });
    setEdit({});
    actions.toast("✓ " + t("asSent"));
  };
  const control = f => {
    const v = val(f.key);
    if (f.type === "bool") return <input type="checkbox" checked={!!v} onChange={e => set(f.key, e.target.checked)} />;
    if (f.type === "select") return <select value={String(v ?? "")} onChange={e => set(f.key, e.target.value)}>{f.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>;
    return <input type={f.type === "text" ? "text" : f.type} value={v ?? ""} min={f.min} max={f.max} placeholder={f.placeholder || ""} className={"as-" + f.type}
      onChange={e => set(f.key, f.type === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value)} />;
  };
  const field = f => {
    // several controls in one sentence: "every [Monday] at [7] h"
    if (f.type === "row") {
      const ch = f.parts.some(x => x.field && x.field.key in edit);
      return (
        <div key={f.key} className={"as-f as-rowf" + (f.indent ? " ind" : "") + (ch ? " changed" : "")}>
          {f.parts.map((x, i) => (x.field ? <React.Fragment key={i}>{control(x.field)}</React.Fragment> : <span key={i}>{x.text}</span>))}
        </div>
      );
    }
    const v = val(f.key);
    const inner =
      f.type === "bool" ? <input type="checkbox" checked={!!v} onChange={e => set(f.key, e.target.checked)} />
      : f.type === "select" ? <select value={String(v ?? "")} onChange={e => set(f.key, e.target.value)}>{f.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
      : f.type === "days" ? (
        <span className="as-days">{f.options.map(o => (
          <label key={o.value} className={(v || []).map(Number).includes(o.value) ? "on" : ""}>
            <input type="checkbox" checked={(v || []).map(Number).includes(o.value)} onChange={e => set(f.key, e.target.checked ? [...(v || []), o.value] : (v || []).filter(x => Number(x) !== o.value))} />{o.label}
          </label>
        ))}</span>
      )
      : <input type={f.type === "text" ? "text" : f.type} value={v ?? ""} min={f.min} max={f.max} placeholder={f.placeholder || ""} className={"as-" + f.type}
          onChange={e => set(f.key, f.type === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value)} />;
    return (
      <div key={f.key} className={"as-f as-" + f.type + (f.indent ? " ind" : "") + (f.key in edit ? " changed" : "")}>
        {f.type === "bool" ? <label className="check">{inner} <span>{f.label || f.after}</span></label>
          : <label className="as-row"><span>{f.label}</span>{inner}{f.after && <small>{f.after}</small>}</label>}
      </div>
    );
  };
  return (
    <div className="overlay" onMouseDown={async () => (!dirty || await ask(t("tmUnsaved"))) && close()}>
      <div className="modal as-modal" onMouseDown={e => e.stopPropagation()}>
        <div className="inline">
          <h2 style={{ margin: 0 }}><Cog size={16} /> {t("asTitle")}</h2>
          {s?.version && <span className="muted">v{s.version}</span>}
          <span className="sp" />
          <input className="as-q" value={q} placeholder={t("search")} onChange={e => setQ(e.target.value)} />
          <button className="ghost" onClick={async () => (!dirty || await ask(t("tmUnsaved"))) && close()}>✕</button>
        </div>
        {!connected && <p className="warn-note">⚠ {t("asOffline")}</p>}
        {!s ? <div className="empty big"><img src="./cat.svg" alt="" /><p>{t("asWaiting")}</p></div> : (
          <div className="as-body">
            {groups.map((g, i) => (
              <section key={i} className="as-g">
                {g.title && <h3>{g.title}</h3>}
                {g.hint && <p className="muted as-hint">{g.hint}</p>}
                {g.fields.map(field)}
              </section>
            ))}
            {!q && s.rules?.length > 0 && (
              <section className="as-g">
                <h3>{t("asRules")}</h3>
                <div className="as-rules">{s.rules.map((r, i) => <div key={i}><b>{r.name}</b><small>{[r.keywords, r.senders].filter(Boolean).join(" · ")}</small></div>)}</div>
                <button className="sm" onClick={() => actions.tb({ type: "openOptions" })}>{t("asRulesTb")}</button>
              </section>
            )}
          </div>
        )}
        <div className="modal-foot">
          <small className="muted">{s?.received ? `${t("asReceived")} ${ago(s.received)}` : ""}{busy ? " · " + t("asSaving") : ""}</small>
          <span className="sp" />
          <button onClick={() => actions.tb({ type: "openOptions" })}>{t("asOpenTb")}</button>
          {dirty && <button onClick={() => setEdit({})}>↺ {t("asReset")}</button>}
          <button className="primary" disabled={!dirty || !connected} onClick={save}>{t("asSave")}</button>
        </div>
      </div>
    </div>
  );
}
// labels of the add-on may contain <code>…</code>; anything else is shown as text
const esc = s => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
