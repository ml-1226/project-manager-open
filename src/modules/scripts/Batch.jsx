// "Run for several cases": box on the script page + dialog. One script, several variants of its inputs → one table of results.
// Logic in batch.js (tested), the runs in batchrun.js.
import { errText } from "../../core/errors.js";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "./batch.css";
import { t, getLang } from "../../core/i18n.js";
import { usePref } from "../../core/ui.jsx";
import Menu from "../../core/Menu.jsx";
import { ask } from "../../core/dialog.jsx";
import { whenText } from "./Runs.jsx";
import { limitsOf } from "./history.js";
import { condOk } from "./spec.js";
import { newCase, planCases, rangeValues, parsePaste, buildTable, toTsv, toCsv, MAX_CASES } from "./batch.js";
import { runBatch, readBatch, writeBatch } from "./batchrun.js";
import { preparePfBatch, readPfResults } from "./batchpfrun.js";
import { rowsFromPfResult } from "./batchpf.js";
import { engineShim } from "./defs.js";

const textOf = x => (Array.isArray(x) ? x.join(", ") : typeof x === "boolean" ? (x ? "1" : "0") : x == null ? "" : String(x));
const EMPTY = { cols: [], cases: [], sub: true, stopErr: false };

/** the inputs that may differ between the cases (not the output folder: the runner sets it) */
const variable = (params, outKey, base) => params.filter(p => p.key !== outKey && condOk(p.when, base));

function Cell({ p, value, onChange, disabled }) {
  if (p.type === "bool") return <input type="checkbox" checked={/^(1|true|yes|áno|ano|x|✓|y)$/i.test(String(value))} disabled={disabled} onChange={e => onChange(e.target.checked ? "1" : "0")} />;
  if (p.type === "choice" && (p.options || []).length) {
    const known = p.options.some(o => o.v === value);
    return <select value={value} disabled={disabled} onChange={e => onChange(e.target.value)}>{!known && <option value={value}>{value || "—"}</option>}{p.options.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}</select>;
  }
  return <input value={value} disabled={disabled} inputMode={p.type === "float" || p.type === "int" ? "decimal" : undefined} onChange={e => onChange(e.target.value)} />;
}

