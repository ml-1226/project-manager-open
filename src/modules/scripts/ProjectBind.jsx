// "📁 Project" selector of a script: the values (folders, files, options) are remembered per project, the project folder
// fills the folder inputs, and the script can then be run from the project card.
import React, { useEffect, useMemo } from "react";
import "./jobs.css";
import { t } from "../../core/i18n.js";
import { usePref } from "../../core/ui.jsx";
import { bindOf, saveBind, projectDefaults } from "./bind.js";

export default function ProjectBind({ s, params, v, setVals, data, actions, outKey }) {
  const [pid, setPid] = usePref("scripts-proj-" + s.id, "");
  const projects = useMemo(() => (data.projects || []).slice().sort((a, b) => String(a.name).localeCompare(String(b.name))), [data.projects]);
  const proj = projects.find(p => p.id === pid);
  const bind = proj ? bindOf(data, proj.id, s.id) : null;
  const choose = id => {
    setPid(id);
    const pr = projects.find(p => p.id === id);
    if (pr) setVals({ ...projectDefaults(params, pr, outKey), ...(bindOf(data, pr.id, s.id)?.vals || {}) });
  };
  const key = JSON.stringify(v);
  useEffect(() => {
    if (!proj || JSON.stringify(bind?.vals || null) === key) return undefined;
    const h = setTimeout(() => saveBind(proj.id, s.id, { vals: v, at: Date.now() }).then(() => actions.refresh?.()).catch(() => {}), 900);
    return () => clearTimeout(h);
  }, [key, proj?.id]); // eslint-disable-line
  if (!projects.length) return null;
  return (
    <label className="sc-bind">
      <span>📁 {t("scProject")}</span>
      <select value={pid} onChange={e => choose(e.target.value)}>
        <option value="">{t("scNoProject")}</option>
        {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      {proj && <small className="muted">{bind ? t("scBindSaved") : t("scBindNew")}</small>}
    </label>
  );
}
