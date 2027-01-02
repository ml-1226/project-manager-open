import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { sheetPdf, MARGIN } from "../src/core/sheetpdf.js";

const FONTS = ["C:/Windows/Fonts/arial.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"];
const font = FONTS.find(existsSync);

// a table of n rows under a heading; the header row is row 2
const table = n => ({
  cols: [20, 40, 12], repeatRows: [2, 3],
  cells: [
    { r: 0, c: 0, v: "Title", fmt: { bold: true, size: 16 } },
    ...["Bus", "Name čšťž", "U [kV]"].map((v, c) => ({ r: 2, c, v, fmt: { bold: true, bg: "1F3B73", color: "FFFFFF", border: true } })),
    ...Array.from({ length: n }, (_, i) => [0, 1, 2].map(c => ({ r: 3 + i, c, v: c === 2 ? 110 + i : `row ${i} col ${c}`, fmt: { border: true } }))).flat(),
  ],
});

async function open(bytes) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({ data: bytes });
  const doc = await task.promise;
  const text = async i => (await (await doc.getPage(i)).getTextContent()).items.map(x => x.str).join(" ");
  return { doc, text, done: () => task.destroy() };
}

test("PDF print: footer, page numbers and the header row repeated on every page", async t => {
  if (!font) return t.skip("no TrueType font");
  const bytes = sheetPdf(table(120), { regular: new Uint8Array(readFileSync(font)), footer: "Report · 2027-01-02" });
  const { doc, text, done } = await open(bytes);
  assert.ok(doc.numPages >= 3, "several pages");
  for (let i = 1; i <= doc.numPages; i++) {
    const s = await text(i);
    assert.match(s, /Report · 2027-01-02/);
    assert.ok(s.includes(`${i} / ${doc.numPages}`), "page number " + i);
    assert.ok(s.includes("U [kV]"), "header row on page " + i);
  }
  assert.ok((await text(1)).includes("Title"));
  assert.ok(!(await text(2)).includes("Title"), "the heading is not repeated");
  await done();
});

test("PDF print: nothing is drawn into the printer margin", async t => {
  if (!font) return t.skip("no TrueType font");
  const bytes = sheetPdf(table(120), { regular: new Uint8Array(readFileSync(font)), footer: "x" });
  const { doc, done } = await open(bytes);
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const [, , w, h] = page.view;
    for (const it of (await page.getTextContent()).items) {
      if (!it.str.trim()) continue;
      const [, , , , x, y] = it.transform;
      assert.ok(x >= MARGIN.l - 0.5 && x + it.width <= w - MARGIN.r + 0.5, `x in margins (${it.str} ${x})`);
      assert.ok(y >= 10 && y <= h - MARGIN.t + 0.5, `y in margins (${it.str} ${y})`);
    }
  }
  await done();
});

test("PDF print: one page without a footer text has no page number, a long footer is cut", async t => {
  if (!font) return t.skip("no TrueType font");
  const f = new Uint8Array(readFileSync(font));
  const one = await open(sheetPdf(table(2), { regular: f }));
  assert.equal(one.doc.numPages, 1);
  assert.ok(!/1 \/ 1/.test(await one.text(1)));
  await one.done();
  const cut = await open(sheetPdf(table(2), { regular: f, footer: "very long ".repeat(80) }));
  const s = await cut.text(1);
  assert.ok(s.includes("…") && s.includes("1 / 1"));
  await cut.done();
});

test("PDF print: landscape can be forced", async t => {
  if (!font) return t.skip("no TrueType font");
  const f = new Uint8Array(readFileSync(font));
  const a = await open(sheetPdf({ ...table(2), landscape: true }, { regular: f }));
  const [, , w, h] = (await a.doc.getPage(1)).view;
  assert.ok(w > h);
  await a.done();
});
