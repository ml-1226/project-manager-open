// "Fill from a template" on an existing project: adds the milestones, tasks, required inputs and folders the project does not have yet
// (same title / input name = already there, nothing is overwritten or duplicated).
import React, { useEffect, useMemo, useState } from "react";
import { t } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { todayIso } from "../../core/util.js";
import { missingParts, suggestTemplate } from "./tpl.js";
import { BUILTIN } from "./Templates.jsx";

export function ApplyTemplate({ data, actions, close, projectId }) {
  const project = data.projects.find(p => p.id === projectId);
  const own = (data.docs?.["project-templates"] || []).map(x => ({ ...x, icon: x.icon || "📋" }));
  const all = useMemo(() => [...own, ...BUILTIN()], [data.docs]); // eslint-disable-line
  const [sel, setSel] = useState(() => suggestTemplate(project, all) || all[0]?.id);
  const [start, setStart] = useState(todayIso());
  const [busy, setBusy] = useState(false);
  const [newDirs, setNewDirs] = useState(null); // folders of the template the project folder does not have yet (null = checking)
  useEffect(() => { const k = e => e.key === "Escape" && close(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [close]);
  const tp = all.find(x => x.id === sel) || all[0];
  const dirsKey = (project?.folderPath || "") + "|" + (tp?.folders || []).join("|");
  useEffect(() => {
    let live = true;
    setNewDirs(null);
    if (!project?.folderPath || !(tp?.folders || []).length) { setNewDirs([]); return; }
    window.pm.call("fs_ensure_dirs", { base: project.folderPath, rels: tp.folders, dry: true }).then(r => live && setNewDirs(r), () => live && setNewDirs(tp.folders));
    return () => { live = false; };
  }, [dirsKey]); // eslint-disable-line
  if (!project) return null;
  const have = { milestones: project.milestones || [], tasks: (data.tasks || []).filter(x => x.projectId === project.id), inputs: (data.inputs || []).filter(x => x.projectId === project.id) };
  const plan = missingParts(tp, start, have, project.id);
  const useInputs = !!data.inputs;
  const nIn = useInputs ? plan.inputs.length : 0;
  const nFo = project.folderPath ? (newDirs ? newDirs.length : 0) : 0;
  const nothing = !plan.milestones.length && !plan.tasks.length && !nIn && !nFo;
  const apply = async () => {
    setBusy(true);
    try {
      if (plan.milestones.length) await actions.saveProject({ ...project, milestones: [...(project.milestones || []), ...plan.milestones] });
      if (plan.tasks.length) await api.upsert("tasks", plan.tasks);
      if (nIn) await api.upsert("inputs", plan.inputs);
      let fmsg = "";
      if (nFo) {
        try { const made = await window.pm.call("fs_ensure_dirs", { base: project.folderPath, rels: plan.folders }); fmsg = made.length ? " · " + t("ptFoldersN", { n: made.length }) : ""; }
        catch (e) { fmsg = " · ⚠ " + t("ptFoldersFail") + ": " + String(e?.message || e); }
      }
      await actions.refresh();
      close();
      actions.toast("✓ " + t("ptApplied", { m: plan.milestones.length, n: plan.tasks.length }) + (nIn ? " · " + t("ptInputsN", { n: nIn }) : "") + fmsg);
    } finally { setBusy(false); }
  };
  const chip = (n, label) => <span className={"pt-chip" + (n ? " on" : "")}>{n} {label}</span>;
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal pt-modal" onMouseDown={e => e.stopPropagation()}>
        <div className="inline"><h2 style={{ margin: 0 }}>📋 {t("ptApplyT")}</h2><span className="sp" /><button className="ghost" onClick={close}>✕</button></div>
        <small className="muted">{project.name} – {t("ptApplyHint")}</small>
        <div className="pt-grid">
          {all.map(x => (
            <button key={x.id} className={"pt-card" + (sel === x.id ? " on" : "")} onClick={() => setSel(x.id)}>
              <span className="pt-ic">{x.icon}</span><b>{x.name}</b>
              <small>{[x.framework, `${(x.tasks || []).length} ${t("ptTasks")}`, (x.inputs || []).length ? `${x.inputs.length} ${t("ptInputs")}` : ""].filter(Boolean).join(" · ")}</small>
            </button>
          ))}
        </div>
        <div className="form-grid"><label>{t("ptStart")}<input type="date" value={start} onChange={e => setStart(e.target.value || todayIso())} /></label></div>
        <div className="pt-chips">
          <b>{t("ptWillAdd")}:</b> {chip(plan.milestones.length, t("ptMs"))} {chip(plan.tasks.length, t("ptTasks"))} {useInputs && chip(nIn, t("ptInputs"))} {project.folderPath && chip(nFo, t("ptFolders"))}
        </div>
        {!project.folderPath && (tp.folders || []).length > 0 && <small className="muted">📁 {t("ptNoFolder")}</small>}
        {nFo > 0 && <small className="muted">📁 {project.folderPath} ← {nFo} {t("ptFolders")} ({t("ptExistKept")})</small>}
        {nothing && <small className="muted">✓ {t("ptNothing")}</small>}
        <div className="modal-foot"><span className="sp" /><button onClick={close}>{t("cancel")}</button><button className="primary" disabled={nothing || busy} onClick={apply}>{t("ptApplyDo")}</button></div>
      </div>
    </div>
  );
}

/** project header: 📋 fill the project from a template */
export function ApplyButton({ actions, project }) {
  return <button className="ghost" title={t("ptApplyT")} onClick={() => actions.open("ptApply", { projectId: project.id })}>📋</button>;
}
