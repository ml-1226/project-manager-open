// Diagrams – data model. A diagram is fully described by data (no code per diagram type):
//   params  – named values usable in formulas (P, Pmax, Un …)
//   series  – a table each: columns (input or formula), rows, which column is X and Y, line / marker style,
//             optional variants (switch formulas / labels with one click, e.g. Q/P ↔ Q/Pmax)
//   refs    – horizontal / vertical reference lines (limits)
//   chart   – title, axes, legend, size
// Templates are the same structure without id / project (built-in below, own ones in "diagram-templates").
import { parse, evaluate, names } from "../../core/expr.js";

import { t } from "../../core/i18n.js";

export const uid = () => Math.random().toString(36).slice(2, 10);
export const PALETTE = ["#1f3b73", "#e46c0a", "#2ca02c", "#c00000", "#7030a0", "#00a0b0", "#7f7f7f", "#bf9000"];
export const KEY_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
const n = v => (v === "" || v == null || Number.isNaN(Number(v)) ? null : Number(v));

export const newCol = (key, label = key, unit = "", f = "") => ({ id: uid(), key, label, unit, f });
export function newSeries(i = 0, o = {}) {
  return {
    id: uid(), name: o.name || t("dgSeriesN", { n: i + 1 }), color: PALETTE[i % PALETTE.length], width: 1.6, dash: false, marker: true, line: true,
    closed: false, fill: false, visible: true, cols: o.cols || [newCol("x", "X"), newCol("y", "Y")], x: o.x || "x", y: o.y || "y",
    rows: o.rows || [{}], variants: o.variants || [], variant: o.variant ?? -1,
  };
}
export function newDiagram(o = {}) {
  return {
    name: t("dgNewName"), projectId: "", title: "", subtitle: "", template: "",
    x: { label: "X", min: "", max: "", step: "" }, y: { label: "Y", min: "", max: "", step: "" },
    legend: "bottom", grid: true, w: 760, h: 480, font: 1,
    params: [], refs: [], series: [newSeries(0)], ...o,
  };
}

/** parameter values {key: number|null} */
export const paramVals = d => Object.fromEntries((d.params || []).filter(p => KEY_RE.test(p.key || "")).map(p => [p.key, n(p.value)]));

// cache parsed formulas
const cache = new Map();
export function compile(f) {
  const s = String(f ?? "").trim();
  if (!s) return { ast: null, error: null };
  if (!cache.has(s)) {
    try { cache.set(s, { ast: parse(s), error: null }); } catch (e) { cache.set(s, { ast: null, error: e.message }); }
  }
  return cache.get(s);
}
/** names a formula uses that are neither columns of the series nor parameters */
export function unknownNames(f, s, d) {
  const { ast } = compile(f);
  if (!ast) return [];
  const known = new Set([...(s.cols || []).map(c => c.key), ...(d.params || []).map(p => p.key)]);
  return [...names(ast)].filter(x => !known.has(x));
}

/** rows with every column as a number (formulas evaluated; a formula can use other columns and parameters) */
export function calcRows(d, s) {
  const P = paramVals(d);
  const cols = s.cols || [];
  const fcols = cols.filter(c => String(c.f || "").trim());
  return (s.rows || []).map(r => {
    const v = { ...P };
    for (const c of cols) if (!String(c.f || "").trim()) v[c.key] = n(r[c.key]);
    // formulas may depend on each other: a few passes until stable
    for (let pass = 0; pass < fcols.length; pass++) {
      let changed = false;
      for (const c of fcols) {
        const x = evaluate(compile(c.f).ast, v);
        if (x !== v[c.key]) { v[c.key] = x; changed = true; }
      }
      if (!changed) break;
    }
    return Object.fromEntries(cols.map(c => [c.key, v[c.key] ?? null]));
  });
}
export const points = (d, s) => calcRows(d, s).map(r => [r[s.x], r[s.y]]).filter(([x, y]) => x != null && y != null);

