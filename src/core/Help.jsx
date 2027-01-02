// "?" – all keyboard shortcuts; first start – short welcome tour. Both are plain overlays of the shell.
import React, { useEffect, useState } from "react";
import { t } from "./i18n.js";
import { registry } from "./registry.js";
import { useEsc } from "./useEsc.js";
import { overview, filterOverview } from "./keys.js";

// "Alt+← / Alt+→" → two groups of keys; "Ctrl+1 … 9" stays one (no "+" splitting of the words after the last key)
const kbd = s => s.split(" / ").map((alt, j) => (
  <React.Fragment key={j}>{j > 0 && <span className="kb-or"> / </span>}{alt.split("+").map((k, i) => <React.Fragment key={i}>{i > 0 && "+"}<kbd>{k.trim()}</kbd></React.Fragment>)}</React.Fragment>
));

export function Shortcuts({ close, onTour }) {
  useEsc(close);
  const [g, setG] = useState(null);
  const [q, setQ] = useState("");
  useEffect(() => { window.pm.appOptions?.().then(setG).catch(() => {}); }, []);
  const groups = filterOverview(overview(registry, g, t), q);
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal kb-modal" onMouseDown={e => e.stopPropagation()}>
        <div className="inline"><h2 style={{ margin: 0 }}>⌨ {t("kbTitle")}</h2><span className="sp" /><input autoFocus className="kb-q" value={q} placeholder={t("kbFilter")} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === "Escape" && q) { e.stopPropagation(); setQ(""); } }} /><button className="ghost" onClick={close} aria-label={t("close")}>✕</button></div>
        <div className="kb-grid">
          {groups.map(([h, rows]) => (
            <div key={h} className="kb-group">
              <h3>{h}</h3>
              {rows.map(([k, l]) => <div key={k + l} className="kb-row"><span className="kb-k">{kbd(k)}</span><span>{l}</span></div>)}
            </div>
          ))}
          {!groups.length && <p className="muted">{t("kbNone")}</p>}
        </div>
        <div className="inline"><button className="ghost" onClick={() => { close(); onTour(); }}>👋 {t("tourAgain")}</button><span className="sp" /><span className="muted kb-tip">{t("kbTip")}</span></div>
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
