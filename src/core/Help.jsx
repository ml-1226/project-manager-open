// "?" – all keyboard shortcuts; first start – short welcome tour. Both are plain overlays of the shell.
import React, { useEffect, useState } from "react";
import { t } from "./i18n.js";
import { registry } from "./registry.js";

const kbd = s => s.split("+").map((k, i) => <React.Fragment key={i}>{i > 0 && "+"}<kbd>{k}</kbd></React.Fragment>);
const useEsc = close => useEffect(() => { const k = e => e.key === "Escape" && close(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [close]);

export function Shortcuts({ close, onTour }) {
  useEsc(close);
  const [g, setG] = useState(null);
  useEffect(() => { window.pm.appOptions?.().then(setG).catch(() => {}); }, []);
  const mod = registry.keys.filter(k => k.label).map(k => [[k.ctrl && "Ctrl", k.shift && "Shift", k.alt && "Alt", k.key.toUpperCase()].filter(Boolean).join("+"), t(k.label)]);
  const groups = [
    [t("kbApp"), [["Ctrl+K", t("kbSearch")], ["Ctrl+1 … 9", t("kbMenu")], ["Ctrl+B", t("kbRail")], ["Ctrl+Shift+D", t("kbDens")], ["Ctrl+Z", t("kbUndo")], ["?", t("kbHelp")], ["Esc", t("kbEsc")], ...mod]],
    [t("kbPages"), [["Alt+← / Alt+→", t("kbCalMonth")], ["Enter", t("kbEnter")], ["Ctrl+V", t("kbPaste")]]],
    ...(g ? [[t("kbGlobal"), [[g.shortcut || "—", t("kbGQuick")], [g.stickyShortcut || "—", t("kbGSticky")]]]] : []),
  ];
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal kb-modal" onMouseDown={e => e.stopPropagation()}>
        <div className="inline"><h2 style={{ margin: 0 }}>⌨ {t("kbTitle")}</h2><span className="sp" /><button className="ghost" onClick={close}>✕</button></div>
        <div className="kb-grid">
          {groups.map(([h, rows]) => (
            <div key={h} className="kb-group">
              <h3>{h}</h3>
              {rows.map(([k, l]) => <div key={k + l} className="kb-row"><span className="kb-k">{kbd(k)}</span><span>{l}</span></div>)}
            </div>
          ))}
        </div>
        <div className="inline"><button className="ghost" onClick={() => { close(); onTour(); }}>👋 {t("tourAgain")}</button></div>
      </div>
    </div>
  );
}

const STEPS = [
  { icon: "😺", k: "tour1" }, { icon: "📁", k: "tour2" }, { icon: "🔎", k: "tour3" }, { icon: "🧰", k: "tour4" }, { icon: "⏱", k: "tour5" }, { icon: "🛟", k: "tour6" },
];
export function Tour({ close, actions }) {
  useEsc(close);
  const [i, setI] = useState(0);
  const s = STEPS[i];
  const last = i === STEPS.length - 1;
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal tour" onMouseDown={e => e.stopPropagation()}>
        <div className="tour-ic" key={i}>{s.icon}</div>
        <h2>{t(s.k + "T")}</h2>
        <p>{t(s.k)}</p>
        <div className="tour-dots">{STEPS.map((_, j) => <i key={j} className={j === i ? "on" : ""} onClick={() => setI(j)} />)}</div>
        <div className="modal-foot">
          <button className="ghost" onClick={close}>{t("tourSkip")}</button>
          <span className="sp" />
          {i > 0 && <button onClick={() => setI(i - 1)}>‹ {t("tourBack")}</button>}
          {last ? <button className="primary" onClick={close}>{t("tourDone")}</button>
            : <button className="primary" onClick={() => setI(i + 1)}>{t("tourNext")} ›</button>}
        </div>
      </div>
    </div>
  );
}
