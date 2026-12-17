// Input templates ⇄ JSON / CSV. Row = [category, name, description, provider].
const COLS = ["Category", "Input", "Description", "Provided by"];
const q = v => (/[";\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v);

export function toJson(tpls) {
  return JSON.stringify({ format: "pm-input-templates", version: 1, templates: tpls.map(t => ({ name: t.name, rows: t.rows.map(r => ({ category: r[0] || "", name: r[1] || "", description: r[2] || "", provider: r[3] || "" })) })) }, null, 2);
}

// one template per CSV (semicolon – Excel with SK/EU locale opens it directly)
export function toCsv(tpl) {
  return [COLS, ...tpl.rows].map(r => [0, 1, 2, 3].map(i => q(String(r[i] ?? ""))).join(";")).join("\r\n");
}

function parseCsv(text) {
  const first = text.split(/\r?\n/, 1)[0];
  const sep = [";", ",", "\t"].map(s => [s, first.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cell = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') inQ = false;
      else cell += c;
    } else if (c === '"') inQ = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map(r => r.map(x => x.trim())).filter(r => r.some(Boolean));
}

const HEAD = /^(category|kategória|kategoria|group|skupina)$/i;

// → [{name, rows}] ; throws on unknown content
export function parseTemplates(text, fileName) {
  const base = (fileName || "Import").replace(/\.[^.]+$/, "");
  const s = text.trim();
  if (s.startsWith("{") || s.startsWith("[")) {
    const j = JSON.parse(s);
    const list = Array.isArray(j) ? j : j.templates || (j.rows ? [j] : null);
    if (!Array.isArray(list)) throw new Error("format");
    return list.map((t, i) => ({
      name: String(t.name || `${base} ${i + 1}`),
      rows: (t.rows || []).map(r => (Array.isArray(r) ? r : [r.category, r.name, r.description, r.provider]).slice(0, 4).map(x => String(x ?? ""))).filter(r => r[1].trim()),
    })).filter(t => t.rows.length);
  }
  let rows = parseCsv(s);
  if (rows.length && HEAD.test(rows[0][0])) rows = rows.slice(1);
  rows = rows.map(r => [r[0] || "", r[1] || "", r[2] || "", r[3] || ""]).filter(r => r[1]);
  if (!rows.length) throw new Error("empty");
  return [{ name: base, rows }];
}
