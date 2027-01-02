// Document control: revision table per document (Rev · Description · Author · Checked · Approved, each person
// with a date) – the same table as in the reports. Excel export in the report layout, copy into Word.
// Each revision keeps links to the files that were sent (the files stay where they are) and/or their online links.
import React, { useEffect, useMemo, useState } from "react";
import { t } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { pushUndo } from "../../core/undo.js";
import { todayIso, fmtDate } from "../../core/util.js";
import { useRecord } from "../../core/useRecord.js";
import { ask, askText } from "../../core/dialog.jsx";
import { useFileDrop } from "../../core/drop.js";
import { baseName, fileIcon, fmtSize } from "../inputs/stats.js";
import { exportSheets } from "../../core/exporter.jsx";

const after = last => {
  if (/^\d+$/.test(last)) return String(Number(last) + 1);
  if (/^[A-Z]$/i.test(last)) return String.fromCharCode(last.toUpperCase().charCodeAt(0) + 1);
  const m = last.match(/^(.*?)(\d+)$/);
  return m ? m[1] + String(Number(m[2]) + 1).padStart(m[2].length, "0") : last + "1";
};
// follows the last row, skipping numbers that already exist (rows can be moved around)
const nextRev = (revs, scheme) => {
  if (!revs.length) return scheme === "alpha" ? "A" : scheme === "p" ? "P01" : "1";
  const used = new Set(revs.map(r => String(r.rev || "")));
  let n = after(String(revs[revs.length - 1].rev || ""));
  while (used.has(n)) n = after(n);
  return n;
};
// external designation of a revision: doc template "{id}_REV-{rev}" (per project), or typed per revision
export const extId = d => d.idExternal || d.docNo || "";
export const revLabel = (d, rv) => rv.label || (extId(d) ? (d.extTpl || "{id}_REV-{rev}").replace("{id}", extId(d)).replace("{rev}", rv.rev ?? "") : d.title || "");
// internal numbering suggestion, e.g. TR2026-12-01 = year-month-number of the project in that month
export function suggestInternal(all, prefix = "TR") {
  const d = new Date(), y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0");
  const re = new RegExp(`^${prefix}\\s?${y}-${m}-(\\d+)`, "i");
  const n = Math.max(0, ...all.map(x => Number((x.idInternal || "").match(re)?.[1] || 0)));
  return `${prefix}${y}-${m}-${String(n + 1).padStart(2, "0")}`;
}
const dmy = iso => (iso ? iso.split("-").reverse().join("/") : "");
const ROLES = ["author", "checked", "approved"];

