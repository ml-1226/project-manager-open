import React, { useEffect, useRef, useState } from "react";
import { t } from "../i18n.js";
import { registry } from "../registry.js";
import { Icon, Empty } from "../ui.jsx";
import { allCommands, matchCommands } from "../commands.js";
import { smartSearch } from "../smartsearch.js";

// Ctrl+K – search across all modules (module.search / module.searchAsync) + commands.
// Filters: "p:name" = only that project, "t:" tasks, "n:" notes, "s:" standards, "k:" knowledge, "c:" contacts and
// questions, "h:" hours, "m:" comments, "i:" inputs, "d:" documents – e.g. "p:hill t: FRT".
const FILTERS = { t: ["tasks"], n: ["notes"], s: ["library"], k: ["kb"], c: ["client"], h: ["time"], m: ["comments"], i: ["inputs"], d: ["doccontrol"] };
function parseQuery(q, projects) {
  let proj = null, mods = null;
  const rest = q.replace(/(^|\s)([a-z]):(\S*)/gi, (all, sp, k, v) => {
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
  // ✨ search by meaning (Tab / button): rules always, the optional local AI when it is ready – see core/smartsearch.js
  const [smart, setSmart] = useState(null); // { busy } | { extra: [keys], usedAi, aiError }
  const smartRes = useRef(null);
  const runSmart = async () => {
    const { rest: qq, proj, mods } = parseQuery(q.trim(), data.projects);
    if (!qq || smart?.busy) return;
    setSmart({ busy: true });
    const keep = r => (!proj || r.projectId === proj.id) && (!mods || mods.includes(r.mod));
    const svc = registry.services;
    const ready = await svc.aiReady?.().catch(() => false);
    const ai = ready && svc.aiSearchTerms ? { terms: svc.aiSearchTerms, rerank: svc.aiSearchRerank } : null;
    const r = await smartSearch({ q: qq, search: term => registry.search(data, term, keep), ai, base: res.filter(x => x.mod) });
    smartRes.current = true; // the plain search that is still running must not overwrite this
    setRes(x => [...x.filter(y => !y.mod), ...r.results]);
    setSel(0);
    setSmart({ extra: r.extra, usedAi: r.usedAi, aiError: r.aiError, n: r.results.length });
  };
  useEffect(() => { setSmart(null); smartRes.current = null; }, [q]);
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
    const tm = setTimeout(() => registry.search(data, qq, proj || mods ? keep : null).then(r => live && !smartRes.current && (setRes(proj || mods ? r : [...cmds, ...hits, ...r]), setSel(0))), 120);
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
              if (e.key === "Tab" && q.trim().length > 1) (e.preventDefault(), runSmart());
              if (e.key === "ArrowDown") (e.preventDefault(), setSel(s => Math.min(res.length - 1, s + 1)));
              if (e.key === "ArrowUp") (e.preventDefault(), setSel(s => Math.max(0, s - 1)));
              if (e.key === "Enter") open(res[sel]);
            }} />
          {q.trim().length > 1 && <button className={"ps-btn" + (smart?.busy ? " busy" : "")} title={t("ssHint")} disabled={!!smart?.busy} onClick={runSmart}>✨ {smart?.busy ? t("ssBusy") : t("ssBtn")}<kbd>Tab</kbd></button>}
          <kbd>Esc</kbd>
        </div>
        {smart && !smart.busy && <div className="ps-note">✨ {smart.usedAi ? t("ssAi") : t("ssRules")}{smart.aiError ? " · ⚠ " + t("aiErr", { msg: smart.aiError }) : ""} · {t("ssFound", { n: smart.extra.length })}</div>}
        <div className="palette-list">
          {res.map((r, i) => (
            <div key={r.key} className={"palette-row" + (i === sel ? " sel" : "")} onMouseEnter={() => setSel(i)} onClick={() => open(r)}>
              <span>{r.icon}</span>
              <div><b>{smart?.extra?.includes(r.key) && <span className="ps-new" title={t("ssNew")}>✨ </span>}{r.title || t("untitled")}</b>{r.snippet && <small>{r.snippet}</small>}</div>
              <em>{r.projectId ? pname(r.projectId) : ""}</em>
            </div>
          ))}
          {!res.length && <Empty title={t("search_none")} hint={t("em_search_h")} />}
        </div>
      </div>
    </div>
  );
}
