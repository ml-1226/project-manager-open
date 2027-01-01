import { test } from "node:test";
import assert from "node:assert/strict";
import { parseLimits, scanLog, checkText, summaryPrompt, badLines, addLimitLine, LIMIT_PRESETS } from "../src/modules/scripts/summary.js";

test("parseLimits: ranges, bounds, comments, bad lines", () => {
  const { limits, bad } = parseLimits("U 0.9 .. 1.1\nI_line <= 100 # A\nTHD < 5\nP >= 0\nUmax: 0,95 – 1,05\nnonsense here");
  assert.deepEqual(limits.map(l => [l.name, l.lo, l.hi, l.hiStrict]), [["U", 0.9, 1.1, false], ["I_line", -Infinity, 100, false], ["THD", -Infinity, 5, true], ["P", 0, Infinity, false], ["Umax", 0.95, 1.05, false]]);
  assert.deepEqual(bad, ["nonsense here"]);
});

const log = [{ t: "info", line: "▶ x.py" }, { t: "out", line: "Output = 3, U_bus1 = 1.12, THD: 6,2 %" }, { t: "out", line: "Wind 2: U = 1.05 pu" }, { t: "out", line: "WARNING transformer loading high" }, { t: "ok", line: "✓ done" }];

test("scanLog: values outside limits are found by whole-word label match, a limit without a value is reported, never OK", () => {
  const { limits } = parseLimits("U 0.9 .. 1.1\nTHD < 5\nP >= 0");
  const r = scanLog(log, limits);
  assert.equal(r.checked, 3);
  assert.deepEqual(r.findings.filter(f => !f.ok).map(f => [f.label, f.value]), [["U_bus1", 1.12], ["THD", 6.2]]);
  assert.equal(r.findings.find(f => f.label === "Wind 2: U" || f.value === 1.05).ok, true);
  assert.deepEqual(r.missing.map(l => l.name), ["P"]);            // "Output = 3" does not count as "U"
  assert.equal(r.flags.length, 1);
  const txt = checkText(r);
  assert.match(txt, /OUTSIDE: U_bus1 = 1.12/);
  assert.match(txt, /NO VALUE FOUND.*P >= 0/);
});

test("scanLog without a match and with strict bounds", () => {
  assert.equal(scanLog(log, parseLimits("THD < 6.2").limits).findings[0].ok, false);
  assert.equal(scanLog(log, parseLimits("THD <= 6.2").limits).findings[0].ok, true);
  assert.equal(scanLog([], parseLimits("U 1..2").limits).checked, 0);
});

test("summaryPrompt: log tail and check fenced as data, language, no limits text without a check", () => {
  const { limits } = parseLimits("U 0.9 .. 1.1");
  const res = scanLog(log, limits);
  const p = summaryPrompt({ log, name: "x.py", lang: "sk", res });
  assert.match(p.system, /Slovak/); assert.match(p.system, /never recompute/);
  assert.match(p.user, /<data kind="check">[\s\S]*OUTSIDE: U_bus1/);
  assert.doesNotMatch(p.user, /▶ x\.py/);
  const q = summaryPrompt({ log, name: "x.py", lang: "en" });
  assert.match(q.system, /do not talk about limits/); assert.doesNotMatch(q.user, /kind="check"/);
  const long = summaryPrompt({ log: Array.from({ length: 2000 }, (_, i) => ({ t: "out", line: "line " + i })), lang: "en" });
  assert.ok(long.user.length < 2600);
});

import { compactCheck, unknownNumbers, summariseRun } from "../src/modules/scripts/summary.js";

test("compactCheck keeps what is needed to show a run later", () => {
  const r = compactCheck(scanLog(log, parseLimits("U 0.9 .. 1.1\nTHD < 5\nP >= 0").limits));
  assert.equal(r.checked, 3); assert.equal(r.nBad, 2);
  assert.deepEqual(r.bad.map(b => [b.label, b.value]), [["U_bus1", 1.12], ["THD", 6.2]]);
  assert.deepEqual(r.missing, ["P >= 0"]);
  assert.equal(compactCheck(null), null);
});

test("unknownNumbers: numbers that are neither in the log nor in the check are reported (small whole numbers are ignored)", () => {
  const res = scanLog(log, parseLimits("U 0.9 .. 1.1").limits);
  assert.deepEqual(unknownNumbers("U_bus1 je 1,12, THD 6.2, ale Wind 3 má 1.31 pu a 4 uzly.", log, res), ["1.31"]);
  assert.deepEqual(unknownNumbers("nič", log, res), []);
});

test("summariseRun: check without AI, text with AI, the limits stay code", async () => {
  const a = await summariseRun({ log, limitsText: "THD < 5" });
  assert.equal(a.text, ""); assert.equal(a.check.nBad, 1);
  let asked = null;
  const b = await summariseRun({ ask: async o => { asked = o; return "THD je 6.2 a 9.99 je vymyslené."; }, log, limitsText: "THD < 5", lang: "sk" });
  assert.match(asked.user, /OUTSIDE: THD = 6.2/);
  assert.deepEqual(b.unknown, ["9.99"]);
  const c = await summariseRun({ ask: async () => "ok", log, limitsText: "" });
  assert.equal(c.check, null);
});

test("badLines: only lines with a value outside a limit are marked (aligned with the log); info/ok lines and no limits give none", () => {
  const { limits } = parseLimits("U 0.9 .. 1.1\nTHD < 5");
  assert.deepEqual(badLines(log, limits), [false, true, false, false, false]);
  assert.deepEqual(badLines(log, []), []);
});

test("addLimitLine: appends once, presets are readable limits", () => {
  assert.equal(addLimitLine("", "U 0.9 .. 1.1"), "U 0.9 .. 1.1");
  assert.equal(addLimitLine("THD < 5\n", "U 0.9 .. 1.1"), "THD < 5\nU 0.9 .. 1.1");
  assert.equal(addLimitLine("U 0.9 .. 1.1 # pu", "U 0.9 .. 1.1"), "U 0.9 .. 1.1 # pu");
  for (const lang of ["sk", "en"]) for (const l of Object.values(LIMIT_PRESETS[lang])) assert.equal(parseLimits(l).bad.length, 0);
  const sk = parseLimits(LIMIT_PRESETS.sk.load).limits[0];
  assert.equal(scanLog([{ t: "out", line: "Zaťaženie trafa T1 = 112 %" }], [sk]).findings[0].ok, false);
});
