import Boxes, { BoxesBar } from "../Boxes.jsx";
import React, { Suspense, useEffect, useRef, useState } from "react";
import { t } from "../i18n.js";
import { registry } from "../registry.js";
import { PageLoading, Empty } from "../ui.jsx";
import { PSTAT } from "./Projects.jsx";
import { ask } from "../dialog.jsx";
import { passGates } from "../gates.js";
import { useFileDrop } from "../drop.js";
import ProjectGlance from "../layouts/ProjectGlance.jsx";
import { isBenchLike } from "../layouts/look.js";
import { initials } from "../util.js";
import { ProjectLookPop } from "../ProjectMark.jsx";

// Project page: header + "Overview" (panels from module.overview) + one tab per module (module.projectTab)
export default function Project({ data, actions, route }) {
  const base = data.projects.find(x => x.id === route.projectId);
  const [p, setP] = useState(base);
  const [tab, setTab] = useState(route.tab || "overview");
  const [moreTabs, setMoreTabs] = useState(false); // rarely used tabs (projectTab.more) fold behind "More"
  const timer = useRef(null);
  const nameRef = useRef(null);
  const moreRef = useRef(null);
  // the "more" menu closes with a click elsewhere or Esc
  useEffect(() => {
    const close = e => { const d = moreRef.current; if (d?.open && (e.type === "keydown" ? e.key === "Escape" : !d.contains(e.target))) d.open = false; };
    document.addEventListener("pointerdown", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, []);
  // files dragged from Windows onto the project → the modules decide (inputs: new received documents)
  const dropRef = useFileDrop(paths => actions.dropFiles(paths, p.id));
  useEffect(() => setP(base), [base?.updated]); // eslint-disable-line
  useEffect(() => {
    if (route.tab) setTab(route.tab);
  }, [route.tab, route.taskId, route.noteId, route.boardId]);
  useEffect(() => {
    if (route.rename) setTimeout(() => nameRef.current?.select(), 50);
  }, [route.rename]);
  if (!p) return <div className="page"><Empty big cat title={t("em_proj_t")} hint={t("em_proj_h")} actions={[{ label: t("em_toProjects"), primary: true, onClick: () => actions.go({ view: "projects" }) }]} /></div>;

  const patch = obj => {
    const next = { ...p, ...obj };
    setP(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => actions.saveProject(next), 500);
  };
  const bench = isBenchLike(data.settings?.layout);
  // workbench: "Úlohy 3" / "Vstupy 3/6" → name + count pill
  const tabLabel = x => {
    const l = String(x.label(data, p));
    const m = bench && l.match(/^(.*\S)\s+(\d+(?:\/\d+)?)$/);
    return m ? <><span>{m[1]}</span><em className="tab-n">{m[2]}</em></> : l;
  };
  const tabs = [{ id: "overview", label: () => t("overview") }, ...registry.projectTabs];
  const cur = registry.projectTabs.find(x => x.id === tab);
  const props = { data, actions, project: p, patch, route };
  // deleting a whole project is tucked away at the bottom of the overview and asks three times
  const remove = async () => {
    for (const n of [1, 2, 3])
      if (!(await ask(t("projDel" + n, { n: p.name }), { safe: true, danger: true, ok: t(n < 3 ? "projDelNext" : "projDelYes") }))) return;
    clearTimeout(timer.current); // a pending edit would bring the project back
    await actions.deleteProject(p.id);
    actions.go({ view: "projects" });
  };

  return (
    <div className="page project" ref={dropRef} data-drop style={{ "--pc": p.color }}>
      <div className="page-head project-head">
        <ProjectLookPop p={p} patch={patch} />
        <input ref={nameRef} className="h1-input" value={p.name} onChange={e => patch({ name: e.target.value })} />
        <select className={"badge-select st-" + p.status} value={p.status} onChange={async e => { const v = e.target.value; if (v === "done" && p.status !== "done" && !(await passGates("project-done", { project: p, data }, actions))) return; patch({ status: v }); }}>
          {PSTAT.map(s => <option key={s} value={s}>{t("st_" + s)}</option>)}
        </select>
        <span className="sp" />
        {registry.projectHeader.filter(h => h.order < 2).map(h => <h.view key={h.module + h.order} {...props} />)}
        <details className="hdr-more" ref={moreRef}>
          <summary className="ghost" title={t("projMore")}>⋯</summary>
          <div className="hdr-pop">
            {registry.projectHeader.filter(h => h.order >= 2).map(h => <h.view key={h.module + h.order} {...props} />)}
            {actions.history && <button className="ghost" title={t("hiBtn")} onClick={() => actions.history("projects", p.id)}>🕘</button>}
            {window.pm.native && window.pm.label === "main" && <button className="ghost" title={t("projWindow")} onClick={() => window.pm.call("open_project_window", { id: p.id, title: p.name })}>⧉</button>}
          </div>
        </details>
        {p.folderPath && <button title={p.folderPath} onClick={() => window.pm.openPath(p.folderPath)}>📂 <span className="hide-sm">{t("folder")}</span></button>}
      </div>
      <div className="tabs" role="tablist">
        {tabs.filter(x => !x.more || moreTabs || tab === x.id).map(x => <button key={x.id} role="tab" className={tab === x.id ? "on" : ""} onClick={() => setTab(x.id)}>{tabLabel(x)}</button>)}
        {tabs.some(x => x.more) && <button className="tab-more" aria-expanded={moreTabs} title={t("navMore")} onClick={() => setMoreTabs(m => !m)}>{moreTabs ? "‹" : t("navMore") + " ›"}</button>}
      </div>
      <div key={tab} className={"tab-body" + (cur?.full ? " full" : "")}>
        <Suspense fallback={<PageLoading />}>
          {tab === "overview" ? (
            <><div className="ov-bar"><BoxesBar id="overview" /></div><Boxes id="overview" min={340} foldable fold={["sticky", "mail", "library", "client"]}>{registry.overview.map(o => <o.view key={o.module + o.order} {...props} />)}</Boxes>
              <details className="proj-danger"><summary>{t("projManage")}</summary><button className="ghost danger sm" onClick={remove}>🗑 {t("projDelete")}</button></details></>
          ) : cur ? <cur.view {...props} /> : null}
        </Suspense>
      </div>
      {bench && <ProjectGlance project={p} data={data} go={actions.go} />}
    </div>
  );
}
