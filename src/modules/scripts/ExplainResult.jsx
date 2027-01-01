// "What does this result mean?": click a NUMBER in the output of a run, or the ❔ under a CHART, and get an explanation.
//  - everything factual is computed by the program (explainres.js): what the name / unit probably is, the limits the user wrote, the other values of the
//    same kind in the log, the previous run, the data behind the chart – shown at once, without any AI;
//  - with the optional local AI the same facts are put into words for a beginner (plain text, sentences with numbers that are not in the facts are cut).
import React, { useEffect, useMemo, useRef, useState } from "react";
import "./explainres.css";
import { t, getLang } from "../../core/i18n.js";
import { registry } from "../../core/registry.js";
import { usePref } from "../../core/ui.jsx";
import { useAiReady } from "./AiBits.jsx";
import { useRuns } from "./Runs.jsx";
import { analyseLog, valueFacts, factsText, valuePrompt, checkAnswer, seriesFacts, seriesText, seriesPrompt, tablesFor, fmt } from "./explainres.js";
import { parseDelimited } from "./compare.js";
import { parseLimits, badLines } from "./summary.js";
import { readXlsx } from "./xlsxread.js";

const MAX_CLICKABLE = 800;   // lines of the log that get clickable numbers (the DOM stays small)

/** the model puts the facts into words; runs after a short pause (clicking through several numbers asks only for the last one) */
function useAiWords(ready, facts, promptOf, lang) {
  const [st, setSt] = useState(null);
  useEffect(() => {
    setSt(null);
    if (!ready || !facts) return undefined;
    let off = false;
    const id = setTimeout(async () => {
      setSt({ busy: true });
      try {
        const { system, user } = promptOf();
        const out = String((await registry.services.aiAsk({ system, user, maxTokens: 260 })) ?? "");
        if (off) return;
        const r = checkAnswer(out, facts);
        setSt(r.text ? { text: r.text, cut: r.dropped.length } : { error: t("erNone") });
      } catch (e) { if (!off) setSt({ error: t("aiErr", { msg: String(e?.message || e) }) }); }
    }, 350);
    return () => { off = true; clearTimeout(id); };
  }, [ready, facts, lang]); // eslint-disable-line
  return st;
}

function AiBlock({ st, ready }) {
  if (!ready) return <small className="muted">{t("erNoAi")}</small>;
  return <>
    {st?.busy && <small className="muted">⏳ {t("aiExplaining")}</small>}
    {st?.error && <p className="warn-note">⚠ {st.error}</p>}
    {st?.text && <div className="er-ai">✨ {st.text}<br /><small className="muted">{t("aiExplainNote")}{st.cut ? " " + t("erCut", { n: st.cut }) : ""}</small></div>}
  </>;
}

/** the output of a run; after the run the numbers in it are clickable */
export function ResultLog({ log, run, logRef, keyId, runAt = 0, empty = null }) {
  const an = useMemo(() => (run || !log.length || log.length > MAX_CLICKABLE * 3 ? null : analyseLog(log.slice(0, MAX_CLICKABLE * 3))), [log, run]);
  const [pick, setPick] = useState(null);
  const [limText] = usePref("script-limits-" + keyId, "");   // a value outside the limits of the script: red line (same limits as "What came out")
  const marks = useMemo(() => badLines(log, parseLimits(limText).limits), [log, limText]);
  useEffect(() => { setPick(null); }, [runAt, run]);
  const clickable = !!an && an.lines.some(e => e.nums.length);
  const lineOf = (l, i) => {
    const e = an?.byOi.get(i);
    if (!e || !e.nums.length) return l.line;
    const parts = [];
    let at = 0;
    e.nums.forEach((n, k) => {
      if (n.s < at) return;
      if (n.s > at) parts.push(e.text.slice(at, n.s));
      const on = pick && pick.oi === i && pick.k === k;
      parts.push(<button key={k} type="button" className={"er-num" + (on ? " on" : "")} title={t("erClick")} onClick={() => setPick(on ? null : { oi: i, k })}>{n.text}</button>);
      at = n.e;
    });
    if (at < e.text.length) parts.push(e.text.slice(at));
    return parts;
  };
  return <>
    <pre className="sc-log" ref={logRef}>{log.length ? log.map((l, i) => <div key={i} className={"l-" + l.t + (marks[i] ? " l-bad" : "")} title={marks[i] ? t("rsOutsideLine") : undefined}>{lineOf(l, i)}</div>) : empty}</pre>
    {clickable && !pick && <small className="muted er-tip">💡 {t("erTip")}</small>}
    {pick && an && <ExplainValue an={an} pick={pick} keyId={keyId} runAt={runAt} onClose={() => setPick(null)} />}
  </>;
}

