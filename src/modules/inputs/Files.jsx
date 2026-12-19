// Dashboard of the files attached to the inputs of a project: what has arrived, which revision, size, date, missing files.
import React, { useEffect, useMemo, useState } from "react";
import { t, loc, getLang } from "../../core/i18n.js";
import { fmtDate } from "../../core/util.js";
import { api } from "../../core/api.js";
import { inputStats, filesOf, baseName, fileIcon, extOf, fmtSize } from "./stats.js";
import { keyLabel } from "./extract.js";

const IN_ICON = { missing: "○", requested: "✉", partial: "◐", received: "●", na: "–" };

export function InputFiles({ list, onDelete, onExtract }) {
  const lang = getLang() === "en" ? "en" : "sk";
  const [onlyRec, setOnlyRec] = useState(false);
  const [stats, setStats] = useState({});
  const withFiles = list.filter(i => filesOf(i).length && (!onlyRec || i.status === "received" || i.status === "partial"));
  const paths = useMemo(() => [...new Set(list.flatMap(i => filesOf(i).map(f => f.path)))], [list]);
  useEffect(() => {
    if (!paths.length) return;
    api.call("file_stats", { paths }).then(r => setStats(Object.fromEntries(r.map(x => [x.path, x])))).catch(() => {});
  }, [paths.join("|")]); // eslint-disable-line
  const s = inputStats(list);
  const nFiles = paths.length;
  const size = paths.reduce((a, p) => a + (stats[p]?.size || 0), 0);
  const missing = paths.filter(p => stats[p] && !stats[p].exists).length;
  const lastRec = list.filter(i => i.received).sort((a, b) => b.received.localeCompare(a.received))[0];
  const types = {};
  for (const p of paths) types[extOf(p) || "?"] = (types[extOf(p) || "?"] || 0) + 1;
  const groups = [];
  for (const i of withFiles) {
    const c = i.category || t("inOther");
    let g = groups.find(x => x.c === c);
    if (!g) groups.push((g = { c, items: [] }));
    g.items.push(i);
  }
  return (
    <div className="in-dash">
      <div className="dash-tiles">
        <div className="tile"><b>{s.done}<small>/{s.total}</small></b><span>{t("in_received")}</span></div>
        <div className="tile"><b>{s.c.partial}</b><span>{t("in_partial")}</span></div>
        <div className="tile"><b>{s.c.missing + s.c.requested}</b><span>{t("in_missing")} / {t("in_requested").toLowerCase()}</span></div>
        <div className="tile"><b>{nFiles}</b><span>{t("inFiles")}{size ? ` · ${fmtSize(size)}` : ""}</span></div>
        <div className="tile"><b>{lastRec ? fmtDate(lastRec.received) : "—"}</b><span>{t("inLastReceived")}{lastRec ? `: ${lastRec.name}` : ""}</span></div>
        {missing > 0 && <div className="tile warn-tile"><b>⚠ {missing}</b><span>{t("inMissingFiles")}</span></div>}
      </div>
      <div className="inline dash-filter">
        <label className="check"><input type="checkbox" checked={onlyRec} onChange={e => setOnlyRec(e.target.checked)} /> {t("inOnlyReceived")}</label>
        <span className="sp" />
        {Object.entries(types).sort((a, b) => b[1] - a[1]).map(([e, n]) => <span key={e} className="chip">{fileIcon("x." + e)} .{e} {n}</span>)}
      </div>
      {!withFiles.length && <div className="empty big"><img src="./cat.svg" alt="" /><p>{t("inNoFiles")}</p></div>}
      {groups.map(g => (
        <div key={g.c} className="dash-group">
          <h3>{g.c}</h3>
          <div className="dash-cards">
            {g.items.map(i => (
              <div key={i.id} className={"dash-card st-" + i.status}>
                <div className="dash-card-h">
                  <span className={"in-st st-" + i.status}>{IN_ICON[i.status]} {t("in_" + i.status)}</span>
                  {i.revision && <span className="chip">rev {i.revision}</span>}
                  <span className="sp" />
                  <button className="ghost sm danger" title={t("inDel")} onClick={() => onDelete([i.id])}>🗑</button>
                </div>
                <b>{i.name}</b>
                <small className="muted">{[i.provider, i.received && `${t("in_received").toLowerCase()} ${fmtDate(i.received)}`].filter(Boolean).join(" · ")}</small>
                {(i.facts || []).length > 0 && (
                  <div className="dash-facts">
                    {i.facts.slice(0, 6).map((f, k) => <span key={k} className="chip" title={`${keyLabel(f.key, lang)} · ${f.file}${f.page ? " · " + t("exPage", { p: f.page }) : ""}`}>{keyLabel(f.key, lang).replace(/ – .*| \(.*/, "")} {f.value} {f.unit}</span>)}
                  </div>
                )}
                <div className="dash-files">
                  {filesOf(i).map(f => {
                    const st = stats[f.path];
                    return (
                      <div key={f.path} className={"dash-file" + (st && !st.exists ? " gone" : "")} title={f.path}>
                        <span className="fx">{fileIcon(f.path)}</span>
                        <button className="link" onClick={() => api.sys.openPath(f.path)}>{baseName(f.path)}</button>
                        <small>{st ? (st.exists ? `${fmtSize(st.size)} · ${new Date(st.modified).toLocaleDateString(loc())}` : "⚠ " + t("inFileGone")) : ""}</small>
                        {onExtract && /\.pdf$/i.test(f.path) && <button className="ghost sm" title={t("exBtnHint")} onClick={() => onExtract(f.path, i.id)}>🔎</button>}
                        <button className="ghost sm" title={t("inReveal")} onClick={() => api.call("reveal_path", { p: f.path })}>📂</button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
