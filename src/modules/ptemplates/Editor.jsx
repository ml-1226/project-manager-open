// Study template manager: create, edit, rename, duplicate and delete your own templates (milestones, tasks, required
// inputs with day offsets from the project start); built-in templates are copied to "My templates" to edit them.
import React, { useEffect, useState } from "react";
import { t } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { ask } from "../../core/dialog.jsx";
import Menu from "../../core/Menu.jsx";
import { registry } from "../../core/registry.js";
import { BUILTIN } from "./Templates.jsx";
import { cleanTemplate, inputsFromRows, uniqueName } from "./tpl.js";

/** editable table: cols [{ k, label, w, type?, list? }] – rows can be moved and deleted */
function Rows({ cols, rows, onChange, blank, addLabel, extra }) {
  const set = (i, k, v) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const move = (i, d) => { const j = i + d; if (j < 0 || j >= rows.length) return; const n = rows.slice(); [n[i], n[j]] = [n[j], n[i]]; onChange(n); };
  const grid = { gridTemplateColumns: cols.map(c => c.w || "1fr").join(" ") + " 112px" };
  return (
    <div className="pe-rows">
      {rows.length > 0 && <div className="pe-row pe-head" style={grid}>{cols.map(c => <span key={c.k}>{c.label}</span>)}<span /></div>}
      {rows.map((r, i) => (
        <div key={i} className="pe-row" style={grid}>
          {cols.map(c => c.type === "select"
            ? <select key={c.k} value={r[c.k] ?? 1} onChange={e => set(i, c.k, Number(e.target.value))}>{c.opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            : <input key={c.k} type={c.type || "text"} value={r[c.k] ?? ""} list={c.list} inputMode={c.type === "number" ? "numeric" : undefined} placeholder={c.ph || ""} onChange={e => set(i, c.k, e.target.value)} />)}
          <span className="pe-act">
            <button className="ghost sm" disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
            <button className="ghost sm" disabled={i === rows.length - 1} onClick={() => move(i, 1)}>↓</button>
            <button className="ghost sm danger" onClick={() => onChange(rows.filter((_, j) => j !== i))}>✕</button>
          </span>
        </div>
      ))}
      <div className="inline"><button className="ghost sm" onClick={() => onChange([...rows, { ...blank }])}>＋ {addLabel}</button>{extra}</div>
    </div>
  );
}

export default function TemplateEditor({ data, actions, close, select }) {
  const [list, setList] = useState(() => (data.docs?.["project-templates"] || []).map(x => ({ milestones: [], tasks: [], inputs: [], folders: [], outputs: [], ...x })));
  const builtin = BUILTIN();
  const [sel, setSel] = useState(select || list[0]?.id || builtin[0].id);
  const [dirty, setDirty] = useState(false);
  const [inputTpls, setInputTpls] = useState([]);
  const cur = list.find(x => x.id === sel) || builtin.find(x => x.id === sel);
  const ro = !!cur?.builtin;
  useEffect(() => { registry.services.inputTemplates?.(data).then(setInputTpls).catch(() => {}); }, []); // eslint-disable-line
  const tryClose = async () => { if (!dirty || await ask(t("ptUnsaved"))) close(); };
  useEffect(() => { const k = e => e.key === "Escape" && !document.querySelector(".dlg") && tryClose(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); });
  const upd = o => { setList(l => l.map(x => (x.id === sel ? { ...x, ...o } : x))); setDirty(true); };
  const add = x => { const n = { milestones: [], tasks: [], inputs: [], folders: [], ...x, id: "o" + Date.now().toString(36), builtin: undefined }; setList(l => [...l, n]); setSel(n.id); setDirty(true); };
  const names = () => list.map(x => x.name);
  const save = async () => {
    const clean = list.map(cleanTemplate);
    await api.writeDoc("project-templates", clean);
    await actions.refresh();
    setList(clean);
    setDirty(false);
    actions.toast("✓ " + t("saved"));
  };
  const del = async () => {
    if (!(await ask(t("deleteConfirm") + " „" + cur.name + "“"))) return;
    const rest = list.filter(x => x.id !== sel);
    setList(rest); setSel(rest[0]?.id || builtin[0].id); setDirty(true);
  };
  const fromInputTpl = tpl => upd({ inputs: [...(cur.inputs || []), ...inputsFromRows(tpl.rows)] });
  const field = (k, label, ph) => <label>{label}<input value={cur[k] || ""} placeholder={ph} disabled={ro} onChange={e => upd({ [k]: e.target.value })} /></label>;
  const cats = [...new Set((cur?.inputs || []).map(i => i.category).filter(Boolean))];
  return (
    <div className="overlay" onMouseDown={tryClose}>
      <div className="modal pe-modal" onMouseDown={e => e.stopPropagation()}>
        <div className="inline"><h2 style={{ margin: 0 }}>⚙ {t("ptManage")}</h2><span className="sp" /><button className="ghost" onClick={tryClose}>✕</button></div>
        <div className="pe-wrap">
          <nav className="pe-list">
            <button className="ghost sm" onClick={() => add({ name: uniqueName(t("ptNewTpl"), names()), icon: "📋" })}>＋ {t("ptNewTpl")}</button>
            <div className="pe-sec">{t("ptOwn")}</div>
            {list.length === 0 && <small className="muted">{t("ptNoOwn")}</small>}
            {list.map(x => <button key={x.id} className={x.id === sel ? "on" : ""} onClick={() => setSel(x.id)}><span>{x.icon || "📋"}</span> {x.name}</button>)}
            <div className="pe-sec">{t("ptBuiltin")}</div>
            {builtin.map(x => <button key={x.id} className={x.id === sel ? "on" : ""} onClick={() => setSel(x.id)}><span>{x.icon}</span> {x.name}</button>)}
          </nav>
          {cur && (
            <div className="pe-form">
              <div className="inline">
                {ro
                  ? <button className="primary sm" onClick={() => add({ ...cur, name: uniqueName(cur.name, names()) })}>⧉ {t("ptCopyOwn")}</button>
                  : <>
                    <button className="ghost sm" onClick={() => add({ ...cur, name: uniqueName(cur.name, names()) })}>⧉ {t("ptDup")}</button>
                    <button className="ghost sm danger" onClick={del}>🗑 {t("delete")}</button>
                  </>}
                {ro && <small className="muted">{t("ptReadonly")}</small>}
              </div>
              <div className="form-grid">
                <label>{t("ptTplName")}<input value={cur.name || ""} disabled={ro} onChange={e => upd({ name: e.target.value })} /></label>
                {field("icon", t("ptIcon"), "📋")}
                {field("framework", t("framework") || "Framework", "G99 / RfG …")}
                {field("phase", t("phase") || "Phase")}
              </div>
              <label className="pe-desc">{t("description") || "Description"}<textarea rows={2} value={cur.description || ""} disabled={ro} onChange={e => upd({ description: e.target.value })} /></label>
              <h3>◆ {t("ptMs")}</h3>
              {ro ? <div className="pe-ro">{(cur.milestones || []).map((m, i) => <div key={i}>◆ {m.title} <small className="muted">· {t("ptDay")} {m.d}</small></div>)}</div>
                : <Rows cols={[{ k: "title", label: t("title"), w: "1fr" }, { k: "d", label: t("ptDay"), w: "90px", type: "number" }]} rows={cur.milestones || []} blank={{ title: "", d: 14 }} addLabel={t("ptRowAdd")} onChange={milestones => upd({ milestones })} />}
              <h3>☑ {t("ptTasks")}</h3>
              {ro ? <div className="pe-ro">{(cur.tasks || []).map((m, i) => <div key={i}>☐ {m.title} <small className="muted">· {t("ptDay")} {m.d}</small></div>)}</div>
                : <Rows cols={[{ k: "title", label: t("title"), w: "1fr" }, { k: "d", label: t("ptDay"), w: "90px", type: "number" }, { k: "priority", label: t("priority"), w: "120px", type: "select", opts: [3, 2, 1, 0].map(p => [p, t("p" + p)]) }]}
                  rows={cur.tasks || []} blank={{ title: "", d: 7, priority: 1 }} addLabel={t("ptRowAdd")} onChange={tasks => upd({ tasks })} />}
              <h3>📥 {t("ptInputsT")}</h3>
              <small className="muted">{t("ptInputsHint")}</small>
              {ro ? <div className="pe-ro">{(cur.inputs || []).length ? cur.inputs.map((m, i) => <div key={i}>📥 {m.name}</div>) : <small className="muted">—</small>}</div>
                : <>
                  <datalist id="pe-cats">{cats.map(c => <option key={c} value={c} />)}</datalist>
                  <Rows cols={[{ k: "category", label: t("ptCat"), w: "minmax(90px,.8fr)", list: "pe-cats" }, { k: "name", label: t("ptInName"), w: "1.6fr" }, { k: "provider", label: t("ptProv"), w: "minmax(80px,.7fr)" }, { k: "d", label: t("ptDueDay"), w: "76px", type: "number", ph: "—" }]}
                    rows={cur.inputs || []} blank={{ category: cats[cats.length - 1] || "", name: "", provider: "", d: "" }} addLabel={t("ptRowAdd")} onChange={inputs => upd({ inputs })}
                    extra={inputTpls.length > 0 && <Menu className="ghost sm" label={"📋 " + t("ptFromInputTpl") + " ▾"} items={() => inputTpls.map(x => ({ label: `${x.name} (${x.rows.length})`, onClick: () => fromInputTpl(x) }))} />} />
                </>}
              <h3>📁 {t("ptFoldersT")}</h3>
              <small className="muted">{t("ptFoldersHint")}</small>
              <textarea className="pe-folders" rows={5} disabled={ro} value={(cur.folders || []).join("\n")} onChange={e => upd({ folders: e.target.value.split(/\r?\n/) })} placeholder={"01 Inputs/Grid\n02 Model"} />
              <h3>📄 {t("ptOutputsT")}</h3>
              <small className="muted">{t("ptOutputsHint")}</small>
              {ro ? <div className="pe-ro">{(cur.outputs || []).length ? cur.outputs.map((m, i) => <div key={i}>📄 {m.name}</div>) : <small className="muted">—</small>}</div>
                : <Rows cols={[{ k: "name", label: t("ptOutName"), w: "1fr" }]} rows={cur.outputs || []} blank={{ name: "" }} addLabel={t("ptRowAdd")} onChange={outputs => upd({ outputs })} />}
            </div>
          )}
        </div>
        <div className="modal-foot"><span className="sp" /><button onClick={tryClose}>{dirty ? t("cancel") : t("close") || "✕"}</button><button className="primary" disabled={!dirty} onClick={save}>{t("save")}</button></div>
      </div>
    </div>
  );
}
