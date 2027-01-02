// One-click chart: a CSV / xlsx table (or a result file of a script run) → a chart ready for a report. X and Y are guessed
// (lib.js autoPick), everything can be changed; copy the picture, save PNG / SVG, or keep it as a diagram (Diagrams module).
import { errText } from "../../core/errors.js";
import React, { useEffect, useMemo, useRef, useState } from "react";
import "./quickchart.css";
import { t } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { PALETTE } from "../diagrams/model.js";
import DiagramChart from "../diagrams/Chart.jsx";
import { parseDelimited } from "../scripts/compare.js";
import { readXlsx } from "../scripts/xlsxread.js";
import { autoPick, buildDiagram, baseName, chartable, MAX_POINTS } from "./lib.js";
import { svgToPng, blobB64 } from "./raster.js";

const MAX_TEXT = 8 * 1024 * 1024;
const b64bytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));

/** a file → [{ name, table }] (csv / tsv / txt = one table, xlsx = one per sheet) */
async function loadTables(f) {
  if (f.text != null) return [{ name: "", table: parseDelimited(f.text) }];
  if (String(f.ext).toLowerCase() === "xlsx") {
    const sheets = await readXlsx(b64bytes((await window.pm.call("fs_read_b64", { path: f.path })).b64));
    return sheets.map(s => ({ name: s.name, table: { cols: s.cols, rows: s.rows } }));
  }
  const text = (await window.pm.call("fs_read_text", { path: f.path, max: MAX_TEXT })).text;
  return [{ name: "", table: parseDelimited(text) }];
}

