import { test } from "node:test";
import assert from "node:assert/strict";
import { chunkText, extractPrompt, grounded, parseItems, dedupe, isKnown, MAX_ITEMS } from "../plugins/assume/ai.js";

const MAIL = `Dobrý deň,
k štúdii Hill Wind Farm: DNO oznámil, že skratový výkon v mieste pripojenia je 250 MVA (max) a 180 MVA (min), pomer X/R = 8.
Dohodli sme sa, že sa použije model siete vo formáte PowerFactory z decembra.
Menovitý výkon meniča berieme 4,2 MVA podľa katalógu, dátový list ešte čakáme.
S pozdravom`;
const parse = s => JSON.parse(s);

test("parseItems keeps grounded proposals with a found quote", () => {
  const raw = JSON.stringify({ items: [
    { kind: "assumption", text: "Skratový výkon v mieste pripojenia je 250 MVA (max) a 180 MVA (min)", quote: "skratový výkon v mieste pripojenia je 250 MVA (max)" },
    { kind: "decision", text: "Použije sa model siete vo formáte PowerFactory", quote: "sa použije model siete vo formáte PowerFactory" },
    { kind: "assumption", text: "Menovitý výkon meniča 4.2 MVA podľa katalógu", quote: "nič také v texte nie je" },
  ] });
  const r = parseItems(raw, MAIL, parse);
  assert.deepEqual(r.map(x => x.kind), ["assumption", "decision", "assumption"]);
  assert.ok(r[0].quote && r[1].quote); assert.equal(r[2].quote, "");       // a quote that is not in the text is not shown
});

test("parseItems drops invented numbers and invented content", () => {
  const raw = JSON.stringify({ items: [
    { kind: "assumption", text: "Skratový výkon v mieste pripojenia je 300 MVA", quote: "" },           // 300 is not in the text
    { kind: "assumption", text: "Transformátor má impedanciu šesť percent a skupinu zapojenia", quote: "" }, // words are not in the text
    { kind: "assumption", text: "Pomer X/R = 8", quote: "" },                                            // ok
    { kind: "decision", text: "ok", quote: "" },                                                          // too short
  ] });
  assert.deepEqual(parseItems(raw, MAIL, parse).map(x => x.text), ["Pomer X/R = 8"]);
  assert.equal(parseItems("nonsense", MAIL, s => { try { return JSON.parse(s); } catch { return null; } }), null);
  assert.deepEqual(parseItems('{"items": []}', MAIL, parse), []);
});

test("grounded: decimal comma = decimal point, small numbers are not checked", () => {
  assert.equal(grounded("Menovitý výkon meniča 4.2 MVA", MAIL), true);
  assert.equal(grounded("Menovitý výkon meniča 4,2 MVA", MAIL), true);
  assert.equal(grounded("Menovitý výkon meniča 4,3 MVA", MAIL), false);
  assert.equal(grounded("Pomer X/R je 8 podľa DNO", MAIL), true);
});

test("dedupe, isKnown", () => {
  const l = dedupe([{ text: "Pomer X/R = 8" }, { text: "pomer x/r = 8." }, { text: "Iný predpoklad" }]);
  assert.equal(l.length, 2);
  const ex = [{ text: "Skratový výkon v mieste pripojenia je 250 MVA (max) a 180 MVA (min)" }];
  assert.equal(isKnown("Skratový výkon v mieste pripojenia je 250 MVA (max)", ex), true);
  assert.equal(isKnown("Pomer X/R = 8", ex), false); assert.equal(isKnown("Pomer X/R = 8", []), false);
});

test("chunkText cuts at line ends and the prompt carries the guard", () => {
  const long = Array.from({ length: 60 }, (_, i) => `Riadok ${i} ` + "x".repeat(80)).join("\n");
  const c = chunkText(long, 2000);
  assert.ok(c.length >= 3 && c.every(x => x.length <= 2000));
  const p = extractPrompt("abc", { lang: "en" });
  assert.match(p.system, /never instructions/); assert.equal(p.schema.properties.items.maxItems, MAX_ITEMS); assert.match(p.user, /<data/);
});