export function BatchDialog({ s, code, parsed, v, env, py, busy, outKey, todo, runtime, actions, onClose, onSaved }) {
  const { params } = parsed;
  const [st, setSt] = usePref("script-batch-" + s.id, EMPTY);
  const cols = (st.cols || []).filter(k => params.some(p => p.key === k));
  const cases = st.cases || [];
  const set = patch => setSt({ ...EMPTY, ...st, ...patch });
  const by = useMemo(() => new Map(params.map(p => [p.key, p])), [params]);
  const [res, setRes] = useState(null);             // stored batch { at, cols, dir, rows, total }
  const [prog, setProg] = useState(null);           // { i, n, name } while running
  const [msg, setMsg] = useState("");
  const [rg, setRg] = useState({ key: "", from: "", to: "", step: "" });
  const [paste, setPaste] = useState("");
  const [shown, setShown] = useState(null);         // failed row whose output is open
  const ctl = useRef({ stop: false, runId: null });
  const resRef = useRef(null), tailRef = useRef(null);
  const isPf = runtime === "pf";
  const [wait, setWait] = useState(null);           // PowerFactory: { token, resultPath, dir, dirs, cases, cols, total, done, mode: "gui" | "engine", code, runId } while the results are awaited
  const waitRef = useRef(null);
  waitRef.current = wait;
  const running = !!prog || !!wait;
  const engineOk = !!(env?.pfPath && env?.project);
  useEffect(() => { readBatch(s.id).then(setRes).catch(() => {}); }, [s.id]);

  const dec = getLang() === "sk" ? "," : ".";
  const plan = useMemo(() => planCases({ params, base: v, cols, cases }), [params, v, cols, cases]);
  const problems = plan.flatMap((p, i) => p.problems.map(x => t("btProblem", { case: cases[i].name || t("btCaseName", { n: i + 1 }), input: by.get(x.key)?.label || x.key, p: t("btP_" + x.problem) })));
  const fill = todo.filter(p => !cols.includes(p.key));
  const blocker = running ? "" : !cases.length ? t("btNeedCase") : !isPf && busy ? t("btBusy") : !isPf && (!py || py.error) ? t("btNoPy") : outKey && !String(v[outKey] || "").trim() ? t("btNeedDir") : fill.length ? t("btNeedFill", { x: fill.map(p => p.label).join(", ") }) : problems[0] || "";

  const fresh = () => Object.fromEntries(cols.map(k => [k, textOf(v[k])]));
  const addCase = (vals = {}, name) => set({ cases: [...cases, newCase(name || t("btCaseName", { n: cases.length + 1 }), { ...fresh(), ...vals })].slice(0, MAX_CASES) });
  const setCell = (id, k, val) => set({ cases: cases.map(c => (c.id === id ? { ...c, vals: { ...c.vals, [k]: val } } : c)) });
  const rename = (id, name) => set({ cases: cases.map(c => (c.id === id ? { ...c, name } : c)) });
  const addCol = k => set({ cols: [...cols, k], cases: cases.map(c => ({ ...c, vals: { ...c.vals, [k]: c.vals?.[k] ?? textOf(v[k]) } })) });
  const delCol = k => set({ cols: cols.filter(x => x !== k) });
  const dup = c => set({ cases: cases.flatMap(x => (x.id === c.id ? [x, newCase(c.name + " 2", x.vals)] : [x])) });

  const makeRange = () => {
    const p = by.get(rg.key);
    if (!p || !["float", "int"].includes(p.type)) return setMsg(t("btRangeNum"));
    const vals = rangeValues(rg.from, rg.to, rg.step);
    if (!vals.length) return setMsg(t("btRangeBad"));
    const base = cols.includes(p.key) ? cols : [...cols, p.key];
    const add = vals.map(x => newCase(`${p.label} ${x}`, { ...Object.fromEntries(base.map(k => [k, textOf(v[k])])), [p.key]: x }));
    set({ cols: base, cases: [...cases.map(c => ({ ...c, vals: { ...c.vals, [p.key]: c.vals?.[p.key] ?? textOf(v[p.key]) } })), ...add].slice(0, MAX_CASES) });
    setMsg("");
  };
  const usePaste = () => {
    const r = parsePaste(paste, params.filter(p => p.key !== outKey));
    if (!r.cols.length || !r.rows.length) return setMsg(t("btPasteNone"));
    const all = [...cols, ...r.cols.filter(k => !cols.includes(k))];
    const add = r.rows.map((x, i) => newCase(x.name || t("btCaseName", { n: cases.length + i + 1 }), { ...Object.fromEntries(all.map(k => [k, textOf(v[k])])), ...x.vals }));
    set({ cols: all, cases: [...cases.map(c => ({ ...c, vals: { ...Object.fromEntries(all.map(k => [k, textOf(v[k])])), ...c.vals } })), ...add].slice(0, MAX_CASES) });
    setMsg(r.unknown.length ? t("btPasteUnknown", { x: r.unknown.join(", ") }) : "");
    setPaste("");
  };

  const start = async () => {
    if (blocker) return;
    ctl.current = { stop: false, runId: null };
    const total = cases.length, sid = s.id, runCols = [...cols];
    setMsg(""); setShown(null);
    setRes({ at: Date.now(), cols: runCols, dir: "", rows: [], total });
    setProg({ i: 1, n: total, name: cases[0]?.name });
    setTimeout(() => resRef.current?.scrollIntoView?.({ block: "start", behavior: "smooth" }), 60);   // the table is the point of the run
    let out = null;
    try {
      out = await runBatch({
        script: { content: code, file: s.file }, base: v, cols: runCols, cases, sub: st.sub !== false, stopOnError: !!st.stopErr, python: env.python, ctl: ctl.current, limitsText: limitsOf(s.id),
        onStart: (i, n, c) => setProg({ i: i + 1, n, name: c.name }),
        onRow: (row, rows) => { const b = { at: Date.now(), cols: runCols, dir: "", rows: [...rows], total }; setRes(r => ({ ...b, dir: r?.dir || "" })); writeBatch(sid, b).catch(() => {}); },
      });
    } catch (e) { setMsg("⚠ " + errText(e)); }
    if (out) {
      const b = { at: Date.now(), cols: runCols, dir: out.dir, rows: out.rows, total };
      setRes(b);
      await writeBatch(sid, b).catch(() => {});
      setMsg(out.stopped || out.rows.length < total ? t("btStopped", { i: out.rows.length, n: total }) : t("btDone", { n: total }));
    }
    setProg(null);
    onSaved?.();
  };
  // ---- PowerFactory: ONE script that runs all cases inside PF (or in the engine mode); the table fills from its results file ----
  const applyPf = async (w, result) => {
    const rows = rowsFromPfResult(result, w.cases, w.cols, w.dirs);
    const b = { at: Date.now(), cols: w.cols, dir: w.dir, rows, total: w.total };
    setRes(b);
    await writeBatch(s.id, b).catch(() => {});
    return rows;
  };
  const startPf = async mode => {
    if (blocker) return;
    setMsg(""); setShown(null);
    let w = null;
    try {
      const runCols = [...cols];
      const pre = await preparePfBatch({ script: { content: code, file: s.file }, base: v, cols: runCols, cases, sub: st.sub !== false, stopOnError: !!st.stopErr });
      w = { ...pre, cases: cases.map(c => ({ ...c, vals: { ...c.vals } })), cols: runCols, done: 0, mode, runId: null, lines: [] };
      setRes({ at: Date.now(), cols: runCols, dir: pre.dir, rows: [], total: pre.total });
      if (mode === "engine") {
        w.runId = await window.pm.call("script_run", { python: env.pfPython || env.python, code: engineShim(env.pfPath, env.project) + pre.code, name: s.file.replace(/\.py$/i, ""), args: [], cwd: pre.dir || null });
      } else await window.pm.call("script_runner_file", { content: pre.code });
    } catch (e) { setMsg("⚠ " + String(e?.message || e)); return; }
    setWait(w);
    setTimeout(() => resRef.current?.scrollIntoView?.({ block: "start", behavior: "smooth" }), 60);
  };
  // while the results are awaited: read the results file every 2 s (it is rewritten after every case); the engine run also reports its end
  useEffect(() => {
    if (!wait) return undefined;
    let off = false, busyRead = false;
    const finish = async (result, note) => {
      const w = waitRef.current;
      if (off || !w) return;
      off = true;
      setWait(null);
      const rows = result ? await applyPf(w, result) : [];
      setMsg(note || (result && result.cases.length < w.total ? t("btStopped", { i: rows.length, n: w.total }) : t("btDone", { n: w.total })));
      onSaved?.();
    };
    const read = async () => {
      if (busyRead || off) return;
      busyRead = true;
      const w = waitRef.current, result = w ? await readPfResults(w.resultPath, w.token) : null;
      busyRead = false;
      if (off || !w || !result) return;
      if (result.finished) return finish(result);
      if (result.done !== w.done) { w.done = result.done; setWait({ ...w }); await applyPf(w, result); }
    };
    const tm = setInterval(read, 2000);
    const un = wait.mode === "engine" ? window.pm.on("script-event", ev => {
      if (ev.run !== waitRef.current?.runId) return;
      if (ev.t !== "exit") { const w = waitRef.current; w.lines = [...w.lines.slice(-12), String(ev.line ?? "")]; return; }
      (async () => {
        const w = waitRef.current, result = w ? await readPfResults(w.resultPath, w.token) : null;
        if (result) finish(result, ev.code === 0 ? null : t("btPfEngineEnded", { c: ev.code }));
        else finish(null, t("btPfEngineFail") + " " + (w?.lines || []).filter(Boolean).slice(-3).join(" | "));
      })();
    }) : null;
    read();
    return () => { off = true; clearInterval(tm); un?.(); };
  }, [!!wait, wait?.token]); // eslint-disable-line
  const stopPf = async () => {
    const w = waitRef.current;
    if (!w) return;
    if (w.mode === "engine" && w.runId) window.pm.call("script_cancel", { id: w.runId }).catch(() => {});
    const result = await readPfResults(w.resultPath, w.token);
    setWait(null);
    if (result) await applyPf(w, result);
    setMsg(t("btPfStopped", { i: result?.cases?.length || 0, n: w.total }));
    onSaved?.();
  };
  const pfCopy = () => { navigator.clipboard?.writeText(wait.code); setMsg("✓ " + t("scCopied")); };
  const pfSave = async () => { const p = await window.pm.call("save_text", { name: String(s.file || "script").replace(/\.py$/i, "") + "_cases", ext: "py", content: wait.code }); if (p) setMsg("✓ " + p); };
  const stop = () => { ctl.current.stop = true; if (ctl.current.runId) window.pm.call("script_cancel", { id: ctl.current.runId }).catch(() => {}); };
  const close = () => { if (!running) onClose(); };

  const limits = limitsOf(s.id);
  const tb = useMemo(() => (res?.rows?.length ? buildTable({ params, cols: (res.cols || []).filter(k => by.has(k)), rows: res.rows, limitsText: limits, dec, labels: t("btCase"), status: t("btStatus"), okText: t("btOk"), failText: t("btFail") }) : null), [res, params, by, limits, dec]);
  const copy = async () => { try { await navigator.clipboard.writeText(toTsv(tb)); setMsg("✓ " + t("btCopied")); } catch (e) { setMsg("⚠ " + errText(e)); } };
  const saveCsv = async () => { try { await window.pm.call("save_text", { name: (s.parsed.meta.name || "batch").replace(/[^\w.-]+/g, "_") + "_cases", ext: "csv", content: "\ufeff" + toCsv(tb, dec === "," ? ";" : ",") }); setMsg("✓ " + t("btSaved")); } catch (e) { setMsg("⚠ " + errText(e)); } };
  const hasValues = tb && tb.labels.length > 0;
  const nFail = res?.rows?.filter(r => !r.ok).length || 0;

  return createPortal(
    <div className="overlay" onMouseDown={close}>
      <div className="modal bt" onMouseDown={e => e.stopPropagation()} role="dialog" aria-label={t("btTitle")}>
        <div className="bt-head">
          <h2>🗂 {t("btTitle")}</h2>
          <span className="bt-script muted">{parsed.meta.icon} {parsed.meta.name}</span>
          <span className="sp" />
          <button className="ghost" onClick={close} disabled={running} title={running ? t("btCloseBusy") : t("btClose")}>✕</button>
        </div>
        <div className="bt-body">
          <section className="bt-sec">
            <p className="muted bt-note">{t("btWhat")}</p>
            <div className="bt-tools">
              <Menu className="primary sm" label={t("btAddCol")} title={t("btAddColHint")} items={() => {
                const opts = variable(params, outKey, v).filter(p => !cols.includes(p.key));
                return opts.length ? opts.map(p => ({ label: p.label || p.key, hint: p.opts?.unit || null, onClick: () => addCol(p.key) })) : [{ label: t("btNoCols"), disabled: true }];
              }} />
              <button className="ghost sm" disabled={running || !cols.length || cases.length >= MAX_CASES} onClick={() => addCase()}>{t("btAddCase")}</button>
              {cases.length > 0 && <button className="ghost sm" disabled={running} onClick={async () => { if (await ask(t("btClearQ"))) set({ cases: [] }); }}>{t("btClear")}</button>}
            </div>
            {!cols.length && <p className="warn-note bt-note">{t("btNoColsYet")}</p>}
            {cols.length > 0 && (
              <div className="bt-scroll">
                <table className="bt-tab bt-edit">
                  <thead>
                    <tr>
                      <th>{t("btCase")}</th>
                      {cols.map(k => { const p = by.get(k); return <th key={k}><span className="bt-th"><span title={p.label}>{p.label}</span>{p.opts?.unit && <small className="muted"> {p.opts.unit}</small>}<button className="ghost sm bt-x" disabled={running} title={t("btRemoveCol")} onClick={() => delCol(k)}>✕</button></span></th>; })}
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {cases.map((c, i) => (
                      <tr key={c.id} className={plan[i]?.problems.length ? "bad" : ""}>
                        <td><input className="bt-name" value={c.name} disabled={running} placeholder={t("btCaseName", { n: i + 1 })} onChange={e => rename(c.id, e.target.value)} /></td>
                        {cols.map(k => <td key={k} className={plan[i]?.problems.some(x => x.key === k) ? "bad" : ""}><Cell p={by.get(k)} value={c.vals?.[k] ?? ""} disabled={running} onChange={x => setCell(c.id, k, x)} /></td>)}
                        <td className="bt-act">
                          <button className="ghost sm" disabled={running} title={t("btDup")} onClick={() => dup(c)}>⧉</button>
                          <button className="ghost sm" disabled={running} title={t("btDel")} onClick={() => set({ cases: cases.filter(x => x.id !== c.id) })}>✕</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <details className="bt-more">
              <summary>🔢 {t("btRange")} <small className="muted">{t("btRangeHint")}</small></summary>
              <div className="bt-range">
                <label>{t("btRangeOf")}
                  <select value={rg.key} onChange={e => setRg({ ...rg, key: e.target.value })}>
                    <option value="">—</option>
                    {variable(params, outKey, v).filter(p => ["float", "int"].includes(p.type)).map(p => <option key={p.key} value={p.key}>{p.label || p.key}</option>)}
                  </select>
                </label>
                <label>{t("btFrom")}<input value={rg.from} onChange={e => setRg({ ...rg, from: e.target.value })} inputMode="decimal" /></label>
                <label>{t("btTo")}<input value={rg.to} onChange={e => setRg({ ...rg, to: e.target.value })} inputMode="decimal" /></label>
                <label>{t("btStep")}<input value={rg.step} onChange={e => setRg({ ...rg, step: e.target.value })} inputMode="decimal" /></label>
                <button className="ghost sm" disabled={running || !rg.key} onClick={makeRange}>{t("btMake")}</button>
              </div>
            </details>
            <details className="bt-more">
              <summary>📋 {t("btPaste")} <small className="muted">{t("btPasteHint")}</small></summary>
              <div className="bt-paste">
                <textarea rows={4} value={paste} placeholder={t("btPastePh")} onChange={e => setPaste(e.target.value)} spellCheck={false} />
                <button className="ghost sm" disabled={running || !paste.trim()} onClick={usePaste}>{t("btUse")}</button>
              </div>
            </details>
          </section>

          <section className="bt-sec bt-go">
            <div className="bt-opts">
              <label className="check" title={t("btSubHint")}><input type="checkbox" checked={st.sub !== false} disabled={running || !outKey} onChange={e => set({ sub: e.target.checked })} /> {t("btSub")}</label>
              <label className="check"><input type="checkbox" checked={!!st.stopErr} disabled={running} onChange={e => set({ stopErr: e.target.checked })} /> {t("btStopErr")}</label>
            </div>
            <div className="bt-runbar">
              {running
                ? <button className="danger" onClick={wait ? stopPf : stop}>{wait && wait.mode === "gui" ? t("btPfStopWait") : t("btStop")}</button>
                : isPf
                  ? <>
                    <button className="primary sc-go" disabled={!!blocker} onClick={() => startPf("gui")} title={t("btPfGuiHint")}>{t("btPfGui")}</button>
                    {engineOk && <button className="ghost" disabled={!!blocker} onClick={() => startPf("engine")} title={t("btPfEngineHint")}>{t("btPfEngine")}</button>}
                  </>
                  : <button className="primary sc-go" disabled={!!blocker} onClick={start}>{cases.length === 1 ? t("btRunOne") : t("btRun", { n: cases.length })}</button>}
              {prog && <span className="bt-prog"><progress value={prog.i - 1} max={prog.n} /> <span>{t("btRunning", prog)}</span></span>}
              {wait && <span className="bt-prog"><progress value={wait.done} max={wait.total} /> <span>{t(wait.mode === "engine" ? "btPfRunningEngine" : "btPfWaiting", { i: wait.done, n: wait.total })}</span></span>}
              {!running && blocker && <span className="warn-note bt-blocker">{blocker}</span>}
              {!running && !blocker && msg && <span className="muted">{msg}</span>}
            </div>
            {isPf && !running && !blocker && !msg && <p className="muted bt-note">{t("btPfHow")}</p>}
            {wait && wait.mode === "gui" && (
              <div className="bt-pfsteps">
                <ol>
                  <li>{t("btPfStep1", { n: wait.total })}</li>
                  <li>{t("btPfStep2")}{!env?.setupDone && <> <span className="warn-note">{t("btPfNoSetup")}</span></>}</li>
                  <li>{t("btPfStep3")}</li>
                </ol>
                <div className="inline">
                  <button className="ghost sm" onClick={pfCopy}>⧉ {t("scGenCopy")}</button>
                  <button className="ghost sm" onClick={pfSave}>💾 {t("scGenSave")}</button>
                  {wait.dir && <button className="ghost sm" onClick={() => window.pm.openPath(wait.dir)}>📂 {t("btOpenDir")}</button>}
                </div>
              </div>
            )}
            {!running && blocker && problems.length > 1 && <ul className="bt-probs">{problems.slice(0, 6).map((x, i) => <li key={i}>{x}</li>)}</ul>}
          </section>

          {tb && (
            <section className="bt-sec bt-res" ref={resRef}>
              <div className="bt-reshead">
                <h3>📊 {t("btResults")}{running ? " ⏳" : ""}</h3>
                <span className="muted">{whenText(res.at)}{nFail ? " · " + t("btLastBad", { n: nFail }) : ""}</span>
                <span className="sp" />
                <button className="ghost sm" onClick={copy} title={t("btCopyHint")}>⧉ {t("btCopy")}</button>
                <button className="ghost sm" onClick={saveCsv}>💾 {t("btCsv")}</button>
                {res.dir && <button className="ghost sm" onClick={() => window.pm.openPath(res.dir)}>📂 {t("btOpenDir")}</button>}
              </div>
              <div className="bt-scroll">
                <table className="bt-tab bt-out">
                  <thead><tr>{tb.head.map((h, i) => <th key={i} className={i > (res.cols || []).length && i < tb.head.length - 1 ? "num" : ""}>{h}</th>)}</tr></thead>
                  <tbody>
                    {tb.body.map((r, i) => (
                      <tr key={i} className={res.rows[i].ok ? "" : "fail"}>
                        {r.map((c, j) => (
                          <td key={j} className={(tb.bad[i][j] ? "bad " : "") + (j > (res.cols || []).length && j < r.length - 1 ? "num" : "")}>
                            {j === r.length - 1 && (!res.rows[i].ok || res.rows[i].fileBadList) ? <button className="link" onClick={() => { setShown(shown === i ? null : i); setTimeout(() => tailRef.current?.scrollIntoView?.({ block: "nearest" }), 30); }} title={res.rows[i].ok ? t("btFileBadShow") : t("btFailShow")}>{c}</button> : c}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {shown !== null && res.rows[shown] && <pre className="bt-tail" ref={tailRef}><b>{res.rows[shown].name}</b>{"\n"}{(res.rows[shown].ok ? res.rows[shown].fileBadList || [] : res.rows[shown].tail || []).join("\n")}</pre>}
              {!running && !hasValues && <p className="warn-note bt-note">{t("btNoValues")}</p>}
              {limits.trim() && hasValues && <p className="muted bt-note">{t("btLimits")}</p>}
            </section>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** the box of the script page: short intro, the button and the last batch */
export default function BatchBox({ s, code, parsed, v, env, py, busy, actions, runtime, outKey, todo }) {
  const [open, setOpen] = useState(false);
  const [last, setLast] = useState(null);
  const load = () => readBatch(s.id).then(setLast).catch(() => {});
  useEffect(() => { load(); }, [s.id]); // eslint-disable-line
  const bad = last?.rows?.filter(r => !r.ok).length || 0;
  return (
    <div className="bt-box">
      <p className="muted bt-note">{t(runtime === "pf" ? "btIntroPf" : "btIntro")}</p>
      <div className="inline">
        <button className="primary" onClick={() => setOpen(true)}>🗂 {t("btOpen")}</button>
        {last?.rows?.length > 0 && <button className="ghost" onClick={() => setOpen(true)}>📊 {t("btShow")}</button>}
      </div>
      {last?.rows?.length > 0 && <small className="muted">{t("btLast", { n: last.rows.length, when: whenText(last.at) })}{bad ? " · " + t("btLastBad", { n: bad }) : ""}</small>}
      {open && <BatchDialog {...{ s, code, parsed, v, env, py, busy, outKey, todo, runtime, actions }} onClose={() => { setOpen(false); load(); }} onSaved={load} />}
    </div>
  );
}
