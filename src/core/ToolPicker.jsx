// "Tools in the menu": switch built-in tools (modules with nav.section "tools") and items offered by modules
// (module.toolSource, e.g. scripts) on / off. Chosen tools are stored in settings.navTools, in menu order.
// Vibecoded by Martin Lukacin
import React, { useEffect, useState } from "react";
import { t } from "./i18n.js";
import { registry } from "./registry.js";
import { Icon } from "./ui.jsx";

export const builtinTools = () => registry.nav.filter(n => n.section === "tools");

export default function ToolPicker({ data, actions, close }) {
  const cur = data.settings.navTools || [];
  const on = id => cur.some(x => x.id === id);
  const [ext, setExt] = useState(null); // [{ label, items }]
  useEffect(() => {
    let live = true;
    Promise.all(registry.toolSources.map(s => Promise.resolve().then(() => s.list(data)).then(items => ({ label: s.label, items: items || [] })).catch(() => ({ label: s.label, items: [] }))))
      .then(r => live && setExt(r.filter(g => g.items.length)));
    return () => { live = false; };
  }, []); // eslint-disable-line
  useEffect(() => {
    const k = e => e.key === "Escape" && close();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [close]);

  const Row = ({ entry, icon, name, desc }) => {
    const sel = on(entry.id);
    return (
      <button className={"tp-row" + (sel ? " on" : "")} aria-pressed={sel} onClick={() => actions.toggleTool(entry)}>
        <span className="tp-ic">{icon}</span>
        <span className="tp-tx"><b>{name}</b>{desc && <small>{desc}</small>}</span>
        <span className={"tp-st" + (sel ? " on" : "")}>{sel ? "✓ " + t("toolPkOn") : "＋ " + t("toolPkOff")}</span>
      </button>
    );
  };

  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal tp-modal" onMouseDown={e => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}>{t("toolPkTitle")}</h2>
        <p className="muted" style={{ margin: 0 }}>{t("toolPkHelp")}</p>
        <div className="tp-list">
          <div className="tp-head">{t("toolPkBuiltin")}</div>
          {builtinTools().map(n => <Row key={n.id} entry={{ id: n.id }} icon={<Icon name={n.icon} />} name={t(n.label)} desc={n.desc ? t(n.desc) : ""} />)}
          {ext === null && <small className="muted">{t("toolPkLoading")}</small>}
          {(ext || []).map(g => (
            <React.Fragment key={g.label}>
              <div className="tp-head">{t(g.label)}</div>
              {g.items.map(it => <Row key={it.id} entry={{ id: it.id, name: it.name, icon: it.icon, route: it.route }} icon={it.icon || "🧪"} name={it.name} desc={it.desc} />)}
            </React.Fragment>
          ))}
        </div>
        <div className="modal-foot">
          <small className="muted">{t("toolPkCtxHint")}</small>
          <span className="sp" />
          <button className="primary" onClick={close}>{t("toolPkDone")}</button>
        </div>
      </div>
    </div>
  );
}
