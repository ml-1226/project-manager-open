// Script annotations → form. A script stays a plain runnable .py; the app reads comments:
//
//   # @pm name: My plots                  header (anywhere in the first 80 lines)
//   # @pm icon: 📊       # @pm desc: …            # @pm needs: numpy, matplotlib
//   # @pm runtime: python | pf | pf if MODE=sim else python
//   # @pm output: ROOT | OUT_BASE if MODE=sim else EVAL_DIR     (folder input with the results)
//   # @pm plots: *__{plot}.png               (images the script makes; {plot} = value of the plots input)
//
//   NAME = value   # @in <type> | <label> | key=value; key=value
//   types: str, float, int, bool, folder, file, choice, multi, plots, floats, list
//   keys:  group, unit, hint, ph, step, min, max, optional, when=KEY=VAL / KEY!=VAL,
//          options="val":Label,"val2":Label 2   (choice / multi / plots; Python literals or bare words)
//
// Without any @in the top-level UPPER_CASE = literal assignments are offered (auto-detect).

export const TYPES = ["str", "float", "int", "bool", "folder", "file", "choice", "multi", "plots", "floats", "list"];

// split on a separator outside quotes / brackets
function splitTop(s, sep) {
  const out = []; let cur = "", q = null, depth = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { cur += c; if (c === "\\" && i + 1 < s.length) { cur += s[++i]; continue; } if (c === q) q = null; continue; }
    if (c === '"' || c === "'") { q = c; cur += c; continue; }
    if ("([{".includes(c)) depth++;
    if (")]}".includes(c)) depth--;
    if (c === sep && depth === 0) { out.push(cur); cur = ""; continue; }
    cur += c;
  }
  out.push(cur);
  return out;
}
const firstTop = (s, sep) => { const p = splitTop(s, sep); return p.length > 1 ? [p[0], p.slice(1).join(sep)] : [s, ""]; };

