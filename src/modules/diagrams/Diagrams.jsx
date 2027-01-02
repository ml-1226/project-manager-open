// Diagrams: any XY diagram defined by data – parameters, series with input / formula columns, reference
// lines, chart settings. Start from a template (built-in or your own), change anything, save it as a template.
import { errText } from "../../core/errors.js";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { t } from "../../core/i18n.js";
import { coll } from "../../core/util.js";
import { api } from "../../core/api.js";
import { usePref } from "../../core/ui.jsx";
import { useRecord } from "../../core/useRecord.js";
import ColorField from "../../core/ColorField.jsx";
import Boxes, { BoxesBar } from "../../core/Boxes.jsx";
import Menu from "../../core/Menu.jsx";
import { registry } from "../../core/registry.js";
import DiagramChart, { showPt } from "./Chart.jsx";
import { sheetSpec, bookSpec } from "./excel.js";
import { Cog } from "../../core/ui.jsx";
import { ask, askText } from "../../core/dialog.jsx";
import { exportSheets } from "../../core/exporter.jsx";
import {
  BUILTIN, KEY_RE, PALETTE, newCol, newSeries, uid, calcRows, compile, unknownNames, applyVariant, currentVariant,
  toTemplate, fromTemplate, fromPqCase, renameCol, renameParam,
} from "./model.js";

const f4 = v => (v == null || Number.isNaN(v) ? "" : Math.abs(v) >= 1000 ? v.toFixed(1) : Math.abs(v) >= 100 ? v.toFixed(2) : String(+v.toFixed(5)));
const dec = v => String(v).trim().replace(/\s/g, "").replace(",", ".");
const BASE = { sensitivity: "base" };
const byName = (a, b) => coll(BASE).compare(String(a.name), String(b.name));

/** every template: built-in + own (collection diagram-templates) */
function useTemplates(data) {
  return useMemo(() => [
    ...BUILTIN.map(b => ({ id: b.id, builtin: true, name: b.name, desc: b.desc, get: b.t })),
    ...(data["diagram-templates"] || []).slice().sort(byName).map(x => ({ id: x.id, name: x.name, desc: x.desc, rec: x, get: () => x.data })),
  ], [data["diagram-templates"]]);
}

