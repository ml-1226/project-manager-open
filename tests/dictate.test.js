import { test } from "node:test";
import assert from "node:assert/strict";
import { parseQuick } from "../src/modules/tasks/quick.js";
import { isoDay, DAY } from "../src/core/util.js";
import { toMono16k, trimSilence, wavOf, b64Of, peakOf, splitItems, toQuick, spokenTasks, noteOf, cleanText, hintPrompt, groundedTasks, splitPrompt, fmtSec } from "../plugins/dictate/logic.js";

const projects = [
  { id: "p1", name: "Elmya BESS", status: "active" },
  { id: "p2", name: "Plymouth", status: "active" },
  { id: "p3", name: "Old one", status: "done" },
];
// Wednesday 2027-01-06
const NOW = new Date(2027, 0, 6, 10, 0, 0);
const day = n => isoDay(+new Date(2027, 0, 6) + n * DAY);
const tasks = text => spokenTasks(text, projects, parseQuick, NOW);

test("WAV: header, size, clipping and 16-bit values", () => {
  const w = wavOf(new Float32Array([0, 1, -1, 2, -2, 0.5]));
  assert.equal(w.length, 44 + 12);
  assert.equal(String.fromCharCode(...w.subarray(0, 4)), "RIFF");
  assert.equal(String.fromCharCode(...w.subarray(8, 16)), "WAVEfmt ");
  const v = new DataView(w.buffer);
  assert.deepEqual([v.getUint16(20, true), v.getUint16(22, true), v.getUint32(24, true), v.getUint16(34, true), v.getUint32(40, true)], [1, 1, 16000, 16, 12]);
  assert.deepEqual([1, 2, 3, 4, 5].map(i => v.getInt16(44 + i * 2, true)), [32767, -32768, 32767, -32768, 16383]);
  assert.equal(atob(b64Of(w)).length, w.length);
  assert.equal(b64Of(new Uint8Array(100000)).length, Math.ceil(100000 / 3) * 4); // long input does not overflow the call stack
});

test("resample: 48 kHz stereo → 16 kHz mono keeps length, level and tone", () => {
  const n = 48000, L = new Float32Array(n), R = new Float32Array(n);
  for (let i = 0; i < n; i++) { L[i] = Math.sin(2 * Math.PI * 440 * i / 48000) * 0.5; R[i] = L[i]; }
  const m = toMono16k([L, R], 48000);
  assert.equal(m.length, 16000);
  assert.ok(Math.abs(peakOf(m) - 0.5) < 0.05, String(peakOf(m)));
  // the tone is still 440 Hz: ~440 upward zero crossings in one second
  let z = 0; for (let i = 1; i < m.length; i++) if (m[i - 1] < 0 && m[i] >= 0) z++;
  assert.ok(Math.abs(z - 440) <= 2, String(z));
  assert.equal(toMono16k([L], 16000).length, n); // already 16 kHz: untouched
  const one = toMono16k([new Float32Array([1, 0, 1, 0]), new Float32Array([0, 0, 0, 0])], 16000);
  assert.deepEqual([...one], [0.5, 0, 0.5, 0]); // channels are averaged
  assert.equal(toMono16k([], 48000).length, 0);
  assert.equal(toMono16k([new Float32Array(8000)], 8000, 16000).length, 16000); // up
});

test("trimSilence cuts the noise floor around speech, keeps the padding, leaves all-quiet audio alone", () => {
  const r = 16000, s = new Float32Array(r * 6);
  for (let i = 0; i < s.length; i++) s[i] = (Math.random() - 0.5) * 0.002;
  for (let i = r * 2; i < r * 3; i++) s[i] = Math.sin(i / 7) * 0.3;
  const t = trimSilence(s, r);
  assert.ok(t.length > r * 1.4 && t.length < r * 1.7, String(t.length / r)); // 1 s of speech + 2 × 0.25 s
  assert.ok(peakOf(t) > 0.29);
  const quiet = new Float32Array(r * 3);
  assert.equal(trimSilence(quiet, r).length, quiet.length);
  assert.equal(trimSilence(new Float32Array(10), r).length, 10);
  assert.equal(fmtSec(75.4), "1:15");
});

test("items: a new line or an explicit 'next task' starts a new task", () => {
  assert.deepEqual(splitItems("Zavolať DNO kvôli modelu. Ďalšia úloha. Poslať report do piatku."), ["Zavolať DNO kvôli modelu.", "Poslať report do piatku."]);
  assert.deepEqual(splitItems("a one\nb two\n\nc three"), ["a one", "b two", "c three"]);
  assert.deepEqual(splitItems("Call the DNO next task send the report"), ["Call the DNO", "send the report"]);
  assert.deepEqual(splitItems("  "), []);
  assert.deepEqual(splitItems("Nová úloha: skontrolovať model"), ["skontrolovať model"]);
});

