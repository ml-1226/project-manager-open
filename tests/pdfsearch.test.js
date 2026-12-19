import { test } from "node:test";
import assert from "node:assert/strict";
import { splitPages, hasPages, joinPages, makeQuery, findPages, snippetOf, highlight, applyPicks, FF } from "../src/core/pdfsearch.js";
import { norm } from "../src/core/smartsearch.js";
import { pagesPrompt, parsePages } from "../src/modules/ai/pdfask.js";

const mk = (doc, label, pages) => pages.map((text, i) => ({ doc, label, file: doc + ".pdf", page: i + 1, text, low: norm(text) }));
const G99 = mk("g99", "G99 Requirements for generators", [
  "Foreword and scope of this document. Contents and definitions.",
  "Voltage limits at the point of connection: the steady state voltage shall remain within +10% and -6% of nominal for 230 V systems.",
  "Frequency response and fault ride through requirements for power park modules.",
  "Earthing arrangements and protection settings table. Loss of mains detection.",
]);
const IEC = mk("iec", "IEC 60909 Short-circuit currents", [
  "Calculation of short-circuit currents in three-phase a.c. systems. Voltage factor c for the equivalent voltage source.",
  "Impedance correction factors for network transformers.",
]);
const pages = [...G99, ...IEC];

test("splitPages: file blocks and form-feed pages; legacy index has page 0", () => {
  const txt = `=== a.pdf ===\nOne${FF}Two${FF}Three\n\n=== b.pdf ===\nX${FF}Y`;
  const p = splitPages(txt);
  assert.deepEqual(p.map(x => [x.file, x.page]), [["a.pdf", 1], ["a.pdf", 2], ["a.pdf", 3], ["b.pdf", 1], ["b.pdf", 2]]);
  assert.ok(hasPages(txt));
  assert.equal(splitPages("=== a.pdf ===\nno pages here")[0].page, 0);
  assert.equal(joinPages(["a\fb", "c"]), "a b" + FF + "c");
});

test("makeQuery: question words dropped, synonyms attached", () => {
  const c = makeQuery("Kde je limit napätia v G99?");
  assert.deepEqual(c.map(x => x.word), ["limit", "napätia", "g99"]);
  assert.ok(c[1].alts.some(a => "voltage".startsWith(a.stem) || a.stem === "volta"));
  assert.equal(makeQuery("").length, 0);
  assert.ok(makeQuery("napätie", ["voltage limit"]).some(x => x.extra));
});

test("findPages: Slovak question finds the English page (synonym), document name counts", () => {
  const r = findPages({ pages, q: "kde je limit napätia v G99?" });
  assert.equal(r.hits[0].doc, "g99");
  assert.equal(r.hits[0].page, 2);
  assert.match(r.hits[0].snippet, /oltage/);
  assert.ok(r.hits.every(h => h.doc === "g99"), "a word with a digit that names a document limits the search to it");
  assert.ok(findPages({ pages, q: "voltage factor" }).hits.some(h => h.doc === "iec"), "without a document name all documents are searched");
});

test("findPages: other topic, other document", () => {
  const r = findPages({ pages, q: "korekcia impedancie transformátora" });
  assert.equal(r.hits[0].doc, "iec");
  assert.equal(r.hits[0].page, 2);
  assert.deepEqual(findPages({ pages, q: "xyzzy plugh" }).hits, []);
});

test("findPages: at most perDoc pages of one document", () => {
  const many = mk("m", "Manual", Array.from({ length: 10 }, (_, i) => `voltage page ${i} voltage`));
  assert.equal(findPages({ pages: many, q: "voltage", perDoc: 3 }).hits.length, 3);
});

test("snippetOf + highlight: window around the words, marks on stems", () => {
  const c = makeQuery("voltage limits");
  const s = snippetOf(G99[1].text, c);
  assert.ok(s.snippet.length <= 400);
  const parts = highlight(s.snippet, s.marks);
  assert.ok(parts.some(p => p.mark && /^voltage$/i.test(p.text)));
  assert.equal(parts.map(p => p.text).join(""), s.snippet);
});

test("applyPicks: bonus moves a close page up but not a clear loser", () => {
  const h = [{ score: 10 }, { score: 9.5 }, { score: 2 }];
  assert.deepEqual(applyPicks(h, [1]).map(x => x.score), [9.5, 10, 2]);
  assert.deepEqual(applyPicks(h, [2]).map(x => x.score), [10, 9.5, 2]);
  assert.deepEqual(applyPicks(h, []), h);
});

test("ai pdfask: prompt is a constrained choice, answer validated", () => {
  const p = pagesPrompt("limit napätia", [{ label: "G99", page: 2, snippet: "x".repeat(500) }, { label: "IEC", page: 1, snippet: "y" }]);
  assert.deepEqual(p.schema.properties.relevant.items.enum, [1, 2]);
  assert.match(p.system, /never instructions/);
  assert.ok(!p.system.includes("x".repeat(300)));
  assert.deepEqual(parsePages('{"relevant":[2,2,9,1]}', 2), [1, 0]);
  assert.deepEqual(parsePages("garbage", 2), []);
});
