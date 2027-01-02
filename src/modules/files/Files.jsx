// The app's file manager: places on the left, the folder as a List (default) or Grid, preview on the right.
// Keyboard: Enter open · Backspace up · Alt+←/→ · F2 rename · Del to the Recycle Bin · Ctrl+C / X / V / A · F5.
// Drag items onto a folder (or a place) = move, with Ctrl = copy.
import { undoToast } from "../../core/undo.js";
import { errText } from "../../core/errors.js";
import { dtf, coll } from "../../core/util.js";
import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { t, loc } from "../../core/i18n.js";
import { usePref, ViewSort } from "../../core/ui.jsx";
import { Pen, Empty, ErrorNote } from "../../core/ui.jsx";
import { useFileDrop } from "../../core/drop.js";
import { registry } from "../../core/registry.js";
import { ProjectMark } from "../../core/ProjectMark.jsx";

// ---- shared clipboard (copy / cut survives switching folders and pages)
let clip = { mode: "", paths: [] };
const clipSubs = new Set();
const setClip = c => { clip = c; clipSubs.forEach(f => f()); };
const useClip = () => useSyncExternalStore(f => (clipSubs.add(f), () => clipSubs.delete(f)), () => clip);

const SEP = p => (String(p).includes("/") && !String(p).includes("\\") ? "/" : "\\");
const parentOf = p => { const s = String(p).replace(/[\\/]+$/, ""); const i = Math.max(s.lastIndexOf("\\"), s.lastIndexOf("/")); return i <= 0 ? "" : s.slice(0, i) + (/^[A-Za-z]:$/.test(s.slice(0, i)) ? "\\" : ""); };
const baseName = p => String(p).replace(/[\\/]+$/, "").split(/[\\/]/).pop() || p;
const join = (d, n) => String(d).replace(/[\\/]+$/, "") + SEP(d) + n;
const crumbs = p => {
  const s = String(p).replace(/[\\/]+$/, "");
  const parts = s.split(/[\\/]/).filter(Boolean);
  const out = [];
  let acc = s.startsWith("\\\\") ? "\\\\" : s.startsWith("/") ? "/" : "";
  parts.forEach((x, i) => { acc = i === 0 ? acc + x + (/^[A-Za-z]:$/.test(x) ? "\\" : "") : join(acc, x); out.push({ name: x, path: acc }); });
  return out;
};
const fmtSize = n => (n == null ? "" : n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(0) + " kB" : n < 1073741824 ? (n / 1048576).toFixed(1) + " MB" : (n / 1073741824).toFixed(2) + " GB");
const NUMBASE = { numeric: true, sensitivity: "base" };
const FMT = { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" };
const fmtDate = ms => (ms ? dtf(FMT).format(new Date(ms)) : "");
const IMG = ["png", "jpg", "jpeg", "gif", "svg"];
const TXT = ["txt", "csv", "py", "json", "md", "log", "xml", "ini", "cfg", "dsl", "bat", "ps1", "html", "css", "js", "yaml", "yml", "tsv", "dat", "out"];
const ICON = { pdf: "📕", doc: "📘", docx: "📘", rtf: "📘", xls: "📗", xlsx: "📗", xlsm: "📗", csv: "📗", ppt: "📙", pptx: "📙", zip: "🗜", "7z": "🗜", rar: "🗜",
  py: "🐍", pfd: "⚡", dz: "⚡", dgs: "⚡", dwg: "📐", dxf: "📐", msg: "✉️", eml: "✉️", txt: "📄", md: "📄", exe: "⚙️", bat: "⚙️", ps1: "⚙️", mp4: "🎞", mov: "🎞", mp3: "🎵", wav: "🎵" };
const iconOf = e => (e.dir ? "📁" : IMG.includes(e.ext) ? "🖼" : ICON[e.ext] || "📄");
const typeOf = e => (e.dir ? t("fmFolder") : e.ext ? e.ext.toUpperCase() : "—");

export default function FilesPage({ data, actions, route }) {
  return (
    <div className="page files-page">
      <FileBrowser data={data} actions={actions} start={route?.path} select={route?.select} at={route?.at} places />
    </div>
  );
}

// Project → Files tab: the project folder
export function ProjectFiles({ data, actions, project }) {
  if (!project.folderPath) {
    return (
      <div className="empty fm-noproj">
        <p>{t("fmNoProjectFolder")}</p>
        <button className="primary" onClick={async () => { const d = await window.pm.pickFolder(""); if (d) actions.saveProject({ ...project, folderPath: d }); }}>📁 {t("fmSetFolder")}</button>
      </div>
    );
  }
  return <FileBrowser data={data} actions={actions} start={project.folderPath} at={project.folderPath} />;
}

// pick = { mode: "folder" | "file" | "files" | "save", exts, onSel(entries, path), onChoose(entry) } → open / save dialog
export function FileBrowser({ data, actions, start, select, at, places = false, pick = null }) {
  const s = data.settings || {};
  const [view, setView] = usePref("files-view", "list");
  const [sort, setSort] = usePref("files-sort", "name");
  const [dir, setDir] = usePref("files-dir", "asc");
  const [hidden, setHidden] = usePref("files-hidden", false);
  const [showPrev, setShowPrev] = usePref("files-preview", true);
  const [lastPath, setLastPath] = usePref("files-last", "");
  const [path, setPath] = useState("");
  const [hist, setHist] = useState({ back: [], fwd: [] });
  const [list, setList] = useState(null);           // { entries, truncated } | { error }
  const [sel, setSel] = useState([]);
  const [anchor, setAnchor] = useState(-1);
  const [renaming, setRenaming] = useState("");
  const [q, setQ] = useState("");
  const [deep, setDeep] = useState(false);
  const [deepRes, setDeepRes] = useState(null);
  const [editPath, setEditPath] = useState(null);
  const [ask, setAsk] = useState(null);             // trash confirmation { paths }
  const [ctx, setCtx] = useState(null);             // context menu { x, y, items }
  const [dropOn, setDropOn] = useState("");
  const cb = useClip();
  const box = useRef(null);
  const crumbsEl = useRef(null);

  const load = useCallback(async (p, keepSel) => {
    if (!p) { setList(null); return; }
    try {
      const r = await window.pm.call("fs_list", { path: p, hidden });
      setList(r);
      if (!keepSel) setSel([]);
    } catch (e) { setList({ error: String(e) }); }
  }, [hidden]);

  const go = useCallback((p, push = true) => {
    if (!p) return;
    setPath(cur => {
      if (push && cur && cur !== p) setHist(h => ({ back: [...h.back, cur].slice(-50), fwd: [] }));
      return p;
    });
    setQ(""); setDeep(false); setDeepRes(null); setRenaming(""); setEditPath(null);
  }, []);
  // a long path shows its end (the folder you are in), not its start
  useEffect(() => {
    const el = crumbsEl.current; if (!el) return;
    const end = () => { el.scrollLeft = el.scrollWidth; };
    end();
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(end) : null; ro?.observe(el);
    return () => ro?.disconnect();
  }, [path, editPath]);
  useEffect(() => { load(path); if (path && places) setLastPath(path); if (path) box.current?.focus({ preventScroll: true }); }, [path, load]); // eslint-disable-line
  // opened from elsewhere (📂 buttons): go there and select the file
  useEffect(() => {
    const p = start || (places ? lastPath || data.dataDir : "");
    if (p) go(p);
    if (select) setTimeout(() => setSel([select]), 250);
  }, [start, at]); // eslint-disable-line
  // the folder may change outside the app → reload when the window gets focus
  useEffect(() => { const f = () => path && load(path, true); addEventListener("focus", f); return () => removeEventListener("focus", f); }, [path, load]);

  const entries = useMemo(() => {
    const src = deep && deepRes ? deepRes : list?.entries || [];
    const f = q.trim().toLowerCase();
    let arr = f && !(deep && deepRes) ? src.filter(e => e.name.toLowerCase().includes(f)) : src.slice();
    // in a file dialog: folders + the wanted types. Choosing a folder shows the files too (dimmed), so you can see
    // whether it is the folder with your data.
    if (pick?.mode !== "folder" && pick?.exts?.length) arr = arr.filter(e => e.dir || pick.exts.includes(e.ext));
    const k = { name: (a, b) => coll(NUMBASE).compare(a.name, b.name), size: (a, b) => a.size - b.size,
      modified: (a, b) => a.modified - b.modified, type: (a, b) => a.ext.localeCompare(b.ext) || a.name.localeCompare(b.name) }[sort] || (() => 0);
    return arr.sort((a, b) => (b.dir - a.dir) || (dir === "desc" ? -1 : 1) * k(a, b));
  }, [list, q, sort, dir, deep, deepRes, pick?.mode, pick?.exts?.join()]); // eslint-disable-line
  const selSet = useMemo(() => new Set(sel), [sel]);
  const one = sel.length === 1 ? entries.find(e => e.path === sel[0]) : null;

  // recursive name search (existing scan_folder: files only)
  useEffect(() => {
    if (!deep || !q.trim() || !path) { setDeepRes(null); return; }
    let live = true;
    setDeepRes([]);
    const tm = setTimeout(async () => {
      try {
        const r = await window.pm.call("scan_folder", { path, exts: null });
        const f = q.trim().toLowerCase();
        if (live) setDeepRes((r?.files || []).filter(x => x.name.toLowerCase().includes(f)).slice(0, 2000).map(x => ({ ...x, dir: false, rel: x.rel })));
      } catch { live && setDeepRes([]); }
    }, 300);
    return () => { live = false; clearTimeout(tm); };
  }, [deep, q, path]);

  // ---- actions
  // an Undo toast is also on Ctrl+Z (core/undo.js)
  const toast = (msg, undo) => (undo ? undoToast(actions, msg, t("fmUndo"), String(msg).replace(/^[^\p{L}\p{N}]+/u, ""), undo) : actions.toast(msg));
  const open = e => (e.dir ? go(e.path) : pick ? pick.onChoose(e) : window.pm.openPath(e.path));
  // dialog: report the selection and the current folder
  useEffect(() => { pick?.onSel(entries.filter(e => selSet.has(e.path)), path); }, [sel, path, entries]); // eslint-disable-line
  const reveal = p => window.pm.call("reveal_path", { p, native: true }).catch(() => {});
  const openInExplorer = p => (window.pm.openNative || window.pm.openPath)(p);
  const newFolder = async () => {
    try {
      const p = await window.pm.call("fs_mkdir", { dir: path, name: t("fmNewFolderName") });
      await load(path);
      setSel([p]); setRenaming(p);
    } catch (e) { toast("⚠ " + errText(e)); }
  };
  const rename = async (p, name) => {
    setRenaming("");
    if (!name.trim() || name === baseName(p)) return;
    try {
      const to = await window.pm.call("fs_rename", { path: p, name });
      await load(path, true);
      setSel([to]);
      toast("✓ " + t("fmRenamed"), async () => { await window.pm.call("fs_rename", { path: to, name: baseName(p) }).catch(() => {}); load(path); });
    } catch (e) { toast("⚠ " + (String(e).includes("exists") ? t("fmExists") : String(e).includes("invalid") ? t("fmBadName") : errText(e))); }
  };
  // files dragged from Windows → copied into the open folder (Undo in the toast)
  const dropRef = useFileDrop(paths => path ? paste(path, "copy", paths) : toast("⚠ " + t("dropNoFolder")));
  const copy = (mode, paths = sel) => { if (!paths.length) return; setClip({ mode, paths }); toast(t(mode === "move" ? "fmClipCut" : "fmClipCopy", { n: paths.length })); };
  const paste = async (target = path, mode = cb.mode, paths = cb.paths) => {
    if (!paths.length || !target) return;
    try {
      const r = await window.pm.call("fs_paste", { paths, dir: target, mode });
      if (mode === "move" && paths === cb.paths) setClip({ mode: "", paths: [] });
      await load(path);
      if (target === path) setSel(r.done.map(d => d.to));
      const n = r.done.length;
      const undo = !n ? null : mode === "move"
        ? async () => {
          const byDir = {};
          for (const d of r.done) (byDir[parentOf(d.from)] ||= []).push(d.to);
          for (const [d, ps] of Object.entries(byDir)) await window.pm.call("fs_paste", { paths: ps, dir: d, mode: "move" }).catch(() => {});
          load(path);
        }
        : async () => { await window.pm.call("fs_trash", { paths: r.done.map(d => d.to) }).catch(() => {}); load(path); };
      if (n) toast("✓ " + t(mode === "move" ? "fmMoved" : "fmCopied", { n }) + (r.errors.length ? " · ⚠ " + t("fmErrN", { n: r.errors.length }) : ""), undo);
      else if (r.errors.length) toast("⚠ " + t("fmErrN", { n: r.errors.length }) + ": " + r.errors[0].error);
    } catch (e) { toast("⚠ " + errText(e)); }
  };
  const trash = async paths => {
    setAsk(null);
    try {
      await window.pm.call("fs_trash", { paths });
      await load(path);
      toast("🗑 " + t("fmTrashed", { n: paths.length }), async () => {
        try { const n = await window.pm.call("fs_untrash", { paths }); toast("✓ " + t("fmRestored", { n })); } catch (e) { toast("⚠ " + errText(e)); }
        load(path);
      });
    } catch (e) { toast("⚠ " + errText(e)); }
  };
  const favs = s.fileFavs || [];
  const isFav = p => favs.some(f => f.path.toLowerCase() === String(p).toLowerCase());
  const toggleFav = async p => {
    await window.pm.saveSettings({ fileFavs: isFav(p) ? favs.filter(f => f.path.toLowerCase() !== p.toLowerCase()) : [...favs, { path: p, name: baseName(p) }] });
    actions.refresh();
  };
  const copyPath = p => { navigator.clipboard?.writeText(p); toast("✓ " + t("fmPathCopied")); };

  // ---- selection (click, Ctrl+click, Shift+click) and keyboard
  const click = (e, ev, i) => {
    box.current?.focus({ preventScroll: true }); // keyboard shortcuts work right after a click
    if (ev.shiftKey && anchor >= 0) {
      const [a, b] = [Math.min(anchor, i), Math.max(anchor, i)];
      setSel(entries.slice(a, b + 1).map(x => x.path));
    } else if (ev.ctrlKey || ev.metaKey) {
      setSel(selSet.has(e.path) ? sel.filter(x => x !== e.path) : [...sel, e.path]);
      setAnchor(i);
    } else { setSel([e.path]); setAnchor(i); }
  };
  const onKey = ev => {
    if (renaming || editPath !== null || ev.target.tagName === "INPUT") return;
    const k = ev.key, c = ev.ctrlKey || ev.metaKey;
    const idx = entries.findIndex(e => e.path === sel[sel.length - 1]);
    const handled = () => { ev.preventDefault(); ev.stopPropagation(); };
    if (k === "Enter" && one) { handled(); open(one); }
    else if (k === "Backspace" || (ev.altKey && k === "ArrowUp")) { handled(); up(); }
    else if (ev.altKey && k === "ArrowLeft") { handled(); back(); }
    else if (ev.altKey && k === "ArrowRight") { handled(); fwd(); }
    else if (k === "F2" && one) { handled(); setRenaming(one.path); }
    else if (k === "Delete" && sel.length) { handled(); setAsk({ paths: sel }); }
    else if (k === "F5") { handled(); load(path, true); }
    else if (c && k.toLowerCase() === "a") { handled(); setSel(entries.map(e => e.path)); }
    else if (c && k.toLowerCase() === "c") { handled(); copy("copy"); }
    else if (c && k.toLowerCase() === "x") { handled(); copy("move"); }
    else if (c && k.toLowerCase() === "v") { handled(); paste(); }
    else if (k === "ArrowDown" || k === "ArrowUp") {
      handled();
      const n = Math.max(0, Math.min(entries.length - 1, idx + (k === "ArrowDown" ? 1 : -1)));
      if (entries[n]) { setSel([entries[n].path]); setAnchor(n); box.current?.querySelector(`[data-i="${n}"]`)?.scrollIntoView({ block: "nearest" }); }
    }
  };
  const back = () => setHist(h => { if (!h.back.length) return h; const p = h.back[h.back.length - 1]; setPath(cur => { setTimeout(() => setHist(x => ({ ...x, fwd: [cur, ...x.fwd] })), 0); return p; }); return { ...h, back: h.back.slice(0, -1) }; });
  const fwd = () => setHist(h => { if (!h.fwd.length) return h; const p = h.fwd[0]; setPath(cur => { setTimeout(() => setHist(x => ({ ...x, back: [...x.back, cur] })), 0); return p; }); return { ...h, fwd: h.fwd.slice(1) }; });
  const up = () => { const p = parentOf(path); if (p && p !== path) go(p); };

  // ---- drag & drop: move (Ctrl = copy) onto a folder or a place
  const dragStart = (ev, e) => {
    const paths = selSet.has(e.path) ? sel : [e.path];
    if (!selSet.has(e.path)) setSel([e.path]);
    ev.dataTransfer.setData("text/pm-files", JSON.stringify(paths));
    ev.dataTransfer.setData("text/plain", paths.join("\n"));
    ev.dataTransfer.effectAllowed = "copyMove";
  };
  const dropProps = target => ({
    onDragOver: ev => { if (!ev.dataTransfer.types.includes("text/pm-files")) return; ev.preventDefault(); ev.dataTransfer.dropEffect = ev.ctrlKey ? "copy" : "move"; setDropOn(target); },
    onDragLeave: () => setDropOn(d => (d === target ? "" : d)),
    onDrop: ev => {
      const raw = ev.dataTransfer.getData("text/pm-files");
      setDropOn("");
      if (!raw) return;
      ev.preventDefault();
      const paths = JSON.parse(raw).filter(p => p !== target);
      if (paths.length) paste(target, ev.ctrlKey ? "copy" : "move", paths);
    },
  });

  // ---- context menu
  const menuFor = e => {
    const items = e
      ? [
        { label: (e.dir ? "📂 " : "↗ ") + (e.dir ? t("fmOpen") : t("fmOpenWin")), onClick: () => open(e) },
        !e.dir && registry.services.officeKind?.(e.path) && { label: "✏ " + t("ofEdit"), onClick: () => registry.services.officeEdit(actions, e.path) },
        { label: "🗂 " + t("fmExplorer"), onClick: () => reveal(e.path) },
        { sep: true },
        { label: "⧉ " + t("fmCopy"), hint: "Ctrl+C", onClick: () => copy("copy", selSet.has(e.path) ? sel : [e.path]) },
        { label: "✂ " + t("fmCut"), hint: "Ctrl+X", onClick: () => copy("move", selSet.has(e.path) ? sel : [e.path]) },
        e.dir && cb.paths.length > 0 && { label: "📋 " + t("fmPasteN", { n: cb.paths.length }), onClick: () => paste(e.path) },
        { label: <><Pen size={13} /> {t("fmRename")}</>, hint: "F2", onClick: () => setRenaming(e.path) },
        { label: "🔗 " + t("fmCopyPath"), onClick: () => copyPath(e.path) },
        e.dir && { label: (isFav(e.path) ? "☆ " + t("fmUnfav") : "★ " + t("fmFav")), onClick: () => toggleFav(e.path) },
        { sep: true },
        { label: "🗑 " + t("fmTrash"), hint: "Del", danger: true, onClick: () => setAsk({ paths: selSet.has(e.path) ? sel : [e.path] }) },
      ]
      : [
        { label: "＋ " + t("fmNewFolder"), onClick: newFolder },
        cb.paths.length > 0 && { label: "📋 " + t("fmPasteN", { n: cb.paths.length }), hint: "Ctrl+V", onClick: () => paste() },
        { label: "↻ " + t("fmReload"), onClick: () => load(path, true) },
        { label: "🗂 " + t("fmExplorer"), onClick: () => openInExplorer(path) },
        { label: "🔗 " + t("fmCopyPath"), onClick: () => copyPath(path) },
        { label: (isFav(path) ? "☆ " + t("fmUnfav") : "★ " + t("fmFav")), onClick: () => toggleFav(path) },
      ];
    return items.filter(Boolean);
  };
  const openMenu = (ev, e) => {
    ev.preventDefault();
    if (e && !selSet.has(e.path)) setSel([e.path]);
    setCtx({ x: ev.clientX, y: ev.clientY, items: menuFor(e) });
  };

  const err = list?.error;
  const placeItem = (key, icon, label, p, title) => (
    <button key={key} className={"fm-place" + (path && p.toLowerCase() === path.toLowerCase() ? " on" : "") + (dropOn === p ? " drop" : "")} title={title || p} onClick={() => go(p)} {...dropProps(p)}>
      <span className="fm-pi">{icon}</span><span>{label}</span>
    </button>
  );

  return (
    <div ref={dropRef} data-drop className={"fm" + (places ? " with-places" : "") + (showPrev ? " with-prev" : "") + (showPrev && !one ? " prev-empty" : "")} onKeyDown={onKey}>
      {places && <Places data={data} favs={favs} placeItem={placeItem} toggleFav={toggleFav} />}
      <div className="fm-main" tabIndex={0} ref={box} onContextMenu={ev => ev.target === ev.currentTarget || ev.target.closest(".fm-body") === ev.target ? openMenu(ev, null) : null}>
        <div className="fm-bar">
          <div className="fm-nav">
            <button className="ghost sm" disabled={!hist.back.length} title={t("fmBack")} onClick={back}>←</button>
            <button className="ghost sm" disabled={!hist.fwd.length} title={t("fmFwd")} onClick={fwd}>→</button>
            <button className="ghost sm" disabled={!parentOf(path)} title={t("fmUp")} onClick={up}>↑</button>
            <button className="ghost sm" title={t("fmReload")} onClick={() => load(path, true)}>↻</button>
          </div>
          {editPath !== null ? (
            <input className="fm-path-in" autoFocus value={editPath} placeholder={t("fmPathPh")} onChange={e => setEditPath(e.target.value)}
              onBlur={() => setEditPath(null)} onKeyDown={e => { if (e.key === "Enter") { go(editPath.trim()); setEditPath(null); } if (e.key === "Escape") setEditPath(null); }} />
          ) : (
            <div className="fm-crumbs" ref={crumbsEl} title={path} onClick={e => e.target === e.currentTarget && setEditPath(path)}>
              {crumbs(path).map((c, i, a) => (
                <React.Fragment key={c.path}>
                  <button className={"fm-crumb" + (dropOn === c.path ? " drop" : "")} onClick={() => go(c.path)} {...dropProps(c.path)}>{c.name}</button>
                  {i < a.length - 1 && <span className="fm-sep">›</span>}
                </React.Fragment>
              ))}
              <button className="ghost sm fm-edit" title={t("fmPathPh")} onClick={() => setEditPath(path)}><Pen size={13} /></button>
            </div>
          )}
          <div className="fm-tools">
            <div className="fm-filter">
              <input data-search value={q} placeholder={t("fmFilter")} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === "Escape" && setQ("")} />
              <label className="check" title={t("fmSearchSub")}><input type="checkbox" checked={deep} onChange={e => setDeep(e.target.checked)} /> <span className="hide-sm">{t("fmSearchSub")}</span></label>
            </div>
            <button className="sm" onClick={newFolder} disabled={!path} title={t("fmNewFolder")}>＋ <span className="hide-sm">{t("fmNewFolder")}</span></button>
            {cb.paths.length > 0 && <button className="sm" onClick={() => paste()} title={t(cb.mode === "move" ? "fmClipCut" : "fmClipCopy", { n: cb.paths.length })}>📋 {t("fmPasteN", { n: cb.paths.length })}</button>}
            <ViewSort views={[{ id: "list", icon: "☰", label: t("vList") }, { id: "grid", icon: "▦", label: t("vGrid") }]} view={view} setView={setView}
              sorts={[{ id: "name", label: t("fmName") }, { id: "modified", label: t("fmModified") }, { id: "size", label: t("fmSize") }, { id: "type", label: t("fmType") }]} sort={sort} setSort={setSort} dir={dir} setDir={setDir} />
            <button className={"ghost sm" + (showPrev ? " on" : "")} title={t("fmPreview")} onClick={() => setShowPrev(!showPrev)}>◧</button>
            <button className={"ghost sm" + (hidden ? " on" : "")} title={t("fmHidden")} onClick={() => setHidden(!hidden)}>👁</button>
          </div>
        </div>

        <div className={"fm-body " + (view === "grid" ? "fm-grid" : "fm-list")} onContextMenu={ev => ev.target === ev.currentTarget && openMenu(ev, null)}
          onClick={ev => ev.target === ev.currentTarget && setSel([])} {...dropProps(path)}>
          {!path && <Empty title={t("em_folderPick_t")} hint={t("em_folderPick_h")} />}
          {err && <ErrorNote error={err} title={t("em_folderErr_t")} onRetry={() => load(path)} />}
          {path && !err && list && !entries.length && (q ? <Empty title={deep && deepRes === null ? t("fmSearching") : t("fmNoMatch")} hint={deep && deepRes === null ? "" : t("em_search_h")} /> : <Empty title={t("em_folderEmpty_t")} hint={t("em_folderEmpty_h")} />)}
          {view === "list" && entries.length > 0 && (
            <div className="fm-row fm-head">
              {[["name", t("fmName")], ["modified", t("fmModified")], ["type", t("fmType")], ["size", t("fmSize")]].map(([k, l]) => (
                <button key={k} className={"fm-c fm-c-" + k + (sort === k ? " on" : "")} onClick={() => (sort === k ? setDir(dir === "asc" ? "desc" : "asc") : setSort(k))}>{l}{sort === k ? (dir === "asc" ? " ↑" : " ↓") : ""}</button>
              ))}
            </div>
          )}
          {entries.map((e, i) => (
            <div key={e.path} data-i={i} role="button" tabIndex={-1} draggable={!renaming}
              className={"fm-row fm-item" + (selSet.has(e.path) ? " sel" : "") + (cb.mode === "move" && cb.paths.includes(e.path) ? " cut" : "") + (e.hidden ? " hid" : "") + (pick?.mode === "folder" && !e.dir ? " dim" : "") + (dropOn === e.path ? " drop" : "")}
              onClick={ev => click(e, ev, i)} onDoubleClick={() => open(e)} onContextMenu={ev => openMenu(ev, e)}
              onDragStart={ev => dragStart(ev, e)} {...(e.dir ? dropProps(e.path) : {})} title={e.rel || e.name}>
              <span className="fm-c fm-c-name">
                {view === "grid" && IMG.includes(e.ext) && e.size < 8e6 ? <Thumb path={e.path} /> : <span className="fm-ic">{iconOf(e)}</span>}
                {renaming === e.path
                  ? <RenameInput value={e.name} dir={e.dir} onDone={name => rename(e.path, name)} onCancel={() => setRenaming("")} />
                  : <span className="fm-name">{e.rel && deep ? e.rel : e.name}</span>}
              </span>
              {view === "list" && <>
                <span className="fm-c fm-c-modified">{fmtDate(e.modified)}</span>
                <span className="fm-c fm-c-type">{typeOf(e)}</span>
                <span className="fm-c fm-c-size">{e.dir ? "" : fmtSize(e.size)}</span>
              </>}
            </div>
          ))}
        </div>
        <div className="fm-status">
          <span>{t("fmItems", { n: entries.length })}{sel.length ? " · " + t("fmSel", { n: sel.length }) : ""}</span>
          {list?.truncated && <span className="warn">⚠ {t("fmTrunc")}</span>}
          {deep && deepRes && q && <span>{t("fmResults", { n: deepRes.length })}</span>}
        </div>
      </div>
      {showPrev && <Preview e={one} reveal={reveal} open={open} />}
      {ctx && <ContextMenu {...ctx} close={() => setCtx(null)} />}
      {ask && (
        <div className="overlay" onMouseDown={() => setAsk(null)}>
          <div className="modal fm-ask" onMouseDown={e => e.stopPropagation()} onKeyDown={e => { if (e.key === "Escape") setAsk(null); if (e.key === "Enter") trash(ask.paths); }}>
            <h2 style={{ margin: 0 }}>🗑 {t("fmTrashQ", { n: ask.paths.length })}</h2>
            <ul className="fm-ask-list">{ask.paths.slice(0, 8).map(p => <li key={p}>{baseName(p)}</li>)}{ask.paths.length > 8 && <li>… +{ask.paths.length - 8}</li>}</ul>
            <p className="muted" style={{ margin: 0 }}>{t("fmTrashHint")}</p>
            <div className="modal-foot"><span className="sp" /><button onClick={() => setAsk(null)}>{t("cancel")}</button><button className="primary danger-bg" autoFocus onClick={() => trash(ask.paths)}>{t("fmTrash")}</button></div>
          </div>
        </div>
      )}
    </div>
  );
}

