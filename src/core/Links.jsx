// Links between records: a task (or anything with `links: [{ type, id }]`) points to a standard, note, calculation,
// document, input or another task. <LinkChips> edits them, <Backlinks> shows "linked from" on the other side.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { t } from "./i18n.js";
import { openPreset } from "./Presets.jsx";

// collection → how to show / open it (only collections that exist in the data are offered)
export const LINK_TYPES = {
  standards: { icon: "📚", name: r => `${r.code || ""} ${r.title || ""}`.trim(), open: (r, a) => a.go({ view: "library", stdId: r.id }) },
  notes: { icon: "📝", name: r => r.title, open: (r, a) => a.go(r.projectId ? { view: "project", projectId: r.projectId, tab: "notes", noteId: r.id } : { view: "notes", noteId: r.id }) },
  presets: { icon: "🧮", name: r => r.name, open: (r, a) => openPreset(r, a) },
  docctl: { icon: "📄", name: r => `${r.number || ""} ${r.title || r.name || ""}`.trim(), open: (r, a) => a.go({ view: "project", projectId: r.projectId, tab: "docctl" }) },
  inputs: { icon: "📥", name: r => r.name, open: (r, a) => a.go({ view: "project", projectId: r.projectId, tab: "inputs" }) },
  tasks: { icon: "☑️", name: r => r.title, open: (r, a) => a.editTask?.(r) },
  diagrams: { icon: "📈", name: r => r.name, open: (r, a) => a.go({ view: "diagrams", diagramId: r.id }) },
  bookmarks: { icon: "🔖", name: r => r.label, open: (r, a) => a.open("pdfAt", { path: r.path, page: r.page, title: r.label, stdId: r.stdId }) },
  kb: { icon: "💡", name: r => r.title, open: (r, a) => a.go({ view: "kb", kbId: r.id }) },
};
const recOf = (data, l) => (data[l.type] || []).find(r => r.id === l.id);

export function openLink(l, data, actions) {
  const r = recOf(data, l);
  if (r) LINK_TYPES[l.type]?.open(r, actions);
}

export function LinkChips({ value = [], onChange, data, actions, self }) {
  const [add, setAdd] = useState(false);
  const [q, setQ] = useState("");
  const box = useRef(null);
  useEffect(() => {
    if (!add) return;
    const k = e => !box.current?.contains(e.target) && setAdd(false);
    addEventListener("mousedown", k);
    return () => removeEventListener("mousedown", k);
  }, [add]);
  const opts = useMemo(() => {
    if (!add) return [];
    const l = q.trim().toLowerCase();
    return Object.entries(LINK_TYPES).flatMap(([type, d]) => (data[type] || [])
      .filter(r => !(self && type === self.type && r.id === self.id) && !value.some(v => v.type === type && v.id === r.id))
      .map(r => ({ type, id: r.id, label: d.name(r) || "—", icon: d.icon }))
      .filter(o => !l || o.label.toLowerCase().includes(l))).slice(0, 40);
  }, [add, q, data, value]); // eslint-disable-line
  const shown = value.map(l => ({ l, r: recOf(data, l) })).filter(x => x.r);
  return (
    <div className="lk" ref={box}>
      <span className="lk-h">🔗 {t("lkTitle")}</span>
      {shown.map(({ l, r }) => (
        <span key={l.type + l.id} className="chip lk-chip">
          <button className="link" onClick={() => openLink(l, data, actions)}>{LINK_TYPES[l.type].icon} {LINK_TYPES[l.type].name(r)}</button>
          <button className="ghost sm" onClick={() => onChange(value.filter(v => v !== l))}>✕</button>
        </span>
      ))}
      <button className="ghost sm" onClick={() => setAdd(a => !a)}>＋ {t("lkAdd")}</button>
      {add && (
        <div className="lk-pop">
          <input autoFocus value={q} placeholder={t("lkSearch")} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === "Escape" && setAdd(false)} />
          <div className="lk-list">
            {opts.map(o => <button key={o.type + o.id} onClick={() => { onChange([...value, { type: o.type, id: o.id }]); setQ(""); }}>{o.icon} {o.label}</button>)}
            {!opts.length && <small className="muted">{t("search_none")}</small>}
          </div>
        </div>
      )}
    </div>
  );
}

/** records that link to this one ({ type, id }) */
export function backlinksOf(data, type, id) {
  return Object.keys(LINK_TYPES).flatMap(c => (data[c] || []).filter(r => (r.links || []).some(l => l.type === type && l.id === id)).map(r => ({ type: c, id: r.id, r })));
}
export function Backlinks({ data, actions, type, id }) {
  const list = backlinksOf(data, type, id);
  if (!list.length) return null;
  return (
    <div className="lk">
      <span className="lk-h">↩ {t("lkBack")}</span>
      {list.map(x => <button key={x.type + x.id} className="chip link" onClick={() => openLink(x, data, actions)}>{LINK_TYPES[x.type].icon} {LINK_TYPES[x.type].name(x.r)}</button>)}
    </div>
  );
}