// ---------- export: report layout (two rows per revision: names, then dates) ----------
function sheetOf(doc, sk) {
  const H = [t("dcRev"), t("dcDesc"), t("dcAuthor"), t("dcChecked"), t("dcApproved")];
  const head = { bold: true, border: true, align: "center", valign: "center", bg: "D9E1F2" };
  const cell = { border: true, align: "center", valign: "center", wrap: true };
  const cells = [], merges = [];
  let r = 0;
  if (doc.title || extId(doc)) {
    cells.push({ r, c: 0, v: [extId(doc), doc.idInternal, doc.title].filter(Boolean).join(" – "), fmt: { bold: true, size: 12 } });
    r += 2;
  }
  H.forEach((h, c) => cells.push({ r, c, v: h, fmt: head }));
  r++;
  for (const rv of doc.revs || []) {
    merges.push({ r1: r, c1: 0, r2: r + 1, c2: 0, v: String(rv.rev ?? ""), fmt: cell });
    merges.push({ r1: r, c1: 1, r2: r + 1, c2: 1, v: rv.desc || "", fmt: { ...cell, align: "left" } });
    ROLES.forEach((k, i) => {
      cells.push({ r, c: 2 + i, v: rv[k] || "", fmt: cell });
      cells.push({ r: r + 1, c: 2 + i, v: dmy(rv[k + "Date"]), fmt: cell });
    });
    r += 2;
  }
  return { name: (extId(doc) || doc.title || "Document control").slice(0, 31), cols: [10, 44, 20, 20, 20], cells, merges };
}
function htmlOf(doc) {
  const td = 'style="border:1px solid #000;padding:3px 6px;text-align:center;vertical-align:middle;font-family:Arial;font-size:10pt"';
  const th = 'style="border:1px solid #000;padding:3px 6px;text-align:center;font-weight:bold;background:#D9E1F2;font-family:Arial;font-size:10pt"';
  const esc = s => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const lines = s => esc(s).replace(/\n/g, "<br>").replace(/  /g, "&nbsp; ");
  let h = `<table style="border-collapse:collapse"><tr>${[t("dcRev"), t("dcDesc"), t("dcAuthor"), t("dcChecked"), t("dcApproved")].map(x => `<th ${th}>${esc(x)}</th>`).join("")}</tr>`;
  for (const rv of doc.revs || []) {
    h += `<tr><td ${td} rowspan="2">${esc(rv.rev)}</td><td ${td.replace("center;v", "left;v")} rowspan="2">${lines(rv.desc)}</td>${ROLES.map(k => `<td ${td}>${esc(rv[k])}</td>`).join("")}</tr>`;
    h += `<tr>${ROLES.map(k => `<td ${td}>${esc(dmy(rv[k + "Date"]))}</td>`).join("")}</tr>`;
  }
  return h + "</table>";
}
async function copyTable(doc, actions) {
  const html = htmlOf(doc);
  const text = (doc.revs || []).map(r => [r.rev, r.desc, ...ROLES.map(k => `${r[k] || ""} ${dmy(r[k + "Date"])}`)].join("\t")).join("\n");
  try {
    await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([text], { type: "text/plain" }) })]);
  } catch {
    await navigator.clipboard.writeText(text);
  }
  actions.toast("✓ " + t("dcCopied"));
}
export async function exportDocs(docs, name, actions) {
  const p = await exportSheets(name, { sheets: docs.map(d => sheetOf(d)) });
  if (p) actions.toast("✓ " + p, { label: t("open"), fn: () => window.pm.openPath(p) });
}

// date with a "today" shortcut inside the field while it is empty
function DateIn({ value, onChange }) {
  return (
    <span className="dc-date">
      <input type="date" className={value ? "" : "empty"} value={value || ""} onChange={e => onChange(e.target.value)} />
      {!value && <button type="button" className="dc-today" onClick={() => onChange(todayIso())}>{t("dcToday").toLowerCase()}</button>}
    </span>
  );
}