export default function QuickChart({ files, dir, projectId = "", data, actions, close }) {
  const [list, setList] = useState(() => (files || []).map(f => ({ ...f, name: f.name || f.rel || baseName(f.path) })));
  const [fi, setFi] = useState(0);
  const [tabs, setTabs] = useState(null);   // tables of the current file; null = loading
  const [err, setErr] = useState("");
  const [si, setSi] = useState(0);
  const [over, setOver] = useState(null);   // { for: table, x, ys, title } – what the user changed
  const [proj, setProj] = useState(projectId);
  const svg = useRef(null);

  // no file given (Ctrl+K): ask for one straight away
  const choose = async () => {
    const f = await window.pm.call("open_text", { exts: ["csv", "tsv", "txt"] }).catch(() => null);
    if (!f?.text) return list.length ? null : close();
    setList(l => [...l, { name: f.name, path: f.path, ext: "csv", text: f.text }]);
    setFi(list.length);
  };
  const [noFiles, setNoFiles] = useState(false);
  const started = useRef(false);
  useEffect(() => {
    if (started.current || list.length) return;
    started.current = true;
    if (!dir) return void choose();
    // output folder of a script: the tables in it, the newest first
    window.pm.call("fs_list", { path: dir }).then(r => {
      const fs = chartable((r.entries || []).filter(e => !e.dir)).sort((a, b) => (b.modified || 0) - (a.modified || 0));
      if (fs.length) setList(fs.map(f => ({ path: f.path, ext: f.ext, name: f.name })));
      else setNoFiles(true);
    }).catch(() => setNoFiles(true));
  }, []);   // eslint-disable-line
  useEffect(() => {
    const k = e => e.key === "Escape" && close();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [close]);

  const file = list[fi];
  useEffect(() => {
    let dead = false;
    setTabs(null); setErr(""); setSi(0); setOver(null);
    if (!file) return;
    loadTables(file).then(x => !dead && setTabs(x)).catch(e => { if (!dead) { setErr(String(e?.message || e)); setTabs([]); } });
    return () => { dead = true; };
  }, [file]);

  const tbl = tabs?.[si]?.table;
  const pick = useMemo(() => (tbl ? autoPick(tbl) : null), [tbl]);
  const sel = over && over.for === tbl ? over : pick && { x: pick.x, ys: pick.ys, title: null };
  const autoTitle = file ? baseName(file.name || file.path) + (tabs?.[si]?.name && tabs.length > 1 ? " – " + tabs[si].name : "") : "";
  const title = sel?.title ?? autoTitle;
  const d = useMemo(() => (tbl && sel ? buildDiagram(tbl, { x: sel.x, ys: sel.ys, title, name: autoTitle, info: pick.info }) : null), [tbl, sel?.x, sel?.ys, title]);   // eslint-disable-line
  const set = o => setOver({ for: tbl, x: sel.x, ys: sel.ys, title: sel.title, ...o });
  const toggle = i => set({ ys: sel.ys.includes(i) ? sel.ys.filter(y => y !== i) : [...sel.ys, i].sort((a, b) => a - b) });

  const svgText = () => new XMLSerializer().serializeToString(svg.current);
  const W = d ? Number(d.w) : 760, H = d ? Number(d.h) : 480;
  const nm = (d?.name || "chart").replace(/[^\w.-]+/g, "_");
  const run = async f => { try { await f(); } catch (e) { actions.toast("⚠ " + errText(e)); } };
  const copy = () => run(async () => { await navigator.clipboard.write([new ClipboardItem({ "image/png": await svgToPng(svgText(), W, H) })]); actions.toast("✓ " + t("qcCopied")); });
  const toPng = () => run(async () => { const p = await window.pm.call("save_b64", { name: nm, ext: "png", b64: await blobB64(await svgToPng(svgText(), W, H)) }); if (p) actions.toast("✓ " + p); });
  const toSvg = () => run(async () => { const p = await window.pm.call("save_text", { name: nm, ext: "svg", content: svgText() }); if (p) actions.toast("✓ " + p); });
  const keep = () => run(async () => {
    const r = await api.save("diagrams", { ...d, projectId: proj });
    await actions.refresh();
    actions.go({ view: "diagrams", diagramId: r.id });
    close();
  });

  const info = pick?.info || [];
  const numeric = info.filter(c => c.kind === "num" && c.n >= 2);
  const xs = info.filter(c => c.kind === "num" || c.kind === "time" || c.kind === "date");
  const thinned = d?.series.some(s => s.rows.length >= MAX_POINTS) && tbl?.rows.length > MAX_POINTS;
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal qc-modal" onMouseDown={e => e.stopPropagation()}>
        <div className="inline">
          <h2 style={{ margin: 0 }}>📈 {t("qcTitle")}</h2>
          <span className="sp" />
          {list.length > 1 && (
            <select value={fi} onChange={e => setFi(Number(e.target.value))} title={t("qcFile")}>
              {list.map((f, i) => <option key={i} value={i}>{f.name}</option>)}
            </select>
          )}
          {tabs && tabs.length > 1 && (
            <select value={si} onChange={e => { setSi(Number(e.target.value)); setOver(null); }} title={t("qcSheet")}>
              {tabs.map((s, i) => <option key={i} value={i}>{s.name || "#" + (i + 1)}</option>)}
            </select>
          )}
          <button className="ghost sm" onClick={choose}>📂 {t("qcOther")}</button>
        </div>
        {!file && !noFiles && <p className="muted">…</p>}
        {noFiles && <p className="muted">{t("qcNoFiles")}</p>}
        {file && tabs === null && <p className="muted">…</p>}
        {err && <p className="warn-note">⚠ {err}</p>}
        {file && tabs && !err && !numeric.length && <p className="muted">{t("qcNoNumbers")}</p>}
        {d && numeric.length > 0 && (
          <div className="qc-body">
            <div className="qc-chart">
              {sel.ys.length ? <DiagramChart ref={svg} d={d} /> : <p className="muted qc-none">{t("qcPickY")}</p>}
              {thinned && <small className="muted">{t("qcThinned", { n: MAX_POINTS, all: tbl.rows.length })}</small>}
            </div>
            <div className="qc-side">
              <label className="qc-f">{t("qcChartTitle")}<input value={title} onChange={e => set({ title: e.target.value })} /></label>
              <label className="qc-f">{t("qcX")}
                <select value={sel.x} onChange={e => set({ x: Number(e.target.value), ys: sel.ys.filter(y => y !== Number(e.target.value)) })}>
                  <option value={-1}>{t("qcRowNo")}</option>
                  {xs.map(c => <option key={c.i} value={c.i}>{c.name}</option>)}
                </select>
              </label>
              <div className="qc-f">{t("qcY")}
                <div className="qc-ys">
                  {numeric.filter(c => c.i !== sel.x).map(c => {
                    const on = sel.ys.includes(c.i);
                    return (
                      <label key={c.i} className={"qc-y" + (on ? " on" : "")}>
                        <input type="checkbox" checked={on} onChange={() => toggle(c.i)} />
                        <i style={{ background: on ? PALETTE[sel.ys.indexOf(c.i) % PALETTE.length] : "transparent" }} />
                        <span>{c.name}</span>
                      </label>
                    );
                  })}
                </div>
                {pick.off.length > 0 && <small className="muted">{t("qcOffHint")}</small>}
              </div>
            </div>
          </div>
        )}
        {d && <div className="modal-foot qc-foot">
          <select value={proj} onChange={e => setProj(e.target.value)} title={t("qcProject")} >
            <option value="">{t("qcNoProject")}</option>
            {(data?.projects || []).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <button className="ghost" onClick={keep} disabled={!sel.ys.length} title={t("qcKeepHint")}>📈 {t("qcKeep")}</button>
          <span className="sp" />
          <button onClick={toSvg} disabled={!sel.ys.length}>⬇ SVG</button>
          <button onClick={toPng} disabled={!sel.ys.length}>⬇ PNG</button>
          <button className="primary" onClick={copy} disabled={!sel.ys.length}>🖼 {t("qcCopy")}</button>
        </div>}
      </div>
    </div>
  );
}
