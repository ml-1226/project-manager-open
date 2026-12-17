// A folder / file input: one big button that opens the picker, shows the name and where it is, says right away whether
// it exists and what is inside. Also: type / paste a path, recently used ones, open in Explorer, drop from Windows.
import React, { useEffect, useState } from "react";
import { t } from "./i18n.js";
import { usePref, Pen } from "./ui.jsx";
import Menu from "./Menu.jsx";
import { useFileDrop } from "./drop.js";

/** "C:\a\b" → "C:\a" ("" when there is nothing above) */
export const parentDir = p => {
  const s = String(p || "").replace(/[\\/]+$/, "");
  const up = s.replace(/[\\/][^\\/]*$/, "");
  if (!up || up === s) return "";
  return /^[A-Za-z]:$/.test(up) ? up + "\\" : up;
};
export const nameOf = p => String(p || "").replace(/[\\/]+$/, "").split(/[\\/]/).pop() || String(p || "");
// Explorer's "Copy as path" puts the path into quotes
const clean = p => String(p || "").trim().replace(/^"(.*)"$/, "$1");

// what is in the folder: "folders: 2 · 12× CSV, 3× PNG"
const summary = entries => {
  if (!entries.length) return t("pthEmpty");
  const dirs = entries.filter(e => e.dir).length;
  const by = {};
  for (const e of entries.filter(x => !x.dir)) { const x = (e.ext || "?").toUpperCase(); by[x] = (by[x] || 0) + 1; }
  const types = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([x, n]) => `${n}× ${x}`).join(", ");
  return [dirs ? t("pthDirs", { n: dirs }) : "", types].filter(Boolean).join(" · ");
};

export default function PathField({ value, onChange, type = "folder", optional = false }) {
  const folder = type !== "file";
  // "." is the placeholder many scripts start with – shown as "nothing chosen yet"
  const v = value === "." ? "" : String(value || "");
  const [recent, setRecent] = usePref("paths-recent-" + type, []);
  const [typing, setTyping] = useState(null);
  const [info, setInfo] = useState(null);
  const [tick, setTick] = useState(0);

  const set = raw => {
    const p = clean(raw);
    onChange(p);
    if (p) setRecent([p, ...recent.filter(x => x.toLowerCase() !== p.toLowerCase())].slice(0, 6));
  };
  const pick = async () => {
    const p = folder ? await window.pm.pickFolder(v) : await window.pm.pickFile(v);
    if (p) set(p);
  };
  const dropRef = useFileDrop(async paths => {
    const p = paths[0];
    if (!p) return;
    const st = (await window.pm.call("file_stats", { paths: [p] }).catch(() => null))?.[0];
    set(folder && st && !st.dir ? parentDir(p) : p); // a file dropped on a folder field = its folder
  });

  // look at the disk again when the window comes back (files may have been added meanwhile)
  useEffect(() => { const f = () => setTick(x => x + 1); addEventListener("focus", f); return () => removeEventListener("focus", f); }, []);
  useEffect(() => {
    let live = true;
    setInfo(null);
    if (!v) return undefined;
    const tm = setTimeout(async () => {
      try {
        const st = (await window.pm.call("file_stats", { paths: [v] }))?.[0];
        if (!st?.exists) return live && setInfo({ missing: true });
        if (folder !== !!st.dir) return live && setInfo({ wrong: true });
        const list = folder ? await window.pm.call("fs_list", { path: v, hidden: false }).catch(() => null) : null;
        return live && setInfo({ ok: true, entries: list?.entries });
      } catch { return live && setInfo(null); }
    }, 200);
    return () => { live = false; clearTimeout(tm); };
  }, [v, folder, tick]);

  const commit = e => {
    if (clean(e.target.value) !== v) set(e.target.value);
    setTyping(null);
  };
  const others = recent.filter(p => p.toLowerCase() !== v.toLowerCase());
  const bad = info?.missing || info?.wrong;

  return (
    <div className={"pth" + (bad ? " bad" : "")} ref={dropRef} data-drop>
      <div className="pth-row">
        {typing !== null ? (
          <input autoFocus className="pth-input" value={typing} placeholder={t("pthType")} onChange={e => setTyping(e.target.value)} onBlur={commit}
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); commit(e); } if (e.key === "Escape") { e.stopPropagation(); e.target.value = v; commit(e); } }} />
        ) : (
          <button type="button" className={"pth-main" + (v ? "" : " empty")} onClick={pick} title={v}>
            <span className="pth-ic">{folder ? "📁" : "📄"}</span>
            <span className="pth-tx">
              <b>{v ? nameOf(v) : t(folder ? "pthPickFolder" : "pthPickFile")}</b>
              <small>{v ? parentDir(v) || v : t("pthDrop")}</small>
            </span>
            <span className="pth-go">{t(v ? "pthChange" : "pick")}</span>
          </button>
        )}
        <button type="button" className="ghost sm" title={t("pthType")} onClick={() => setTyping(v)}><Pen size={13} /></button>
        {others.length > 0 && <Menu className="ghost sm" label="🕘" title={t("pthRecent")} align="right"
          items={() => others.map(p => ({ label: nameOf(p), hint: parentDir(p), onClick: () => set(p) }))} />}
        {info?.ok && <button type="button" className="ghost sm" title={t("pthExplorer")} onClick={() => (window.pm.openNative || window.pm.openPath)(v)}>↗</button>}
        {optional && v && <button type="button" className="ghost sm" title={t("delete")} onClick={() => onChange("")}>✕</button>}
      </div>
      {info && (
        <small className="pth-info">
          {info.missing ? "⚠ " + t(folder ? "pthMissing" : "pthMissingFile") : info.wrong ? "⚠ " + t(folder ? "pthNotFolder" : "pthNotFile") : "✓ " + (info.entries ? summary(info.entries) : t("pthFound"))}
        </small>
      )}
    </div>
  );
}
