// Library of standards (general, not tied to one project).
// Two views: 📚 Library (folders = flags, book cards, drag a card onto a folder) and 📋 Overview (table).
// Files can be moved between standards, one file is the main document. Folder sweep groups files by standard.
import { errText } from "../../core/errors.js";
import { ViewSort, usePref, cmpText, Empty } from "../../core/ui.jsx";
import React, { useEffect, useMemo, useState } from "react";
import { t, getLang } from "../../core/i18n.js";
import { coll } from "../../core/util.js";
const NUM = { numeric: true };
import { api } from "../../core/api.js";
import { undoable } from "../../core/undo.js";
import { groupFiles, keyOf, cmpEd, parseName } from "./parse.js";
import { FullTextBar, FullTextHits } from "./FullText.jsx";
import { useFileDrop } from "../../core/drop.js";
import { Backlinks } from "../../core/Links.jsx";
import { BookmarkList } from "./Bookmarks.jsx";
import { DEFAULT_FLAGS, suggestFlags } from "./flags.js";
import { baseName, fileIcon, fmtSize } from "../inputs/stats.js";
import { Pen } from "../../core/ui.jsx";
import { ask } from "../../core/dialog.jsx";
import { TagField } from "../../core/TagField.jsx";
import { headText } from "./pdfask.js";
import { PdfAsk } from "./PdfAsk.jsx";
import { ExplainRef } from "./ExplainRef.jsx";
import { FolderSort, AiFolderBtn } from "./FolderSort.jsx";
import { ProjectMark } from "../../core/ProjectMark.jsx";

export const STD_ST = ["current", "superseded", "draft"];
const EXTS = ["pdf", "doc", "docx", "xls", "xlsx", "xlsm", "ppt", "pptx", "zip", "txt", "htm", "html", "epub", "rtf"];
const orgOf = s => (s.code || "").split(" ")[0] || "—";
// own (saved) folders keep their names; the built-in ones follow the app language
const flagsOf = data => data.docs?.["library-flags"] || DEFAULT_FLAGS.map(f => (getLang() === "en" && f.en ? { ...f, name: f.en } : f));
export const mainFile = s => (s.files || []).find(f => f.path === s.primary) || (s.files || [])[0];
const sortFiles = files => files.slice().sort(cmpEd);

function FlagChip({ f, onClick, on }) {
  return <span className={"flag-chip" + (on === false ? " off" : "")} style={{ "--fc": f.color }} onClick={onClick} title={f.name}>{f.short || f.name}</span>;
}

