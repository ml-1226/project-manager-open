// Comparison of two script runs side by side: inputs, tables (csv / xlsx / json), plots, output. Logic in compare.js (tested).
import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { t, loc } from "../../core/i18n.js";
import { pairFiles, parseDelimited, flattenJson, diffTables, diffVals, diffLines, fmtDelta, runLabel } from "./compare.js";
import { readXlsx } from "./xlsxread.js";
import { durText, whenText } from "./Runs.jsx";

const MAX_TEXT = 8 * 1024 * 1024;
const b64bytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));

// ---------- loading of the files of the two runs ----------
async function loadFile(f) {
  if (!f) return null;
  try {
    if (f.kind === "image") return { url: await window.pm.call("image_data_url", { path: f.path }) };
    if (f.ext === "xlsx") return { sheets: (await readXlsx(b64bytes((await window.pm.call("fs_read_b64", { path: f.path })).b64))).map(s => ({ name: s.name, table: { cols: s.cols, rows: s.rows } })) };
    const text = (await window.pm.call("fs_read_text", { path: f.path, max: MAX_TEXT })).text;
    if (f.ext === "csv" || f.ext === "tsv") return { sheets: [{ name: "", table: parseDelimited(text) }] };
    if (f.ext === "json") { const j = flattenJson(text); if (j) return { sheets: [{ name: "", table: j }] }; }
    return { lines: text.split(/\r?\n/) };
  } catch (e) { return { error: String(e?.message || e) }; }
}

async function loadAll(A, B) {
  const pairs = pairFiles(A?.snap?.files || [], B?.snap?.files || []).map(p => ({ ...p, a: p.a && { ...p.a, kind: p.kind }, b: p.b && { ...p.b, kind: p.kind } }));
  const out = new Array(pairs.length);
  let next = 0;
  const worker = async () => { while (next < pairs.length) { const i = next++; const [da, db] = await Promise.all([loadFile(pairs[i].a), loadFile(pairs[i].b)]); out[i] = { ...pairs[i], da, db }; } };
  await Promise.all(Array.from({ length: Math.min(6, pairs.length) }, worker));
  return out;
}

const fmtVal = v => (Array.isArray(v) ? v.join(", ") : typeof v === "boolean" ? (v ? t("bkYes") : t("bkNo")) : v == null || v === "" ? "—" : String(v));

// collapses long runs of equal lines
function collapse(d, ctx = 2) {
  const keep = d.map((l, i) => l.t !== " " || d.slice(Math.max(0, i - ctx), i + ctx + 1).some(x => x.t !== " "));
  const out = [];
  let skipped = 0;
  d.forEach((l, i) => { if (keep[i]) { if (skipped) out.push({ t: "…", n: skipped }); skipped = 0; out.push(l); } else skipped++; });
  if (skipped) out.push({ t: "…", n: skipped });
  return out;
}

