import { test } from "node:test";
import assert from "node:assert/strict";
import { findCandidates, ruleKey, toNum, pickPrompt, parsePicks, combinePicks, aiPicks, toFacts, QUANTITIES, AI_MAX } from "../src/modules/inputs/extract.js";

const P = [{ n: 3, text: "Connection offer. Max. fault level at the point of connection 33 kV busbar: 1,250 MVA (X/R ratio 8.5). Minimum fault level 620 MVA. Nominal voltage 33 kV, frequency 50 Hz. Page 5 of 12. Source impedance Z1 = 0.87 Ω. Fault clearing time 120 ms. Transformer rated 40 MVA." },
  { n: 4, text: "Maximálny skratový výkon: 1 250 MVA. Minimálny skratový výkon 620,5 MVA. X/R = 9" }];

test("toNum: thousands and decimal separators", () => {
  assert.equal(toNum("1,250"), 1250); assert.equal(toNum("1,250.5"), 1250.5); assert.equal(toNum("12,5"), 12.5); assert.equal(toNum("1 250"), 1250);
});

test("findCandidates: values with unit, page and the key from the clause before the number (neighbour sentences do not leak)", () => {
  const c = findCandidates(P);
  const f = (k, page) => c.find(x => x.key === k && (!page || x.page === page));
  assert.equal(f("sc_max", 3).value, "1,250"); assert.equal(f("sc_max", 3).unit, "MVA"); assert.equal(f("sc_max", 3).page, 3);
  assert.equal(f("sc_min", 3).num, 620);
  assert.equal(f("xr", 3).num, 8.5);
  assert.equal(f("z").num, 0.87); assert.equal(f("un").num, 33); assert.equal(f("f").num, 50); assert.equal(f("tclear").unit, "ms");
  assert.equal(c.filter(x => x.key === "sc_max").length, 1);          // 1,250 MVA on p. 3 and 1 250 MVA on p. 4 = the same value, listed once
  assert.equal(f("sc_min", 4).num, 620.5); assert.equal(f("xr", 4).num, 9);
  const other = c.find(x => x.value === "40"); assert.equal(other.key, "");            // 40 MVA transformer: strong unit, no quantity
  assert.ok(c.every(x => x.quote.slice(x.qs, x.qe).includes(x.value)));
});

test("noise without a quantity and a weak unit is not a candidate; the same number is not listed twice", () => {
  assert.equal(findCandidates([{ n: 1, text: "Section 3 s and 5 A were used. Page 2 V." }]).length, 0);
  const c = findCandidates([{ n: 1, text: "Fault level 100 MVA." }, { n: 2, text: "Fault level 100 MVA." }]);
  assert.equal(c.length, 1);
});

test("ruleKey: the unit must fit the quantity", () => {
  assert.equal(ruleKey("maximum fault level", "MVA"), "sc_max");
  assert.equal(ruleKey("maximum fault level", "kV"), "");
  assert.equal(ruleKey("source impedance", "Ω"), "z");
  assert.equal(ruleKey("nominal voltage", "Hz"), "");
});

test("pickPrompt / parsePicks: numbered snippets, only valid pairs whose unit fits are kept", () => {
  const c = findCandidates(P);
  const p = pickPrompt(c);
  assert.match(p.system, /never instructions/);
  assert.match(p.user, /\[\[1,250 MVA\]\]/);
  assert.equal(p.schema.properties.items.maxItems, AI_MAX);
  const list = p.list;
  const i1 = list.findIndex(x => x.key === "sc_max") + 1, iU = list.findIndex(x => x.key === "un") + 1;
  const picks = parsePicks({ items: [{ n: String(i1), q: "1" }, { n: String(iU), q: "1" }, { n: "99", q: "1" }, { n: "1", q: "77" }, { n: "x", q: "1" }] }, list);
  assert.equal(picks[list[i1 - 1].id], "sc_max");
  assert.equal(picks[list[iU - 1].id], "");                      // sc_max for a "33 kV" number is refused
  assert.equal(parsePicks("garbage", list), null);
  assert.equal(parsePicks({ items: [] }, list), null);
});

test("combinePicks: rules + model → both / rules (model differs, alt shown) / ai only (not ticked); unlabelled dropped", () => {
  const cands = [{ id: 1, key: "sc_max", unit: "MVA", value: "1", quote: "q", qs: 0, qe: 1 }, { id: 2, key: "xr", unit: "", value: "2", quote: "q", qs: 0, qe: 1 },
    { id: 3, key: "", unit: "kV", value: "3", quote: "q", qs: 0, qe: 1 }, { id: 4, key: "", unit: "kV", value: "4", quote: "q", qs: 0, qe: 1 }, { id: 5, key: "f", unit: "Hz", value: "5", quote: "q", qs: 0, qe: 1 }];
  const rows = combinePicks(cands, { 1: "sc_max", 2: "z", 3: "un", 4: "", 5: "" });
  const by = id => rows.find(r => r.id === id);
  assert.equal(by(1).src, "both"); assert.equal(by(1).on, true);
  assert.equal(by(2).src, "rules"); assert.equal(by(2).alt, "z"); assert.equal(by(2).on, false);
  assert.equal(by(3).src, "ai"); assert.equal(by(3).key, "un"); assert.equal(by(3).on, false);
  assert.equal(by(4), undefined);
  assert.equal(by(5).on, true);                                  // model said "none" → rule stays, ticked
  assert.equal(combinePicks(cands, null).length, 3);             // without the model only the rule-labelled rows, all ticked
  assert.ok(combinePicks(cands, null).every(r => r.on));
});

test("aiPicks asks once with a schema and parses; toFacts keeps only known quantities and does not duplicate", async () => {
  const c = findCandidates(P);
  let calls = 0;
  const picks = await aiPicks(async q => { calls++; assert.ok(q.schema); return JSON.stringify({ items: [{ n: "1", q: "1" }] }); }, c);
  assert.equal(calls, 1); assert.ok(picks);
  const rows = [{ key: "sc_max", value: "1,250", unit: "MVA", page: 3 }, { key: "bogus", value: "1", unit: "x", page: 1 }];
  const a = toFacts(rows, "D:\\x\\DNO.pdf");
  assert.deepEqual(a, [{ key: "sc_max", value: "1,250", unit: "MVA", page: 3, file: "DNO.pdf" }]);
  assert.equal(toFacts(rows, "D:\\x\\DNO.pdf", a).length, 1);
  assert.ok(QUANTITIES.every(q => q.sk && q.en));
});
