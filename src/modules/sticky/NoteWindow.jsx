// One sticky note as its own frameless window on the Windows desktop (opened with 🖥, comes back with the app)
import React, { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { t, setLang } from "../../core/i18n.js";
import "../../core/registry.js";
import { api } from "../../core/api.js";
import { useRecord } from "../../core/useRecord.js";
import { SCOLORS, noteMode } from "./Sticky.jsx";

const MODE_ICON = { top: "📌", normal: "▢", bottom: "🖼" };
import { MediaImg } from "../media/Picker.jsx";

const GifPicker = lazy(() => import("../media/Picker.jsx"));

function Body({ note, data, refresh }) {
  const [v, patch] = useRecord(note, x => api.save("stickies", x));
  const [gif, setGif] = useState(false);
  const id = note.id;
  const close = async () => {
    patch({ desktop: false }, true);
    setTimeout(() => window.pm.call("note_window", { id, open: false }), 300);
  };
  const mode = noteMode(v);
  const locked = !!v.locked;
  const add = async () => {
    const n = await api.save("stickies", { projectId: v.projectId || "", text: "", color: v.color || "yellow", desktop: true, mode });
    window.pm.call("note_window", { id: n.id, open: true, mode, locked: false });
  };
  const setMode = (m, lk = locked) => {
    patch({ mode: m, onTop: m === "top", locked: lk }, true);
    window.pm.call("note_mode", { id, mode: m, locked: lk });
  };
  const next = { top: "normal", normal: "bottom", bottom: "top" }[mode];
  // locked: no drag region (the window cannot be moved) and no resizing
  const drag = locked ? {} : { "data-tauri-drag-region": true };
  return (
    <div className={"nw" + (locked ? " locked" : "")} style={{ background: SCOLORS[v.color] || SCOLORS.yellow }}>
      <div className="nw-bar" {...drag}>
        <button title={t("stNew")} onClick={add}>＋</button>
        <div className="sticky-colors" {...drag}>
          {Object.entries(SCOLORS).map(([k, c]) => <button key={k} className={v.color === k ? "on" : ""} style={{ background: c }} onClick={() => patch({ color: k }, true)} />)}
        </div>
        <span className="sp" {...drag} />
        <button title={t("gif")} onClick={() => setGif(true)}>🎞</button>
        <button className={mode !== "normal" ? "on" : ""} title={t("stMode_" + mode) + " → " + t("stMode_" + next)} onClick={() => setMode(next)}>{MODE_ICON[mode]}</button>
        <button className={locked ? "on" : ""} title={t(locked ? "stUnlock" : "stLock")} onClick={() => setMode(mode, !locked)}>{locked ? "🔒" : "🔓"}</button>
        <button title={t("stOpenApp")} onClick={() => window.pm.call("show_app")}>🐱</button>
        <button title={t("stClose")} onClick={close}>✕</button>
      </div>
      {(v.media || []).length > 0 && (
        <div className="sticky-media">{v.media.map((m, i) => <MediaImg key={m + i} id={m} data={data} onRemove={() => patch({ media: v.media.filter((_, j) => j !== i) }, true)} />)}</div>
      )}
      <textarea autoFocus value={v.text || ""} placeholder={t("stPlaceholder")} onChange={e => patch({ text: e.target.value })} />
      {gif && <Suspense fallback={null}><GifPicker data={data} refresh={refresh} close={() => setGif(false)} onPick={m => patch({ media: [...(v.media || []), m] }, true)} /></Suspense>}
    </div>
  );
}

export default function NoteWindow({ id }) {
  const [data, setData] = useState(null);
  const refresh = useCallback(async () => {
    const d = await window.pm.getData(["projects", "stickies", "media"], ["media-favs", "media-recent"]);
    setLang(d.settings.lang || "sk");
    document.documentElement.dataset.theme = "light";
    setData(d);
  }, []);
  useEffect(() => {
    refresh();
    return window.pm.on("data-changed", p => (!p?.from || p.from !== window.pm.label) && refresh());
  }, [refresh]);
  useEffect(() => {
    if (data) requestAnimationFrame(() => window.pm.call?.("window_ready").catch(() => {}));
  }, [!!data]); // eslint-disable-line
  const note = data?.stickies.find(n => n.id === id);
  if (!data) return <div className="nw" style={{ background: SCOLORS.yellow }}><div className="nw-bar" data-tauri-drag-region><span className="sp" /><button onClick={() => window.pm.call("note_window", { id, open: false })}>✕</button></div></div>;
  if (!note) return <div className="nw" style={{ background: SCOLORS.gray }}><div className="nw-bar" data-tauri-drag-region><span className="sp" /><button onClick={() => window.pm.call("note_window", { id, open: false })}>✕</button></div></div>;
  return <Body note={note} data={data} refresh={refresh} />;
}
