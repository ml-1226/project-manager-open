// "Copy results as a Word table": pick a result table of a run, tidy units / rounding / headers, preview, copy.
// The copy goes to the clipboard as HTML (Word pastes a real table) + plain text. Logic in wordtable.js (tested).
import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { t, getLang } from "../../core/i18n.js";
import { usePref } from "../../core/ui.jsx";
import { parseDelimited, flattenJson, TABLE_EXT } from "./compare.js";
import { readXlsx } from "./xlsxread.js";
import { buildTable, planColumns, toHtml, toText, tableSheet } from "./wordtable.js";
import { exportSheets } from "../../core/exporter.jsx";
import "./wordtable.css";

const MAX_TEXT = 8 * 1024 * 1024;
const PREVIEW_ROWS = 40;
const PRINT_ROWS = 3000; // a printed table of 100 000 rows would be a book
const b64bytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));

async function loadTables(files) {
  const out = [];
  for (const f of files.filter(x => [...TABLE_EXT, "json"].includes(x.ext))) {
    try {
      if (f.ext === "xlsx") {
        const sheets = await readXlsx(b64bytes((await window.pm.call("fs_read_b64", { path: f.path })).b64));
        sheets.forEach(s => out.push({ id: `${f.rel}#${s.name}`, label: sheets.length > 1 ? `${f.rel} · ${s.name}` : f.rel, table: { cols: s.cols, rows: s.rows } }));
      } else {
        const text = (await window.pm.call("fs_read_text", { path: f.path, max: MAX_TEXT })).text;
        const table = f.ext === "json" ? flattenJson(text) : parseDelimited(text);
        if (table) out.push({ id: f.rel, label: f.rel, table });
      }
    } catch (e) { out.push({ id: f.rel, label: f.rel, error: String(e?.message || e) }); }
  }
  return out;
}

/** HTML + text to the clipboard; Word takes the HTML as a table. Fallback (no ClipboardItem): selection of a hidden element. */
export async function copyRich(html, text) {
  try {
    if (navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
      await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([text], { type: "text/plain" }) })]);
      return true;
    }
  } catch { /* fall through */ }
  const el = document.createElement("div");
  el.contentEditable = "true";
  el.style.cssText = "position:fixed;left:-9999px;top:0;white-space:pre";
  el.innerHTML = html;
  document.body.appendChild(el);
  const sel = getSelection(), range = document.createRange();
  range.selectNodeContents(el);
  sel.removeAllRanges(); sel.addRange(range);
  let ok = false;
  try { ok = document.execCommand("copy"); } catch { /* ignore */ }
  sel.removeAllRanges(); el.remove();
  return ok;
}