// ---------- editor (modal) ----------
function StdEditor({ std, data, actions, close }) {
  const [v, setV] = useState(std);
  const all = data.standards || [];
  const flags = flagsOf(data);
  const patch = o => setV(x => ({ ...x, ...o }));
  const files = v.files || [];
  const save = async (next = v, keep) => {
    await api.save("standards", { ...next, files: sortFiles(next.files || []) });
    await actions.refresh();
    if (!keep) close();
  };
  // move a file to another (or a new) standard – both are saved at once
  const moveFile = async (f, targetId) => {
    const rest = files.filter(x => x.path !== f.path);
    const me = { ...v, files: rest, primary: v.primary === f.path ? "" : v.primary };
    if (targetId === "__new") {
      const p = parseName(baseName(f.path));
      const n = { code: p.display || "", title: p.title || baseName(f.path), edition: f.edition || p.edition, year: f.year || p.year, status: "current", projectIds: [],
        files: [f], flags: suggestFlags({ code: p.display, title: p.title }), source: "manual" };
      await undoable(baseName(f.path), () => api.upsert("standards", [me, n]));
    } else {
      const tgt = all.find(s => s.id === targetId);
      if (!tgt) return;
      await undoable(baseName(f.path), () => api.upsert("standards", [me, { ...tgt, files: sortFiles([...(tgt.files || []).filter(x => x.path !== f.path), f]) }]));
    }
    setV(me);
    await actions.refresh();
    actions.toast("✓ " + t("lbMoved"));
  };
  useEffect(() => {
    const k = e => e.key === "Escape" && close();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [close]);
  const others = all.filter(s => s.id !== v.id).sort((a, b) => coll(NUM).compare(a.code || "~", b.code || "~"));
  return (
    <div className="overlay" onMouseDown={() => save(v)}>
      <div className="modal std-modal" onMouseDown={e => e.stopPropagation()}>
        <div className="std-modal-h">
          <span className="std-book-ic">📘</span>
          <input className="std-code-in" value={v.code || ""} placeholder={t("lbCode")} onChange={e => patch({ code: e.target.value })} />
          <select value={v.status || "current"} onChange={e => patch({ status: e.target.value })}>
            {STD_ST.map(x => <option key={x} value={x}>{t("lb_" + x)}</option>)}
          </select>
          <button className="ghost" onClick={() => save(v)}>✕</button>
        </div>
        <input className="std-title-in" value={v.title || ""} placeholder={t("title")} onChange={e => patch({ title: e.target.value })} />
        <div className="form-grid">
          <label>{t("lbEdition")}<input value={v.edition || ""} placeholder="Ed. 2.0 / Issue 6 Rev 18" onChange={e => patch({ edition: e.target.value })} /></label>
          <label>{t("lbYear")}<input value={v.year || ""} onChange={e => patch({ year: e.target.value })} /></label>
        </div>
        <TagField value={v.tags} onChange={x => patch({ tags: x }, true)} data={data} kind="standard" text={`${v.code || ""} ${v.title || ""}\n${v.notes || ""}`} getText={() => headText(v)} />
        <div className="std-projects">
          <span className="muted">{t("lbFolders")}:</span>
          {flags.map(f => {
            const on = (v.flags || []).includes(f.id);
            return <FlagChip key={f.id} f={f} on={on} onClick={() => patch({ flags: on ? v.flags.filter(x => x !== f.id) : [...(v.flags || []), f.id] })} />;
          })}
          {suggestFlags(v).some(id => !(v.flags || []).includes(id)) && (
            <button className="ghost sm" onClick={() => patch({ flags: [...new Set([...(v.flags || []), ...suggestFlags(v)])] })}>💡 {t("lbSuggest")}</button>
          )}
          <AiFolderBtn std={v} flags={flags} data={data} actions={actions} onPick={id => setV(x => ({ ...x, flags: [...new Set([...(x.flags || []), id])] }))} />
        </div>
        <div className="std-projects">
          <span className="muted">{t("projects")}:</span>
          {data.projects.filter(p => p.status !== "done" || (v.projectIds || []).includes(p.id)).map(p => {
            const on = (v.projectIds || []).includes(p.id);
            return (
              <button key={p.id} className={"chip-btn" + (on ? " on" : "")} onClick={() => patch({ projectIds: on ? v.projectIds.filter(x => x !== p.id) : [...(v.projectIds || []), p.id] })}>
                <ProjectMark p={p} /> {p.name}
              </button>
            );
          })}
        </div>
        <Backlinks data={data} actions={actions} type="standards" id={v.id} />
        <BookmarkList data={data} actions={actions} stdId={v.id} compact />
        <div className="std-files">
          <div className="std-files-h"><b>{t("inFiles")} ({files.length})</b><small className="muted">{t("lbMainHelp")}</small></div>
          {files.map((f, i) => {
            const isMain = (v.primary || files[0]?.path) === f.path;
            return (
              <div className={"std-file" + (isMain ? " main" : "")} key={f.path}>
                <button className={"star" + (isMain ? " on" : "")} title={t("lbMain")} onClick={() => patch({ primary: f.path })}>★</button>
                <span className="fx">{fileIcon(f.path)}</span>
                <button className="link" title={f.path} onClick={() => api.sys.openPath(f.path)}>{baseName(f.path)}</button>
                <input className="std-fed" value={f.edition || ""} placeholder={t("lbEdition")} onChange={e => patch({ files: files.map((x, j) => (j === i ? { ...x, edition: e.target.value } : x)) })} />
                <input className="std-fy" value={f.year || ""} placeholder={t("lbYear")} onChange={e => patch({ files: files.map((x, j) => (j === i ? { ...x, year: e.target.value } : x)) })} />
                <select className="std-move" value="" title={t("lbMove")} onChange={e => e.target.value && moveFile(f, e.target.value)}>
                  <option value="">↪ {t("lbMove")}</option>
                  <option value="__new">➕ {t("lbMoveNew")}</option>
                  {others.map(s => <option key={s.id} value={s.id}>{s.code || "—"} {s.title ? "· " + s.title.slice(0, 40) : ""}</option>)}
                </select>
                {/\.pdf$/i.test(f.path) && <button className="ghost sm" title={t("bmOpenApp")} onClick={() => actions.open("pdfAt", { path: f.path, stdId: v.id, title: `${v.code || ""} ${v.title || ""}`.trim() })}>📖</button>}
                <button className="ghost sm" title={t("inReveal")} onClick={() => api.call("reveal_path", { p: f.path })}>📂</button>
                <button className="ghost sm" title={t("delete")} onClick={() => patch({ files: files.filter((_, j) => j !== i) })}>✕</button>
              </div>
            );
          })}
          <div className="inline">
            <button onClick={async () => {
              const fs = await api.call("pick_files", { def: files[0] ? files[0].path.replace(/[\\/][^\\/]*$/, "") : null });
              if (fs?.length) {
                const add = fs.filter(p => !files.some(f => f.path === p)).map(p => {
                  const x = parseName(baseName(p));
                  return { path: p, edition: x.edition, year: x.year };
                });
                patch({ files: sortFiles([...files, ...add]) });
              }
            }}>＋ {t("inAddFiles")}</button>
          </div>
        </div>
        <label className="full">{t("inNotes")}<textarea rows={2} value={v.notes || ""} onChange={e => patch({ notes: e.target.value })} /></label>
        <div className="modal-foot">
          <button className="ghost danger" onClick={async () => { if (await ask(t("deleteConfirm"))) { await api.remove("standards", v.id); await actions.refresh(); close(); } }}>🗑 {t("delete")}</button>
          <span className="sp" />
          <button onClick={close}>{t("cancel")}</button>
          <button className="primary" onClick={() => save(v)}>{t("save")}</button>
        </div>
      </div>
    </div>
  );
}

// ---------- folder sweep review ----------
function SweepReview({ data, actions, folder, groups, close }) {
  const existing = useMemo(() => new Map((data.standards || []).map(s => [keyOf(s), s])), [data.standards]);
  const [rows, setRows] = useState(() =>
    groups.map(g => {
      const ex = existing.get(g.key);
      const known = new Set((ex?.files || []).map(f => f.path));
      const newFiles = g.files.filter(f => !known.has(f.path));
      return { ...g, ex, newFiles, on: newFiles.length > 0 && (!!g.code || !!ex) };
    }));
  const set = (i, o) => setRows(r => r.map((x, j) => (j === i ? { ...x, ...o } : x)));
  const chosen = rows.filter(r => r.on && r.newFiles.length);
  const doImport = async () => {
    const byKey = new Map();
    for (const r of chosen) {
      const k = keyOf({ code: r.code, title: r.title });
      const base = byKey.get(k) || (r.ex ? { ...r.ex } : { code: r.code, title: r.title, status: "current", projectIds: [], files: [], source: "scan", flags: suggestFlags(r) });
      const files = sortFiles([...(base.files || []), ...r.newFiles.map(f => ({ path: f.path, edition: f.edition, year: f.year }))]
        .filter((f, i, a) => a.findIndex(x => x.path === f.path) === i));
      byKey.set(k, { ...base, code: base.code || r.code, title: base.title || r.title, files, edition: files[0]?.edition || base.edition || "", year: files[0]?.year || base.year || "" });
    }
    const items = [...byKey.values()];
    if (items.length) await api.upsert("standards", items);
    const folders = (data.docs?.["library-folders"] || []).filter(f => f.path !== folder);
    await api.writeDoc("library-folders", [{ path: folder, last: Date.now() }, ...folders].slice(0, 12));
    await actions.refresh();
    actions.toast(`✓ ${t("lbImported", { n: items.length, f: chosen.reduce((a, r) => a + r.newFiles.length, 0) })}`);
    close();
  };
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal sweep" onMouseDown={e => e.stopPropagation()}>
        <h2>🔎 {t("lbSweepTitle")}</h2>
        <p className="muted">{folder} · {t("lbFound", { n: rows.length, f: rows.reduce((a, r) => a + r.files.length, 0) })}</p>
        <div className="inline">
          <button className="sm" onClick={() => setRows(r => r.map(x => ({ ...x, on: x.newFiles.length > 0 })))}>{t("lbAll")}</button>
          <button className="sm" onClick={() => setRows(r => r.map(x => ({ ...x, on: false })))}>{t("lbNone")}</button>
          <span className="muted">{t("lbSweepHelp")}</span>
        </div>
        <div className="sweep-list">
          {rows.map((r, i) => (
            <div key={r.key} className={"sweep-row" + (r.on ? " on" : "") + (!r.newFiles.length ? " known" : "")}>
              <input type="checkbox" checked={r.on} disabled={!r.newFiles.length} onChange={e => set(i, { on: e.target.checked })} />
              <input className="sw-code" value={r.code} placeholder={t("lbCode")} onChange={e => set(i, { code: e.target.value })} />
              <input className="sw-title" value={r.title} placeholder={t("title")} onChange={e => set(i, { title: e.target.value })} />
              <span className="sw-ed">{[r.edition, r.year].filter(Boolean).join(" · ")}</span>
              <span className={"badge " + (r.ex ? (r.newFiles.length ? "st-hold" : "") : "st-active")}>
                {r.ex ? (r.newFiles.length ? `+${r.newFiles.length} → ${t("lbExisting")}` : t("lbKnown")) : `${t("lbNew")} · ${r.files.length}`}
              </span>
              <details>
                <summary>{r.files.length} 📎</summary>
                {r.files.map(f => <div key={f.path} className="sw-file">{fileIcon(f.path)} {f.name} <small>{[f.edition, f.year, fmtSize(f.size)].filter(Boolean).join(" · ")}</small></div>)}
              </details>
            </div>
          ))}
        </div>
        <div className="modal-foot">
          <span className="muted">{t("lbChosen", { n: chosen.length })}</span>
          <span className="sp" />
          <button onClick={close}>{t("cancel")}</button>
          <button className="primary" disabled={!chosen.length} onClick={doImport}>{t("lbImport")}</button>
        </div>
      </div>
    </div>
  );
}

