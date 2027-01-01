import React, { useRef } from "react";
import { t } from "./i18n.js";
import "./themes.css";
import { THEMES, themeById, normTheme, applyTheme, themeIsPure } from "./themes.js";

// Settings → Look → Colour theme: one tile per theme with a small preview of the window (menu, canvas, card, accent).
// Pointing at a tile shows the theme on the real app for a moment (nothing is saved); a click applies it with "Undo".
export default function ThemePicker({ s, save, toast }) {
  const cur = normTheme(s.palette);
  const mode = typeof document !== "undefined" && document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  const glass = !!s.glass && s.glass !== "off";
  const hold = useRef(false); // a preview is showing
  const root = () => document.documentElement;

  const preview = th => {
    hold.current = true;
    applyTheme(root(), th.id);
    root().style.setProperty("--accent", th.accent);
  };
  const restore = () => {
    if (!hold.current) return;
    hold.current = false;
    applyTheme(root(), cur);
    root().style.setProperty("--accent", s.accent || themeById(cur).accent);
  };
  const pick = th => {
    const before = { palette: s.palette || "default", accent: s.accent || themeById(cur).accent };
    hold.current = false;
    save({ palette: th.id, accent: th.accent });
    toast?.("🎨 " + t("thmApplied", { name: t("thm_" + th.id) }), { label: t("thmUndo"), fn: () => save(before) });
  };

  return (
    <div className="thm" onMouseLeave={restore} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) restore(); }}>
      <div className="thm-grid" role="radiogroup" aria-label={t("thmTitle")}>
        {THEMES.map(th => {
          const c = th[mode];
          return (
            <button key={th.id} role="radio" aria-checked={cur === th.id} className={"thm-tile" + (cur === th.id ? " on" : "")}
              onMouseEnter={() => preview(th)} onFocus={() => preview(th)} onClick={() => pick(th)}>
              <span className="thm-mini" style={{ background: c.bg, borderColor: `color-mix(in srgb, ${c.text} 14%, transparent)` }} aria-hidden="true">
                <i style={{ background: c.side }} />
                <b style={{ background: c.card, borderColor: `color-mix(in srgb, ${c.text} 10%, transparent)` }}>
                  <u style={{ background: c.text }} /><u style={{ background: c.muted, width: "55%" }} />
                  <em style={{ background: th.accent }} />
                </b>
              </span>
              <span className="thm-name">{t("thm_" + th.id)}</span>
            </button>
          );
        })}
      </div>
      {!themeIsPure(cur, s.accent) && cur !== "default" && <p className="muted">{t("thmOwnAccent")}</p>}
      {glass && <p className="muted">{t("thmGlass")}</p>}
    </div>
  );
}
