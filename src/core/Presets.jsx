// Saved sets of inputs for a tool (Droop, External Grid, Cable …): save as, load, update, rename, delete.
// <Presets kind="droop" value={state} onLoad={setState} data={data} actions={actions} />
// Stored in the collection "presets" ({ kind, name, value, projectId? }); the module lists "presets" in its collections.
// A preset can belong to a project – the project overview then lists it (ProjectCalcs) and opens the tool with it.
import { coll } from "./util.js";
const BASE = { sensitivity: "base" };
import React, { useEffect } from "react";
import { t } from "./i18n.js";
import { api } from "./api.js";
import { usePref } from "./ui.jsx";
import Menu from "./Menu.jsx";
import { Pen } from "./ui.jsx";
import { ask, askText } from "./dialog.jsx";

// which tool opens a preset kind (route + prefs to set before opening)
const TOOLS = {
  cable: { route: { view: "cable" }, prefs: { "cable-mode": "table" }, icon: "🔌" },
  "cable-geo": { route: { view: "cable" }, prefs: { "cable-mode": "geo" }, icon: "🔌" },
  droop: { route: { view: "droop" }, icon: "📉" },
  xgrid: { route: { view: "xgrid" }, icon: "⚡" },
};
const PENDING = "pm-preset-load";

/** open the tool of a preset and load it there */
export function openPreset(p, actions) {
  const tool = TOOLS[p.kind];
  if (!tool) return;
  try {
    for (const [k, v] of Object.entries(tool.prefs || {})) localStorage.setItem("pm-pref-" + k, JSON.stringify(v));
    sessionStorage.setItem(PENDING, JSON.stringify({ kind: p.kind, id: p.id }));
  } catch { /* ignore */ }
  actions.go(tool.route);
}

export default function Presets({ kind, value, onLoad, data, actions }) {
  const [curId, setCurId] = usePref("preset-cur-" + kind, "");
  const list = (data.presets || []).filter(p => p.kind === kind).sort((a, b) => coll(BASE).compare(String(a.name), String(b.name)));
  const cur = list.find(p => p.id === curId);
  const dirty = cur && JSON.stringify(cur.value) !== JSON.stringify(value);
  const pname = id => data.projects.find(p => p.id === id)?.name;
  // opened from a project overview → load that preset
  useEffect(() => {
    try {
      const p = JSON.parse(sessionStorage.getItem(PENDING) || "null");
      if (p?.kind !== kind) return;
      sessionStorage.removeItem(PENDING);
      const rec = list.find(x => x.id === p.id);
      if (rec) { setCurId(rec.id); onLoad(JSON.parse(JSON.stringify(rec.value))); }
    } catch { /* ignore */ }
  }, []); // eslint-disable-line
  const saveAs = async () => {
    const name = await askText(t("psNameQ"), cur ? cur.name + " (2)" : "");
    if (!name?.trim()) return;
    const same = list.find(p => p.name.trim().toLowerCase() === name.trim().toLowerCase());
    if (same && !await ask(t("psOverwrite", { n: same.name }))) return;
    const rec = await api.save("presets", { projectId: cur?.projectId || "", ...(same || {}), kind, name: name.trim(), value: JSON.parse(JSON.stringify(value)) });
    setCurId(rec.id);
    await actions.refresh();
    actions.toast("✓ " + t("psSaved", { n: name.trim() }));
  };
  const setProject = async pid => { await api.save("presets", { ...cur, projectId: pid }); actions.refresh(); };
  const projects = data.projects.filter(p => p.status !== "done" || p.id === cur?.projectId);
  const items = () => [
    { label: "💾 " + t("psSaveAs"), onClick: saveAs },
    cur && { label: "⤓ " + t("psUpdate", { n: cur.name }), disabled: !dirty, onClick: async () => { await api.save("presets", { ...cur, value: JSON.parse(JSON.stringify(value)) }); await actions.refresh(); actions.toast("✓ " + t("psSaved", { n: cur.name })); } },
    cur && { label: <><Pen size={13} /> {t("psRename")}</>, onClick: async () => { const n = await askText(t("psNameQ"), cur.name); if (n?.trim()) { await api.save("presets", { ...cur, name: n.trim() }); actions.refresh(); } } },
    cur && { label: "🗑 " + t("psDelete", { n: cur.name }), danger: true, onClick: async () => { if (await ask(t("deleteConfirm") + " „" + cur.name + "“")) { await api.remove("presets", cur.id); setCurId(""); actions.refresh(); } } },
    cur && list.length > 1 && actions.open && { label: "⇄ " + t("cmpWith"), onClick: () => actions.open("presetCompare", { a: cur }) },
    cur && actions.history && { label: "🕘 " + t("hiBtn"), onClick: () => actions.history("presets", cur.id) },
    cur && { head: "📁 " + t("psProject") },
    cur && { label: (!cur.projectId ? "● " : "") + t("noProject"), onClick: () => setProject("") },
    ...(cur ? projects.map(p => ({ label: (cur.projectId === p.id ? "● " : "") + p.name, onClick: () => setProject(p.id) })) : []),
    { sep: true },
    { head: list.length ? t("psSaved_") : t("psNone") },
    ...list.map(p => ({ label: (p.id === curId ? "● " : "") + p.name, hint: pname(p.projectId), onClick: () => { setCurId(p.id); onLoad(JSON.parse(JSON.stringify(p.value))); } })),
  ];
  return (
    <div className="ps">
      <Menu className="ghost" label={<>📁 {cur ? cur.name : t("psTitle")}{dirty ? " •" : ""} ▾</>} title={(dirty ? t("psDirty") : t("psHint")) + (cur?.projectId ? " · " + pname(cur.projectId) : "")} items={items} align="right" />
    </div>
  );
}

/** project overview: the saved calculations (presets) assigned to the project */
export function ProjectCalcs({ data, actions, project }) {
  const list = (data.presets || []).filter(p => p.projectId === project.id && TOOLS[p.kind]).sort((a, b) => (b.updated || 0) - (a.updated || 0));
  if (!list.length) return null;
  return (
    <section className="panel">
      <h2>🧮 {t("psCalcs")} <em>{list.length}</em></h2>
      <div className="tr-list">
        {list.map(p => (
          <button key={p.id} className="tr-row pc-row" onClick={() => openPreset(p, actions)} title={t("psOpenIn")}>
            <span className="tr-ic">{TOOLS[p.kind].icon}</span>
            <span className="tr-tx"><b>{p.name}</b><small>{t(p.kind === "cable-geo" ? "cable" : p.kind)}{p.kind === "cable-geo" ? " · " + t("cbGeo") : ""}</small></span>
            <span className="muted">↗</span>
          </button>
        ))}
      </div>
    </section>
  );
}
