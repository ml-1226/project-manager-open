// Knowledge base (lessons learned): short findings with tags – "PPC Q(U): watch the droop sign…", searchable (Ctrl+K),
// optionally from a project. List on the left, editor on the right.
import { Empty } from "../../core/ui.jsx";
import { fmtDay } from "../../core/util.js";
import React, { useEffect, useMemo, useState } from "react";
import { t, loc } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { ask } from "../../core/dialog.jsx";
import { useRecord } from "../../core/useRecord.js";
import { LinkChips } from "../../core/Links.jsx";
import { TagField } from "../../core/TagField.jsx";

const tagsOf = s => String(s || "").split(/[,#]/).map(x => x.trim()).filter(Boolean);

function Editor({ rec, data, actions, onDelete }) {
  const [v, patch] = useRecord(rec, x => api.save("kb", x));
  return (
    <div className="kb-ed">
      <input className="kb-title" value={v.title || ""} placeholder={t("kbTitlePh")} onChange={e => patch({ title: e.target.value })} />
      <div className="inline">
        <select value={v.projectId || ""} onChange={e => patch({ projectId: e.target.value }, true)}><option value="">{t("noProject")}</option>{data.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <button className="ghost danger" title={t("delete")} onClick={onDelete}>🗑</button>
      </div>
      <TagField value={v.tags} onChange={x => patch({ tags: x }, true)} data={data} kind="note" text={`${v.title || ""}\n${v.body || ""}`} />
      <textarea className="kb-body" value={v.body || ""} placeholder={t("kbBodyPh")} onChange={e => patch({ body: e.target.value })} />
      <LinkChips value={v.links || []} onChange={l => patch({ links: l }, true)} data={data} actions={actions} self={{ type: "kb", id: v.id }} />
    </div>
  );
}

export default function KBPage({ data, actions, route }) {
  const all = data.kb || [];
  const [q, setQ] = useState("");
  const [tag, setTag] = useState("");
  const [sel, setSel] = useState(route?.kbId || "");
  useEffect(() => { if (route?.kbId) setSel(route.kbId); }, [route?.kbId]);
  const tags = useMemo(() => [...new Set(all.flatMap(x => tagsOf(x.tags)))].sort((a, b) => a.localeCompare(b)), [all]);
  const list = all.filter(x => (!tag || tagsOf(x.tags).includes(tag)) && (!q || `${x.title} ${x.body} ${x.tags}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => (b.updated || 0) - (a.updated || 0));
  const cur = all.find(x => x.id === sel);
  const add = async () => { const r = await api.save("kb", { title: "", body: "", tags: tag || "", projectId: "" }); await actions.refresh(); setSel(r.id); };
  const pname = id => data.projects.find(p => p.id === id)?.name;
  return (
    <div className="page page-full">
      <div className="page-head"><h1>{t("kb")}</h1><input data-search value={q} placeholder={t("search")} onChange={e => setQ(e.target.value)} /><span className="sp" /><button className="primary" onClick={add}>＋ {t("kbNew")}</button></div>
      {tags.length > 0 && <div className="kb-tags"><button className={"chip" + (!tag ? " on" : "")} onClick={() => setTag("")}>{t("all")}</button>{tags.map(x => <button key={x} className={"chip" + (tag === x ? " on" : "")} onClick={() => setTag(tag === x ? "" : x)}>#{x}</button>)}</div>}
      <div className="kb">
        <div className="kb-list">
          {list.map(x => (
            <button key={x.id} className={"note-item" + (x.id === sel ? " on" : "")} onClick={() => setSel(x.id)}>
              <b>{x.title || t("untitled")}</b>
              <small>{tagsOf(x.tags).map(g => "#" + g).join(" ")}{x.projectId ? " · " + (pname(x.projectId) || "") : ""} · {fmtDay(x.updated || x.created)}</small>
            </button>
          ))}
          {!list.length && all.length > 0 && <Empty title={t("search_none")} hint={t("em_search_h")} />}
        </div>
        {cur ? <Editor key={cur.id} rec={cur} data={data} actions={actions} onDelete={async () => { if (await ask(t("deleteConfirm"))) { await api.remove("kb", cur.id); setSel(""); } }} />
          : <div className="kb-ed empty-big"><img src="./cat.svg" alt="" /><p>{t("kbHint")}</p><button className="primary" onClick={add}>＋ {t("kbNew")}</button></div>}
      </div>
    </div>
  );
}

/** project overview: knowledge from this project */
export function ProjectKB({ data, actions, project }) {
  const list = (data.kb || []).filter(x => x.projectId === project.id);
  if (!list.length) return null;
  return (
    <section className="panel">
      <h2>💡 {t("kb")} <em>{list.length}</em></h2>
      <div className="rows">{list.map(x => <div key={x.id} className="row click" onClick={() => actions.go({ view: "kb", kbId: x.id })}><div className="row-tx"><b>{x.title || t("untitled")}</b><small>{String(x.body || "").slice(0, 90)}</small></div></div>)}</div>
    </section>
  );
}
