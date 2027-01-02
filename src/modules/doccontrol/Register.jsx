// Register of submitted documents across all projects (like "Odovzdané dokumenty 2026.xlsx"): every document
// revision with a submission date + own entries; chronological, one table per year, Excel export (sheet per year).
import React, { useMemo, useState } from "react";
import { t, loc } from "../../core/i18n.js";

// where an entry comes from: Document control revision, project milestone, own entry
const srcOf = e => (e.own ? "own" : e.ms ? "ms" : "dc");
import { api } from "../../core/api.js";
import { todayIso } from "../../core/util.js";
import { usePref } from "../../core/ui.jsx";
import { revLabel, suggestInternal } from "./DocControl.jsx";
import { Pen } from "../../core/ui.jsx";
import { exportSheets } from "../../core/exporter.jsx";
import { ask } from "../../core/dialog.jsx";
import { ProjectMark } from "../../core/ProjectMark.jsx";

const serial = iso => (Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - Date.UTC(1899, 11, 30)) / 864e5;
const parseDate = s => {
  s = String(s || "").trim();
  let m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[0] : "";
};

export function allEntries(data) {
  const out = [];
  for (const d of data.docctl || [])
    for (const [i, r] of (d.revs || []).entries())
      if (r.submitted) out.push({ key: `${d.id}#${i}`, date: r.submitted, label: revLabel(d, r), internal: d.idInternal || "", note: r.note || "", projectId: d.projectId, docId: d.id, title: d.title, rev: r.rev });
  // milestones marked as submitted in a project (Overview → Milestones → Submitted)
  for (const p of data.projects || [])
    for (const m of p.milestones || [])
      if (m.submitted) out.push({ key: `ms:${p.id}#${m.id}`, ms: true, date: m.submitted, label: m.title || "—", internal: "", note: m.date ? `${t("msDeadline")} ${m.date.split("-").reverse().join(".")}` : "", projectId: p.id });
  for (const s of data.submissions || []) out.push({ key: s.id, own: s, date: s.date || "", label: s.label || "", internal: s.internal || "", note: s.note || "", projectId: s.projectId || "" });
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.label.localeCompare(b.label));
}

function EntryModal({ item, data, actions, close }) {
  const [v, setV] = useState({ date: todayIso(), label: "", internal: "", note: "", projectId: "", ...(item || {}) });
  const set = o => setV(x => ({ ...x, ...o }));
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal" onMouseDown={e => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}>📤 {item?.id ? t("rgEdit") : t("rgAdd")}</h2>
        <small className="muted">{t("rgOwnHint")}</small>
        <label>{t("rgLabel")}<input autoFocus value={v.label} placeholder="UK-PLY-PSS-G99-REP-001_REV-B" onChange={e => set({ label: e.target.value })} /></label>
        <div className="form-grid">
          <label>{t("rgDate")}<input type="date" value={v.date} onChange={e => set({ date: e.target.value })} /></label>
          <label>{t("dcIdInt")}<div className="inline nowrap"><input value={v.internal} placeholder={t("dcIdIntPh")} onChange={e => set({ internal: e.target.value })} />
            <button className="ghost sm" onClick={() => set({ internal: suggestInternal([...(data.docctl || []), ...(data.submissions || []).map(s => ({ idInternal: s.internal }))]) })}>💡</button></div></label>
          <label>{t("project")}<select value={v.projectId} onChange={e => set({ projectId: e.target.value })}><option value="">—</option>{data.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        </div>
        <label>{t("dcNote")}<input value={v.note} onChange={e => set({ note: e.target.value })} /></label>
        <div className="modal-foot">
          {item?.id && <button className="danger" onClick={async () => { await api.remove("submissions", item.id); await actions.refresh(); close(); }}>{t("delete")}</button>}
          <span className="sp" /><button onClick={close}>{t("cancel")}</button>
          <button className="primary" disabled={!v.label.trim() || !v.date} onClick={async () => { await api.save("submissions", v); await actions.refresh(); close(); }}>{t("save")}</button>
        </div>
      </div>
    </div>
  );
}