// ---------- folders panel (flags) ----------
function Folders({ data, actions, list, folder, setFolder, onSort }) {
  const flags = flagsOf(data);
  const [edit, setEdit] = useState(null);
  const [over, setOver] = useState("");
  const count = id => (id === "*" ? list.length : id === "" ? list.filter(s => !(s.flags || []).length).length : list.filter(s => (s.flags || []).includes(id)).length);
  const saveFlags = async fl => {
    await api.writeDoc("library-flags", fl);
    actions.refresh();
  };
  const drop = async (e, id) => {
    e.preventDefault();
    setOver("");
    const sid = e.dataTransfer.getData("text/std");
    const s = list.find(x => x.id === sid);
    if (!s || !id || id === "*") return;
    const msg = { ctx: actions, msg: "📁 " + (s.code || s.title || "") };
    if (id === "") return undoable(s.code || s.title || "", () => api.save("standards", { ...s, flags: [] }), msg).then(actions.refresh);
    if (!(s.flags || []).includes(id)) {
      await undoable(s.code || s.title || "", () => api.save("standards", { ...s, flags: [...(s.flags || []), id] }), msg);
      actions.refresh();
    }
  };
  const item = (id, label, color, extra) => (
    <button key={id} className={"fold" + (folder === id ? " on" : "") + (over === id ? " over" : "")} onClick={() => setFolder(id)}
      onDragOver={e => (e.preventDefault(), setOver(id))} onDragLeave={() => setOver("")} onDrop={e => drop(e, id)}>
      <span className="fold-ic" style={{ background: color || "var(--muted)" }} />{label}<em>{count(id)}</em>{extra}
    </button>
  );
  return (
    <aside className="lib-folders">
      {item("*", "📚 " + t("lbAllStd"), "var(--accent)")}
      <div className="fold-sec">{t("lbFolders")}</div>
      {flags.map(f => item(f.id, f.name, f.color, <span className="fold-edit" title={t("rename")} onClick={e => (e.stopPropagation(), setEdit({ ...f }))}><Pen size={12} /></span>))}
      {item("", t("lbNoFolder"), "transparent")}
      <button className="fold add" onClick={() => setEdit({ id: "", name: "", short: "", color: "#0ea5e9" })}>＋ {t("lbNewFolder")}</button>
      <button className="fold add" title={t("lbAutoHelp")} disabled={!list.some(s => !(s.flags || []).length)} onClick={onSort}>✨ {t("lbAuto")}</button>
      <p className="muted fold-hint">{t("lbDragHint")}</p>
      {edit && (
        <div className="fold-editor">
          <input autoFocus value={edit.name} placeholder={t("lbFolderName")} onChange={e => setEdit({ ...edit, name: e.target.value })} />
          <div className="inline">
            <input className="fold-short" value={edit.short} maxLength={5} placeholder="UK" onChange={e => setEdit({ ...edit, short: e.target.value })} />
            <input type="color" value={edit.color} onChange={e => setEdit({ ...edit, color: e.target.value })} />
          </div>
          <div className="inline">
            <button className="primary sm" disabled={!edit.name.trim()} onClick={async () => {
              const f = { ...edit, id: edit.id || "f" + Date.now().toString(36), short: edit.short || edit.name.slice(0, 4) };
              await saveFlags(edit.id ? flags.map(x => (x.id === edit.id ? f : x)) : [...flags, f]);
              setEdit(null);
            }}>{t("save")}</button>
            <button className="sm" onClick={() => setEdit(null)}>{t("cancel")}</button>
            {edit.id && <button className="ghost danger sm" onClick={async () => { if (await ask(t("deleteConfirm"))) { await saveFlags(flags.filter(x => x.id !== edit.id)); setEdit(null); } }}>🗑</button>}
          </div>
        </div>
      )}
    </aside>
  );
}

