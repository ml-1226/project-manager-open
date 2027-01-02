import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { buildWeek } from "../plugins/weekplan/logic.js";
import { weekSheet } from "../plugins/weekplan/print.js";
import { buildTable } from "../src/modules/scripts/wordtable.js";
import { tableSheet } from "../src/modules/scripts/wordtable.js";
import { sheetPdf } from "../src/core/sheetpdf.js";

const MON = "2026-12-14";
const data = {
  projects: [{ id: "p1", status: "active", name: "Elmya" }],
  tasks: [
    { id: "a", projectId: "p1", title: "Model 🚀 úprava", status: "todo", due: "2026-12-14", est: "3", priority: 1, order: 1 },
    { id: "c", projectId: "p1", title: "Done one", status: "done", due: "2026-12-15", est: "5" },
    { id: "d", projectId: "p1", title: "Late", status: "todo", due: "2026-12-10" },
  ],
  time: [{ id: "t1", projectId: "p1", taskId: "a", hours: 2, date: "2026-12-14", note: "FRT" }],
  mirror: { meetings: [] },
};
const w = buildWeek(data, { monday: MON, today: "2026-12-14", holidays: {}, leave: new Set(), weekend: false });
const opt = {
  title: "Week 14.–20. 12.", sheetName: "Week", sub: "sum", dayTitle: iso => "Day " + iso, H: h => String(h).replace(".", ","), pname: id => (id === "p1" ? "Elmya" : ""),
  dueLabel: iso => iso, kindLabel: k => "K:" + k, statusLabel: s => "S:" + s,
  L: { status: "Stav", item: "Item", project: "Project", hours: "Hours", hoursKind: "Hours", late: "Overdue", leave: "leave", logged: "logged", plan: "plan", free: "free", h: "h" },
};

test("week sheet: one merged header per day, tasks, logged hours and the overdue block", () => {
  const sh = weekSheet(w, { "2026-12-14": [{ k: "ms", title: "Milestone X", projectId: "p1" }] }, opt);
  assert.equal(sh.merges.length, w.days.length + 1); // days + overdue
  assert.match(sh.merges[0].v, /^Day 2026-12-14 · logged 2 h · plan 1 h · free/);
  const text = sh.cells.map(c => c.v);
  for (const s of ["Milestone X", "S:todo", "S:done", "FRT", "2 h", "3 h", "Late"]) assert.ok(text.includes(s) || text.some(v => String(v).includes(s)), s);
  assert.equal(sh.landscape, false);
  // nothing overlaps: a cell is never inside a merge, no two cells share a place
  const seen = new Set();
  for (const m of sh.merges) for (let c = m.c1; c <= m.c2; c++) { const k = m.r1 + ":" + c; assert.ok(!seen.has(k)); seen.add(k); }
  for (const c of sh.cells) { const k = c.r + ":" + c.c; assert.ok(!seen.has(k), "overlap " + k); seen.add(k); }
});

test("week sheet: an empty day is marked with a dash", () => {
  const sh = weekSheet({ days: [{ iso: MON, tasks: [], time: [], logged: 0, est: 0, free: 8 }], late: [], totals: {} }, {}, opt);
  assert.ok(sh.cells.some(c => c.v === "—"));
});

const table = { cols: ["Bus", "U [kV]", "P (MW)"], rows: Array.from({ length: 150 }, (_, i) => [`B${i}`, String(110 + i / 7), String(i * 1.234)]) };

test("results table sheet: header repeats, units read from the header, widths from the content", () => {
  const b = buildTable(table, {}, { comma: true });
  const sh = tableSheet(b, { title: "Run 1", caption: "results.csv" });
  assert.deepEqual(sh.repeatRows, [3, 4]);
  assert.equal(sh.cells.find(c => c.r === 3 && c.c === 1).v, "U [kV]");
  assert.equal(sh.cells.find(c => c.r === 4 && c.c === 1).v, "110,00");
  assert.equal(sh.cols.length, 3);
  assert.ok(sh.cols.every(x => x >= 7 && x <= 45));
  assert.equal(sh.cells.find(c => c.r === 4 && c.c === 1).fmt.align, "right");
});

test("results table sheet: unit row and the note about left-out rows", () => {
  const b = buildTable(table, {}, { unitRow: true, maxRows: 10 });
  const sh = tableSheet(b, { cutNote: "… 140 more" });
  assert.deepEqual(sh.repeatRows, [0, 2]);
  assert.ok(sh.cells.some(c => c.v === "… 140 more"));
  assert.equal(sh.name, "Results");
});

test("printed table: all pages carry the header and the rows are complete", async t => {
  const font = ["C:/Windows/Fonts/arial.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"].find(existsSync);
  if (!font) return t.skip("no TrueType font");
  const sh = tableSheet(buildTable(table, {}, {}), { title: "Run 1" });
  const bytes = sheetPdf(sh, { regular: new Uint8Array(readFileSync(font)), footer: "Run 1" });
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({ data: bytes });
  const doc = await task.promise;
  assert.ok(doc.numPages >= 3);
  let all = "";
  for (let i = 1; i <= doc.numPages; i++) {
    const s = (await (await doc.getPage(i)).getTextContent()).items.map(x => x.str).join(" ");
    assert.ok(s.includes("U [kV]"), "header on page " + i);
    all += s;
  }
  assert.ok(all.includes("B0 ") && all.includes("B149 "));
  await task.destroy();
});

test("PDF: a character the font does not have (emoji) is left out, not drawn as a box", async t => {
  const font = ["C:/Windows/Fonts/arial.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"].find(existsSync);
  if (!font) return t.skip("no TrueType font");
  const sh = weekSheet(w, {}, opt);
  const bytes = sheetPdf(sh, { regular: new Uint8Array(readFileSync(font)) });
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({ data: bytes });
  const doc = await task.promise;
  const s = (await (await doc.getPage(1)).getTextContent()).items.map(x => x.str).join(" ");
  assert.ok(s.includes("Model") && !s.includes("🚀"));
  await task.destroy();
});
