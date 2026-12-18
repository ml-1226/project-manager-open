// History of one record (or one note text): versions with the changed fields, restore. OneDrive conflicts banner.
// Comparing two saved calculations (presets) side by side.
import React, { useEffect, useMemo, useState } from "react";
import { t, loc } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { registry } from "../../core/registry.js";

import { ask } from "../../core/dialog.jsx";
import { WATCH } from "./changes.js";

const when = ms => new Date(ms).toLocaleString(loc(), { day: "numeric", month: "numeric", year: "2-digit", hour: "2-digit", minute: "2-digit" });
const useEsc = close => useEffect(() => { const k = e => e.key === "Escape" && close(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [close]);
const short = v => { const s = typeof v === "string" ? v : JSON.stringify(v); return s == null ? "—" : s.length > 90 ? s.slice(0, 90) + "…" : s || "—"; };
const IGN = new Set(["updated", "created", "id"]);


// ------------------------------------------------------------------------------------------- timeline "what changed"
const LONG = new Set(["notes", "description"]);
const fieldName = k => { const l = t("chf_" + k); return l === "chf_" + k ? k : l; };
const dayLabel = ms => {
  const d = new Date(ms), n = new Date(), s = x => x.toDateString();
  if (s(d) === s(n)) return t("chToday");
  if (s(d) === s(new Date(n.getTime() - 864e5))) return t("chYesterday");
  return d.toLocaleDateString(loc(), { day: "numeric", month: "long", year: d.getFullYear() === n.getFullYear() ? undefined : "numeric" });
};
const hhmm = ms => new Date(ms).toLocaleTimeString(loc(), { hour: "2-digit", minute: "2-digit" });
/** one value as a person reads it: "Hotovo" instead of "done", a project name instead of its id */
function showVal(col, k, v, data) {
  if (v === "" || v == null) return "—";
  if (typeof v === "boolean") return v ? "✓" : "✗";
  if (k === "status") { const x = t((col === "projects" ? "st_" : "s_") + v); return x.startsWith("st_") || x.startsWith("s_") ? String(v) : x; }
  if (k === "priority") return t("p" + v);
  if (k === "projectId") return (data.projects || []).find(p => p.id === v)?.name || "—";
  if (k === "after") return (data.tasks || []).find(x => x.id === v)?.title || "—";
  if (k === "repeat") return t("rp_" + v);
  return String(v);
}
export function Timeline({ col, id, list, created, data }) {
  const days = [];
  for (const e of list) {
    const d = dayLabel(e.at);
    if (!days.length || days[days.length - 1].d !== d) days.push({ d, items: [] });
    days[days.length - 1].items.push(e);
  }
  const Line = ({ c }) => (
    <div className="ch-line">
      <span className="ch-k">{fieldName(c.k)}</span>
      {c.add || c.del ? (
        <span>{(c.del || []).map(x => <s key={"d" + x}>{x}</s>)}{(c.add || []).map(x => <b key={"a" + x}>+ {x}</b>)}</span>
      ) : c.edited || LONG.has(c.k) ? <span className="muted">{t("chEdited")}</span> : (
        <span><s>{showVal(col, c.k, c.from, data)}</s><i>→</i><b>{showVal(col, c.k, c.to, data)}</b></span>
      )}
    </div>
  );
  return (
    <div className="ch-tl">
      {days.map(g => (
        <div key={g.d} className="ch-day">
          <h3>{g.d}</h3>
          {g.items.map(e => (
            <div key={e.id} className="ch-ev">
              <time>{hhmm(e.at)}</time>
              <div>{e.ch.map(c => <Line key={c.k} c={c} />)}</div>
            </div>
          ))}
        </div>
      ))}
      {created && <div className="ch-day"><h3>{dayLabel(created)}</h3><div className="ch-ev"><time>{hhmm(created)}</time><div className="ch-line"><span className="muted">{t("chCreated")}</span></div></div></div>}
    </div>
  );
}

export function HistoryModal({ col, id, ext, data, actions, close }) {
  useEsc(close);
  const [list, setList] = useState(null);
  const [cur, setCur] = useState(null);
  const [changes, setChanges] = useState([]);
  const tl = !ext && WATCH.includes(col);
  const load = async () => {
    const d = await window.pm.getData(tl ? ["history", "changes", col] : ["history", col], []);
    if (tl) setChanges((d.changes || []).filter(c => c.col === col && c.rid === id && c.ch?.length).sort((a, b) => b.at - a.at));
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
        {tl && <div className="hi-scroll"><Timeline col={col} id={id} list={changes} created={cur?.created} data={data} />
          {list && !changes.length && !cur?.created && <p className="muted">{t("chNone")}</p>}</div>}
        {!tl && list && !list.length && <p className="muted">{t("hiNone")}</p>}
        <div className={"hi-list" + (tl ? " ch-vers" : "")}>
          {tl && list && list.length > 0 && <div className="ch-sub">{t("chVersions")}</div>}
          {(list || []).map(h => {
            const ch = diff(h);
            return (
              <div key={h.id} className="hi-row">
                <div className="hi-h"><b>{when(h.at)}</b><span className="sp" /><button className="sm" onClick={() => restore(h)}>↶ {t("hiRestore")}</button></div>
                {tl ? null : ext ? <pre className="hi-text">{String(h.text || "").slice(0, 600)}{String(h.text || "").length > 600 ? "…" : ""}</pre> : (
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