function Book({ s, data, flags, onOpen }) {
  const f = mainFile(s);
  const projects = data.projects.filter(p => (s.projectIds || []).includes(p.id));
  const fl = flags.filter(x => (s.flags || []).includes(x.id));
  return (
    <div className={"book st-" + (s.status || "current")} draggable onDragStart={e => e.dataTransfer.setData("text/std", s.id)} onClick={onOpen}
      style={{ "--spine": fl[0]?.color || "var(--border)" }}>
      <div className="book-flags">{fl.map(x => <FlagChip key={x.id} f={x} />)}</div>
      <b className="book-code">{s.code || "—"}</b>
      <span className="book-title">{s.title}</span>
      <div className="book-foot">
        <span>{[s.edition, s.year].filter(Boolean).join(" · ") || " "}</span>
        <span className="sp" />
        {projects.map(p => <i key={p.id} title={p.name} style={{ background: p.color }} />)}
        {f && <button className="ghost sm" title={baseName(f.path)} onClick={e => (e.stopPropagation(), api.sys.openPath(f.path))}>{fileIcon(f.path)}{(s.files || []).length > 1 ? <sub>{s.files.length}</sub> : null}</button>}
      </div>
      {s.status !== "current" && <span className={"badge book-st std-st-" + s.status}>{t("lb_" + s.status)}</span>}
    </div>
  );
}

