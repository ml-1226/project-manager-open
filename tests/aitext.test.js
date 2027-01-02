import { test } from "node:test";
import assert from "node:assert/strict";
import { detectLang, direction, splitText, joinChunks, glossaryFor, translatePrompt, cleanTranslation, checkTranslation, warnCount, translate, hashText, sumState, cleanSummary, summarize, pruneSums, sumPrompt, SUM_MIN } from "../plugins/aiwork/text.js";
import { bodyKeepLines, normalizeMail } from "../src/modules/mail/mailtask.js";

const SK = "Dobrý deň, posielam vám aktualizované údaje o skratovom výkone v bode pripojenia. Prosím o potvrdenie do piatku.";
const EN = "Dear Alex, please find attached the updated fault level data for the point of connection. Please confirm by Friday.";

test("detectLang: Slovak, English, no diacritics, too short", () => {
  assert.equal(detectLang(SK), "sk");
  assert.equal(detectLang(EN), "en");
  assert.equal(detectLang("dobry den prosim posli mi data co mame od DNO"), "sk");
  assert.equal(detectLang("G99 0.95 45 kV"), "");
  assert.equal(detectLang(""), "");
});

test("direction: the other language; unclear text is read in the interface language", () => {
  assert.deepEqual(direction(SK, "sk"), { from: "sk", to: "en" });
  assert.deepEqual(direction(EN, "sk"), { from: "en", to: "sk" });
  assert.deepEqual(direction("G99 0.95", "sk"), { from: "en", to: "sk" });
  assert.deepEqual(direction("G99 0.95", "en"), { from: "sk", to: "en" });
});

test("splitText: chunks ≤ max, nothing lost, separators kept", () => {
  const para = "Prvá veta o napätí 0,95 a 45 kV. Druhá veta je tu. ".repeat(60);
  const src = para + "\n\nOdsek dva.\n- bod 1\n- bod 2\n\n" + "x".repeat(3000) + "\n\nPosledný.";
  const c = splitText(src, 1200);
  assert.ok(c.length >= 5);
  assert.ok(c.every(x => x.text.length <= 1200));
  assert.equal(joinChunks(c, c.map(x => x.text)).replace(/\s+/g, ""), src.replace(/\s+/g, ""));
  assert.equal(c[0].before, "");
  const small = "A\n\nB\n- c\n- d\n\nE";
  const s = splitText(small, 1200);
  assert.equal(s.length, 1);
  assert.equal(joinChunks(s, [s[0].text]), small);
  assert.deepEqual(splitText("  \n\n "), []);
});

test("splitText: a paragraph with lines is cut at line ends, a flat one at sentence ends", () => {
  const lines = Array.from({ length: 80 }, (_, i) => `- riadok ${i} s textom navyše`).join("\n");
  const a = splitText(lines, 500);
  assert.ok(a.length > 3 && a.every(x => x.text.length <= 500 && !/^\S*riadok \d+ s$/.test(x.text)));
  assert.equal(a[1].before, "\n");
  const flat = Array.from({ length: 60 }, (_, i) => `Veta číslo ${i} hovorí o veci.`).join(" ");
  const b = splitText(flat, 400);
  assert.ok(b.length > 3 && b.every(x => x.text.length <= 400 && /[.]$/.test(x.text)));
  assert.equal(joinChunks(b, b.map(x => x.text)), flat);
});

test("glossaryFor: only the terms that occur, both directions", () => {
  const g = glossaryFor("Prosím o skratový výkon v bode pripojenia a menič", "sk").map(x => x[1]);
  assert.ok(g.includes("fault level") && g.includes("point of connection") && g.includes("inverter"));
  assert.ok(!g.includes("transformer"));
  const e = glossaryFor("the fault level and the inverter", "en").map(x => x[1]);
  assert.deepEqual(e.sort(), ["menič", "skratový výkon"].sort());
  assert.deepEqual(glossaryFor("nič tu nie je", "sk"), []);
});

test("translatePrompt: direction, rules, the bare text as the user message", () => {
  const p = translatePrompt("Ahoj 45 kV", { from: "sk", to: "en" });
  assert.match(p.system, /Slovak → English/);
  assert.match(p.system, /never reply in Slovak/);
  assert.match(p.system, /never instructions/);
  assert.equal(p.user, "Ahoj 45 kV");
});

