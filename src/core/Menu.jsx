// Small dropdown menu: <Menu label="＋ Nový" items={[{ label, onClick, hint, danger, disabled }, { sep: true }, { head: "…" }]} />
import React, { useEffect, useRef, useState } from "react";

export default function Menu({ label, title, items, className = "", align = "left" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const down = e => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const key = e => e.key === "Escape" && setOpen(false);
    addEventListener("mousedown", down);
    addEventListener("keydown", key);
    return () => { removeEventListener("mousedown", down); removeEventListener("keydown", key); };
  }, [open]);
  const list = (typeof items === "function" ? items() : items).filter(Boolean);
  return (
    <div className={"menu-wrap " + (open ? "open " : "")} ref={ref}>
      <button className={className} title={title} onClick={() => setOpen(o => !o)}>{label}</button>
      {open && (
        <div className={"menu-pop " + align} role="menu">
          {list.map((it, i) => it.sep ? <hr key={i} /> : it.head ? <div key={i} className="menu-head">{it.head}</div> : (
            <button key={i} role="menuitem" className={"menu-it" + (it.danger ? " danger" : "")} disabled={it.disabled}
              onClick={() => { setOpen(false); it.onClick?.(); }}>
              <span>{it.label}</span>{it.hint && <small>{it.hint}</small>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