export default function Compare({ script, params, runs, init, close }) {
  const [ia, setIa] = useState(init.a), [ib, setIb] = useState(init.b);
  const A = runs.find(r => r.id === ia), B = runs.find(r => r.id === ib);
  const [files, setFiles] = useState(null);
  const [tab, setTab] = useState(null);
  const [tol, setTol] = useState(0), [key, setKey] = useState("auto"), [onlyCh, setOnlyCh] = useState(true), [pick, setPick] = useState(null);
  const [mode, setMode] = useState("side");
  useEffect(() => { const k = e => e.key === "Escape" && close(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [close]);
  useEffect(() => { let off = false; setFiles(null); setPick(null); if (A && B) loadAll(A, B).then(r => !off && setFiles(r)); return () => { off = true; }; }, [ia, ib]); // eslint-disable-line

  // ---- derived: items per tab
  const vals = useMemo(() => (A && B ? diffVals(params, A.vals, B.vals) : []), [A, B, params]);
  const items = useMemo(() => {
    const tables = [], plots = [], texts = [];
    for (const p of files || []) {
      if (p.kind === "image") { plots.push({ ...p, changed: p.status !== "both" || p.da?.url !== p.db?.url }); continue; }
      if (p.kind === "text" || (p.kind === "json" && !(p.da?.sheets || p.db?.sheets))) {
        const d = p.status === "both" && p.da?.lines && p.db?.lines ? diffLines(p.da.lines, p.db.lines) : null;
        texts.push({ ...p, d, changed: p.status !== "both" || !!d?.some(l => l.t !== " ") });
        continue;
      }
      const sa = p.da?.sheets || [], sb = p.db?.sheets || [];
      const names = [...new Set([...sa.map(s => s.name), ...sb.map(s => s.name)])];
      for (const n of names) {
        const x = sa.find(s => s.name === n), y = sb.find(s => s.name === n);
        const id = p.rel + (n ? " · " + n : "");
        if (x && y) { const d = diffTables(x.table, y.table, { key, rel: tol }); tables.push({ id, rel: p.rel, sheet: n, status: "both", d, x, y, changed: !d.same, cols: x.table.cols.filter(c => y.table.cols.includes(c)) }); }
        else tables.push({ id, rel: p.rel, sheet: n, status: x ? "removed" : "added", d: null, x, y, changed: true, cols: (x || y).table.cols });
      }
      if (p.da?.error || p.db?.error) tables.push({ id: p.rel, rel: p.rel, sheet: "", status: "error", error: p.da?.error || p.db?.error, changed: true, cols: [] });
    }
    return { tables, plots, texts };
  }, [files, key, tol]);
  const logD = useMemo(() => (A && B ? diffLines((A.log || []).map(l => l.line), (B.log || []).map(l => l.line)) : []), [A, B]);
  const counts = {
    tables: items.tables.filter(x => x.changed).length, plots: items.plots.filter(x => x.changed).length, vals: vals.filter(x => x.changed).length,
    log: logD.filter(l => l.t !== " ").length + items.texts.filter(x => x.changed).length,
  };
  const tabs = [["tables", "📊", t("cmpTables"), items.tables.length], ["plots", "🖼", t("cmpPlots"), items.plots.length], ["vals", "🎛", t("cmpInputs"), vals.length], ["log", "🖥", t("cmpOutput"), 1]];
  const cur = tab || (files ? (["tables", "plots", "vals", "log"].find(k => counts[k]) || "vals") : "vals");

  const sel = (val, set, other) => (
    <select value={val} onChange={e => set(e.target.value)} aria-label="run">
      {runs.map(r => <option key={r.id} value={r.id} disabled={r.id === other}>{(r.ok ? "✓ " : "✗ ") + runLabel(r, loc())}</option>)}
    </select>
  );
  const meta = (r, who) => r && <span className="cmp-meta"><b>{who}</b> {whenText(r.at)} · {durText(r.ms || 0)} · {r.ok ? t("scDone") : `${t("scExit")} ${r.code}`}</span>;

  return createPortal(
    <div className="overlay" onMouseDown={close}>
      <div className="modal cmp" onMouseDown={e => e.stopPropagation()} role="dialog" aria-label={t("cmpRunsTitle")}>
        <div className="cmp-head">
          <h2>⇄ {t("cmpRunsTitle")}</h2>
          <span className="sp" />
          <button className="ghost" onClick={close} title={t("close")}>✕</button>
        </div>
        <div className="cmp-pick">
          <label><span className="cmp-ab a">A</span>{sel(ia, setIa, ib)}</label>
          <button className="ghost" title={t("cmpSwap")} onClick={() => { setIa(ib); setIb(ia); }}>⇄</button>
          <label><span className="cmp-ab b">B</span>{sel(ib, setIb, ia)}</label>
          <span className="cmp-script muted">{script.parsed.meta.icon} {script.parsed.meta.name}</span>
        </div>
        <div className="cmp-metas">{meta(A, "A")}{meta(B, "B")}</div>
        <div className="bk-tabbar cmp-tabs">
          {tabs.map(([k, ic, label, n]) => (
            <button key={k} className={"bk-tab" + (cur === k ? " on" : "")} onClick={() => setTab(k)}>
              {ic} {label}{counts[k] ? <span className="cmp-n" title={t("cmpChanges")}>{counts[k]}</span> : n ? <span className="cmp-n same" title={t("cmpNoChange")}>✓</span> : null}
            </button>
          ))}
        </div>
        <div className="cmp-body">
          {(cur === "tables" || cur === "plots") && files === null && <p className="muted cmp-load">{t("cmpLoading")}</p>}
          {cur === "tables" && files && <TablesTab items={items.tables} {...{ tol, setTol, keyCol: key, setKey, onlyCh, setOnlyCh, pick, setPick }} noFiles={!(A?.snap?.files?.length || B?.snap?.files?.length)} />}
          {cur === "plots" && files && <PlotsTab items={items.plots} mode={mode} setMode={setMode} noFiles={!(A?.snap?.files?.length || B?.snap?.files?.length)} />}
          {cur === "vals" && <ValsTab rows={vals} />}
          {cur === "log" && <LogTab d={logD} texts={items.texts} loading={files === null} />}
        </div>
      </div>
    </div>,
    document.body
  );
}

// ---------- inputs ----------
function ValsTab({ rows }) {
  const [all, setAll] = useState(false);
  const shown = rows.filter(r => all || r.changed);
  return (
    <div className="cmp-sec">
      <div className="cmp-bar">
        <span className="muted">{rows.some(r => r.changed) ? t("cmpInputsN", { n: rows.filter(r => r.changed).length }) : t("cmpInputsSame")}</span>
        <span className="sp" />
        <label className="check"><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} /> {t("cmpShowSame")}</label>
      </div>
      {shown.length > 0 && (
        <div className="cmp-scroll"><table className="cmp-t cmp-vals">
          <thead><tr><th>{t("cmpInput")}</th><th><span className="cmp-ab a">A</span></th><th><span className="cmp-ab b">B</span></th></tr></thead>
          <tbody>{shown.map(r => (
            <tr key={r.key} className={r.changed ? "ch" : ""}>
              <th scope="row"><span title={r.key}>{r.label}</span>{r.group && <small className="muted">{r.group}</small>}</th>
              <td title={fmtVal(r.a)}>{fmtVal(r.a)}</td><td title={fmtVal(r.b)}>{fmtVal(r.b)}</td>
            </tr>))}</tbody>
        </table></div>
      )}
    </div>
  );
}

// ---------- tables ----------
const TOLS = [[0, "cmpTol0"], [0.0001, "0.01 %"], [0.001, "0.1 %"], [0.01, "1 %"], [0.05, "5 %"]];
function TablesTab({ items, tol, setTol, keyCol, setKey, onlyCh, setOnlyCh, pick, setPick, noFiles }) {
  const [limit, setLimit] = useState(200);
  useEffect(() => setLimit(200), [pick, onlyCh, tol, keyCol]);
  if (!items.length) return <p className="muted cmp-load">{noFiles ? t("cmpNoSnap") : t("cmpNoTables")}</p>;
  const it = items.find(x => x.id === pick) || items.find(x => x.changed) || items[0];
  const d = it.d;
  const rows = d ? d.rows.filter(r => !onlyCh || r.status !== "same") : [];
  const cols = d ? d.cols : [];
  return (
    <div className="cmp-sec">
      <div className="cmp-files">
        {items.map(x => (
          <button key={x.id} className={"cmp-file" + (x.id === it.id ? " on" : "")} onClick={() => setPick(x.id)} title={x.id}>
            <i className={"cmp-st " + (x.status === "both" ? (x.changed ? "ch" : "same") : x.status === "added" ? "add" : "rem")} />{x.id}
          </button>
        ))}
      </div>
      {it.status === "error" && <p className="warn-note">⚠ {it.error}</p>}
      {(it.status === "added" || it.status === "removed") && <p className="muted cmp-load">{t(it.status === "added" ? "cmpOnlyB" : "cmpOnlyA")} · {t("cmpRowsN", { n: (it.x || it.y).table.rows.length })}</p>}
      {d && (
        <>
          <div className="cmp-bar">
            <span className="cmp-sum">
              {d.same ? <b className="ok">✓ {t("cmpTableSame")}</b> : <>
                {d.counts.changed > 0 && <span className="chip ch">{t("cmpRowsChanged", { n: d.counts.changed })} · {t("cmpCellsN", { n: d.counts.cells })}</span>}
                {d.counts.added > 0 && <span className="chip add">＋ {t("cmpRowsAdded", { n: d.counts.added })}</span>}
                {d.counts.removed > 0 && <span className="chip rem">− {t("cmpRowsRemoved", { n: d.counts.removed })}</span>}
                {d.added.length > 0 && <span className="chip add" title={d.added.join(", ")}>＋ {t("cmpColsAdded", { n: d.added.length })}</span>}
                {d.removed.length > 0 && <span className="chip rem" title={d.removed.join(", ")}>− {t("cmpColsRemoved", { n: d.removed.length })}</span>}
              </>}
            </span>
            <span className="sp" />
            <label className="inl">{t("cmpMatch")}
              <select value={keyCol} onChange={e => setKey(e.target.value)}>
                <option value="auto">{t("cmpAuto")}{keyCol === "auto" && d.key ? ` (${d.key})` : ""}</option>
                <option value="">{t("cmpByPos")}</option>
                {it.cols.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="inl">{t("cmpTol")}
              <select value={tol} onChange={e => setTol(Number(e.target.value))}>{TOLS.map(([v, l]) => <option key={v} value={v}>{l.startsWith("cmp") ? t(l) : l}</option>)}</select>
            </label>
            <label className="check"><input type="checkbox" checked={onlyCh} onChange={e => setOnlyCh(e.target.checked)} /> {t("cmpOnlyChanges")}</label>
          </div>
          {rows.length === 0 ? <p className="muted cmp-load">{d.same ? "" : t("cmpOnlyColsHint")}</p> : (
            <div className="cmp-scroll">
              <table className="cmp-t cmp-data">
                <thead><tr><th>{d.key || "#"}</th>{cols.map(c => <th key={c} title={c}>{c}</th>)}</tr></thead>
                <tbody>
                  {rows.slice(0, limit).map((r, i) => (
                    <tr key={r.k + ":" + i} className={"row-" + r.status}>
                      <th scope="row" title={r.k}>{r.status === "added" ? "＋ " : r.status === "removed" ? "− " : ""}{r.k}</th>
                      {r.cells.map((c, j) => <Cell key={j} c={c} status={r.status} />)}
                    </tr>
                  ))}
                </tbody>
              </table>
              {rows.length > limit && <button className="ghost sm cmp-more" onClick={() => setLimit(limit + 300)}>{t("cmpMoreRows", { n: rows.length - limit })}</button>}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Cell({ c, status }) {
  if (status === "added") return <td className="add">{c.b}</td>;
  if (status === "removed") return <td className="rem">{c.a}</td>;
  if (!c.changed) return <td className="same">{c.b}</td>;
  const dir = c.delta > 0 ? "up" : c.delta < 0 ? "dn" : "";
  return (
    <td className={"ch " + dir} title={`A: ${c.a}\nB: ${c.b}${c.delta != null ? "\nΔ " + fmtDelta(c) : ""}`}>
      <b>{c.b === "" ? "—" : c.b}</b>
      <small>{c.delta != null ? <>{dir === "up" ? "▲" : dir === "dn" ? "▼" : ""} {fmtDelta(c)}</> : <>{t("cmpWas")} {c.a === "" ? "—" : c.a}</>}</small>
    </td>
  );
}

// ---------- plots ----------
function PlotsTab({ items, mode, setMode, noFiles }) {
  const [onlyCh, setOnlyCh] = useState(false);
  if (!items.length) return <p className="muted cmp-load">{noFiles ? t("cmpNoSnap") : t("cmpNoPlots")}</p>;
  const shown = items.filter(x => !onlyCh || x.changed);
  return (
    <div className="cmp-sec">
      <div className="cmp-bar">
        <div className="seg" role="tablist">{[["side", t("cmpSide")], ["slide", t("cmpSlider")], ["diff", t("cmpDiff")]].map(([k, l]) => <button key={k} className={mode === k ? "on" : ""} onClick={() => setMode(k)}>{l}</button>)}</div>
        <span className="sp" />
        <label className="check"><input type="checkbox" checked={onlyCh} onChange={e => setOnlyCh(e.target.checked)} /> {t("cmpOnlyChanges")}</label>
      </div>
      {shown.length === 0 && <p className="muted cmp-load">✓ {t("cmpPlotsSame")}</p>}
      <div className="cmp-plots">{shown.map(p => <PlotPair key={p.rel} p={p} mode={mode} />)}</div>
    </div>
  );
}

function PlotPair({ p, mode }) {
  const [pos, setPos] = useState(50);
  const a = p.da?.url, b = p.db?.url;
  const tag = p.status === "added" ? <span className="chip add">{t("cmpOnlyB")}</span> : p.status === "removed" ? <span className="chip rem">{t("cmpOnlyA")}</span> : p.changed ? <span className="chip ch">{t("cmpChanged")}</span> : <span className="chip same">✓ {t("cmpNoChange")}</span>;
  const img = (u, cls) => (u ? <img src={u} alt="" className={cls} draggable={false} /> : <div className="cmp-missing muted">{t("cmpMissing")}</div>);
  return (
    <section className="cmp-plot">
      <h3><span title={p.rel}>{p.rel}</span>{tag}</h3>
      {p.da?.error || p.db?.error ? <p className="warn-note">⚠ {p.da?.error || p.db?.error}</p>
        : mode === "side" || !(a && b) ? (
          <div className="cmp-pair">
            <figure><figcaption><span className="cmp-ab a">A</span></figcaption>{img(a)}</figure>
            <figure><figcaption><span className="cmp-ab b">B</span></figcaption>{img(b)}</figure>
          </div>
        ) : mode === "slide" ? (
          <div className="cmp-slide">
            <div className="cmp-stack">
              {img(b, "under")}
              <div className="over" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>{img(a)}</div>
              <span className="cmp-bar-v" style={{ left: pos + "%" }} />
            </div>
            <div className="cmp-range"><span className="cmp-ab a">A</span><input type="range" min="0" max="100" value={pos} onChange={e => setPos(Number(e.target.value))} aria-label={t("cmpSlider")} /><span className="cmp-ab b">B</span></div>
          </div>
        ) : (
          <div className="cmp-diffimg" title={t("cmpDiffHint")}>
            <div className="cmp-stack inv">{img(a, "under")}<div className="over blend">{img(b)}</div></div>
            <small className="muted">{t("cmpDiffHint")}</small>
          </div>
        )}
    </section>
  );
}

// ---------- output ----------
function LogTab({ d, texts, loading }) {
  const [full, setFull] = useState(false);
  const list = full ? d : collapse(d);
  const nCh = d.filter(l => l.t !== " ").length;
  return (
    <div className="cmp-sec">
      <div className="cmp-bar">
        <span className="muted">{d.length ? (nCh ? t("cmpLinesChanged", { n: nCh }) : t("cmpLogSame")) : t("cmpLogEmpty")}</span>
        <span className="sp" />
        <label className="check"><input type="checkbox" checked={full} onChange={e => setFull(e.target.checked)} /> {t("cmpWholeOutput")}</label>
      </div>
      {d.length > 0 && <Lines list={list} />}
      {loading && <p className="muted cmp-load">{t("cmpLoading")}</p>}
      {texts.map(x => (
        <div key={x.rel} className="cmp-txt">
          <h3><span>{x.rel}</span>{x.status === "added" ? <span className="chip add">{t("cmpOnlyB")}</span> : x.status === "removed" ? <span className="chip rem">{t("cmpOnlyA")}</span> : x.changed ? <span className="chip ch">{t("cmpChanged")}</span> : <span className="chip same">✓ {t("cmpNoChange")}</span>}</h3>
          {x.d && x.changed && <Lines list={full ? x.d : collapse(x.d)} />}
        </div>
      ))}
    </div>
  );
}
function Lines({ list }) {
  return <pre className="cmp-lines">{list.map((l, i) => l.t === "…" ? <div key={i} className="l-skip">⋯ {t("cmpSameLines", { n: l.n })}</div> : <div key={i} className={"l-" + (l.t === "+" ? "add" : l.t === "-" ? "rem" : "same")}><i>{l.t === " " ? "" : l.t}</i>{l.line}</div>)}</pre>;
}
