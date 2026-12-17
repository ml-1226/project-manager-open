// The table that src-tauri/src/excel.rs writes, as a sheet description – for the export preview and the PDF.
// Keep the columns and widths the same as there.
import { IN_ST, inputStats, filesOf, baseName } from "./stats.js";

const FG = { missing: "9F1D1D", requested: "92400E", partial: "854D0E", received: "166534", na: "6B7280" };
const WIDTHS = [5, 18, 36, 40, 20, 12, 12, 12, 12, 9, 28, 30, 40];
const HEAD = { bold: true, border: true, bg: "1F3B73", color: "FFFFFF" };
const C = { border: true }, CC = { border: true, align: "center" }, W = { border: true, wrap: true };

const serial = iso => (/^\d{4}-\d{2}-\d{2}/.test(iso || "") ? (Date.parse(iso.slice(0, 10)) - Date.UTC(1899, 11, 30)) / 864e5 : "");

export function inputsSpec(projects, inputs, sk, today) {
  const l = (a, b) => (sk ? a : b);
  const labels = { missing: l("Chýba", "Missing"), requested: l("Vyžiadané", "Requested"), partial: l("Čiastočne", "Partial"), received: l("Prijaté", "Received"), na: "N/A" };
  const heads = ["#", l("Kategória", "Category"), l("Vstup", "Input"), l("Popis", "Description"), l("Poskytuje", "Provided by"), l("Stav", "Status"),
    l("Vyžiadané", "Requested"), l("Prijaté", "Received"), l("Termín", "Due"), l("Revízia", "Revision"), l("Súbory", "Files"), "Mail", l("Poznámka", "Notes")];
  const used = new Set(projects.length > 1 ? [l("prehľad", "summary")] : []);
  const sheetName = name => {
    const base = name.replace(/[[\]:*?/\\']/g, " ").trim().slice(0, 28) || "Project";
    let n = base;
    for (let i = 2; used.has(n.toLowerCase()); i++) n = `${base} ${i}`;
    used.add(n.toLowerCase());
    return n;
  };
  const line = (r, v, size) => ({ r1: r, c1: 0, r2: r, c2: WIDTHS.length - 1, v, fmt: size ? { bold: true, size } : { color: "666666" } });
  const summary = [];
  const sheets = projects.map(p => {
    const mine = inputs.filter(i => i.projectId === p.id);
    const first = {};
    for (const i of mine) first[i.category || ""] = Math.min(first[i.category || ""] ?? Infinity, i.order || 0);
    const items = [...mine].sort((a, b) => first[a.category || ""] - first[b.category || ""] || (a.category || "").localeCompare(b.category || "") || (a.order || 0) - (b.order || 0));
    const st = inputStats(items);
    summary.push([p.name, st]);
    const meta = [["client", l("Klient", "Client")], ["grid", l("Sieť", "Grid")], ["framework", l("Rámec", "Framework")], ["phase", l("Fáza", "Phase")]]
      .filter(([k]) => String(p[k] || "").trim()).map(([k, name]) => `${name}: ${p[k]}`).join("  ·  ");
    const merges = [line(0, `${p.name} – ${l("vstupy", "inputs")}`, 15), line(1, meta),
      line(2, `${l("Export", "Exported")}: ${today}   ·   ${labels.received}: ${st.done} / ${st.total}   ·   ${labels.missing}: ${st.c.missing}   ·   ${labels.requested}: ${st.c.requested}`)];
    const cells = heads.map((v, c) => ({ r: 4, c, v, fmt: HEAD }));
    items.forEach((it, i) => {
      const r = 5 + i;
      const status = IN_ST.includes(it.status) ? it.status : "missing";
      const values = [i + 1, it.category, it.name, it.description, it.provider, labels[status], serial(it.requested), serial(it.received), serial(it.due),
        it.revision, filesOf(it).map(f => baseName(f.path)).filter(Boolean).join("\n"), it.mail?.subject, it.notes];
      values.forEach((v, c) => {
        const fmt = c === 2 ? { ...W, bold: true } : c === 5 ? { ...CC, bold: true, color: FG[status] } : c >= 6 && c <= 8 ? { ...CC, num: "dd.mm.yyyy" } : c === 0 || c === 9 ? CC : W;
        cells.push({ r, c, v: v ?? "", fmt });
      });
    });
    if (!items.length) cells.push({ r: 5, c: 2, v: l("(zatiaľ žiadne vstupy)", "(no inputs yet)") });
    return { name: sheetName(p.name), cols: WIDTHS, rows: [[0, 22]], cells, merges };
  });
  if (projects.length > 1) {
    const h = [l("Projekt", "Project"), labels.received, labels.partial, labels.requested, labels.missing, "N/A", l("Spolu", "Total"), l("Hotovo", "Done")];
    const cells = h.map((v, c) => ({ r: 3, c, v, fmt: HEAD }));
    summary.forEach(([name, st], i) => {
      const values = [name, st.c.received, st.c.partial, st.c.requested, st.c.missing, st.c.na, st.total, st.pct];
      values.forEach((v, c) => cells.push({ r: 4 + i, c, v, fmt: c === 0 ? C : c === 7 ? { ...CC, num: "0%" } : CC }));
    });
    sheets.unshift({
      name: l("Prehľad", "Summary"), cols: [32, 11, 11, 11, 11, 8, 9, 10], rows: [[0, 22]], cells,
      merges: [{ r1: 0, c1: 0, r2: 0, c2: 7, v: l("Vstupy – prehľad projektov", "Inputs – project overview"), fmt: { bold: true, size: 15 } },
        { r1: 1, c1: 0, r2: 1, c2: 7, v: `${l("Export", "Exported")}: ${today}`, fmt: { color: "666666" } }],
    });
  }
  return { sheets };
}
