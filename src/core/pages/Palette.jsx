import React, { useEffect, useState } from "react";
import { t } from "../i18n.js";
import { registry } from "../registry.js";
import { Icon } from "../ui.jsx";
import { allCommands, matchCommands } from "../commands.js";

// Ctrl+K – search across all modules (module.search / module.searchAsync) + commands.
// Filters: "p:name" = only that project, "t:" tasks, "n:" notes, "s:" standards, "k:" knowledge, "c:" contacts and
// questions, "h:" hours, "m:" comments, "i:" inputs, "d:" documents – e.g. "p:hill t: FRT".
const FILTERS = { t: ["tasks"], n: ["notes"], s: ["library"], k: ["kb"], c: ["client"], h: ["time"], m: ["comments"], i: ["inputs"], d: ["doccontrol"] };
function parseQuery(q, projects) {
  let proj = null, mods = null;
  const rest = q.replace(/(^|s)([a-z]):(S*)/gi, (all, sp, k, v) => {
    k = k.toLowerCase();
    if (k === "p" && v) { proj = projects.find(p => p.name.toLowerCase().includes(v.toLowerCase())) || { id: "__none" }; return " "; }
    if (FILTERS[k]) { mods = FILTERS[k]; return " " + v; }
    return all;
  }).trim();
  return { rest, proj, mods };
}
export default function Palette({ data, go, close, pages = [], actions }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState([]);
  const [sel, setSel] = useState(0);
  useEffect(() => {
    let live = true;
    const { rest: qq, proj, mods } = parseQuery(q.trim(), data.projects);
    const keep = r => (!proj || r.projectId === proj.id) && (!mods || mods.includes(r.mod));
    if (!qq && (proj || mods)) {
      // only a filter: e.g. "p:hill" → that project's open items
      registry.search(data, "", keep).then(r => live && setRes(r));
      return () => (live = false);
    }
    if (!qq) {
      setRes(data.projects.filter(p => p.status !== "done").map(p => ({ key: "p" + p.id, icon: "📁", title: p.name, route: { view: "project", projectId: p.id } })));
      return;
    }
    // commands first ("new task", "company colours" …), then pages (also tools not in the menu), then module results
    const low = qq.toLowerCase();
    const cmds = actions ? matchCommands(allCommands(actions, { newProject: () => actions.newProject(), shortcuts: actions.shortcuts, tour: actions.tour }), qq)
      .slice(0, 6).map(c => ({ key: "cmd-" + c.id, icon: c.icon, title: c.label, snippet: "⚡ " + t("cmdRun"), run: c.run })) : [];
    const hits = pages.filter(n => t(n.label).toLowerCase().includes(low) || (n.desc && t(n.desc).toLowerCase().includes(low)))
      .map(n => ({ key: "nav-" + n.id, icon: <Icon name={n.icon} size={16} />, title: t(n.label), snippet: n.desc ? t(n.desc) : "", route: { view: n.id } }));
    setRes([...cmds, ...hits]);
    setSel(0);
    const tm = setTimeout(() => registry.search(data, qq, proj || mods ? keep : null).then(r => live && (setRes(proj || mods ? r : [...cmds, ...hits, ...r]), setSel(0))), 120);
    return () => {
      live = false;
      clearTimeout(tm);
    };
  }, [q, data]);
  const open = r => {
    close();
    if (r?.run) r.run();
    else if (r?.route) go(r.route);
  };
  const pname = id => data.projects.find(p => p.id === id)?.name || "";
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="palette" onMouseDown={e => e.stopPropagation()}>
        <div className="palette-in">
          <Icon name="search" />
          <input autoFocus value={q} placeholder={t("searchCmd")} onChange={e => setQ(e.target.value)}
            onKeyDown={e => {
              if (e.key === "Escape") close();
              if (e.key === "ArrowDown") (e.preventDefault(), setSel(s => Math.min(res.length - 1, s + 1)));
              if (e.key === "ArrowUp") (e.preventDefault(), setSel(s => Math.max(0, s - 1)));
              if (e.key === "Enter") open(res[sel]);
            }} />
          <kbd>Esc</kbd>
        </div>
        <div className="palette-list">
          {res.map((r, i) => (
            <div key={r.key} className={"palette-row" + (i === sel ? " sel" : "")} onMouseEnter={() => setSel(i)} onClick={() => open(r)}>
              <span>{r.icon}</span>
              <div><b>{r.title || t("untitled")}</b>{r.snippet && <small>{r.snippet}</small>}</div>
              <em>{r.projectId ? pname(r.projectId) : ""}</em>
            </div>
          ))}
          {!res.length && <div className="empty">{t("search_none")}</div>}
        </div>
      </div>
    </div>
  );
}