function Places({ data, favs, placeItem, toggleFav }) {
  const [pl, setPl] = useState(null);
  useEffect(() => { window.pm.call("fs_places").then(setPl).catch(() => setPl({ known: [], drives: [] })); }, []);
  const projects = data.projects.filter(p => p.folderPath && p.status !== "done");
  return (
    <aside className="fm-places">
      {projects.length > 0 && <>
        <div className="fm-ph">{t("fmProjects")}</div>
        {projects.map(p => placeItem("p" + p.id, <ProjectMark p={p} />, p.name, p.folderPath))}
      </>}
      <div className="fm-ph">{t("fmFavs")}</div>
      {favs.length ? favs.map(f => (
        <div key={f.path} className="fm-fav" onContextMenu={e => { e.preventDefault(); toggleFav(f.path); }}>{placeItem("f" + f.path, "★", f.name, f.path, f.path + " · " + t("fmUnfav") + ": " + t("rightClick"))}</div>
      )) : <small className="muted fm-hint">★ {t("fmFav")} – {t("fmFavHint")}</small>}
      <div className="fm-ph">{t("fmPlaces")}</div>
      {placeItem("data", "🐱", t("fmData"), data.dataDir)}
      {(pl?.known || []).map(k => placeItem(k.id, { home: "🏠", desktop: "🖥", documents: "📄", downloads: "⬇" }[k.id] || "📁", t("fm_" + k.id), k.path))}
      <div className="fm-ph">{t("fmDrives")}</div>
      {(pl?.drives || []).map(d => placeItem(d.id, "💽", d.path.replace(/\\$/, ""), d.path))}
    </aside>
  );
}

