// New project dialog: empty / built-in / own templates, start date and name → project + milestones + tasks.
import React, { useEffect, useState } from "react";
import { usePref } from "../../core/ui.jsx";
import { t, loc } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { todayIso, COLORS } from "../../core/util.js";
import { ask, askText } from "../../core/dialog.jsx";
import { plus, captureTemplate, instantiate, planFolders } from "./tpl.js";
import { builtinTemplates } from "./builtin.js";

const sk = () => loc() === "sk-SK";
// built-in templates (days from the start); texts in the app language
const BUILTIN = () => builtinTemplates(sk());

export { BUILTIN };

export function NewProject({ data, actions, close }) {
  const own = (data.docs?.["project-templates"] || []).map(x => ({ ...x, icon: x.icon || "📋" }));
  const all = [{ id: "", icon: "＋", name: t("ptEmpty"), milestones: [], tasks: [] }, ...own, ...BUILTIN()];
  const [sel, setSel] = useState("");
  const [name, setName] = useState("");
  const [start, setStart] = useState(todayIso());
  const [root, setRoot] = usePref("pt-root", ""); // parent folder of the project folders (remembered)
  const [mk, setMk] = usePref("pt-mkdirs", true);  // create the folder structure with the project
  useEffect(() => { const k = e => e.key === "Escape" && close(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [close]);
  const tp = all.find(x => x.id === sel) || all[0];
  const create = async () => {
    const n = data.projects.length;
    const made = instantiate(tp, start, "");
    const pname = name.trim() || (tp.id ? tp.name : t("newProject"));
    // folder structure: root/<project name>/<sub-folders>; a failure never blocks the project
    let folderPath = "", folderMsg = "";
    if (tp.id && mk && root && made.folders.length) {
      const plan = planFolders(root, pname, made.folders);
      try { await window.pm.call("fs_ensure_dirs", { base: plan.root, rels: plan.rels }); folderPath = plan.dir; folderMsg = " · " + t("ptFoldersN", { n: plan.rels.length - 1 }); }
      catch (e) { folderMsg = " · ⚠ " + t("ptFoldersFail") + ": " + String(e?.message || e); }
    }
    const p = await actions.saveProject({ name: pname, color: COLORS[n % COLORS.length], status: "active", phase: tp.phase || "", client: "", grid: tp.grid || "",
      framework: tp.framework || "", description: tp.description || "", folderPath, milestones: made.milestones, ...(made.expect ? { expect: made.expect } : {}) });
    if (made.tasks.length) await api.upsert("tasks", made.tasks.map(x => ({ ...x, projectId: p.id })));
    // required inputs only when the Inputs module is on (its collection is then loaded)
    const inputs = data.inputs ? made.inputs.map(x => ({ ...x, projectId: p.id })) : [];
    if (inputs.length) await api.upsert("inputs", inputs);
    await actions.refresh();
    close();
    if (tp.id) actions.toast("✓ " + t("ptCreated", { m: made.milestones.length, n: made.tasks.length }) + (inputs.length ? " · " + t("ptInputsN", { n: inputs.length }) : "") + folderMsg);
    actions.go({ view: "project", projectId: p.id, tab: "overview", rename: !name.trim() });
  };
  const card = x => (
    <button key={x.id || "-"} className={"pt-card" + (sel === x.id ? " on" : "")} onClick={() => setSel(x.id)} onDoubleClick={create}>
      <span className="pt-ic">{x.icon}</span>
      <b>{x.name}</b>
      <small>{x.id ? `${(x.milestones || []).length} ${t("ptMs")} · ${(x.tasks || []).length} ${t("ptTasks")}${(x.inputs || []).length ? ` · ${x.inputs.length} ${t("ptInputs")}` : ""}${(x.folders || []).length ? ` · ${x.folders.length} ${t("ptFolders")}` : ""}${x.framework ? " · " + x.framework : ""}` : t("ptEmptyDesc")}</small>
      {x.id && <span className="pt-edit" title={t("ptEdit")} onClick={e => { e.stopPropagation(); close(); actions.open("ptManage", { select: x.id }); }}>✎</span>}
      {!x.builtin && x.id && <span className="pt-del" title={t("ptDel")} onClick={async e => { e.stopPropagation(); if (await ask(t("deleteConfirm") + " „" + x.name + "“")) { await api.writeDoc("project-templates", own.filter(y => y.id !== x.id)); actions.refresh(); } }}>✕</span>}
    </button>
  );
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal pt-modal" onMouseDown={e => e.stopPropagation()}>
        <div className="inline"><h2 style={{ margin: 0 }}>📁 {t("ptNew")}</h2><span className="sp" /><button className="ghost" onClick={close}>✕</button></div>
        <small className="muted">{t("ptPick")}</small>
        <div className="pt-grid">{all.map(card)}</div>
        {tp.id && (
          <div className="pt-prev">
            {(tp.milestones || []).map((m, i) => <div key={"m" + i}>◆ {m.title} <small className="muted">· {new Date(plus(start, m.d) + "T12:00").toLocaleDateString(loc())}</small></div>)}
            {(tp.tasks || []).slice(0, 12).map((x, i) => <div key={"t" + i} className="muted">☐ {x.title} <small>· {t("ptDay")} {x.d}</small></div>)}
            {(tp.inputs || []).slice(0, 8).map((x, i) => <div key={"i" + i} className="muted">📥 {x.name} <small>{x.provider ? "· " + x.provider : ""}</small></div>)}
            {(tp.outputs || []).map((x, i) => <div key={"o" + i} className="muted">📄 {x.name}</div>)}
            {(tp.inputs || []).length > 8 && <div className="muted">… +{tp.inputs.length - 8} {t("ptInputs")}</div>}
            {(tp.folders || []).length > 0 && <div className="muted">📁 {tp.folders.slice(0, 6).join(" · ")}{tp.folders.length > 6 ? " …" : ""}</div>}
          </div>
        )}
        <div className="form-grid">
          <label>{t("ptName")}<input autoFocus value={name} placeholder={tp.id ? tp.name : t("newProject")} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === "Enter" && create()} /></label>
          <label>{t("ptStart")}<input type="date" value={start} onChange={e => setStart(e.target.value || todayIso())} /></label>
        </div>
        {tp.id && (
          <div className="pt-dirs">
            <label className="inline"><input type="checkbox" checked={mk && !!root} disabled={!root} onChange={e => setMk(e.target.checked)} /> 📁 {t("ptMkDirs")}</label>
            <input className="grow" value={root} placeholder={t("ptRootPh")} onChange={e => setRoot(e.target.value)} />
            <button className="sm" onClick={async () => { const d = await window.pm.pickFolder(root); if (d) { setRoot(d); setMk(true); } }}>{t("pick")}</button>
          </div>
        )}
        <div className="modal-foot"><button className="ghost" onClick={() => { close(); actions.open("ptManage", {}); }}>⚙ {t("ptManage")}</button><span className="sp" /><button onClick={close}>{t("cancel")}</button><button className="primary" onClick={create}>{t("ptCreate")}</button></div>
      </div>
    </div>
  );
}

/** project header: save this project as a template (milestones, tasks and required inputs relative to the earliest date) */
export function SaveAsTemplate({ data, actions, project }) {
  const save = async () => {
    const own = data.docs?.["project-templates"] || [];
    const name = await askText(t("ptNameQ"), project.name);
    if (!name?.trim()) return;
    const tasks = (data.tasks || []).filter(x => x.projectId === project.id);
    const inputs = (data.inputs || []).filter(x => x.projectId === project.id && x.status !== "na");
    const tpl = captureTemplate(project, tasks, inputs, name.trim(), todayIso(), (data.docctl || []).filter(x => x.projectId === project.id));
    await api.writeDoc("project-templates", [...own.filter(x => x.name !== tpl.name), tpl]);
    await actions.refresh();
    actions.toast("✓ " + t("ptSaved", { n: tpl.name }), { label: "✎ " + t("ptEdit"), fn: () => actions.open("ptManage", { select: tpl.id }) });
  };
  return <button className="ghost" title={t("ptSaveHint")} onClick={save}>📋</button>;
}