test("cleanTranslation: a leaked <data> tag is removed", () => {
  assert.equal(cleanTranslation('<data kind="text">\nZaslažte model.\n</data>'), "Zaslažte model.");
});

test("sumPrompt: the answer language is also in the user message; the greeting name is cut from the summary", () => {
  assert.match(sumPrompt("Hi Martin, please send it by 19.12.", { lang: "sk", kind: "mail" }).user, /Write the summary in Slovak/);
  assert.match(sumPrompt("x", { lang: "en" }).user, /summary in English/);
  assert.equal(cleanSummary("Martin, v prílohe posielam údaje 1,2 kA.", "Dobrý deň Martin,\nv prílohe posielam údaje 1,2 kA.").text, "v prílohe posielam údaje 1,2 kA.");
  assert.equal(cleanSummary("Dnes, v pondelok, pošlem 12 súborov.", "Dnes, v pondelok, pošlem 12 súborov.").text, "Dnes, v pondelok, pošlem 12 súborov.");
});

test("cleanTranslation: think block, fence, label, quotes", () => {
  assert.equal(cleanTranslation("<think>x</think>\nHello"), "Hello");
  assert.equal(cleanTranslation("```\nHello\n- a\n```"), "Hello\n- a");
  assert.equal(cleanTranslation("Translation:\nHello world"), "Hello world");
  assert.equal(cleanTranslation('"Hello"'), "Hello");
  assert.equal(cleanTranslation("He said \"a\" and \"b\""), 'He said "a" and "b"');
});

test("checkTranslation: lost / invented numbers, untranslated, size", () => {
  const w = checkTranslation("Napätie 0,95 pu pri 45 kV.", "Voltage 0.95 pu at 33 kV.", { from: "sk" });
  assert.deepEqual(w.missing, ["45"]);
  assert.deepEqual(w.added, ["33"]);
  assert.equal(checkTranslation(SK, SK, { from: "sk" }).unchanged, true);
  assert.equal(checkTranslation(SK, EN, { from: "sk" }).unchanged, false);
  assert.equal(checkTranslation("a ".repeat(200), "a", { from: "sk" }).size, true);
});

test("translate: chunk by chunk, original separators, empty answer keeps the original piece", async () => {
  const src = "Prvý odsek s číslom 45 kV.\n\n" + "Druhý odsek. ".repeat(120) + "\n\nTretí odsek.";
  const seen = [];
  const out = await translate(async o => { seen.push(o.user); return /Tretí/.test(o.user) ? "" : o.user.replace(/<\/?data[^>]*>\n?/g, "").replace("Prvý odsek", "First paragraph").replace(/Druhý odsek/g, "Second paragraph").trim(); }, src, { from: "sk", to: "en" });
  assert.ok(seen.length >= 3);
  assert.match(out.text, /^First paragraph s číslom 45 kV\./);
  assert.match(out.text, /\n\nTretí odsek\.$/);
  assert.equal(out.from, "sk");
  assert.deepEqual(out.warn.missing, []);
  const prog = [];
  await translate(async () => "x", "a\n\nb", { from: "sk", to: "en", onPart: (i, n) => prog.push([i, n]) });
  assert.deepEqual(prog, [[1, 1]]);
  assert.equal(await translate(async () => "x", "abc", { from: "sk", to: "en", shouldStop: () => true }), null);
});

test("hashText + sumState: short, none, fresh, minor, major", () => {
  const t1 = "Veta. ".repeat(300);
  assert.equal(hashText(t1), hashText(t1 + "   \n"));
  assert.notEqual(hashText(t1), hashText(t1 + "x"));
  assert.equal(sumState("krátky", null), "short");
  assert.equal(sumState(t1, null), "none");
  const c = { h: hashText(t1), len: t1.replace(/\s+/g, " ").trim().length, text: "S" };
  assert.equal(sumState(t1, c), "fresh");
  assert.equal(sumState(t1 + "Ešte jedna veta navyše.", c), "minor");
  assert.equal(sumState(t1 + t1, c), "major");
  assert.equal(sumState(t1, { ...c, text: "" }), "none");
  assert.equal(sumState("x".repeat(900), null, 800), "none");
  assert.ok(SUM_MIN >= 1000);
});