// a Python literal (subset) → JS value
export function pyValue(raw) {
  raw = String(raw ?? "").trim();
  if (raw === "True") return true;
  if (raw === "False") return false;
  if (raw === "None") return null;
  if (/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(raw)) return Number(raw);
  let m = raw.match(/^([rRbBuU]{0,2})(["'])([\s\S]*)\2$/);
  if (m) { const isRaw = /r/i.test(m[1]); return isRaw ? m[3] : m[3].replace(/\\(.)/g, (x, c) => ({ n: "\n", t: "\t", "\\": "\\", '"': '"', "'": "'" }[c] ?? x)); }
  m = raw.match(/^[([]([\s\S]*)[)\]]$/);
  if (m) return splitTop(m[1], ",").map(x => x.trim()).filter(Boolean).map(pyValue);
  return raw;
}
export const pyStr = s => {
  s = String(s ?? "");
  return /["\n]|\\$/.test(s) ? JSON.stringify(s) : `r"${s}"`;
};
const pyLit = v => (v === true ? "True" : v === false ? "False" : v == null ? "None" : typeof v === "number" ? String(v) : JSON.stringify(String(v)));

function parseOptions(s) {
  return splitTop(s, ",").map(x => x.trim()).filter(Boolean).map(x => {
    const [v, l] = firstTop(x, ":");
    const raw = v.trim();
    const isLit = /^(["'].*["']|None|True|False|[-+]?[\d.]+)$/.test(raw);
    const py = isLit ? raw : JSON.stringify(raw);
    const val = pyValue(py);
    return { v: String(val), py, l: (l || String(val)).trim() };
  });
}
function parseCond(s) {
  const m = String(s || "").trim().match(/^(\w+)\s*(!=|=)\s*(.+)$/);
  return m ? { key: m[1], neg: m[2] === "!=", val: m[3].trim().replace(/^["']|["']$/g, "") } : null;
}
export const condOk = (c, vals) => !c || ((String(vals[c.key]) === c.val) !== c.neg);
// "A if K=V else B" | "A"
function parseSwitch(s) {
  const m = String(s || "").match(/^(.+?)\s+if\s+(.+?)\s+else\s+(.+)$/);
  return m ? { a: m[1].trim(), cond: parseCond(m[2]), b: m[3].trim() } : { a: String(s || "").trim() };
}
export const pick = (sw, vals) => (!sw ? "" : sw.cond ? (condOk(sw.cond, vals) ? sw.a : sw.b) : sw.a);

const assignRe = /^([A-Z][A-Z0-9_]*)\s*=\s*(.+?)\s*$/;
// value part / comment part of a line ("#" outside quotes)
function splitComment(rest) {
  let q = null;
  for (let i = 0; i < rest.length; i++) {
    const c = rest[i];
    if (q) { if (c === "\\") i++; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'") q = c;
    else if (c === "#") return [rest.slice(0, i).trimEnd(), rest.slice(i + 1).trim()];
  }
  return [rest.trimEnd(), ""];
}
function inferType(v, raw) {
  if (typeof v === "boolean") return "bool";
  if (typeof v === "number") return /^[-+]?\d+$/.test(raw) ? "int" : "float";
  if (Array.isArray(v)) return v.every(x => typeof x === "number") ? "floats" : "list";
  if (typeof v === "string" && /[\\/]/.test(v) && /^[rR]/.test(raw)) return "folder";
  return "str";
}

/** parse a script: { meta, params, auto } */
export function parseScript(src, file = "") {
  const lines = String(src || "").replace(/\r\n/g, "\n").split("\n");
  const meta = { name: "", icon: "🐍", desc: "", runtime: { a: "python" }, needs: [], output: null, plots: null, file };
  const params = [];
  let annotated = false;
  lines.forEach((ln, i) => {
    const h = ln.match(/^\s*#\s*@pm\s+([\w-]+)\s*:\s*(.*)$/);
    if (h && i < 120) {
      const [k, v] = [h[1].toLowerCase(), h[2].trim()];
      if (k === "name") meta.name = v;
      else if (k === "icon") meta.icon = v;
      else if (k === "desc") meta.desc = v;
      else if (k === "needs") meta.needs = v.split(/[,\s]+/).filter(Boolean);
      else if (k === "runtime") meta.runtime = parseSwitch(v);
      else if (k === "output") meta.output = parseSwitch(v);
      else if (k === "plots") meta.plots = v;
      return;
    }
    if (/^\s/.test(ln)) return; // only top-level assignments
    const m = ln.match(assignRe);
    if (!m) return;
    const [vpart, comment] = splitComment(m[2]);
    const at = comment.match(/@in\b\s*(.*)$/);
    if (!at) { params.push({ key: m[1], auto: true, raw: vpart, comment, line: i }); return; }
    annotated = true;
    const parts = splitTop(at[1], "|").map(s => s.trim());
    const type = TYPES.includes(parts[0]) ? parts[0] : "str";
    const p = { key: m[1], type, label: parts[1] || m[1], raw: vpart, line: i, group: "", opts: {} };
    for (const kv of splitTop(parts.slice(2).join("|"), ";").map(s => s.trim()).filter(Boolean)) {
      const [k, v] = firstTop(kv, "=");
      const key = k.trim();
      if (key === "options") p.options = parseOptions(v);
      else if (key === "when") p.when = parseCond(v);
      else if (key === "group") p.group = v.trim();
      else if (key === "optional") p.optional = true;
      else p.opts[key] = v.trim();
    }
    if ((type === "choice" || type === "multi" || type === "plots") && !p.options) p.options = [];
    params.push(p);
  });
  let list = annotated ? params.filter(p => !p.auto) : params.map(p => {
    const v = pyValue(p.raw);
    return { key: p.key, type: inferType(v, p.raw), label: p.comment || p.key, raw: p.raw, line: p.line, group: "", opts: {}, auto: true };
  });
  // keep the first definition of a key only
  const seen = new Set();
  list = list.filter(p => (seen.has(p.key) ? false : seen.add(p.key)));
  if (!meta.name) meta.name = file.replace(/\.py$/i, "") || "script";
  if (!meta.desc) { const d = String(src).match(/^\s*(?:"""|''')\s*([^\n]+)/); if (d) meta.desc = d[1].replace(/("""|''')\s*$/, "").trim(); }
  return { meta, params: list, annotated };
}

/** form value from the literal in the source */
export function defaultOf(p) {
  const v = pyValue(p.raw);
  switch (p.type) {
    case "bool": return v === true;
    case "float": case "int": return v == null ? "" : typeof v === "number" ? v : "";
    case "floats": return Array.isArray(v) ? v.join(", ") : String(v ?? "");
    case "list": return Array.isArray(v) ? v.join(", ") : String(v ?? "");
    case "multi": case "plots": return Array.isArray(v) ? v.map(String) : [];
    case "choice": { const o = (p.options || []).find(o => o.py === p.raw.trim() || o.v === String(v)); return o ? o.v : String(v ?? ""); }
    default: return v == null ? "" : String(v);
  }
}
export function literalOf(p, val) {
  switch (p.type) {
    case "bool": return val ? "True" : "False";
    case "float": case "int": {
      if (val === "" || val == null || Number.isNaN(Number(val))) return p.optional ? "None" : p.raw;
      const n = Number(val);
      return p.type === "int" ? String(Math.round(n)) : String(n).includes(".") || /e/i.test(String(n)) ? String(n) : n + ".0";
    }
    case "floats": {
      const n = String(val).split(/[,;\s]+/).filter(Boolean).map(Number).filter(x => !Number.isNaN(x));
      return n.length === 1 ? `(${n[0]},)` : `(${n.join(", ")})`;
    }
    case "list": return "[" + String(val).split(",").map(s => s.trim()).filter(Boolean).map(s => JSON.stringify(s)).join(", ") + "]";
    case "multi": case "plots": {
      const by = new Map((p.options || []).map(o => [o.v, o.py]));
      return "[" + (val || []).map(v => by.get(v) ?? JSON.stringify(v)).join(", ") + "]";
    }
    case "choice": return ((p.options || []).find(o => o.v === val) || {}).py ?? pyLit(val);
    case "folder": case "file": return pyStr(String(val || "").replace(/[\\/]+$/, ""));
    default: return "raw" in p.opts || /^[rR]/.test(p.raw) ? pyStr(val) : JSON.stringify(String(val ?? ""));
  }
}
/** source with the form values written into the assignment lines */
export function applyValues(src, params, vals) {
  const lines = String(src).replace(/\r\n/g, "\n").split("\n");
  for (const p of params) {
    if (vals[p.key] === undefined) continue;
    const i = lines.findIndex(l => new RegExp(`^${p.key}\\s*=`).test(l));
    if (i < 0) continue;
    const pre = lines[i].match(new RegExp(`^${p.key}\\s*=\\s*`))[0];
    const [vpart] = splitComment(lines[i].slice(pre.length));
    lines[i] = pre + literalOf(p, vals[p.key]) + lines[i].slice(pre.length + vpart.length);
  }
  return lines.join("\n");
}
/** turn auto-detected constants into @in annotations (helper for new scripts) */
export function annotate(src) {
  const { params } = parseScript(src);
  const lines = String(src).replace(/\r\n/g, "\n").split("\n");
  for (const p of params) {
    if (!p.auto) continue;
    const m = lines[p.line].match(assignRe);
    const [vpart] = splitComment(m[2]);
    lines[p.line] = `${p.key} = ${vpart}`.padEnd(40) + `  # @in ${p.type} | ${String(p.label).replace(/\|/g, "/")}`;
  }
  return lines.join("\n");
}
/** {plot}-aware glob → RegExp on the file name */
export function globRe(glob, plot) {
  const g = String(glob || "").replace("{plot}", plot ?? "*").split(/[\\/]/).pop();
  return new RegExp("^" + g.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$", "i");
}

// a small first script: pick a folder, press Run, get PNG plots (Slovak texts for the Slovak UI)
export const templateFor = lang => {
  const sk = lang === "sk";
  return `"""${sk ? "Môj skript – krátky popis (prvý riadok sa ukáže v zozname)." : "My script – short description (first line is shown in the list)."}"""
# @pm name: My script
# @pm icon: 🐍
# @pm runtime: python
# @pm needs: numpy, matplotlib
# @pm output: OUT_DIR
# @pm plots: *_{plot}.png
import os
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

OUT_DIR = r"."                                   # @in folder | ${sk ? "Kam uložiť výsledky" : "Output folder"} | group=${sk ? "Súbory" : "Files"}
SBASE = 21.053                                   # @in float | S base | group=${sk ? "Sieť" : "Grid"}; unit=MVA
LABEL = "POC"                                    # @in str | ${sk ? "Označenie" : "Label"} | group=${sk ? "Sieť" : "Grid"}
PLOTS = ["sine", "square"]                       # @in plots | ${sk ? "Grafy" : "Plots"} | options="sine":${sk ? "Sínusovka" : "Sine wave"},"square":${sk ? "Obdĺžnik" : "Square wave"}

os.makedirs(OUT_DIR, exist_ok=True)
t = np.linspace(0, 0.1, 1000)
for name in PLOTS:
    y = np.sin(2 * np.pi * 50 * t) if name == "sine" else np.sign(np.sin(2 * np.pi * 50 * t))
    fig, ax = plt.subplots(figsize=(8, 4.5))
    ax.plot(t, y)
    ax.set_title("%s – %s" % (LABEL, name))
    fig.savefig(os.path.join(OUT_DIR, "demo_%s.png" % name), dpi=150)
    print("saved", name)
`;
};
export const TEMPLATE = templateFor("en");

/** required inputs the user still has to choose: visible, not optional folders / files that are empty ("." = nothing yet) */
export const missingInputs = (params, vals, skip = "") => params.filter(p => (p.type === "folder" || p.type === "file") && !p.optional && p.key !== skip
  && condOk(p.when, vals) && ["", "."].includes(String(vals[p.key] ?? "").trim()));

/** set header values (# @pm key: value) – replaces existing lines, new ones go after the docstring / at the top */
export function setMeta(src, meta) {
  let lines = String(src || "").replace(/\r\n/g, "\n").split("\n");
  const add = [];
  for (const [k, v] of Object.entries(meta)) {
    const re = new RegExp(`^\\s*#\\s*@pm\\s+${k}\\s*:`, "i");
    const i = lines.findIndex(l => re.test(l));
    const line = `# @pm ${k}: ${String(v ?? "").replace(/\n/g, " ").trim()}`;
    if (i >= 0) {
      if (String(v ?? "").trim()) lines[i] = line; else lines.splice(i, 1);
    } else if (String(v ?? "").trim()) add.push(line);
  }
  if (add.length) {
    // after an existing @pm block, else after a leading docstring, else at the top
    let at = lines.findIndex(l => /^\s*#\s*@pm\s/.test(l));
    if (at >= 0) { while (at < lines.length && /^\s*#\s*@pm\s/.test(lines[at])) at++; }
    else {
      at = 0;
      const m = lines[0]?.match(/^\s*("""|''')/);
      if (m) {
        if ((lines[0].match(new RegExp(m[1], "g")) || []).length >= 2) at = 1;
        else { const j = lines.findIndex((l, i) => i > 0 && l.includes(m[1])); at = j >= 0 ? j + 1 : 0; }
      }
    }
    lines = [...lines.slice(0, at), ...add, ...lines.slice(at)];
  }
  return lines.join("\n");
}
