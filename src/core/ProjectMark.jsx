// Project look: colour + icon. <ProjectMark> is the small mark shown next to a project name everywhere
// (menu, tasks, calendar, cards); <ProjectLook> is the picker (colour palette + own colour + icon grid).
// Icons are emoji code points that the "PM Icons" font draws as line icons (scripts/icon-map.json) –
// the same glyph set as the rest of the app, so nothing here ships its own images.
import React, { useEffect, useRef, useState } from "react";
import { t } from "./i18n.js";
import { COLORS, initials } from "./util.js";
import ColorField from "./ColorField.jsx";
import { projectIcon, PROJECT_ICONS } from "./projectIcon.js";

/** the mark: a coloured dot (no icon), or a small tile with the icon; `tile` falls back to the initials instead of the dot */
export function ProjectMark({ p, tile = false, size }) {
  if (!p) return null;
  const ic = projectIcon(p);
  const st = { "--pc": p.color, ...(size ? { "--s": size + "px" } : null) };
  if (!ic && !tile) return <i className="pmk-dot" style={{ background: p.color }} />;
  return <span className={"pmk" + (ic ? "" : " ini")} style={st} aria-hidden="true">{ic || initials(p.name)}</span>;
}

export function ProjectLook({ p, patch }) {
  const ic = projectIcon(p);
  return (
    <div className="pk">
      <div className="pk-row">
        <ProjectMark p={p} tile size={34} />
        <b className="pk-name">{p.name}</b>
      </div>
      <div className="pk-l">{t("pkColor")}</div>
      <div className="colors">
        {COLORS.map(c => <button key={c} type="button" className={p.color === c ? "on" : ""} style={{ background: c }} aria-label={c} onClick={() => patch({ color: c })} />)}
        <ColorField value={p.color || COLORS[0]} onChange={c => patch({ color: c })} title={t("pkOwnColor")} />
      </div>
      <div className="pk-l">{t("pkIcon")}</div>
      <div className="pk-icons">
        <button type="button" className={"pk-ic" + (!ic ? " on" : "")} title={t("pkNoIcon")} onClick={() => patch({ icon: "" })}><span className="pk-ini">{initials(p.name)}</span></button>
        {PROJECT_ICONS.map(([g, label]) => <button key={g} type="button" className={"pk-ic" + (ic === g ? " on" : "")} title={label} aria-label={label} onClick={() => patch({ icon: g })}>{g}</button>)}
      </div>
    </div>
  );
}

/** the big mark in the project header; a click opens the picker (closes on a click elsewhere / Esc) */
export function ProjectLookPop({ p, patch }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const k = e => !box.current?.contains(e.target) && setOpen(false);
    const esc = e => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", k); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", k); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <span className="pk-wrap" ref={box}>
      <button type="button" className="pk-btn" title={t("pkLook")} aria-expanded={open} onClick={() => setOpen(!open)}>
        <ProjectMark p={p} tile size={36} />
      </button>
      {open && <div className="pk-pop"><ProjectLook p={p} patch={patch} /></div>}
    </span>
  );
}
