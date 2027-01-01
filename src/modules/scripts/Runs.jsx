// Box "Runs" on the script page: the last runs of the script (results are kept) + start of the comparison of two runs.
import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import "./compare.css";
import { t, loc } from "../../core/i18n.js";
import Menu from "../../core/Menu.jsx";
import { ask, askText } from "../../core/dialog.jsx";
import { readRuns, patchRun, removeRun, EVT } from "./history.js";
import { diffVals } from "./compare.js";
import { registry } from "../../core/registry.js";
import { chartable } from "../quickchart/lib.js";

const Compare = lazy(() => import("./Compare.jsx"));
const WordTable = lazy(() => import("./WordTable.jsx"));
const TABLE_EXT = ["csv", "tsv", "xlsx", "json"];

/** "today 14:32" / "yesterday 09:10" / "12. 12. 14:32" */
export function whenText(ms, now = new Date()) {
  const d = new Date(ms), hm = d.toLocaleTimeString(loc(), { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 864e5);
  if (diff === 0) return t("cmpToday") + " " + hm;
  if (diff === 1) return t("cmpYesterday") + " " + hm;
  return d.toLocaleDateString(loc(), { day: "numeric", month: "numeric" }) + " " + hm;
}
export const durText = ms => (ms < 1000 ? "<1 s" : ms < 60000 ? Math.round(ms / 1000) + " s" : Math.floor(ms / 60000) + " min " + Math.round((ms % 60000) / 1000) + " s");

export function useRuns(scriptId) {
  const [runs, setRuns] = useState(null);
  const reload = useCallback(() => readRuns(scriptId).then(r => setRuns([...r].sort((a, b) => b.at - a.at))).catch(() => setRuns([])), [scriptId]);
  useEffect(() => {
    reload();
    const h = e => (!e.detail?.scriptId || e.detail.scriptId === scriptId) && reload();
    addEventListener(EVT, h);
    return () => removeEventListener(EVT, h);
  }, [reload, scriptId]);
  return runs;
}

export default function RunsBox({ s, parsed, actions }) {
  const runs = useRuns(s.id);
  const [cmp, setCmp] = useState(null);   // { a, b } run ids
  const [wt, setWt] = useState(null);      // run id – "copy as a Word table"
  const params = parsed?.params || [];
  const changed = useMemo(() => Object.fromEntries((runs || []).map((r, i) => {
    const prev = runs[i + 1];
    return [r.id, prev ? diffVals(params, prev.vals, r.vals).filter(x => x.changed).length : null];
  })), [runs, params]);
  if (runs === null) return <p className="muted">…</p>;
  const srcName = r => t("cmpSrc_" + (r.src || "manual"));
  const rename = async r => {
    const n = await askText(t("cmpNameQ"), r.name || "");
    if (n !== null && n !== undefined) await patchRun(s.id, r.id, { name: n.trim() });
  };
  const remove = async r => { if (await ask(t("cmpDeleteQ"))) await removeRun(s.id, r.id); };
  return (
    <div className="cmp-runs">
      {runs.length === 0 && <p className="muted cmp-empty">{t("cmpEmpty")}</p>}
      {runs.length === 1 && <p className="muted cmp-empty">{t("cmpOne")}</p>}
      {runs.length > 1 && (
        <div className="cmp-top">
          <button className="primary" onClick={() => setCmp({ a: runs[1].id, b: runs[0].id })}>⇄ {t("cmpLastTwo")}</button>
          <small className="muted">{t("cmpKept", { n: runs.length })}</small>
        </div>
      )}
      {runs.length > 0 && (
        <ul className="cmp-list">
          {runs.map((r, i) => (
            <li key={r.id} className={"cmp-run" + (r.ok ? "" : " bad")}>
              <span className={"cmp-dot " + (r.ok ? "ok" : "bad")} title={r.ok ? t("scDone") : `${t("scExit")} ${r.code}`}>{r.ok ? "✓" : "✗"}</span>
              <span className="cmp-run-main">
                <span className="cmp-run-t"><b>{whenText(r.at)}</b>{r.name && <span className="chip">{r.name}</span>}{r.pin && <span className="cmp-pin" title={t("cmpPinned")}>📌</span>}</span>
                <small className="muted">
                  {[srcName(r), durText(r.ms || 0), r.snap?.files?.length ? t("cmpFilesN", { n: r.snap.files.length }) : t("cmpNoFiles"),
                    changed[r.id] ? t("cmpInputsChanged", { n: changed[r.id] }) : null].filter(Boolean).join(" · ")}
                </small>
                {r.sum?.check?.nBad > 0 && <small className="warn-note" title={r.sum.check.bad.map(b => `${b.label} = ${b.value} (${b.limit})`).join("\n")}>⚠ {t("cmpOutside", { n: r.sum.check.nBad })}</small>}
                {r.sum?.text && <small className="cmp-sum" title={r.sum.text}>✨ {r.sum.text}</small>}
                {!r.sum && r.sumBusy > 0 && Date.now() - r.sumBusy < 180000 && <small className="muted">⏳ {t("rsBusy")}</small>}
              </span>
              <Menu className="ghost sm" label="⋯" title={t("scManage")} align="right" items={() => [
                runs[i + 1] && { label: "⇄ " + t("cmpWithPrev"), onClick: () => setCmp({ a: runs[i + 1].id, b: r.id }) },
                i > 0 && { label: "⇄ " + t("cmpWithNewest"), onClick: () => setCmp({ a: r.id, b: runs[0].id }) },
                { sep: true },
                { label: "✎ " + t("cmpRename"), onClick: () => rename(r) },
                { label: "📌 " + (r.pin ? t("cmpUnpin") : t("cmpPin")), hint: r.pin ? null : t("cmpPinHint"), onClick: () => patchRun(s.id, r.id, { pin: !r.pin }) },
                registry.overlays?.quickChart && chartable(r.snap?.files).length > 0 && { label: "📈 " + t("qcChart"), hint: t("qcChartHint"), onClick: () => actions.open("quickChart", { files: chartable(r.snap.files), projectId: s.projectId || "" }) },
                r.snap?.files?.some(f => TABLE_EXT.includes(f.ext)) && { label: "📋 " + t("wtMenu"), hint: t("wtMenuHint"), onClick: () => setWt(r.id) },
                r.snap?.dir && { label: "📂 " + t("cmpReveal"), onClick: () => window.pm.openPath(r.snap.dir) },
                { sep: true },
                { label: "🗑 " + t("delete"), danger: true, onClick: () => remove(r) },
              ]} />
            </li>
          ))}
        </ul>
      )}
      {wt && runs.find(r => r.id === wt) && <Suspense fallback={null}><WordTable script={s} run={runs.find(r => r.id === wt)} actions={actions} close={() => setWt(null)} /></Suspense>}
      {cmp && <Suspense fallback={null}><Compare script={s} params={params} runs={runs} init={cmp} actions={actions} close={() => setCmp(null)} /></Suspense>}
    </div>
  );
}