export default function Diagrams({ data, actions }) {
  const [pf, setPf] = usePref("pq-project", "");
  const [sel, setSel] = usePref("dg-sel", "");
  const [mgr, setMgr] = useState(false);
  const templates = useTemplates(data);
  const list = useMemo(() => (data.diagrams || []).filter(c => !pf || c.projectId === pf).sort((a, b) => (a.created || 0) - (b.created || 0)), [data.diagrams, pf]);
  const cur = list.find(c => c.id === sel) || list[0];
  // opened with a diagram (route.diagramId: link, chart from a table): select it once, even if the project filter hides it
  const rid = actions.route?.()?.diagramId, seenRid = useRef("");
  useEffect(() => {
    const d = rid && rid !== seenRid.current && (data.diagrams || []).find(x => x.id === rid);
    if (!d) return;
    seenRid.current = rid;
    setSel(rid);
    if (pf && d.projectId !== pf) setPf("");
  }, [rid, data.diagrams]); // eslint-disable-line

  // one-time move of the old PQ cases into diagrams
  const migrating = useRef(false);
  useEffect(() => {
    const old = (data.pqcases || []).filter(c => !(data.diagrams || []).some(d => d.migratedFrom === c.id));
    if (!old.length || migrating.current) return;
    migrating.current = true;
    (async () => {
      for (const c of old) await api.save("diagrams", { ...fromPqCase(c), created: c.created });
      await actions.refresh();
      migrating.current = false;
    })();
  }, [data.pqcases, data.diagrams]); // eslint-disable-line

  const create = async tp => {
    const d = await api.save("diagrams", fromTemplate(tp.get(), { projectId: pf || "", template: tp.name }));
    await actions.refresh();
    setSel(d.id);
  };
  const dup = async () => {
    const d = await api.save("diagrams", fromTemplate(toTemplate(cur), { name: cur.name + " (2)", projectId: cur.projectId || "" }));
    await actions.refresh();
    setSel(d.id);
  };
  const exportAll = async () => {
    const p = await exportSheets("Diagramy", bookSpec(list));
    if (p) actions.toast("✓ " + p, { label: t("open"), fn: () => window.pm.openPath(p) });
  };
  const newItems = () => [
    { head: t("dgBuiltin") }, ...templates.filter(x => x.builtin).map(x => ({ label: x.name, hint: x.desc, onClick: () => create(x) })),
    { head: t("dgMine") }, ...(templates.some(x => !x.builtin) ? templates.filter(x => !x.builtin).map(x => ({ label: x.name, hint: x.desc, onClick: () => create(x) })) : [{ label: t("dgNoMine"), disabled: true }]),
    { sep: true }, { label: "📚 " + t("dgManage"), onClick: () => setMgr(true) },
  ];
  return (
    <div className="page pq dg">
      <div className="page-head">
        <h1>{t("diagrams")}</h1>
        <select value={pf} onChange={e => setPf(e.target.value)}>
          <option value="">{t("all_projects")}</option>
          {data.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <div className="seg pq-cases">
          {list.map(c => <button key={c.id} className={cur?.id === c.id ? "on" : ""} onClick={() => setSel(c.id)}>{c.name || "—"}</button>)}
        </div>
        <span className="sp" />
        <Menu className="primary" label={"＋ " + t("dgNew") + " ▾"} items={newItems} align="right" />
        {registry.overlays?.quickChart && <button className="ghost" title={t("qcCmd")} onClick={() => actions.open("quickChart", { projectId: pf })}>📈 {t("qcTable")}</button>}
        {cur && <button className="ghost" onClick={dup}>⧉ {t("pqDup")}</button>}
        <button className="ghost" onClick={() => setMgr(true)}>📚 {t("dgTemplates")}</button>
        <BoxesBar id="pq" />
        {list.length > 1 && <button className="ghost" onClick={exportAll}>⬇ {t("pqExportAll")}</button>}
      </div>
      {cur ? <DiagramEd key={cur.id} d0={cur} data={data} actions={actions} templates={templates} /> : (
        <div className="empty big"><img src="./cat.svg" alt="" /><p>{t("dgEmpty")}</p>
          <div className="inline dg-start">{templates.map(x => <button key={x.id} className={x.id === "builtin:pq-g99" ? "primary" : ""} title={x.desc} onClick={() => create(x)}>＋ {x.name}</button>)}</div></div>
      )}
      {mgr && <TemplateManager data={data} actions={actions} templates={templates} cur={cur} create={create} close={() => setMgr(false)} />}
    </div>
  );
}

// ------------------------------------------------------------------------------------------- templates
async function saveAsTemplate(d, data, actions) {
  const name = await askText(t("dgTplNameQ"), d.template && !BUILTIN.some(b => b.name === d.template) ? d.template : d.name);
  if (!name?.trim()) return;
  const same = (data["diagram-templates"] || []).find(x => x.name.trim().toLowerCase() === name.trim().toLowerCase());
  if (same && !await ask(t("dgTplOverwrite", { n: same.name }))) return;
  await api.save("diagram-templates", { ...(same || {}), name: name.trim(), desc: same?.desc || "", data: toTemplate({ ...d, template: name.trim() }) });
  await actions.refresh();
  actions.toast("✓ " + t("dgTplSaved", { n: name.trim() }));
}

function TemplateManager({ data, actions, templates, cur, create, close }) {
  useEffect(() => { const k = e => e.key === "Escape" && close(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [close]);
  const save = async (rec, o) => { await api.save("diagram-templates", { ...rec, ...o }); await actions.refresh(); };
  const copyBuiltin = async x => {
    const name = await askText(t("dgTplNameQ"), x.name + " (moja)");
    if (!name?.trim()) return;
    await api.save("diagram-templates", { name: name.trim(), desc: x.desc || "", data: toTemplate(x.get()) });
    await actions.refresh();
  };
  const exportOne = async x => {
    const p = await window.pm.call("save_text", { name: x.name, ext: "json", content: JSON.stringify({ kind: "pm-diagram-template", name: x.name, desc: x.desc || "", data: toTemplate(x.get()) }, null, 2) });
    if (p) actions.toast("✓ " + p);
  };
  const importOne = async () => {
    const f = await window.pm.call("open_text", { exts: ["json"] });
    if (!f?.text) return;
    try {
      const j = JSON.parse(f.text);
      if (!j || !j.data || !Array.isArray(j.data.series)) throw new Error(t("dgBadJson"));
      await api.save("diagram-templates", { name: j.name || f.name.replace(/\.json$/i, ""), desc: j.desc || "", data: j.data });
      await actions.refresh();
    } catch (e) { actions.toast("⚠ " + errText(e)); }
  };
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal dg-mgr" onMouseDown={e => e.stopPropagation()}>
        <div className="inline"><h2 style={{ margin: 0 }}>📚 {t("dgTemplates")}</h2><span className="sp" />
          {cur && <button onClick={() => saveAsTemplate(cur, data, actions)}>💾 {t("dgSaveTpl")}</button>}
          <button className="ghost" onClick={importOne}>📂 {t("dgImport")}</button>
          <button className="ghost" onClick={close}>✕</button></div>
        <small className="muted">{t("dgMgrHint")}</small>
        <div className="dg-tpls">
          {templates.map(x => (
            <div key={x.id} className="dg-tpl">
              <div className="dg-tpl-tx">
                {x.builtin ? <b>🔒 {x.name}</b> : <input className="dg-tpl-name" defaultValue={x.name} onBlur={e => e.target.value.trim() && e.target.value !== x.name && save(x.rec, { name: e.target.value.trim() })} />}
                {x.builtin ? <small className="muted">{x.desc}</small> : <input className="dg-tpl-desc" defaultValue={x.desc || ""} placeholder={t("dgDescPh")} onBlur={e => e.target.value !== (x.desc || "") && save(x.rec, { desc: e.target.value })} />}
              </div>
              <div className="inline nowrap">
                <button className="sm" onClick={() => { create(x); close(); }}>＋ {t("dgUse")}</button>
                <Menu className="ghost sm" label="⋯" align="right" items={[
                  x.builtin && { label: "⧉ " + t("dgCopyEdit"), onClick: () => copyBuiltin(x) },
                  !x.builtin && cur && { label: "⤓ " + t("dgOverwriteCur"), hint: cur.name, onClick: async () => await ask(t("dgTplOverwrite", { n: x.name })) && save(x.rec, { data: toTemplate({ ...cur, template: x.name }) }) },
                  !x.builtin && { label: "⧉ " + t("dgDupTpl"), onClick: async () => { await api.save("diagram-templates", { name: x.name + " (2)", desc: x.desc || "", data: x.rec.data }); actions.refresh(); } },
                  { label: "⬇ " + t("dgExportJson"), onClick: () => exportOne(x) },
                  !x.builtin && { sep: true },
                  !x.builtin && { label: "🗑 " + t("delete"), danger: true, onClick: async () => { if (await ask(t("deleteConfirm") + " „" + x.name + "“")) { await api.remove("diagram-templates", x.id); actions.refresh(); } } },
                ]} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------- one diagram
function DiagramEd({ d0, data, actions, templates }) {
  const [d, patch] = useRecord(d0, x => api.save("diagrams", x));
  const svg = useRef(null);
  const setAxis = (ax, o) => patch(x => ({ [ax]: { ...(x[ax] || {}), ...o } }));
  const setSeries = (id, fn) => patch(x => ({ series: x.series.map(s => (s.id === id ? fn(s) : s)) }));
  const moveSeries = (id, dir) => patch(x => {
    const a = x.series.slice(), i = a.findIndex(s => s.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= a.length) return {};
    [a[i], a[j]] = [a[j], a[i]];
    return { series: a };
  }, true);
  const svgText = () => new XMLSerializer().serializeToString(svg.current);
  const W = Number(d.w) || 760, H = Number(d.h) || 480;
  const copyPng = async () => {
    try {
      const img = new Image();
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgText());
      await img.decode();
      const k = 2, cv = document.createElement("canvas");
      cv.width = W * k; cv.height = H * k;
      const g = cv.getContext("2d");
      g.scale(k, k);
      g.drawImage(img, 0, 0, W, H);
      const blob = await new Promise(r => cv.toBlob(r, "image/png"));
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      actions.toast("✓ " + t("pqCopiedImg"));
    } catch (e) { actions.toast("⚠ " + errText(e)); }
  };
  const exportXlsx = async () => {
    const p = await exportSheets(d.name || "Diagram", { sheets: [sheetSpec(d)] });
    if (p) actions.toast("✓ " + p, { label: t("open"), fn: () => window.pm.openPath(p) });
  };
  const ax = (k, l) => (
    <fieldset className="dg-ax">
      <legend>{l}</legend>
      <label className="pq-f grow">{t("dgAxisLabel")}<input value={d[k]?.label || ""} onChange={e => setAxis(k, { label: e.target.value })} /></label>
      <div className="dg-ax-r">
        {[["min", "min"], ["max", "max"], ["step", t("dgStep")]].map(([f, lab]) => (
          <label key={f} className="pq-f">{lab}<input placeholder="auto" inputMode="decimal" value={d[k]?.[f] ?? ""} onChange={e => setAxis(k, { [f]: dec(e.target.value) })} /></label>
        ))}
      </div>
    </fieldset>
  );
  const addSeries = (from, withRows) => patch(x => {
    const i = x.series.length;
    const s = from
      ? { ...JSON.parse(JSON.stringify(from)), id: uid(), name: from.name + " (2)", color: PALETTE[i % PALETTE.length], rows: withRows ? JSON.parse(JSON.stringify(from.rows)) : [{}] }
      : newSeries(i);
    s.cols = s.cols.map(c => ({ ...c, id: uid() }));
    return { series: [...x.series, s] };
  }, true);

  return (
    <Boxes id="pq" min={380} defaults={{ chart: 2 }} className="pq-case">
      <div key="setup" className="panel pq-setup">
        <h2><Cog size={15} /> {t("dgSetup")}</h2>
        <div className="pq-row">
          <label className="pq-f grow">{t("dgName")}<input value={d.name || ""} onChange={e => patch({ name: e.target.value })} /></label>
          <label className="pq-f">{t("project")}<select value={d.projectId || ""} onChange={e => patch({ projectId: e.target.value })}>
            <option value="">—</option>{data.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></label>
        </div>
        <label className="pq-f">{t("pqTitle")}<input value={d.title || ""} onChange={e => patch({ title: e.target.value })} /></label>
        <label className="pq-f">{t("dgSubtitle")}<input value={d.subtitle || ""} onChange={e => patch({ subtitle: e.target.value })} /></label>
        {ax("x", t("dgAxisX"))}
        {ax("y", t("dgAxisY"))}
        <div className="pq-row">
          <label className="pq-f">{t("dgLegend")}<select value={d.legend || "bottom"} onChange={e => patch({ legend: e.target.value })}>
            {["bottom", "right", "inside", "none"].map(v => <option key={v} value={v}>{t("dgLeg_" + v)}</option>)}
          </select></label>
          <label className="pq-f" title={t("dgPtLabelsHint")}>{t("dgPtLabels")}<select value={d.ptLabels || "none"} onChange={e => patch({ ptLabels: e.target.value })}>
            {["none", "y", "x", "xy"].map(v => <option key={v} value={v}>{t("dgPt_" + v)}</option>)}
          </select></label>
          <label className="pq-f">{t("dgSize")}<div className="inline nowrap">
            <input inputMode="numeric" value={d.w ?? 760} onChange={e => patch({ w: e.target.value.replace(/\D/g, "") })} />×
            <input inputMode="numeric" value={d.h ?? 480} onChange={e => patch({ h: e.target.value.replace(/\D/g, "") })} /></div></label>
          <label className="pq-f">{t("dgFont")}<select value={d.font ?? 1} onChange={e => patch({ font: Number(e.target.value) })}>
            {[0.8, 0.9, 1, 1.15, 1.3, 1.5].map(v => <option key={v} value={v}>{Math.round(v * 100)} %</option>)}
          </select></label>
        </div>
        <label className="check"><input type="checkbox" checked={d.grid !== false} onChange={e => patch({ grid: e.target.checked })} /> {t("dgGrid")}</label>
        <div className="inline pq-exp">
          <button onClick={() => saveAsTemplate(d, data, actions)}>💾 {t("dgSaveTpl")}</button>
          {d.template && <small className="muted">{t("dgFromTpl", { n: d.template })}</small>}
          <span className="sp" />
          <button className="ghost danger" title={t("delete")} onClick={async () => { if (await ask(t("deleteConfirm") + " „" + d.name + "“")) { await api.remove("diagrams", d.id); actions.refresh(); } }}>🗑</button>
        </div>
      </div>
      <div key="chart" className="panel pq-chart dg-chart">
        <div className="inline dg-chart-bar">
          <button className="primary sm" onClick={exportXlsx}>⬇ Export</button>
          <button className="sm" onClick={copyPng}>🖼 {t("pqCopyImg")}</button>
          <button className="sm" onClick={async () => { const p = await window.pm.call("save_text", { name: d.name || "diagram", ext: "svg", content: svgText() }); if (p) actions.toast("✓ " + p); }}>⬇ SVG</button>
          <span className="sp" />
          {/* quick chart settings: tick step of the axes, point values */}
          {["x", "y"].map(k => (
            <label key={k} className="dg-tick" title={t("dgTickHint")}>{t("dgTick")} {k.toUpperCase()}
              <input inputMode="decimal" placeholder="auto" value={d[k]?.step ?? ""} onChange={e => setAxis(k, { step: dec(e.target.value) })} /></label>
          ))}
          <label className="dg-tick" title={t("dgPtLabelsHint")}>{t("dgPtLabels")}<select value={d.ptLabels || "none"} onChange={e => patch({ ptLabels: e.target.value })}>
            {["none", "y", "x", "xy"].map(v => <option key={v} value={v}>{t("dgPt_" + v)}</option>)}
          </select></label>
        </div>
        <DiagramChart ref={svg} d={d} />
      </div>
      <ParamsBox key="params" d={d} patch={patch} />
      <RefsBox key="refs" d={d} patch={patch} />
      {d.series.map((s, i) => (
        <SeriesEd key={s.id} d={d} s={s} i={i} actions={actions} set={fn => setSeries(s.id, fn)} move={dir => moveSeries(s.id, dir)}
          remove={() => patch(x => ({ series: x.series.filter(z => z.id !== s.id) }), true)} dup={() => addSeries(s, true)} />
      ))}
      <div key="add" className="panel dg-add">
        <h2>＋ {t("dgAddSeries")}</h2>
        <div className="inline">
          <button onClick={() => addSeries(null)}>＋ {t("dgEmptySeries")}</button>
          {d.series.length > 0 && <Menu label={"⧉ " + t("dgLikeSeries") + " ▾"} items={() => d.series.flatMap(s => [
            { label: s.name, hint: t("dgStructOnly"), onClick: () => addSeries(s, false) },
          ])} />}
        </div>
      </div>
    </Boxes>
  );
}

// ------------------------------------------------------------------------------------------- parameters
function ParamsBox({ d, patch }) {
  const ps = d.params || [];
  const set = (i, o) => patch(x => ({ params: x.params.map((p, j) => (j === i ? { ...p, ...o } : p)) }));
  return (
    <div className="panel dg-params">
      <h2>𝑥 {t("dgParams")} <em>{ps.length}</em><span className="sp" />
        <button className="ghost sm" onClick={() => patch(x => ({ params: [...(x.params || []), { key: "K" + ((x.params || []).length + 1), label: "", unit: "", value: "" }] }), true)}>＋ {t("dgParam")}</button></h2>
      <small className="muted">{t("dgParamsHint")}</small>
      {ps.length > 0 && (
        <div className="dg-ptab">
          <span>{t("dgKey")}</span><span>{t("dgLabel")}</span><span>{t("dgValue")}</span><span>{t("dgUnit")}</span><span />
          {ps.map((p, i) => (
            <React.Fragment key={i}>
              <KeyInput value={p.key} taken={ps.filter((_, j) => j !== i).map(x => x.key)} onCommit={k => patch(x => renameParam(x, p.key, k), true)} />
              <input value={p.label || ""} onChange={e => set(i, { label: e.target.value })} />
              <input inputMode="decimal" value={p.value ?? ""} onChange={e => set(i, { value: dec(e.target.value) })} />
              <input value={p.unit || ""} onChange={e => set(i, { unit: e.target.value })} />
              <button className="ghost sm" onClick={async () => await ask(t("deleteConfirm")) && patch(x => ({ params: x.params.filter((_, j) => j !== i) }), true)}>✕</button>
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
}

/** identifier input: applied on blur / Enter only when valid and unique */
function KeyInput({ value, taken, onCommit, className = "" }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const err = !KEY_RE.test(v) ? t("dgKeyBad") : taken.includes(v) ? t("dgKeyTaken") : "";
  const commit = () => { if (!err && v !== value) onCommit(v); else if (err) setV(value); };
  return <input className={"dg-key " + className + (err ? " bad" : "")} title={err || t("dgKeyHint")} value={v} onChange={e => setV(e.target.value.trim())}
    onBlur={commit} onKeyDown={e => e.key === "Enter" && e.target.blur()} />;
}

// ------------------------------------------------------------------------------------------- reference lines
function RefsBox({ d, patch }) {
  const rs = d.refs || [];
  const set = (i, o) => patch(x => ({ refs: x.refs.map((r, j) => (j === i ? { ...r, ...o } : r)) }));
  return (
    <div className="panel dg-refs">
      <h2>┄ {t("dgRefs")} <em>{rs.length}</em><span className="sp" />
        <button className="ghost sm" onClick={() => patch(x => ({ refs: [...(x.refs || []), { axis: "y", value: "", label: "", color: "#c00000", dash: true }] }), true)}>＋ {t("dgRef")}</button></h2>
      <small className="muted">{t("dgRefsHint")}</small>
      {rs.map((r, i) => (
        <div key={i} className="dg-ref">
          <select value={r.axis} onChange={e => set(i, { axis: e.target.value })}><option value="y">y =</option><option value="x">x =</option></select>
          <input className="dg-rv" inputMode="decimal" value={r.value ?? ""} placeholder="1.05" onChange={e => set(i, { value: dec(e.target.value) })} />
          <input value={r.label || ""} placeholder={t("dgRefLabel")} onChange={e => set(i, { label: e.target.value })} />
          <ColorField value={r.color || "#7f7f7f"} onChange={c => set(i, { color: c })} />
          <label className="check" title={t("pqDash")}><input type="checkbox" checked={r.dash !== false} onChange={e => set(i, { dash: e.target.checked })} />┄</label>
          <button className="ghost sm" onClick={() => patch(x => ({ refs: x.refs.filter((_, j) => j !== i) }), true)}>✕</button>
        </div>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------------------------------- one series
function SeriesEd({ d, s, i, set, move, remove, dup, actions }) {
  const [edit, setEdit] = useState(null); // column id being edited
  const rows = useMemo(() => calcRows(d, s), [d.params, s]); // eslint-disable-line
  const cols = s.cols || [];
  const isF = c => !!String(c.f || "").trim();
  const inputs = cols.filter(c => !isF(c));
  const upd = o => set(x => ({ ...x, ...(typeof o === "function" ? o(x) : o) }));
  const setCell = (ri, k, v) => upd(x => ({ rows: x.rows.map((r, j) => (j === ri ? { ...r, [k]: v } : r)) }));
  const setCol = (id, o) => upd(x => ({ cols: x.cols.map(c => (c.id === id ? { ...c, ...o } : c)) }));
  const onPaste = (e, ri, k) => {
    const txt = e.clipboardData.getData("text/plain");
    if (!txt.includes("\t") && !txt.includes("\n")) return;
    e.preventDefault();
    const start = inputs.findIndex(c => c.key === k);
    const lines = txt.replace(/\r/g, "").split("\n").filter(l => l.trim() !== "");
    upd(x => {
      const rs = x.rows.slice();
      lines.forEach((l, li) => {
        const r = { ...(rs[ri + li] || {}) };
        l.split("\t").forEach((c, ci) => { const col = inputs[start + ci]; if (col) r[col.key] = dec(c); });
        rs[ri + li] = r;
      });
      return { rows: rs };
    });
  };
  // CSV / TXT file → rows of this series (columns in order; a header row names new columns; ; , or tab separated)
  const importCsv = async () => {
    const f = await window.pm.call("open_text", { exts: ["csv", "txt", "tsv"] });
    if (!f?.text) return;
    const lines = f.text.replace(/^﻿/, "").replace(/\r/g, "").split("\n").filter(l => l.trim() !== "");
    if (!lines.length) return;
    const sep = ["\t", ";", ","].map(c => [c, lines[0].split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
    const cells = lines.map(l => l.split(sep).map(x => x.trim().replace(/^"(.*)"$/, "$1")));
    const isNum = x => x === "" || Number.isFinite(Number(dec(x)));
    const head = cells[0].some(x => !isNum(x)) ? cells.shift() : null;
    const n = Math.max(...cells.map(r => r.length));
    if (!cells.length || !n) return actions.toast("⚠ " + t("dgCsvEmpty"));
    if (s.rows.some(r => Object.values(r).some(v => v !== "" && v != null)) && !await ask(t("dgCsvReplaceQ", { n: cells.length }))) return;
    upd(x => {
      const cs = x.cols.slice();
      const ins = cs.filter(c => !isF(c));
      for (let j = ins.length; j < n; j++) {
        let k = 1; while (cs.some(c => c.key === "c" + k)) k++;
        const c = newCol("c" + k, head?.[j] || t("dgColumn") + " " + k);
        cs.push(c);
        ins.push(c);
      }
      // header names replace placeholder labels only (x, y, c1 …) – never mutate the old column objects
      if (head) head.forEach((h, j) => { const c = ins[j]; if (h && c && /^(x|y|c\d+|)$/i.test(c.label || "")) cs[cs.indexOf(c)] = { ...c, label: h }; });
      return { cols: cs, rows: cells.map(r => Object.fromEntries(r.slice(0, n).map((v, j) => [ins[j].key, dec(v)]))) };
    });
    actions.toast("✓ " + t("dgCsvDone", { n: cells.length }));
  };
  const vi = currentVariant(s);
  const ec = cols.find(c => c.id === edit);
  return (
    <section className={"panel pq-table dg-series" + (s.visible === false ? " off" : "")} style={{ "--tc": s.color }}>
      <div className="pq-th">
        <ColorField value={s.color} title={t("pqColor")} onChange={c => upd({ color: c })} />
        <input className="pq-name" value={s.name} onChange={e => upd({ name: e.target.value })} />
        <span className="sp" />
        <button className="ghost sm" title={t(s.visible === false ? "dgShow" : "dgHide")} onClick={() => upd({ visible: s.visible === false })}>{s.visible === false ? "🙈" : "👁"}</button>
        <button className="ghost sm" title="↑" onClick={() => move(-1)}>↑</button>
        <button className="ghost sm" title="↓" onClick={() => move(1)}>↓</button>
        <button className="ghost sm" title={t("pqDup")} onClick={dup}>⧉</button>
        <button className="ghost sm danger" title={t("delete")} onClick={async () => await ask(t("deleteConfirm") + " „" + s.name + "“") && remove()}>✕</button>
      </div>
      <div className="pq-opts">
        {(s.variants || []).length > 0 && (
          <div className="seg sm" title={t("dgVariantHint")}>
            {s.variants.map((v, k) => <button key={k} className={vi === k ? "on" : ""} onClick={() => upd(x => applyVariant(x, k))}>{v.name}</button>)}
          </div>
        )}
        <label className="dg-xy">X<select value={s.x} onChange={e => upd({ x: e.target.value })}>{cols.map(c => <option key={c.id} value={c.key}>{c.label || c.key}</option>)}</select></label>
        <label className="dg-xy">Y<select value={s.y} onChange={e => upd({ y: e.target.value })}>{cols.map(c => <option key={c.id} value={c.key}>{c.label || c.key}</option>)}</select></label>
      </div>
      <div className="pq-opts">
        <label className="check"><input type="checkbox" checked={s.line !== false} onChange={e => upd({ line: e.target.checked })} /> {t("dgLine")}</label>
        <label className="check"><input type="checkbox" checked={!!s.marker} onChange={e => upd({ marker: e.target.checked })} /> {t("pqMarkers")}</label>
        <label className="check"><input type="checkbox" checked={!!s.dash} onChange={e => upd({ dash: e.target.checked })} /> {t("pqDash")}</label>
        <label className="check" title={t("dgClosedHint")}><input type="checkbox" checked={!!s.closed} onChange={e => upd({ closed: e.target.checked })} /> {t("dgClosed")}</label>
        <label className="check"><input type="checkbox" checked={!!s.fill} onChange={e => upd({ fill: e.target.checked })} /> {t("dgFill")}</label>
        {s.fill && (
          <select className="sm" title={t("dgFillModeHint")} value={s.fillMode || "full"} onChange={e => upd({ fillMode: e.target.value })}>
            <option value="full">{t("dgFill_full")}</option>
            <option value="cut">{t("dgFill_cut")}</option>
          </select>
        )}
        <label className="check" title={t("dgPtLabelsSerHint")}><input type="checkbox" checked={showPt(d, s)} onChange={e => upd({ ptLabels: e.target.checked })} /> {t("dgPtLabelsSer")}</label>
        <label className="dg-w" title={t("dgWidth")}>⎯<input inputMode="decimal" value={s.width ?? 1.6} onChange={e => upd({ width: dec(e.target.value) })} /></label>
      </div>
      <div className="pq-grid" style={{ gridTemplateColumns: `28px repeat(${cols.length}, minmax(72px, 1fr)) 26px` }}>
        <span />
        {cols.map(c => (
          <div key={c.id} className={"pq-h" + (isF(c) ? " calc" : "") + (edit === c.id ? " on" : "")}>
            <div className="dg-hrow">
              <input value={c.label} title={t("pqHeadHint")} onChange={e => setCol(c.id, { label: e.target.value })} />
              <button className="ghost sm dg-cbtn" title={isF(c) ? "ƒ = " + c.f : t("dgColEdit")} onClick={() => setEdit(edit === c.id ? null : c.id)}>{isF(c) ? "ƒ" : <Cog size={13} />}</button>
            </div>
            <input className="pq-unit" value={c.unit || ""} onChange={e => setCol(c.id, { unit: e.target.value })} />
          </div>
        ))}
        <button className="ghost sm" title={t("dgAddCol")} onClick={() => {
          let k = 1; while (cols.some(c => c.key === "c" + k)) k++;
          const c = newCol("c" + k, t("dgColumn") + " " + k);
          upd(x => ({ cols: [...x.cols, c] }));
          setEdit(c.id);
        }}>＋</button>
        {rows.map((r, ri) => (
          <React.Fragment key={ri}>
            <span className="pq-i">{ri}</span>
            {cols.map(c => !isF(c)
              ? <input key={c.id} className="pq-c" inputMode="decimal" value={s.rows[ri]?.[c.key] ?? ""} placeholder={c.ph || ""}
                  onPaste={e => onPaste(e, ri, c.key)} onChange={e => setCell(ri, c.key, dec(e.target.value))} />
              : <span key={c.id} className="pq-c calc" title={"ƒ = " + c.f}>{f4(r[c.key])}</span>)}
            <button className="ghost sm" onClick={() => upd(x => ({ rows: x.rows.filter((_, j) => j !== ri) }))}>✕</button>
          </React.Fragment>
        ))}
      </div>
      {ec && <ColEditor d={d} s={s} c={ec} upd={upd} setCol={setCol} close={() => setEdit(null)} />}
      <div className="inline">
        <button className="sm" onClick={() => upd(x => ({ rows: [...x.rows, {}] }))}>＋ {t("pqRow")}</button>
        {s.rows.length > 1 && <button className="sm ghost" title={t("pqCloseHint")} onClick={() => upd(x => ({ rows: [...x.rows, { ...x.rows[0] }] }))}>⟲ {t("pqClose")}</button>}
        {s.rows.length > 1 && <button className="sm ghost" onClick={async () => await ask(t("dgClearQ")) && upd({ rows: [{}] })}>🧹 {t("dgClear")}</button>}
        <button className="sm ghost" title={t("dgCsvHint")} onClick={importCsv}>📥 CSV</button>
        <small className="muted">{t("pqPasteHint")}</small>
      </div>
    </section>
  );
}

function ColEditor({ d, s, c, upd, setCol, close }) {
  const [f, setF] = useState(c.f || "");
  useEffect(() => setF(c.f || ""), [c.id]); // eslint-disable-line
  const isF = !!String(c.f || "").trim();
  const { error } = compile(f);
  const unknown = error ? [] : unknownNames(f, s, d);
  const idx = s.cols.findIndex(x => x.id === c.id);
  const moveCol = dir => upd(x => {
    const a = x.cols.slice(), j = idx + dir;
    if (j < 0 || j >= a.length) return {};
    [a[idx], a[j]] = [a[j], a[idx]];
    return { cols: a };
  });
  const names = [...s.cols.filter(x => x.id !== c.id).map(x => x.key), ...(d.params || []).map(p => p.key)];
  return (
    <div className="dg-coled">
      <div className="inline">
        <b>{t("dgColumn")}</b>
        <label className="pq-f">{t("dgKey")}<KeyInput value={c.key} taken={s.cols.filter(x => x.id !== c.id).map(x => x.key)} onCommit={k => upd(x => renameCol(x, c.key, k))} /></label>
        <div className="seg sm">
          <button className={!isF ? "on" : ""} onClick={() => { setF(""); setCol(c.id, { f: "" }); }}>{t("dgInput")}</button>
          <button className={isF ? "on" : ""} onClick={() => { const nf = f.trim() || (names[0] || "0"); setF(nf); setCol(c.id, { f: nf }); }}>ƒ {t("dgFormula")}</button>
        </div>
        <span className="sp" />
        <button className="ghost sm" onClick={() => moveCol(-1)} title="←">←</button>
        <button className="ghost sm" onClick={() => moveCol(1)} title="→">→</button>
        <button className="ghost sm danger" disabled={s.cols.length <= 1} onClick={async () => {
          if (!await ask(t("deleteConfirm") + " „" + (c.label || c.key) + "“")) return;
          upd(x => {
            const cols = x.cols.filter(z => z.id !== c.id), first = cols[0]?.key || "";
            return { cols, x: x.x === c.key ? first : x.x, y: x.y === c.key ? (cols[1] || cols[0])?.key || "" : x.y, rows: x.rows.map(r => { const o = { ...r }; delete o[c.key]; return o; }) };
          });
          close();
        }}>🗑</button>
        <button className="ghost sm" onClick={close}>✕</button>
      </div>
      {isF ? (
        <>
          <input className={"dg-f" + (error || unknown.length ? " bad" : "")} value={f} placeholder="napr. q/def(p,P)" spellCheck={false}
            onChange={e => { setF(e.target.value); if (!compile(e.target.value).error) setCol(c.id, { f: e.target.value }); }} />
          {error ? <small className="warn-t">⚠ {error}</small> : unknown.length ? <small className="warn-t">⚠ {t("dgUnknown")}: {unknown.join(", ")}</small> : null}
          <small className="muted">{t("dgNames")}: {names.map(x => <code key={x} onClick={() => { const nf = f + x; setF(nf); setCol(c.id, { f: nf }); }}>{x}</code>)} · {t("dgFnHelp")}</small>
        </>
      ) : (
        <label className="pq-f">{t("dgPh")}<input value={c.ph || ""} placeholder="napr. = P" onChange={e => setCol(c.id, { ph: e.target.value })} /></label>
      )}
    </div>
  );
}