export default function Register({ data, actions }) {
  const all = useMemo(() => allEntries(data), [data.docctl, data.submissions, data.projects]); // eslint-disable-line
  const years = [...new Set(all.map(e => e.date.slice(0, 4)).filter(Boolean))].sort().reverse();
  const [year, setYear] = usePref("rg-year", String(new Date().getFullYear()));
  const [q, setQ] = useState("");
  const [pf, setPf] = useState("");
  const [edit, setEdit] = useState(null);
  const y = years.includes(year) ? year : years[0] || String(new Date().getFullYear());
  const rows = all.filter(e => e.date.startsWith(y) && (!pf || e.projectId === pf) && (!q || `${e.label} ${e.internal} ${e.note} ${e.title || ""}`.toLowerCase().includes(q.toLowerCase())));
  const pname = id => data.projects.find(p => p.id === id);
  const open = e => (e.own ? setEdit(e.own) : actions.go({ view: "project", projectId: e.projectId, tab: e.ms ? "overview" : "docctl" }));

  const sheet = (yy, list) => {
    const head = { bold: true, border: true, bg: "C00000", color: "FFFFFF", align: "center", wrap: true };
    const c = { border: true, wrap: true }, cc = { border: true, align: "center" };
    // headers in the app language (Settings → Language)
    const cells = [["rgXNo", 1], ["rgLabel", 2], ["rgDate", 3], ["dcIdInt", 4], ["project", 5], ["dcNote", 6], ["rgXSource", 7]].map(([k, col]) => ({ r: 2, c: col, v: t(k), fmt: head }));
    list.forEach((e, i) => {
      const r = 3 + i;
      cells.push({ r, c: 1, v: i + 1, fmt: cc }, { r, c: 2, v: e.label, fmt: c }, { r, c: 3, v: serial(e.date), fmt: { ...cc, num: t("rgXDateFmt") } },
        { r, c: 4, v: e.internal, fmt: cc }, { r, c: 5, v: pname(e.projectId)?.name || "", fmt: c }, { r, c: 6, v: e.note, fmt: c }, { r, c: 7, v: t("rgSrc_" + srcOf(e)), fmt: cc });
    });
    return { name: yy, cols: [3, 10.5, 60, 16, 17, 22, 24, 18], cells, autofilter: [2, 1, 2 + list.length, 7], freeze: [3, 0] };
  };
  const exportXlsx = async every => {
    const ys = every ? years : [y];
    const base = t("rgXFile");
    const p = await exportSheets(every ? base : `${base}_${y}`, { sheets: ys.map(yy => sheet(yy, all.filter(e => e.date.startsWith(yy) && (!pf || e.projectId === pf)))) });
    if (p) actions.toast("✓ " + p, { label: t("open"), fn: () => window.pm.openPath(p) });
  };
  // paste rows from the old Excel register: label · date · internal · note (tab separated)
  const pasteImport = async () => {
    const txt = await navigator.clipboard.readText().catch(() => "");
    const rows2 = txt.replace(/\r/g, "").split("\n").map(l => l.split("\t")).filter(c => c.length >= 2);
    const items = rows2.map(c => {
      const di = c.findIndex(x => parseDate(x));
      if (di < 0) return null;
      const label = (di > 0 ? c[di - 1] : c[di + 1] || "").trim();
      return label && !/^\d+$/.test(label) ? { label, date: parseDate(c[di]), internal: (c[di + 1] || "").trim(), note: (c[di + 2] || "").trim(), projectId: pf } : null;
    }).filter(Boolean);
    if (!items.length) return actions.toast("⚠ " + t("rgPasteNone"));
    if (!await ask(t("rgPasteQ", { n: items.length }))) return;
    for (const it of items) await api.save("submissions", it);
    await actions.refresh();
  };
  return (
    <div className="page rg">
      <div className="page-head">
        <h1>{t("register")}</h1>
        <div className="seg">{(years.length ? years : [y]).map(yy => <button key={yy} className={yy === y ? "on" : ""} onClick={() => setYear(yy)}>{yy}</button>)}</div>
        <input data-search value={q} placeholder={t("search")} onChange={e => setQ(e.target.value)} />
        <select value={pf} onChange={e => setPf(e.target.value)}><option value="">{t("all_projects")}</option>{data.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <span className="sp" />
        <button className="primary" onClick={() => setEdit({})}>＋ {t("rgAdd")}</button>
        <button onClick={() => exportXlsx(false)}>⬇ Export {y}</button>
        {years.length > 1 && <button className="ghost" onClick={() => exportXlsx(true)}>⬇ {t("rgAllYears")}</button>}
        <button className="ghost" title={t("rgPasteHint")} onClick={pasteImport}>📋 {t("rgPaste")}</button>
      </div>
      <p className="muted rg-hint">{t("rgHint")}</p>
      <div className="rg-stats">
        <span className="rg-stat"><b>{rows.length}</b> {t("rgCount")}</span>
        <span className="rg-stat"><b>{new Set(rows.map(e => e.projectId).filter(Boolean)).size}</b> {t("rgProjects")}</span>
        {["dc", "ms", "own"].map(k => <span key={k} className={"rg-src rg-src-" + k}>{t("rgSrc_" + k)} · {rows.filter(e => srcOf(e) === k).length}</span>)}
      </div>
      <div className="rg-table">
        <div className="rg-row rg-head"><span>#</span><span>{t("rgLabel")}</span><span>{t("rgDate")}</span><span>{t("dcIdInt")}</span><span>{t("project")}</span><span>{t("dcNote")}</span></div>
        {rows.map((e, i) => {
          const p = pname(e.projectId);
          const month = e.date.slice(0, 7);
          const newMonth = month !== rows[i - 1]?.date.slice(0, 7);
          return (
            <React.Fragment key={e.key}>
              {newMonth && <div className="rg-month">{new Date(month + "-01T12:00").toLocaleDateString(loc(), { month: "long", year: "numeric" })}<em>{rows.filter(x => x.date.startsWith(month)).length}</em></div>}
              <div className="rg-row click" onClick={() => open(e)} title={e.own ? t("rgOwn") : e.ms ? t("rgSrc_ms") : `${e.title} – rev ${e.rev}`}>
                <span className="muted">{i + 1}</span>
                <span className="rg-label"><b>{e.label || "—"}</b><span className={"rg-src rg-src-" + srcOf(e)}>{t("rgSrc_" + srcOf(e))}</span></span>
                <span>{e.date ? e.date.slice(8, 10) + "." + e.date.slice(5, 7) + "." + e.date.slice(0, 4) : ""}</span>
                <span>{e.internal}</span>
                <span className="rg-proj">{p && <ProjectMark p={p} />}{p?.name || ""}</span>
                <span className="muted rg-note">{e.note}{e.own ? <> <Pen size={12} /></> : ""}</span>
              </div>
            </React.Fragment>
          );
        })}
        {!rows.length && <div className="empty">{t("rgEmpty")}</div>}
      </div>
      {edit && <EntryModal item={edit.id ? edit : null} data={data} actions={actions} close={() => setEdit(null)} />}
    </div>
  );
}