// files sent with a revision: add by button or drag & drop; warns when a file is gone or was changed after submission
function SentFiles({ files, submitted, folder, onAdd, onRemove, onChange }) {
  const [stats, setStats] = useState({});
  const local = files.filter(f => f.path).map(f => f.path);
  const key = local.join("|");
  useEffect(() => {
    if (!local.length) return;
    api.call("file_stats", { paths: local }).then(r => setStats(Object.fromEntries((r || []).map(x => [x.path, x])))).catch(() => {});
  }, [key]); // eslint-disable-line
  const drop = useFileDrop(onAdd);
  const sentEnd = submitted ? new Date(submitted + "T23:59:59").getTime() : 0;
  // online location (SharePoint, OneDrive …): on its own or next to the file on disk; used by the transmittal
  const askLink = async def => {
    const url = (await askText(t("dcLinkQ"), def || "https://"))?.trim();
    return url && /^https?:\/\/\S+$/i.test(url) ? url : "";
  };
  const addLink = async () => {
    const url = await askLink();
    if (!url) return;
    const guess = decodeURIComponent(url.split(/[?#]/)[0].split("/").pop() || "");
    const name = (await askText(t("dcLinkName"), /\.\w{2,5}$/.test(guess) ? guess : ""))?.trim();
    if (name !== undefined) onChange([...files, { url, name: name || guess || url }]);
  };
  const setLink = async f => {
    const url = await askLink(f.url);
    if (url) onChange(files.map(x => (x === f ? { ...x, url } : x)));
  };
  const pick = async () => {
    const last = local[local.length - 1];
    const paths = await api.call("pick_files", { def: last ? last.replace(/[\\/][^\\/]*$/, "") : folder || null });
    if (paths?.length) onAdd(paths);
  };
  return (
    <div className="dc-files" ref={drop} data-drop>
      <span className="dc-files-h">📎 {t("dcFiles")}</span>
      {files.map(f => {
        const st = f.path ? stats[f.path] : null;
        const gone = st && !st.exists;
        const changed = st?.exists && sentEnd && st.modified > sentEnd;
        return (
          <span key={f.path || f.url} className={"dc-file" + (gone ? " gone" : "")} title={[f.path, f.url].filter(Boolean).join("\n")}>
            <button className="link" onClick={() => (f.path ? api.sys.openPath(f.path) : window.pm.openUrl(f.url))}>{f.path ? fileIcon(f.path) + " " + baseName(f.path) : "🌐 " + f.name}</button>
            <small>{gone ? "⚠ " + t("dcFileGone") : st ? fmtSize(st.size) : ""}</small>
            {changed ? <small className="dc-changed">⚠ {t("dcFileChanged")}</small> : null}
            {f.path && <button className="ghost sm" title={t("dcReveal")} onClick={() => api.call("reveal_path", { p: f.path })}>📂</button>}
            {f.path && f.url ? <button className="ghost sm" title={t("dcLinkOpen")} onClick={() => window.pm.openUrl(f.url)}>🌐</button> : null}
            <button className="ghost sm" title={t(f.url ? "dcLinkEdit" : "dcLinkSet")} onClick={() => setLink(f)}>🔗</button>
            <button className="ghost sm" title={t("dcRemoveFile")} onClick={() => onRemove(f)}>✕</button>
          </span>
        );
      })}
      <button className="ghost sm" title={t("dcDropHint")} onClick={pick}>＋ {t("dcAddFiles")}</button>
      <button className="ghost sm" title={t("dcLinkHint")} onClick={addLink}>＋ {t("dcAddLink")}</button>
    </div>
  );
}

function DocEditor({ doc, data, actions }) {
  const [v, patch] = useRecord(doc, x => api.save("docctl", x));
  const me = data.settings?.userName || "";
  const revs = v.revs || [];
  const setRev = (i, o, now) => patch(x => ({ revs: (x.revs || []).map((r, k) => (k === i ? { ...r, ...(typeof o === "function" ? o(r) : o) } : r)) }), now);
  const addFiles = (i, paths) => setRev(i, r => ({ files: [...(r.files || []), ...[...new Set(paths)].filter(p => !(r.files || []).some(f => f.path === p)).map(p => ({ path: p }))] }), true);
  const folder = data.projects?.find(p => p.id === v.projectId)?.folderPath;
  // reorder by dragging the ⠿ handle under the revision number
  const [drag, setDrag] = useState(null); // { from, over }
  const move = (from, to) => {
    const before = v.revs || [];
    patch(x => {
      const list = [...(x.revs || [])];
      list.splice(to, 0, ...list.splice(from, 1));
      return { revs: list };
    }, true);
    // Ctrl+Z puts the old order back (saved straight to the record – this editor may be closed by then)
    pushUndo({ label: v.title || v.docNo || t("dcTitle"), fn: async () => { await api.save("docctl", { id: v.id, revs: before }); } });
  };
  const dropOn = i => ({
    onDragOver: e => {
      if (!drag || !e.dataTransfer.types.includes("text/dc-rev")) return;
      e.preventDefault();
      if (drag.over !== i) setDrag({ ...drag, over: i });
    },
    onDrop: e => {
      if (!drag) return;
      e.preventDefault();
      if (drag.from !== i) move(drag.from, i);
      setDrag(null);
    },
  });
  const mark = i => (!drag || drag.over !== i || drag.from === i ? "" : drag.from < i ? " dc-drop-after" : " dc-drop-before");
  const addRev = () => {
    const prev = revs[revs.length - 1];
    patch({ revs: [...revs, { rev: nextRev(revs, v.scheme), desc: revs.length ? "" : t("dcFirst"), author: me, authorDate: todayIso(), checked: prev?.checked || "", checkedDate: "", approved: prev?.approved || "", approvedDate: "" }] }, true);
  };
  return (
    <div className="dc-ed">
      <div className="dc-meta">
        <label>{t("dcTitle")}<input value={v.title || ""} onChange={e => patch({ title: e.target.value })} /></label>
        <label>{t("dcIdExt")}<input value={extId(v)} placeholder={t("dcIdExtPh")} onChange={e => patch({ idExternal: e.target.value, docNo: "" })} /></label>
        <label>{t("dcIdInt")}<div className="inline nowrap"><input value={v.idInternal || ""} placeholder={t("dcIdIntPh")} onChange={e => patch({ idInternal: e.target.value })} />
          <button className="ghost sm" title={t("dcSuggest")} onClick={() => patch({ idInternal: suggestInternal(data.docctl || []) }, true)}>💡</button></div></label>
        <label>{t("dcTpl")}<input value={v.extTpl || ""} placeholder="{id}_REV-{rev}" title={t("dcTplHint")} onChange={e => patch({ extTpl: e.target.value })} /></label>
        <label>{t("dcScheme")}<select value={v.scheme || "num"} onChange={e => patch({ scheme: e.target.value }, true)}>
          <option value="num">1, 2, 3…</option><option value="alpha">A, B, C…</option><option value="p">P01, P02…</option>
        </select></label>
      </div>
      <div className="dc-table">
        <div className="dc-row dc-head"><span>{t("dcRev")}</span><span>{t("dcDesc")}</span><span>{t("dcAuthor")}</span><span>{t("dcChecked")}</span><span>{t("dcApproved")}</span><span /></div>
        {revs.map((r, i) => (
          <div className={"dc-row" + (drag?.from === i ? " dc-moving" : "") + mark(i)} key={i} {...dropOn(i)}>
            <div className="dc-revcell">
              <input className="dc-rev" value={r.rev ?? ""} onChange={e => setRev(i, { rev: e.target.value })} />
              {revs.length > 1 && <span className="dc-grip" draggable="true" title={t("dcMove")}
                onDragStart={e => { e.dataTransfer.setData("text/dc-rev", String(i)); e.dataTransfer.effectAllowed = "move"; setDrag({ from: i, over: i }); }}
                onDragEnd={() => setDrag(null)}>⠿</span>}
            </div>
            <textarea className="dc-grow dc-desc" rows={2} value={r.desc || ""} placeholder={t("dcDescPh")} onChange={e => setRev(i, { desc: e.target.value })} />
            {ROLES.map(k => (
              <div className="dc-person" key={k}>
                <input value={r[k] || ""} placeholder={t("dcName")} list="dc-people" onChange={e => setRev(i, { [k]: e.target.value })} />
                <DateIn value={r[k + "Date"]} onChange={d => setRev(i, { [k + "Date"]: d })} />
              </div>
            ))}
            <button className="ghost sm dc-del" title={t("delete")} onClick={async () => await ask(t("deleteConfirm")) && patch({ revs: revs.filter((_, k) => k !== i) }, true)}>✕</button>
            <label className="dc-field dc-f-name"><span>{t("dcLabel")}</span><textarea className="dc-grow" rows={1} value={r.label || ""} placeholder={revLabel(v, { ...r, label: "" })} onKeyDown={e => e.key === "Enter" && e.preventDefault()} onChange={e => setRev(i, { label: e.target.value.replace(/[\r\n]+/g, " ") })} /></label>
            <div className="dc-field dc-f-date"><span>📤 {t("dcSubmitted")}</span><DateIn value={r.submitted} onChange={d => setRev(i, { submitted: d })} /></div>
            <label className="dc-field dc-f-note"><span>{t("dcNote")}</span><textarea className="dc-grow" rows={1} value={r.note || ""} onChange={e => setRev(i, { note: e.target.value })} /></label>
            <SentFiles files={r.files || []} submitted={r.submitted} folder={folder} onAdd={paths => addFiles(i, paths)}
              onChange={files => setRev(i, { files }, true)}
              onRemove={f => setRev(i, x => ({ files: (x.files || []).filter(y => (y.path || y.url) !== (f.path || f.url)) }), true)} />
          </div>
        ))}
        {!revs.length && <div className="empty">{t("dcNoRevs")}</div>}
      </div>
      <div className="inline dc-actions">
        <button className="primary" onClick={addRev}>＋ {t("dcAddRev")} {nextRev(revs, v.scheme)}</button>
        <span className="sp" />
        <button onClick={() => copyTable(v, actions)}>⧉ {t("dcCopy")}</button>
        <button onClick={() => exportDocs([v], v.docNo || v.title || "Document control", actions)}>⬇ Export</button>
        <button className="ghost danger" onClick={async () => { if (await ask(t("deleteConfirm"))) { await api.remove("docctl", v.id); actions.refresh(); } }}>🗑</button>
      </div>
    </div>
  );
}

// project tab
export default function ProjectDocControl({ data, actions, project }) {
  const docs = useMemo(() => (data.docctl || []).filter(d => d.projectId === project.id).sort((a, b) => (a.created || 0) - (b.created || 0)), [data.docctl, project.id]);
  const [sel, setSel] = useState(docs[0]?.id || "");
  useEffect(() => { if (!docs.some(d => d.id === sel)) setSel(docs[0]?.id || ""); }, [docs]); // eslint-disable-line
  const cur = docs.find(d => d.id === sel);
  const people = [...new Set((data.docctl || []).flatMap(d => (d.revs || []).flatMap(r => ROLES.map(k => r[k]))).filter(Boolean))];
  const add = async () => {
    const d = await api.save("docctl", { projectId: project.id, title: t("dcNewTitle"), docNo: "", scheme: "num", revs: [] });
    await actions.refresh();
    setSel(d.id);
  };
  return (
    <div className="dc">
      <datalist id="dc-people">{people.map(p => <option key={p} value={p} />)}</datalist>
      <aside className="dc-list">
        <button className="primary" onClick={add}>＋ {t("dcNew")}</button>
        {docs.map(d => {
          const last = (d.revs || [])[d.revs?.length - 1];
          return (
            <button key={d.id} className={"note-item" + (d.id === sel ? " on" : "")} onClick={() => setSel(d.id)}>
              <b>{d.title || "—"}</b>
              <small>{extId(d) ? extId(d) + " · " : ""}{d.idInternal ? d.idInternal + " · " : ""}{last ? `rev ${last.rev}${last.authorDate ? " · " + fmtDate(last.authorDate) : ""}` : t("dcNoRevs")}</small>
            </button>
          );
        })}
        {docs.length > 1 && <button className="ghost sm" onClick={() => exportDocs(docs, `${project.name} – document control`, actions)}>⬇ {t("dcExportAll")}</button>}
      </aside>
      {cur ? <DocEditor key={cur.id} doc={cur} data={data} actions={actions} /> : (
        <div className="empty big"><img src="./cat.svg" alt="" /><p>{t("dcEmpty")}</p><button className="primary" onClick={add}>＋ {t("dcNew")}</button></div>
      )}
    </div>
  );
}

// project overview: last revision of each document
export function DocControlPanel({ data, actions, project }) {
  const docs = (data.docctl || []).filter(d => d.projectId === project.id);
  if (!docs.length) return null;
  return (
    <section className="panel">
      <h2>📑 {t("docControl")}</h2>
      <div className="rows">
        {docs.map(d => {
          const r = (d.revs || [])[d.revs?.length - 1];
          const open = r && ROLES.some(k => !r[k + "Date"]);
          return (
            <div className="row click" key={d.id} onClick={() => actions.go({ view: "project", projectId: project.id, tab: "docctl" })}>
              <div className="row-tx"><b>{d.title}</b><small>{extId(d) ? extId(d) + " · " : ""}{r ? `rev ${r.rev} · ${r.desc || ""}` : t("dcNoRevs")}</small></div>
              {r && <span className={"badge" + (open ? " soon" : " ok")}>{open ? t("dcPending") : "✓"}</span>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