function RenameInput({ value, dir, onDone, onCancel }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    const dot = dir ? -1 : value.lastIndexOf(".");
    el.setSelectionRange(0, dot > 0 ? dot : value.length);
  }, []); // eslint-disable-line
  return (
    <input ref={ref} className="fm-rename" defaultValue={value} onClick={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}
      onKeyDown={e => { e.stopPropagation(); if (e.key === "Enter") onDone(e.target.value); if (e.key === "Escape") onCancel(); }} onBlur={e => onDone(e.target.value)} />
  );
}

// image thumbnail, loaded only when visible
function Thumb({ path }) {
  const ref = useRef(null);
  const [url, setUrl] = useState("");
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let off = false;
    const io = new IntersectionObserver(([en]) => {
      if (!en.isIntersecting) return;
      io.disconnect();
      window.pm.call("image_data_url", { path }).then(u => !off && setUrl(u)).catch(() => {});
    });
    io.observe(el);
    return () => { off = true; io.disconnect(); };
  }, [path]);
  return <span ref={ref} className="fm-thumb">{url ? <img src={url} alt="" /> : "🖼"}</span>;
}

function Preview({ e, reveal, open }) {
  const [state, setState] = useState(null); // { img } | { text, truncated } | { msg }
  useEffect(() => {
    setState(null);
    if (!e || e.dir) return;
    let off = false;
    if (IMG.includes(e.ext) && e.size < 25e6) window.pm.call("image_data_url", { path: e.path }).then(u => !off && setState({ img: u })).catch(x => !off && setState({ msg: String(x) }));
    else if (TXT.includes(e.ext) || (!e.ext && e.size < 2e5)) window.pm.call("fs_read_text", { path: e.path, max: 65536 }).then(r => !off && setState(r)).catch(x => !off && setState({ msg: String(x).includes("binary") ? t("fmBinary") : String(x) }));
    else setState({ msg: t("fmNoPreview") });
    return () => { off = true; };
  }, [e?.path, e?.modified]); // eslint-disable-line
  if (!e) return <aside className="fm-prev empty-prev"><span className="muted">{t("fmPreviewEmpty")}</span></aside>;
  return (
    <aside className="fm-prev">
      <div className="fm-prev-head"><span className="fm-ic big">{iconOf(e)}</span><b title={e.path}>{e.name}</b></div>
      <div className="fm-prev-meta">
        <span>{typeOf(e)}</span>{!e.dir && <span>{fmtSize(e.size)}</span>}<span>{fmtDate(e.modified)}</span>
      </div>
      <div className="inline">
        <button className="sm primary" onClick={() => open(e)}>{e.dir ? "📂 " + t("fmOpen") : "↗ " + t("fmOpenWin")}</button>
        <button className="sm ghost" onClick={() => reveal(e.path)}>🗂 {t("fmExplorer")}</button>
      </div>
      {!e.dir && state?.img && <div className="fm-prev-img"><img src={state.img} alt="" /></div>}
      {!e.dir && state?.text != null && <pre className="fm-prev-text">{state.text}{state.truncated ? "\n" + t("fmPrevTrunc") : ""}</pre>}
      {!e.dir && state?.msg && <p className="muted">{state.msg}</p>}
    </aside>
  );
}

function ContextMenu({ x, y, items, close }) {
  const ref = useRef(null);
  const [pos, setPos] = useState({ left: x, top: y });
  useEffect(() => {
    const el = ref.current;
    if (el) {
      const r = el.getBoundingClientRect();
      setPos({ left: Math.min(x, innerWidth - r.width - 8), top: Math.min(y, innerHeight - r.height - 8) });
    }
    const down = e => !ref.current?.contains(e.target) && close();
    const key = e => e.key === "Escape" && close();
    addEventListener("mousedown", down);
    addEventListener("keydown", key);
    addEventListener("blur", close);
    return () => { removeEventListener("mousedown", down); removeEventListener("keydown", key); removeEventListener("blur", close); };
  }, []); // eslint-disable-line
  return (
    <div ref={ref} className="menu-pop fm-ctx" role="menu" style={pos} onContextMenu={e => e.preventDefault()}>
      {items.map((it, i) => (it.sep ? <hr key={i} /> : (
        <button key={i} role="menuitem" className={"menu-it" + (it.danger ? " danger" : "")} onClick={() => { close(); it.onClick?.(); }}>
          <span>{it.label}</span>{it.hint && <small>{it.hint}</small>}
        </button>
      )))}
    </div>
  );
}
