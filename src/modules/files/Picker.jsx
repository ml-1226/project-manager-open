// The app's own "open / save" dialog, built on the file manager. Every folder / file choice of the app goes here
// (pickFolder, pickFile, pick_files, open_text, save_text, xlsx_save, export_inputs – see index.js).
// requestPick({ mode: "folder" | "file" | "files" | "save", def, exts, name }) → Promise<path | [paths] | null>
import React, { Suspense, lazy, useEffect, useState, useSyncExternalStore } from "react";
import { t } from "../../core/i18n.js";
import { parentDir, nameOf } from "../../core/PathField.jsx";

const FileBrowser = lazy(() => import("./Files.jsx").then(m => ({ default: m.FileBrowser })));

let req = null;
const subs = new Set();
const emit = () => subs.forEach(f => f());
export function requestPick(opts) {
  return new Promise(res => {
    if (req) req.resolve(null); // only one dialog at a time
    req = { ...opts, resolve: v => { req = null; emit(); res(v); } };
    emit();
  });
}
const usePick = () => useSyncExternalStore(f => (subs.add(f), () => subs.delete(f)), () => req);
const lastDir = () => { try { return JSON.parse(localStorage.getItem("pm-pref-files-pick-last") || '""'); } catch { return ""; } };
const setLastDir = d => { try { localStorage.setItem("pm-pref-files-pick-last", JSON.stringify(d)); } catch { /* ignore */ } };
const join = (d, n) => String(d).replace(/[\\/]+$/, "") + "\\" + n;

// always mounted (module.floating): shows the dialog when something asks for a file / folder
export function PickerHost({ data, actions }) {
  const r = usePick();
  if (!r) return null;
  return <PickDialog key={r.mode + (r.def || "")} r={r} data={data} actions={actions} />;
}

function PickDialog({ r, data, actions }) {
  const [dir, setDir] = useState("");
  const [sel, setSel] = useState([]);           // selected entries
  const [name, setName] = useState(r.name || "");
  const [exists, setExists] = useState(false);
  const [start, setStart] = useState(null);     // { dir, select }
  const done = v => { if (dir) setLastDir(dir); r.resolve(v); };
  // open at the given folder / file; when it does not exist (e.g. a sample path in a script) at its nearest existing
  // parent, else at the place used last
  useEffect(() => {
    const stat = async p => (await window.pm.call("file_stats", { paths: [p] }).catch(() => null))?.[0];
    (async () => {
      let p = String(r.def || "").trim();
      for (let i = 0; p && i < 20; i++) {
        const s = await stat(p);
        if (s?.exists) return setStart(s.dir ? { dir: p } : { dir: parentDir(p), select: p });
        p = parentDir(p);
      }
      const last = lastDir();
      return setStart({ dir: last && (await stat(last))?.exists ? last : data.dataDir });
    })();
  }, []); // eslint-disable-line
  useEffect(() => { const k = e => e.key === "Escape" && done(null); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }); // eslint-disable-line
  // save: warn before overwriting
  useEffect(() => {
    if (r.mode !== "save" || !dir || !name.trim()) return setExists(false);
    window.pm.call("file_stats", { paths: [join(dir, fullName())] }).then(s => setExists(!!s?.[0]?.exists && !s[0].dir)).catch(() => setExists(false));
  }, [dir, name]); // eslint-disable-line
  const fullName = () => { const n = name.trim(); const ext = (r.exts || [])[0]; return ext && !n.toLowerCase().endsWith("." + ext) ? n + "." + ext : n; };
  const files = sel.filter(e => !e.dir);
  // folder mode: the selected sub-folder, else the folder you are in – the footer and the button name it
  const target = sel.length === 1 && sel[0].dir ? sel[0].path : dir;
  const choose = () => {
    if (r.mode === "folder") return done(target);
    if (r.mode === "save") return name.trim() && dir ? done(join(dir, fullName())) : null;
    if (!files.length) return;
    done(r.mode === "files" ? files.map(e => e.path) : files[0].path);
  };
  const pick = {
    mode: r.mode, exts: r.exts,
    onSel: (entries, path) => { setSel(entries); setDir(path); if (r.mode === "save" && entries.length === 1 && !entries[0].dir) setName(entries[0].name); },
    onChoose: e => (r.mode === "save" ? setName(e.name) : r.mode === "folder" ? null : done(r.mode === "files" ? [e.path] : e.path)),
  };
  const title = t("fpTitle_" + r.mode);
  const canChoose = r.mode === "folder" ? !!dir : r.mode === "save" ? !!(dir && name.trim()) : files.length > 0;
  return (
    <div className="overlay fp-overlay" onMouseDown={() => done(null)}>
      <div className="modal fp-modal" onMouseDown={e => e.stopPropagation()}>
        <div className="fp-head">
          <h2 style={{ margin: 0 }}>{r.mode === "save" ? "💾" : "📂"} {r.title || title}</h2>
          {r.exts?.length > 0 && <span className="chip">{r.exts.map(x => "." + x).join(" ")}</span>}
          <span className="sp" />
          <button className="ghost sm" onClick={() => done(null)}>✕</button>
        </div>
        <div className="fp-body">
          <Suspense fallback={<div className="empty">…</div>}>
            {start && <FileBrowser data={data} actions={actions} start={start.dir} select={start.select} at={start.dir} places pick={pick} />}
          </Suspense>
        </div>
        <div className="modal-foot fp-foot">
          {r.mode === "save" ? (
            <label className="fp-name">{t("fpName")}<input autoFocus value={name} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === "Enter" && choose()} /></label>
          ) : (
            <small className="muted fp-sel">{r.mode === "folder" ? <>{t("fpWill")} <b>{target}</b></> : files.map(f => f.name).join(", ") || t("fpNone")}</small>
          )}
          {exists && <span className="chip warn">⚠ {t("fpExists")}</span>}
          <span className="sp" />
          <button onClick={() => done(null)}>{t("cancel")}</button>
          <button className="primary" disabled={!canChoose} onClick={choose}>
            {r.mode === "save" ? (exists ? t("fpOverwrite") : t("fpSave")) : r.mode === "folder" ? t("fpPickNamed", { n: nameOf(target) }) : t("fpChoose") + (files.length > 1 ? ` (${files.length})` : "")}
          </button>
        </div>
      </div>
    </div>
  );
}
