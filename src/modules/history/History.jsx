// History of one record (or one note text): versions with the changed fields, restore. OneDrive conflicts banner.
// Comparing two saved calculations (presets) side by side.
import React, { useEffect, useMemo, useState } from "react";
import { t, loc } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { registry } from "../../core/registry.js";

import { ask } from "../../core/dialog.jsx";

const when = ms => new Date(ms).toLocaleString(loc(), { day: "numeric", month: "numeric", year: "2-digit", hour: "2-digit", minute: "2-digit" });
const useEsc = close => useEffect(() => { const k = e => e.key === "Escape" && close(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [close]);
const short = v => { const s = typeof v === "string" ? v : JSON.stringify(v); return s == null ? "—" : s.length > 90 ? s.slice(0, 90) + "…" : s || "—"; };
const IGN = new Set(["updated", "created", "id"]);

export function HistoryModal({ col, id, ext, data, actions, close }) {
  useEsc(close);
  const [list, setList] = useState(null);
  const [cur, setCur] = useState(null);
  const load = async () => {
    const d = await window.pm.getData(["history", col], []);
    setList((d.history || []).filter(h => h.col === col && h.rid === id && (ext ? h.ext === ext : !h.ext)).sort((a, b) => b.at - a.at));
    setCur(ext ? await window.pm.fileRead(col, id, ext).catch(() => "") : (d[col] || []).find(r => r.id === id));
  };
  useEffect(() => { load(); }, []); // eslint-disable-line
  const diff = h => (ext ? [] : [...new Set([...Object.keys(h.rec || {}), ...Object.keys(cur || {})])].filter(k => !IGN.has(k) && JSON.stringify(h.rec?.[k]) !== JSON.stringify(cur?.[k])));
  const restore = async h => {
    if (!await ask(t("hiRestoreQ", { d: when(h.at) }), { danger: true })) return;
    if (ext) await api.writeFile(col, id, ext, h.text);
    else { const { updated, ...rec } = h.rec; await api.save(col, rec); }
    await actions.refresh();
    actions.toast("↶ " + t("hiRestored"));
    close();
    if (ext) location.reload(); // the open editor keeps its own copy of the text
  };
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal hi-modal" onMouseDown={e => e.stopPropagation()}>
        <div className="inline"><h2 style={{ margin: 0 }}>🕘 {t("hiTitle")}</h2><span className="sp" /><button className="ghost" onClick={close}>✕</button></div>
        {list && !list.length && <p className="muted">{t("hiNone")}</p>}
        <div className="hi-list">
          {(list || []).map(h => {
            const ch = diff(h);
            return (
              <div key={h.id} className="hi-row">
                <div className="hi-h"><b>{when(h.at)}</b><span className="sp" /><button className="sm" onClick={() => restore(h)}>↶ {t("hiRestore")}</button></div>
                {ext ? <pre className="hi-text">{String(h.text || "").slice(0, 600)}{String(h.text || "").length > 600 ? "…" : ""}</pre> : (
                  <div className="hi-diff">
                    {ch.slice(0, 8).map(k => <div key={k}><code>{k}</code> <s>{short(h.rec?.[k])}</s> → <span>{short(cur?.[k])}</span></div>)}
                    {!ch.length && <small className="muted">= {t("cmpSame")}</small>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Today: OneDrive made conflict copies of data files ("tasks-PC2.json", "tasks (1).json") */
export function ConflictBanner({ data }) {
  const [files, setFiles] = useState([]);
  const [hid, setHid] = useState(false);
  useEffect(() => {
    if (!window.pm.native || !data.dataDir) return;
    const known = [...registry.collections, ...registry.docs, "settings", "mail-mirror"].sort((a, b) => b.length - a.length);
    window.pm.call("fs_list", { path: data.dataDir }).then(r => {
      const names = (r.entries || r || []).filter(e => !e.dir).map(e => e.name);
      setFiles(names.filter(n => {
        const m = n.match(/^(.+)\.json$/i);
        if (!m || known.includes(m[1])) return false;
        return known.some(k => m[1].startsWith(k + "-") || m[1].startsWith(k + " (") || m[1].startsWith(k + "_conflict"));
      }));
    }).catch(() => {});
  }, [data.dataDir]);
  if (hid || !files.length) return null;
  return (
    <section className="panel cf-panel">
      <h2>⚠ {t("cfTitle")}</h2>
      <p className="muted" style={{ margin: 0 }}>{t("cfHelp")}</p>
      <div className="cf-files">{files.map(f => <code key={f}>{f}</code>)}</div>
      <div className="inline"><button className="primary" onClick={() => window.pm.openPath(data.dataDir)}>📂 {t("cfOpen")}</button><button className="ghost" onClick={() => setHid(true)}>{t("cfHide")}</button></div>
    </section>
  );
}

// ------------------------------------------------------------------------------------------- compare presets
const flat = (o, p = "", out = {}) => {
  if (o && typeof o === "object" && !Array.isArray(o)) for (const [k, v] of Object.entries(o)) flat(v, p ? p + "." + k : k, out);
  else if (Array.isArray(o) && o.every(x => x === null || typeof x !== "object")) out[p] = o.join(", ");
  else if (Array.isArray(o)) o.forEach((v, i) => flat(v, `${p}[${i + 1}]`, out));
  else out[p] = o;
  return out;
};
export function PresetCompare({ a, data, close }) {
  useEsc(close);
  const list = (data.presets || []).filter(p => p.kind === a.kind && p.id !== a.id);
  const [bid, setBid] = useState(list[0]?.id || "");
  const [only, setOnly] = useState(true);
  const b = list.find(p => p.id === bid);
  const rows = useMemo(() => {
    const fa = flat(a.value), fb = flat(b?.value || {});
    return [...new Set([...Object.keys(fa), ...Object.keys(fb)])].map(k => ({ k, va: fa[k], vb: fb[k], same: JSON.stringify(fa[k]) === JSON.stringify(fb[k]) }));
  }, [a, b]);
  const shown = only ? rows.filter(r => !r.same) : rows;
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal cmp-modal" onMouseDown={e => e.stopPropagation()}>
        <div className="inline"><h2 style={{ margin: 0 }}>⇄ {t("cmpTitle")}</h2><span className="sp" /><button className="ghost" onClick={close}>✕</button></div>
        <div className="inline">
          <b>{a.name}</b><span>⇄</span>
          <select value={bid} onChange={e => setBid(e.target.value)}>{list.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          <span className="sp" />
          <label className="check"><input type="checkbox" checked={only} onChange={e => setOnly(e.target.checked)} /> {t("cmpOnlyDiff")}</label>
        </div>
        <div className="cmp-table">
          <div className="cmp-row cmp-head"><span>{t("cmpParam")}</span><span>{a.name}</span><span>{b?.name || "—"}</span></div>
          {shown.map(r => <div key={r.k} className={"cmp-row" + (r.same ? "" : " diff")}><code>{r.k}</code><span>{short(r.va)}</span><span>{short(r.vb)}</span></div>)}
          {!shown.length && <div className="muted" style={{ padding: 10 }}>= {t("cmpSame")}</div>}
        </div>
      </div>
    </div>
  );
}