export default function WordTable({ script, run, actions, close }) {
  const [items, setItems] = useState(null);
  const [sel, setSel] = useState(0);
  const [cfgAll, setCfgAll] = usePref("wt-cfg", {});
  const [opts, setOpts] = usePref("wt-opts", { comma: getLang() !== "en", group: false, unitRow: false, align: "right", lines: "grid" });
  const [caption, setCaption] = useState("");
  useEffect(() => { const k = e => e.key === "Escape" && close(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [close]);
  useEffect(() => { let off = false; loadTables(run.snap?.files || []).then(r => !off && setItems(r)); return () => { off = true; }; }, [run]);

  const it = items?.[sel];
  const key = `${script.id}|${it?.id}`;
  const cfg = cfgAll[key] || {};
  const setCol = (col, patch) => setCfgAll({ ...cfgAll, [key]: { ...cfg, [col]: { ...(cfg[col] || {}), ...patch } } });
  const setOpt = patch => setOpts({ ...opts, ...patch });
  const plan = useMemo(() => (it?.table ? planColumns(it.table) : []), [it]);
  const o = { comma: !!opts.comma, group: !!opts.group, unitRow: !!opts.unitRow, align: opts.align || "right" };
  const view = useMemo(() => (it?.table ? buildTable(it.table, cfg, { ...o, maxRows: PREVIEW_ROWS }) : null), [it, cfgAll, opts]); // eslint-disable-line
  const html = useMemo(() => (view ? toHtml(view, { caption, lines: opts.lines }) : ""), [view, caption, opts.lines]);
  const nRows = it?.table?.rows.length || 0;

  const copy = async (asText = false) => {
    const full = buildTable(it.table, cfg, o);
    const ok = asText
      ? await navigator.clipboard?.writeText(toText(full, { caption })).then(() => true, () => false)
      : await copyRich(toHtml(full, { caption, lines: opts.lines }), toText(full, { caption }));
    actions?.toast?.(ok ? "✓ " + t(asText ? "wtCopiedText" : "wtCopied", { n: full.rows.length }) : "⚠ " + t("wtCopyFail"));
  };

  // the same table (units, rounding, titles) as a tidy A4 sheet: export window with PDF preview, 🖨 Print, save as PDF / Excel
  const printTable = async () => {
    const full = buildTable(it.table, cfg, { ...o, maxRows: PRINT_ROWS });
    const title = caption.trim() || script.name || script.title || "";
    const sheet = tableSheet(full, { title, caption: it.label, name: it.label.split("/").pop(), cutNote: t("wtCut", { n: full.cut }) });
    close();
    try { await exportSheets(`${script.name || "script"}_${it.label.split(/[\\/]/).pop().replace(/\.[^.]+$/, "")}`.replace(/[\\/:*?"<>|]/g, "_"), { sheets: [sheet] }, { format: "pdf", title: [title, it.label].filter(Boolean).join(" · ") }); }
    catch (e) { actions?.toast?.("⚠ " + e); }
  };

  return createPortal(
    <div className="overlay" onMouseDown={close}>
      <div className="modal wt" onMouseDown={e => e.stopPropagation()} role="dialog" aria-label={t("wtTitle")}>
        <div className="cmp-head">
          <h2>📋 {t("wtTitle")}</h2>
          <span className="sp" />
          <button className="ghost" onClick={close} title={t("close")}>✕</button>
        </div>
        {items === null && <p className="muted">{t("cmpLoading")}</p>}
        {items && !items.length && <p className="muted">{t("wtNone")}</p>}
        {it && (
          <div className="wt-body">
            <div className="wt-bar">
              {items.length > 1 && <label className="inl">{t("wtTable")}
                <select value={sel} onChange={e => setSel(+e.target.value)}>{items.map((x, i) => <option key={x.id} value={i}>{x.label}</option>)}</select>
              </label>}
              <label className="inl wt-cap">{t("wtCaption")}<input value={caption} placeholder={t("wtCaptionPh")} onChange={e => setCaption(e.target.value)} /></label>
            </div>
            {it.error && <p className="warn-note">⚠ {it.error}</p>}
            {it.table && (
              <>
                <div className="wt-opts">
                  <label className="check"><input type="checkbox" checked={!!opts.comma} onChange={e => setOpt({ comma: e.target.checked })} /> {t("wtComma")}</label>
                  <label className="check"><input type="checkbox" checked={!!opts.unitRow} onChange={e => setOpt({ unitRow: e.target.checked })} /> {t("wtUnitRow")}</label>
                  <label className="check"><input type="checkbox" checked={!!opts.group} onChange={e => setOpt({ group: e.target.checked })} /> {t("wtGroup")}</label>
                  <label className="inl">{t("wtAlign")}
                    <select value={o.align} onChange={e => setOpt({ align: e.target.value })}>
                      {["right", "center", "left"].map(a => <option key={a} value={a}>{t("wtAl_" + a)}</option>)}
                    </select>
                  </label>
                  <label className="inl">{t("wtLines")}
                    <select value={opts.lines} onChange={e => setOpt({ lines: e.target.value })}>
                      {["grid", "horizontal"].map(a => <option key={a} value={a}>{t("wtLn_" + a)}</option>)}
                    </select>
                  </label>
                </div>
                <div className="wt-cols">
                  <table>
                    <thead><tr><th>{t("wtColUse")}</th><th>{t("wtColFrom")}</th><th>{t("wtColTitle")}</th><th>{t("wtColUnit")}</th><th>{t("wtColDec")}</th></tr></thead>
                    <tbody>
                      {plan.map((p, i) => {
                        const c = cfg[p.col] || {};
                        const off = c.on === false;
                        return (
                          <tr key={p.col + i} className={off ? "off" : ""}>
                            <td><input type="checkbox" checked={!off} onChange={e => setCol(p.col, { on: e.target.checked })} aria-label={p.col} /></td>
                            <td className="muted" title={p.col}>{p.col}</td>
                            <td><input value={c.title ?? ""} placeholder={p.name} disabled={off} onChange={e => setCol(p.col, { title: e.target.value })} /></td>
                            <td><input className="wt-unit" value={c.unit ?? ""} placeholder={p.unit || "—"} disabled={off || !p.numeric} onChange={e => setCol(p.col, { unit: e.target.value })} /></td>
                            <td>
                              {p.numeric
                                ? <select value={c.dec ?? "auto"} disabled={off} onChange={e => setCol(p.col, { dec: e.target.value === "auto" ? "auto" : +e.target.value })}>
                                  <option value="auto">{t("wtAuto")}{view?.cols.find(x => x.col === p.col) ? ` (${view.cols.find(x => x.col === p.col).dec})` : ""}</option>
                                  {[0, 1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n}</option>)}
                                </select>
                                : <span className="muted">{t("wtText")}</span>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="wt-prev">
                  <h3>{t("wtPreview")}{nRows > PREVIEW_ROWS ? <small className="muted"> · {t("wtFirstN", { n: PREVIEW_ROWS, all: nRows })}</small> : null}</h3>
                  {view.head.length ? <div className="wt-paper" dangerouslySetInnerHTML={{ __html: html }} /> : <p className="muted">{t("wtNoCols")}</p>}
                </div>
              </>
            )}
          </div>
        )}
        <div className="wt-foot">
          <small className="muted">{t("wtHint")}</small>
          <span className="sp" />
          <button className="ghost" disabled={!it?.table || !view?.head.length} onClick={printTable} title={t("wtPrintHint")}>🖨 {t("wtPrint")}</button>
          <button className="ghost" disabled={!it?.table || !view?.head.length} onClick={() => copy(true)}>⧉ {t("wtCopyText")}</button>
          <button className="primary" disabled={!it?.table || !view?.head.length} onClick={() => copy(false)}>📋 {t("wtCopy")}</button>
        </div>
      </div>
    </div>,
    document.body
  );
}
