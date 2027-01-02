// Sticky notes (inspired by Microsoft Sticky Notes) with the cat: quick colored notes, stored per project.
import { dtf } from "../../core/util.js";
import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { t, loc } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { useRecord } from "../../core/useRecord.js";
import { MediaImg } from "../media/Picker.jsx";
import { ask } from "../../core/dialog.jsx";
import { ProjectMark } from "../../core/ProjectMark.jsx";

const GifPicker = lazy(() => import("../media/Picker.jsx"));

/** desktop note mode: "top" (floating, always on top), "normal", "bottom" (stays on the desktop under windows) */
export const noteMode = v => v.mode || (v.onTop ? "top" : "normal");
export const SCOLORS = { yellow: "#fff3a6", green: "#cff5c2", pink: "#ffd3e4", purple: "#e3d4ff", blue: "#cbe6ff", gray: "#e9e9ee" };
const AGO = { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" };
const ago = ms => dtf(AGO).format(new Date(ms || Date.now()));
const CAT = { sk: ["Mňau! Zapíš si to, kým to nezabudneš 🐾", "Prázdno… daj mi niečo na čítanie 😺", "Rýchla myšlienka? Klikni na ＋", "Aj mačka si robí poznámky. Občas. 🐟"],
  en: ["Meow! Write it down before you forget 🐾", "Empty… give me something to read 😺", "Quick thought? Click ＋", "Even cats take notes. Sometimes. 🐟"] };

function Note({ n, data, showProject, onDelete, onGif }) {
  const [v, patch0] = useRecord(n, x => api.save("stickies", x));
  const ta = useRef(null);
  useEffect(() => {
    const el = ta.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = Math.min(420, el.scrollHeight + 2) + "px";
    }
  }, [v.text]);
  const patch = (o, now) => {
    patch0(o, now);
    if ("desktop" in o) setTimeout(() => window.pm.native && window.pm.call("note_window", { id: n.id, open: !!o.desktop, mode: noteMode(v), locked: !!v.locked }), 150);
  };
  const p = data.projects.find(x => x.id === v.projectId);
  return (
    <div className="sticky" style={{ background: SCOLORS[v.color] || SCOLORS.yellow }}>
      <div className="sticky-bar">
        <div className="sticky-colors">
          {Object.entries(SCOLORS).map(([k, c]) => <button key={k} title={k} className={v.color === k ? "on" : ""} style={{ background: c }} onClick={() => patch({ color: k }, true)} />)}
        </div>
        {window.pm.native && data.settings?.stickyDesktop === true && <button className={"sticky-pin" + (v.desktop ? " on" : "")} title={t("stDesktop")} onClick={() => patch({ desktop: !v.desktop }, true)}>🖥</button>}
        <button className="sticky-pin gifb" title={t("gif")} onClick={() => onGif(v, m => patch({ media: [...(v.media || []), m] }, true))}>🎞</button>
        <button className={"sticky-pin" + (v.pinned ? " on" : "")} title={t("stPin")} onClick={() => patch({ pinned: !v.pinned }, true)}>📌</button>
        <button className="sticky-x" title={t("delete")} onClick={() => onDelete(v)}>✕</button>
      </div>
      {(v.media || []).length > 0 && (
        <div className="sticky-media">{v.media.map((m, i) => <MediaImg key={m + i} id={m} data={data} onRemove={() => patch({ media: v.media.filter((_, j) => j !== i) }, true)} />)}</div>
      )}
      <textarea ref={ta} value={v.text || ""} placeholder={t("stPlaceholder")} autoFocus={!v.text && Date.now() - (v.created || 0) < 3000}
        onChange={e => patch({ text: e.target.value })} />
      <div className="sticky-foot">
        {showProject ? (
          <select value={v.projectId || ""} onChange={e => patch({ projectId: e.target.value }, true)} title={t("project")}>
            <option value="">{t("noProject")}</option>
            {data.projects.filter(x => x.status !== "done" || x.id === v.projectId).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        ) : p ? <span className="sticky-proj"><ProjectMark p={p} />{p.name}</span> : <span />}
        <small>{ago(v.updated || v.created)}</small>
      </div>
    </div>
  );
}

// full board: filter by project, search, add. `fixedProject` = only this project's notes (project overview)
export { Note };

export function StickyBoard({ data, actions, fixedProject, initialProject = "*", compact, onPopOut }) {
  const [pf, setPf] = useState(fixedProject ?? initialProject);
  const [q, setQ] = useState("");
  const [local, setLocal] = useState([]); // optimistic new notes
  const [gif, setGif] = useState(null); // callback that receives the picked sticker
  const all = data.stickies || [];
  const list = useMemo(() => {
    const ids = new Set(all.map(x => x.id));
    return [...all, ...local.filter(x => !ids.has(x.id))]
      .filter(n => pf === "*" || (n.projectId || "") === pf)
      .filter(n => !q || (n.text || "").toLowerCase().includes(q.toLowerCase()))
      .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.created || 0) - (a.created || 0));
  }, [all, local, pf, q]);
  const add = async () => {
    const colors = Object.keys(SCOLORS);
    const n = await api.save("stickies", { projectId: pf === "*" ? "" : pf, text: "", color: colors[all.length % colors.length], pinned: false });
    setLocal(l => [n, ...l]);
    actions?.refresh?.();
  };
  const del = async n => {
    if (n.text && !await ask(t("deleteConfirm"))) return;
    await api.remove("stickies", n.id);
    setLocal(l => l.filter(x => x.id !== n.id));
    actions?.refresh?.();
  };
  const lines = CAT[loc() === "en-GB" ? "en" : "sk"];
  const line = useMemo(() => lines[Math.floor(Math.random() * lines.length)], [list.length === 0]); // eslint-disable-line
  return (
    <div className={"sticky-board" + (compact ? " compact" : "")}>
      <div className="sticky-head">
        {!compact && <img src="./cat.svg" alt="" />}
        {fixedProject === undefined && (
          <select value={pf} onChange={e => setPf(e.target.value)}>
            <option value="*">{t("stAll")}</option>
            <option value="">{t("noProject")}</option>
            {data.projects.filter(p => p.status !== "done").map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
        {!compact && <input className="sticky-q" value={q} placeholder={t("search")} onChange={e => setQ(e.target.value)} />}
        <span className="sp" />
        {onPopOut && <button className="ghost" title={t("stPopOut")} onClick={onPopOut}>⧉</button>}
        <button className="primary sticky-add" title={t("stNew")} onClick={add}>＋</button>
      </div>
      <div className="sticky-list">
        {list.map(n => <Note key={n.id} n={n} data={data} showProject={fixedProject === undefined} onDelete={del} onGif={(note, cb) => setGif(() => cb)} />)}
        {gif && <Suspense fallback={null}><GifPicker data={data} refresh={actions?.refresh} close={() => setGif(null)} onPick={id => gif(id)} /></Suspense>}
        {!list.length && <div className="sticky-empty"><img src="./cat.svg" alt="" /><p>{line}</p></div>}
      </div>
    </div>
  );
}

// floating cat in the corner of the app – drag it anywhere, click to open the notes
export function StickyWidget({ data, actions }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("pm-sticky-pos")) || { r: 22, b: 22 };
    } catch (e) {
      return { r: 22, b: 22 };
    }
  });
  const moved = useRef(false);
  useEffect(() => {
    const k = e => e.key === "Escape" && setOpen(false);
    const tg = () => setOpen(o => !o);
    addEventListener("keydown", k);
    addEventListener("pm-sticky-toggle", tg);
    return () => {
      removeEventListener("keydown", k);
      removeEventListener("pm-sticky-toggle", tg);
    };
  }, []);
  const r = actions.route();
  const cur = r.view === "project" ? r.projectId : "*";
  const count = (data.stickies || []).filter(n => cur === "*" || n.projectId === cur).length;
  const drag = e => {
    const sx = e.clientX, sy = e.clientY, p0 = pos;
    moved.current = false;
    const mv = ev => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (Math.abs(dx) + Math.abs(dy) > 4) moved.current = true;
      setPos({ r: Math.max(6, Math.min(innerWidth - 60, p0.r - dx)), b: Math.max(6, Math.min(innerHeight - 60, p0.b - dy)) });
    };
    const up = () => {
      removeEventListener("pointermove", mv);
      removeEventListener("pointerup", up);
      setPos(p => {
        try {
          localStorage.setItem("pm-sticky-pos", JSON.stringify(p));
        } catch (er) {
          /* ignore */
        }
        return p;
      });
    };
    addEventListener("pointermove", mv);
    addEventListener("pointerup", up);
  };
  const right = pos.r < innerWidth / 2;
  return (
    <>
      <button className={"sticky-cat" + (open ? " on" : "") + (pos.r === 22 && pos.b === 22 && !localStorage.getItem("pm-sticky-pos") ? " docked" : "")} style={{ right: pos.r, bottom: pos.b }} title={t("stTitle") + " (Ctrl+Shift+L)"}
        onPointerDown={drag} onClick={() => !moved.current && setOpen(o => !o)}>
        <img src="./cat.svg" alt="" draggable={false} />
        {count > 0 && <em>{count}</em>}
      </button>
      {open && (
        <div className="sticky-pop" style={{ [right ? "right" : "left"]: right ? pos.r : innerWidth - pos.r - 44, bottom: Math.min(pos.b + 54, innerHeight - 200) }}>
          <StickyBoard key={cur} data={data} actions={actions} initialProject={cur} onPopOut={window.pm.native ? () => window.pm.call("open_sticky") : null} />
        </div>
      )}
    </>
  );
}

export function StickyPanel({ data, actions, project }) {
  return (
    <section className="panel">
      <h2>🗒 {t("stTitle")} <em>{(data.stickies || []).filter(n => n.projectId === project.id).length}</em></h2>
      <StickyBoard data={data} actions={actions} fixedProject={project.id} compact />
    </section>
  );
}

// Settings: desktop notes (own windows on the Windows desktop, off by default)
export function StickySettings({ data, actions }) {
  const on = data.settings?.stickyDesktop === true;
  if (!window.pm.native) return null;
  return (
    <section className="panel">
      <h2>🗒 {t("stTitle")}</h2>
      <label className="check"><input type="checkbox" checked={on} onChange={async e => {
        await window.pm.saveSettings({ stickyDesktop: e.target.checked });
        if (!e.target.checked) {
          await api.upsert("stickies", (data.stickies || []).filter(n => n.desktop).map(n => ({ id: n.id, desktop: false })));
          await window.pm.call("close_note_windows");
        }
        actions.refresh();
      }} /> {t("stDesktopSwitch")}</label>
      <p className="muted">{t("stDesktopWarn")}</p>
    </section>
  );
}