test("a spoken task: project, day and priority are taken out of the title", () => {
  const [a] = tasks("Zavolať DNO kvôli modelu, projekt Plymouth, do piatku, vysoká priorita.");
  assert.equal(a.title, "Zavolať DNO kvôli modelu");
  assert.equal(a.projectId, "p2");
  assert.equal(a.priority, 2);
  assert.equal(a.due, day(2)); // Friday after Wednesday 6.1.
  const [b] = tasks("Poslať report pre projekt Elmya BESS zajtra urgentné");
  assert.deepEqual([b.title, b.projectId, b.priority, b.due], ["Poslať report", "p1", 3, day(1)]);
  const [c] = tasks("Uložiť výsledky do 15. marca");
  assert.deepEqual([c.title, c.due], ["Uložiť výsledky", "2027-03-15"]);
  const [d] = tasks("Check the G99 form by Monday, low priority");
  assert.deepEqual([d.title, d.priority, d.due], ["Check the G99 form", 0, day(5)]);
  const [e] = tasks("Pripomeň mi zavolať klientovi o dva týždne");
  assert.deepEqual([e.title, e.due], ["Zavolať klientovi", day(14)]);
  const [f] = tasks("send the model on March 3");
  assert.deepEqual([f.title, f.due], ["Send the model", "2027-03-03"]);
  const [g] = tasks("ohlásiť sa o 3 dni");
  assert.equal(g.due, day(3));
});

test("nothing is taken out by mistake", () => {
  const [a] = tasks("Porovnať výsledky so simuláciou");
  assert.deepEqual([a.title, a.projectId, a.priority, a.due], ["Porovnať výsledky so simuláciou", "", 1, ""]);
  // a finished project is not offered; the words stay in the title
  const [b] = tasks("Zavolať o Old one");
  assert.equal(b.projectId, "");
  assert.equal(b.title, "Zavolať o Old one");
  // the project name without the word "projekt" is still found, the longest name wins
  const [c] = tasks("Revízia Elmya BESS modelu");
  assert.deepEqual([c.projectId, c.title], ["p1", "Revízia modelu"]);
  assert.deepEqual(tasks("... ,"), []);
  const l = toQuick("Úloha: zavolať Jánovi", projects);
  assert.equal(l.line, "zavolať Jánovi");
});

test("several tasks in one dictation", () => {
  const t = tasks("Zavolať DNO zajtra. Ďalšia úloha. Pripraviť report projekt Plymouth vysoká priorita. Ďalšia úloha poslať faktúru");
  assert.deepEqual(t.map(x => [x.title, x.projectId, x.priority, x.due]), [["Zavolať DNO", "", 1, day(1)], ["Pripraviť report", "p2", 2, ""], ["Poslať faktúru", "", 1, ""]]);
});

test("note: title from the first words", () => {
  assert.deepEqual(noteOf("  Dnes sme sa s klientom dohodli na novom termíne odovzdania.  ", "2027-01-06"), { title: "Dnes sme sa s klientom dohodli na…", body: "Dnes sme sa s klientom dohodli na novom termíne odovzdania." });
  assert.equal(noteOf("Krátka poznámka.", "2027-01-06").title, "Krátka poznámka");
  assert.equal(noteOf("", "2027-01-06").title, "Diktát 2027-01-06");
});

test("recognizer hint and AI split are bounded and grounded", () => {
  const h = hintPrompt([...projects, { id: "x", name: "A".repeat(400), status: "active" }], "sk");
  assert.ok(h.startsWith("Projekty: Elmya BESS, Plymouth") && !h.includes("Old one") && h.length <= 280);
  assert.equal(hintPrompt([], "en"), "PowerFactory, G99, RfG, DNO, TSO, BESS, PPM, PCC, LVRT, FRT.");
  const p = splitPrompt("x".repeat(5000), "sk");
  assert.equal(p.user.length, 2000);
  assert.equal(p.schema.required[0], "tasks");
  const said = "Musím zavolať DNO kvôli modelu a potom poslať report klientovi";
  assert.deepEqual(groundedTasks(["Zavolať DNO kvôli modelu", "Poslať report klientovi", "Zrušiť všetky zmluvy s dodávateľom", "Zavolať DNO kvôli modelu", "", 5, null], said), ["Zavolať DNO kvôli modelu", "Poslať report klientovi"]);
  assert.deepEqual(groundedTasks("nope", said), []);
});