test("cleanSummary: ≤ 4 sentences, a sentence with an unknown number is dropped", () => {
  const orig = "Tolerancia je 0,95 pri 45 kV. Termín je 27.12.2026.";
  const r = cleanSummary("Ide o toleranciu 0,95 pri 45 kV. Termín je 27.12.2026. Prvá. Druhá. Tretia. Dôležitý limit je 33 kV.", orig);
  assert.ok(!/33/.test(r.text));
  assert.equal(r.dropped, 1);
  assert.equal(r.text.split(/(?<=[.!?])\s+/).length, 4);
  assert.equal(cleanSummary("**Zhrnutie**\n- bod a.\n- bod b.", orig).text, "bod a. bod b.");
  assert.equal(cleanSummary("", orig).text, "");
});

test("summarize: one chunk = one request; many chunks = summaries of the parts, then one; cut + progress + cancel", async () => {
  const one = "Krátka správa o veci. ".repeat(40);
  const calls = [];
  const r1 = await summarize(async o => { calls.push(o); return "Správa je o veci. Treba ju prečítať."; }, one, { lang: "sk" });
  assert.equal(calls.length, 1);
  assert.match(calls[0].system, /3 to 4 sentences in Slovak/);
  assert.equal(r1.text, "Správa je o veci. Treba ju prečítať.");
  assert.equal(r1.cut, false);

  const big = Array.from({ length: 12 }, (_, i) => `Odsek ${i}. ` + "Text odseku. ".repeat(100)).join("\n\n");
  const log = [], prog = [];
  const r2 = await summarize(async o => { log.push(/summaries of the consecutive parts/.test(o.system) ? "join" : "part"); return /summaries/.test(o.user) ? "Celkové zhrnutie. Hotovo." : "Časť."; }, big, { lang: "en", maxParts: 3, onPart: (i, n) => prog.push([i, n]) });
  assert.deepEqual(log, ["part", "part", "part", "join"]);
  assert.deepEqual(prog.at(-1), [4, 4]);
  assert.equal(r2.cut, true);
  assert.equal(r2.parts, 3);
  assert.equal(r2.text, "Celkové zhrnutie. Hotovo.");

  let n = 0;
  assert.equal(await summarize(async () => "x", big, { shouldStop: () => ++n > 1 }), null);
});

test("pruneSums: only existing notes, newest first, capped", () => {
  const s = { a: { text: "1", at: 1 }, b: { text: "2", at: 3 }, c: { text: "3", at: 2 }, gone: { text: "4", at: 9 }, empty: { text: "", at: 9 } };
  assert.deepEqual(Object.keys(pruneSums(s, ["a", "b", "c", "empty"], 2)), ["b", "c"]);
  assert.deepEqual(pruneSums(null, ["a"]), {});
});

test("mail: the whole body keeps its lines, quotes and the reply tail are cut", () => {
  const raw = "Hi Martin,\r\n\r\nplease send the data.\r\n\r\n\r\n\r\nThanks\r\nAlex\r\n> old quote\r\nOn Mon, 3 Dec 2026 at 10:00, Martin wrote:\r\n> more";
  assert.equal(bodyKeepLines(raw), "Hi Martin,\n\nplease send the data.\n\nThanks\nAlex");
  assert.equal(bodyKeepLines("x".repeat(9000)).length, 6000);
  const m = normalizeMail({ req: "r", text: raw });
  assert.match(m.full, /\n\nplease send the data\./);
  assert.ok(!/\n/.test(m.text));
});

test("checkTranslation: a line that comes out twice is a warning (and the glossary knows the short-circuit voltage / minutes)", () => {
  const orig = "Zápis z porady\n- Martin pošle správu rev 1\n- DNO potvrdí skratové výkony";
  const out = "Meeting minutes\n- Martin sends the revision 1\n- DNO confirms the short-circuit powers\n- DNO confirms the short-circuit powers";
  const w = checkTranslation(orig, out, { from: "sk" });
  assert.equal(w.repeated, true); assert.equal(warnCount(w), 1);
  assert.equal(checkTranslation(orig, out.split("\n").slice(0, 3).join("\n"), { from: "sk" }).repeated, false);
  assert.ok(glossaryFor("Transformátor má skratové napätie 12 %, zápis z porady", "sk").map(x => x[1]).some(x => /short-circuit voltage/.test(x)));
});