/** apply a variant (sets formulas / labels / units of columns, by column key) */
export function applyVariant(s, i) {
  const v = s.variants?.[i];
  if (!v) return s;
  return { ...s, variant: i, cols: s.cols.map(c => (v.cols?.[c.key] ? { ...c, ...v.cols[c.key] } : c)) };
}
/** index of the variant the columns currently match (-1 = edited by hand) */
export function currentVariant(s) {
  // formulas decide; labels / units only when the variant changes no formula
  return (s.variants || []).findIndex(v => {
    const ent = Object.entries(v.cols || {});
    const hasF = ent.some(([, o]) => "f" in o);
    return ent.every(([k, o]) => {
      const c = s.cols.find(x => x.key === k);
      return c && Object.entries(o).filter(([p]) => !hasF || p === "f").every(([p, val]) => String(c[p] ?? "").replace(/\s/g, "") === String(val ?? "").replace(/\s/g, ""));
    });
  });
}

/** strip ids for a template / give fresh ids for a new diagram */
export function toTemplate(d) {
  const { id, created, updated, projectId, migratedFrom, ...rest } = JSON.parse(JSON.stringify(d));
  return rest;
}
export function fromTemplate(t, o = {}) {
  const d = JSON.parse(JSON.stringify(t));
  d.series = (d.series || []).map(s => ({ ...s, id: uid(), cols: (s.cols || []).map(c => ({ ...c, id: uid() })) }));
  return { ...newDiagram(), ...d, ...o };
}

// ---------------------------------------------------------------- built-in templates
const pqReq = (rows, name = "Profile Defined by EREC G99", i = 0) => ({
  ...newSeries(i), name, marker: false,
  cols: [newCol("u", "U/Un", "[-]"), newCol("qn", "Q/P (grid code)", "[-]"), newCol("q", "Q", "[MVAr]", "qn*P")],
  x: "qn", y: "u", rows,
  variants: [
    { name: "Q/P", cols: { qn: { label: "Q/P (grid code)" }, q: { f: "qn*P" } } },
    { name: "Q/Pmax", cols: { qn: { label: "Q/Pmax (grid code)" }, q: { f: "qn*Pmax" } } },
  ],
  variant: 0,
});
const pqModel = (rows, name = "Qmax/P Profile for the PPM", i = 1) => ({
  ...newSeries(i), name, marker: true,
  cols: [newCol("u", "U/Un", "[-]"), { ...newCol("p", "P", "[MW]"), ph: "= P" }, newCol("q", "Qmax", "[MVAr]"), newCol("qn", "Qmax/P", "[-]", "q/def(p,P)")],
  x: "qn", y: "u", rows,
  variants: [
    { name: "Q/P", cols: { qn: { label: "Qmax/P", f: "q/def(p,P)" } } },
    { name: "Q/Pmax", cols: { qn: { label: "Qmax/Pmax", f: "q/Pmax" } } },
  ],
  variant: 0,
});
const PQ_PARAMS = (P = 20, Pmax = 20) => [
  { key: "P", label: t("dgParamP"), unit: "MW", value: P },
  { key: "Pmax", label: t("dgParamPmax"), unit: "MW", value: Pmax },
];
export const BUILTIN = [
  {
    id: "builtin:pq-g99", builtin: true, get name() { return t("dgTplG99"); }, get desc() { return t("dgTplG99Desc"); },
    t: () => newDiagram({
      name: "POC Discharging", title: "U/UC - Q/PD Profile for Type C PPM", template: "PQ diagram – G99",
      x: { label: "Q/P [-]", min: "", max: "", step: "" }, y: { label: "U/Un [-]", min: "", max: "", step: "" },
      params: PQ_PARAMS(20, 20),
      series: [
        pqReq([[0.95, 0], [0.95, 0.33], [1, 0.33], [1.05, 0], [1.05, -0.33], [1, -0.33], [0.95, 0]].map(([u, qn]) => ({ u, qn }))),
        pqModel([[0.95, 20, 16.63513], [1, 20, 16.80967], [1.05, 20, 16.96152], [1.05, 20, -21.3342], [1, 20, -21.54766], [0.95, 20, -21.44695], [0.95, 20, 16.63513]].map(([u, p, q]) => ({ u, p, q }))),
      ],
    }),
  },
  {
    id: "builtin:pq-empty", builtin: true, get name() { return t("dgTplPq"); }, get desc() { return t("dgTplPqDesc"); },
    t: () => newDiagram({
      name: "PQ diagram", title: "U/Un – Q/P", template: "PQ diagram",
      x: { label: "Q/P [-]", min: "", max: "", step: "" }, y: { label: "U/Un [-]", min: "", max: "", step: "" },
      params: PQ_PARAMS("", ""), series: [pqReq([{}], t("dgReq")), pqModel([{}], "Model")],
    }),
  },
  {
    id: "builtin:ut", builtin: true, get name() { return t("dgTplUt"); }, get desc() { return t("dgTplUtDesc"); },
    t: () => newDiagram({
      name: "U(t)", title: "Voltage profile", template: "U(t)", x: { label: "t [s]", min: "", max: "", step: "" }, y: { label: "U [p.u.]", min: "", max: "", step: "" },
      series: [
        { ...newSeries(0), name: t("dgReq"), marker: false, cols: [newCol("t", "t", "[s]"), newCol("u", "U", "[p.u.]")], x: "t", y: "u", rows: [{}] },
        { ...newSeries(1), name: t("dgSim"), marker: false, cols: [newCol("t", "t", "[s]"), newCol("u", "U", "[p.u.]")], x: "t", y: "u", rows: [{}] },
      ],
    }),
  },
  {
    id: "builtin:xy", builtin: true, get name() { return t("dgTplXy"); }, get desc() { return t("dgTplXyDesc"); },
    t: () => newDiagram({ name: t("dgXyName"), title: "", template: "XY" }),
  },
];