export default function Library({ data, actions, route }) {
  const list = data.standards || [];
  const flags = flagsOf(data);
  const [view, setView] = useState(() => localStorage.getItem("pm-lib-view") || "shelf");
  const [folder, setFolder] = useState("*");
  const [sorting, setSorting] = useState(false);
  const [q, setQ] = useState("");
  const [st, setSt] = useState("");
  const [pf, setPf] = useState("");
  const [sort, setSort] = usePref("lib-sort", "code");
  const [dir, setDir] = usePref("lib-dir", "asc");
  const [layout, setLayout] = usePref("lib-layout", "list");
  const [collapsed, setCollapsed] = usePref("lib-collapsed", []);
  const toggleGroup = id => setCollapsed(collapsed.includes(id) ? collapsed.filter(x => x !== id) : [...collapsed, id]);
  const [editId, setEditId] = useState(null);
  const [sweep, setSweep] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    try {
      localStorage.setItem("pm-lib-view", view);
    } catch (e) {
      /* ignore */
    }
  }, [view]);
  const shown = list
    .filter(s => folder === "*" || (folder === "" ? !(s.flags || []).length : (s.flags || []).includes(folder)))
    .filter(s => (!st || (s.status || "current") === st) && (!pf || (s.projectIds || []).includes(pf)))
    .filter(s => !q || `${s.code} ${s.title} ${s.tags} ${s.notes} ${s.edition}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (dir === "desc" ? -1 : 1) * ({
      code: () => cmpText(a.code, b.code),
      title: () => cmpText(a.title, b.title),
      year: () => cmpText(b.year, a.year),
      new: () => (b.created || 0) - (a.created || 0),
      files: () => (b.files || []).length - (a.files || []).length,
      status: () => STD_ST.indexOf(a.status || "current") - STD_ST.indexOf(b.status || "current") || cmpText(a.code, b.code),
    }[sort] || (() => cmpText(a.code, b.code)))());
  const folders = data.docs?.["library-folders"] || [];
  const runSweep = async path => {
    const dir = path || (await api.sys.pickFolder(folders[0]?.path || ""));
    if (!dir) return;
    setBusy(true);
    try {
      const r = await api.call("scan_folder", { path: dir, exts: EXTS });
      setSweep({ folder: dir, groups: groupFiles(r.files) });
      if (r.truncated) actions.toast("⚠ " + t("lbTruncated"));
    } catch (e) {
      actions.toast("⚠ " + errText(e));
    }
    setBusy(false);
  };
  const add = async () => {
    const s = await api.save("standards", { code: "", title: t("lbNewStd"), status: "current", projectIds: pf ? [pf] : [], files: [], flags: folder && folder !== "*" ? [folder] : [], source: "manual" });
    await actions.refresh();
    setEditId(s.id);
  };
  useEffect(() => { if (route?.stdId) setEditId(route.stdId); }, [route?.stdId]);
  const editing = list.find(s => s.id === editId);
  // files / a folder dragged from Windows → the same review as a folder scan
  const dropRef = useFileDrop(paths => {
    if (paths.length === 1 && !/\.[a-z0-9]{2,5}$/i.test(paths[0])) return runSweep(paths[0]);
    setSweep({ folder: "", groups: groupFiles(paths.map(p => ({ path: p, name: baseName(p) }))) });
  });
  const filters = (
    <>
    <div className="lib-filters">
      <input className="lib-q" value={q} placeholder={t("search")} onChange={e => setQ(e.target.value)} />
      <select value={st} onChange={e => setSt(e.target.value)}>
        <option value="">{t("status")}: {t("all").toLowerCase()}</option>
        {STD_ST.map(x => <option key={x} value={x}>{t("lb_" + x)}</option>)}
      </select>
      <select value={pf} onChange={e => setPf(e.target.value)}>
        <option value="">{t("all_projects")}</option>
        {data.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <ViewSort views={view === "shelf" ? [{ id: "list", icon: "☰", label: t("vList") }, { id: "grid", icon: "▦", label: t("vGrid") }] : null} view={layout} setView={setLayout}
        sorts={[{ id: "code", label: t("lbCode") }, { id: "title", label: t("sName") }, { id: "year", label: t("lbYear") }, { id: "new", label: t("lbNewest") }, { id: "files", label: t("sFiles") }, { id: "status", label: t("status") }]}
        sort={sort} setSort={setSort} dir={dir} setDir={setDir} />
    </div>
    <PdfAsk data={data} actions={actions} initial={route?.pdfAsk || ""} />
    <details className="xr-det" open={!!route?.explain}><summary>📜 {t("xrTitle")}</summary><ExplainRef data={data} actions={actions} initial={route?.explain || ""} auto={!!route?.explain} /></details>
    <FullTextBar data={data} actions={actions} />
    {(data.bookmarks || []).length > 0 && <details className="bm-box"><summary>🔖 {t("bmTitle")} ({data.bookmarks.length})</summary><BookmarkList data={data} actions={actions} /></details>}
    <FullTextHits data={data} q={q} onOpen={setEditId} />
    </>
  );
  // list: grouped by the first folder flag (in the folder order), untagged standards at the very bottom
  const grouped = (() => {
    const g = flags.map(f => ({ f, items: [] }));
    const none = { f: null, items: [] };
    for (const s of shown) {
      const first = g.find(x => (s.flags || []).includes(x.f.id));
      (first || none).items.push(s);
    }
    return [...g.filter(x => x.items.length), ...(none.items.length ? [none] : [])];
  })();
  const stdRow = s => (
    <div key={s.id} className={"std-row st-" + (s.status || "current")} onClick={() => setEditId(s.id)}>
      <b className="std-code">{s.code || "—"}</b>
      <span className="std-title">{s.title}</span>
      <span className="std-ed">{[s.edition, s.year].filter(Boolean).join(" · ")}</span>
      <span className="std-flags">{flags.filter(f => (s.flags || []).includes(f.id)).map(f => <FlagChip key={f.id} f={f} />)}</span>
      <span className="std-nf">{(s.files || []).length ? `📎 ${s.files.length}` : ""}</span>
      <span className={"badge std-st-" + (s.status || "current")}>{t("lb_" + (s.status || "current"))}</span>
    </div>
  );
  const stdTable = (
    <div className="std-table">
      <div className="std-row std-head"><span>{t("lbCode")}</span><span>{t("title")}</span><span className="std-ed">{t("lbEdition")}</span><span className="std-flags">{t("lbFolders")}</span><span /><span>{t("status")}</span></div>
      {grouped.map(g => (
        <div className="std-group" key={g.f?.id || "-"}>
          <button className={"std-gh" + (collapsed.includes(g.f?.id || "-") ? " shut" : "")} onClick={() => toggleGroup(g.f?.id || "-")}>
            <span className="std-gh-arrow">▾</span>
            {g.f ? <><i style={{ background: g.f.color }} /><b>{g.f.name}</b></> : <b className="muted">{t("lbUntagged")}</b>}
            <small>{g.items.length}</small>
          </button>
          {!collapsed.includes(g.f?.id || "-") && g.items.map(stdRow)}
        </div>
      ))}
      {!shown.length && <Empty title={t("search_none")} hint={t("em_search_h")} />}
    </div>
  );
  return (
    <div className="page" ref={dropRef} data-drop>
      <div className="page-head">
        <h1>{t("library")}</h1>
        <span className="muted">{list.length} {t("lbCount")} · {list.reduce((a, s) => a + (s.files || []).length, 0)} 📎</span>
        <div className="seg">
          <button className={view === "shelf" ? "on" : ""} onClick={() => setView("shelf")}>📚 {t("lbShelf")}</button>
          <button className={view === "table" ? "on" : ""} onClick={() => setView("table")}>📋 {t("overview")}</button>
        </div>
        <span className="sp" />
        <button className="primary" onClick={add}>＋ {t("lbAdd")}</button>
        <button disabled={busy} onClick={() => runSweep()}>{busy ? "…" : "🔎 " + t("lbSweep")}</button>
        {folders.slice(0, 2).map(f => (
          <button key={f.path} className="ghost sm" title={f.path} disabled={busy} onClick={() => runSweep(f.path)}>↻ {baseName(f.path) || f.path}</button>
        ))}
      </div>
      {!list.length ? (
        <div className="empty big"><img src="./cat.svg" alt="" /><p>{t("lbEmpty")}</p>
          <div className="inline"><button className="primary" onClick={() => runSweep()}>🔎 {t("lbSweep")}</button><button onClick={add}>＋ {t("lbAdd")}</button></div></div>
      ) : view === "shelf" ? (
        <div className="lib-shelf">
          <Folders data={data} actions={actions} list={list} folder={folder} setFolder={setFolder} onSort={() => setSorting(true)} />
          <div className="lib-main">
            {filters}
            {layout === "list" ? stdTable : (
              <div className="books">
                {shown.map(s => <Book key={s.id} s={s} data={data} flags={flags} onOpen={() => setEditId(s.id)} />)}
                {!shown.length && <Empty title={t("search_none")} hint={t("em_search_h")} />}
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          {filters}
          {stdTable}
        </>
      )}
      {editing && <StdEditor key={editing.id} std={editing} data={data} actions={actions} close={() => setEditId(null)} />}
      {sorting && <FolderSort data={data} flags={flags} actions={actions} close={() => setSorting(false)} />}
      {sweep && <SweepReview data={data} actions={actions} folder={sweep.folder} groups={sweep.groups} close={() => setSweep(null)} />}
    </div>
  );
}

// project overview: standards linked to this project (opens the main document)
export function ProjectStandards({ data, actions, project }) {
  const list = (data.standards || []).filter(s => (s.projectIds || []).includes(project.id)).sort((a, b) => coll(NUM).compare(a.code || "", b.code || ""));
  const others = (data.standards || []).filter(s => !(s.projectIds || []).includes(project.id));
  const link = async (s, on) => {
    await api.save("standards", { ...s, projectIds: on ? [...(s.projectIds || []), project.id] : (s.projectIds || []).filter(x => x !== project.id) });
    actions.refresh();
  };
  return (
    <section className="panel">
      <h2>📚 {t("lbProject")} <em>{list.length}</em></h2>
      <div className="rows">
        {list.map(s => {
          const f = mainFile(s);
          return (
            <div className="row" key={s.id}>
              <div className="row-tx"><b>{s.code} <span className="muted">{s.title}</span></b><small>{[s.edition, s.year, t("lb_" + (s.status || "current")), f && baseName(f.path)].filter(Boolean).join(" · ")}</small></div>
              {f && <button className="sm" title={f.path} onClick={() => api.sys.openPath(f.path)}>{fileIcon(f.path)}</button>}
              <button className="ghost sm" title={t("delete")} onClick={() => link(s, false)}>✕</button>
            </div>
          );
        })}
        {!list.length && <div className="empty">{t("nothing")}</div>}
      </div>
      {others.length > 0 && (
        <select className="std-link" value="" onChange={e => { const s = others.find(x => x.id === e.target.value); if (s) link(s, true); }}>
          <option value="">＋ {t("lbLink")}</option>
          {others.map(s => <option key={s.id} value={s.id}>{s.code} {s.title}</option>)}
        </select>
      )}
    </section>
  );
}