function ExplainValue({ an, pick, keyId, runAt, onClose }) {
  const ready = useAiReady();
  const lang = getLang();
  const [limitsText] = usePref("script-limits-" + keyId, "");
  const runs = useRuns(keyId);
  const prevLines = useMemo(() => {
    const p = runAt ? (runs || []).find(r => r.ok && r.at < runAt && r.log?.length) : null;
    return p ? analyseLog(p.log).lines : null;
  }, [runs, runAt]);
  const f = useMemo(() => valueFacts({ an, at: pick, limitsText, prevLines, lang }), [an, pick, limitsText, prevLines, lang]);
  const facts = useMemo(() => (f ? factsText(f) : ""), [f]);
  const st = useAiWords(ready, facts, () => valuePrompt(f, lang), lang);
  const card = useRef(null);
  useEffect(() => { card.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" }); }, [pick.oi, pick.k]);
  if (!f) return null;
  const g = f.group, q = f.quantity;
  const cls = f.verdict === "outside" ? "bad" : f.verdict;
  return (
    <div className={"er-card " + cls} role="region" aria-label={t("erTitle")} ref={card}>
      <div className="er-head">
        <b>❔ {f.label ? f.label + " = " : ""}{f.shown}</b>
        <span className={"er-verdict " + cls}>{t("erV_" + f.verdict)}</span>
        <span className="sp" />
        <button className="ghost sm" onClick={onClose} title={t("close")}>✕</button>
      </div>
      <ul>
        {(q?.say || q?.unit) && <li>{q.say ? <>{t("erMeans")}: <b>{q.say}</b> <small className="muted">({t("erGuess")})</small>{q.unit ? " · " : ""}</> : null}{q.unit}</li>}
        {f.limits.map((l, i) => <li key={i} className={l.ok ? "" : "er-bad"}>{l.ok ? "✓" : "⚠"} {t("erLimit")} „{l.text}“: {l.ok ? t("erInside") : t("erOutside")}</li>)}
        {!f.limits.length && <li className="muted">{f.hasLimits ? t("erNoLimitFor") : t("erNoLimits")}</li>}
        {g && <li>{t(g.kind === "name" ? "erGroupName" : "erGroupCol", { n: g.n, name: g.name, col: g.columnName || g.column })}: {t("erRange", { min: fmt(g.min), med: fmt(g.median), max: fmt(g.max) })}. {g.outlier ? <b className="er-bad">⚠ {t("erFar")}</b> : g.isMax ? t("erHighest") : g.isMin ? t("erLowest") : t("erRank", { r: g.rank, n: g.n })}</li>}
        {!g && <li className="muted">{t("erAlone")}</li>}
        {f.prev && <li>{t("erPrev", { v: fmt(f.prev.value), d: (f.prev.delta >= 0 ? "+" : "") + fmt(f.prev.delta) + (f.prev.pct != null ? `, ${f.prev.pct >= 0 ? "+" : ""}${f.prev.pct.toFixed(1)} %` : "") })}{f.reasons.some(r => r.code === "changed") ? <b className="er-bad"> ⚠ {t("erChanged")}</b> : null}</li>}
      </ul>
      <AiBlock st={st} ready={ready} />
      <small className="muted">{t("erBasis")}</small>
    </div>
  );
}

// ---------------- charts: the data behind the picture ----------------
const b64bytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
async function loadTable(f) {
  if (/\.xlsx$/i.test(f.path)) {
    const sheets = await readXlsx(b64bytes((await window.pm.call("fs_read_b64", { path: f.path })).b64));
    const s = sheets.find(x => x.rows?.length) || sheets[0];
    return s ? { cols: s.cols, rows: s.rows } : { cols: [], rows: [] };
  }
  return parseDelimited((await window.pm.call("fs_read_text", { path: f.path, max: 8 * 1024 * 1024 })).text);
}

/** ❔ button in the bar of the plot view + its card (below the picture) */
export function ChartExplainButton({ open, setOpen }) {
  return <button className={"ghost sm" + (open ? " on" : "")} title={t("erChartHint")} onClick={() => setOpen(!open)}>❔ {t("erChart")}</button>;
}

export function ChartExplain({ image, dir, keyId, onClose }) {
  const ready = useAiReady();
  const lang = getLang();
  const [limitsText] = usePref("script-limits-" + (keyId || "builder"), "");
  const [files, setFiles] = useState(null);
  const [cur, setCur] = useState("");
  const [table, setTable] = useState(null);
  const tok = useRef(0);
  useEffect(() => {
    let off = false;
    setFiles(null); setTable(null);
    window.pm.call("scan_folder", { path: dir, exts: ["csv", "tsv", "xlsx"] })
      .then(r => {
        if (off) return;
        const list = tablesFor(image, (r?.files || []).filter(x => x?.path && !/[\\/](python|site-packages|Lib)[\\/]/i.test(x.path)));
        setFiles(list); setCur(list[0]?.path || "");
      }).catch(() => !off && setFiles([]));
    return () => { off = true; };
  }, [dir, image]);
  useEffect(() => {
    if (!cur) { setTable(null); return undefined; }
    const my = ++tok.current;
    setTable({ busy: true });
    loadTable(files.find(x => x.path === cur) || { path: cur })
      .then(tb => my === tok.current && setTable({ tb }))
      .catch(e => my === tok.current && setTable({ error: String(e?.message || e) }));
    return undefined;
  }, [cur]); // eslint-disable-line
  const sf = useMemo(() => (table?.tb ? seriesFacts(table.tb, { limitsText }) : null), [table, limitsText]);
  const name = (image || "").replace(/^.*[\\/]/, "");
  const facts = useMemo(() => (sf?.ycols.length ? seriesText(sf, name) : ""), [sf, name]);
  const st = useAiWords(ready, facts, () => seriesPrompt(sf, name, lang), lang);
  return (
    <div className="er-card" role="region" aria-label={t("erChart")}>
      <div className="er-head"><b>❔ {t("erChartTitle")}</b><span className="sp" /><button className="ghost sm" onClick={onClose} title={t("close")}>✕</button></div>
      <small className="muted">{t("erChartNote")}</small>
      {files && !files.length && <p className="muted">{t("erNoTable")}</p>}
      {files?.length > 0 && <div className="er-pick"><small className="muted">{t("erTable")}:</small>
        <select value={cur} onChange={e => setCur(e.target.value)}>{files.map(x => <option key={x.path} value={x.path}>{x.rel || x.name}</option>)}</select></div>}
      {table?.busy && <small className="muted">⏳ …</small>}
      {table?.error && <p className="warn-note">⚠ {table.error}</p>}
      {sf && !sf.ycols.length && <p className="muted">{t("erNoNumeric")}</p>}
      {sf?.ycols.length > 0 && (
        <table className="er-cols">
          <thead><tr><th>{t("erCol")}</th><th>min</th><th>max</th><th>{t("erTrend")}</th><th>{t("erNotes")}</th></tr></thead>
          <tbody>{sf.ycols.map(c => (
            <tr key={c.name}>
              <td><b>{c.name}</b></td>
              <td>{fmt(c.min)} <small className="muted">@ {c.minAt}</small></td>
              <td>{fmt(c.max)} <small className="muted">@ {c.maxAt}</small></td>
              <td>{t("erTr_" + c.trend)}</td>
              <td>
                {c.limits.map((l, i) => <div key={i} className={l.bad ? "bad" : ""}>{l.bad ? "⚠" : "✓"} „{l.text}“{l.bad ? `: ${t("erBadN", { n: l.bad, w: fmt(l.worst) })}` : ""}</div>)}
                {c.jump && <div>{t("erJump", { at: c.jump.at, a: fmt(c.jump.from), b: fmt(c.jump.to) })}</div>}
                {c.outliers > 0 && <div className="bad">⚠ {t("erFarN", { n: c.outliers })}</div>}
              </td>
            </tr>))}
          </tbody>
        </table>
      )}
      {sf?.ycols.length > 0 && <AiBlock st={st} ready={ready} />}
    </div>
  );
}