// ---------------------------------------------------------------- migration of the old PQ cases
export function fromPqCase(cs) {
  const ser = (cs.tables || []).map((tb, i) => {
    const base = tb.kind === "req" ? pqReq((tb.rows || []).map(r => ({ u: r.u ?? "", qn: r.qn ?? "" })), tb.name, i)
      : pqModel((tb.rows || []).map(r => ({ u: r.u ?? "", p: r.p ?? "", q: r.q ?? "" })), tb.name, i);
    let s = applyVariant(base, tb.norm === "pmax" ? 1 : 0);
    s = { ...s, color: tb.color || s.color, marker: !!tb.marker, dash: !!tb.dash };
    s.cols = s.cols.map(c => ({ ...c, label: tb.labels?.[c.key] || c.label, unit: tb.units?.[c.key] ?? c.unit }));
    return s;
  });
  const ax = cs.axes || {};
  return newDiagram({
    name: cs.name || "PQ diagram", projectId: cs.projectId || "", title: cs.title || "", template: "PQ diagram", migratedFrom: cs.id,
    x: { label: cs.xLabel || "Q/P [-]", min: ax.xmin ?? "", max: ax.xmax ?? "", step: "" }, y: { label: cs.yLabel || "U/Un [-]", min: ax.ymin ?? "", max: ax.ymax ?? "", step: "" },
    params: PQ_PARAMS(cs.p ?? "", cs.pmax ?? ""), series: ser,
  });
}

/** rename a column key everywhere in the series (rows, X/Y, formulas, variants) */
const wordRe = k => new RegExp(`\\b${k}\\b`, "g");
export function renameCol(s, from, to) {
  if (from === to) return s;
  const rf = f => String(f ?? "").replace(wordRe(from), to);
  return {
    ...s,
    x: s.x === from ? to : s.x, y: s.y === from ? to : s.y,
    cols: s.cols.map(c => ({ ...c, key: c.key === from ? to : c.key, f: rf(c.f) })),
    rows: (s.rows || []).map(r => { const o = { ...r }; if (from in o) { o[to] = o[from]; delete o[from]; } return o; }),
    variants: (s.variants || []).map(v => ({ ...v, cols: Object.fromEntries(Object.entries(v.cols || {}).map(([k, o]) => [k === from ? to : k, o.f != null ? { ...o, f: rf(o.f) } : o])) })),
  };
}
/** rename a parameter key in every formula of the diagram */
export function renameParam(d, from, to) {
  if (from === to) return d;
  const rf = f => String(f ?? "").replace(wordRe(from), to);
  return {
    ...d,
    params: d.params.map(p => (p.key === from ? { ...p, key: to } : p)),
    series: d.series.map(s => ({ ...s, cols: s.cols.map(c => ({ ...c, f: rf(c.f) })),
      variants: (s.variants || []).map(v => ({ ...v, cols: Object.fromEntries(Object.entries(v.cols || {}).map(([k, o]) => [k, o.f != null ? { ...o, f: rf(o.f) } : o])) })) })),
  };
}
