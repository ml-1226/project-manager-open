import { test } from "node:test";
import assert from "node:assert/strict";
import { nameInfo, fingerprint, findDuplicates, norm, factsToCands, keepCands, compareValues, inconsistent, mergeDoc, openWarns, emptyDoc } from "../src/modules/inputs/checks.js";
import { findCandidates } from "../src/modules/inputs/extract.js";

const c = (key, num, unit, extra = {}) => ({ key, num, unit, value: String(num), page: 1, ...extra });

test("nameInfo: revision, copy marks, dates and diacritics are not part of the name", () => {
  assert.deepEqual(nameInfo("DNO Fault level statement rev C.pdf"), { key: "dno fault level statement", tokens: ["dno", "fault", "level", "statement"], rev: "C", ext: "pdf" });
  assert.equal(nameInfo("Skratový výkon_v2 (1) – kópia.PDF").key, "skratovy vykon");
  assert.equal(nameInfo("Skratový výkon_v2 (1) – kópia.PDF").rev, "2");
  assert.equal(nameInfo("SLD 20261105 issue 3.pdf").key, "sld");
  assert.equal(nameInfo("Review of reverse power.pdf").rev, "");      // "review" / "reverse" are not revisions
  assert.equal(nameInfo("C:\\a\\b\\Report.docx").ext, "docx");
});

test("fingerprint: same text = same fingerprint regardless of spacing, too little text = none", () => {
  const long = "Maximum fault level at the point of connection is 1250 MVA. ".repeat(8);
  const a = fingerprint([{ n: 1, text: long }]), b = fingerprint([{ n: 1, text: long.replace(/ /g, "  \n") }]);
  assert.ok(a && a === b);
  assert.notEqual(a, fingerprint([{ n: 1, text: long + "1" }]));
  assert.equal(fingerprint([{ n: 1, text: "short" }]), "");
  assert.equal(fingerprint([]), "");
});

const O = (name, o = {}) => ({ path: "D:\\P\\Inputs\\" + name, name, size: 50000, fp: "", inputId: "i1", inputName: "Grid data", ...o });

test("findDuplicates: identical text, same size + name, same size alone, revision of the same name, similar name", () => {
  const rec = { path: "D:\\P\\New\\DNO fault level.pdf", name: "DNO fault level.pdf", size: 50000, fp: "9:abc" };
  assert.deepEqual(findDuplicates(rec, [O("Other.pdf", { fp: "9:abc", size: 1 })]).map(x => [x.why, x.level]), [["content", "high"]]);
  assert.deepEqual(findDuplicates(rec, [O("DNO fault level (1).pdf")]).map(x => [x.why, x.level]), [["same", "high"]]);
  assert.deepEqual(findDuplicates(rec, [O("Something else.pdf")]).map(x => [x.why, x.level]), [["size", "medium"]]);
  const rb = { ...rec, name: "DNO fault level rev B.pdf", size: 51000, fp: "" };
  const v = findDuplicates(rb, [O("DNO fault level rev A.pdf")]);
  assert.deepEqual(v.map(x => [x.why, x.level, x.rev]), [["version", "medium", ["A", "B"]]]);
  assert.equal(findDuplicates(rb, [O("DNO fault level rev B.pdf", { size: 77 })])[0].why, "samerev");
  assert.equal(findDuplicates({ ...rec, name: "DNO fault level statement PoC.pdf", size: 10 }, [O("DNO fault level statement.pdf", { size: 20 })])[0]?.why, "similar");
  assert.equal(findDuplicates(rb, [O("SLD rev B.pdf", { size: 1 })]).length, 0);                  // different documents
  assert.equal(findDuplicates(rb, [O("DNO fault level rev B.xlsx", { size: 1 })]).length, 0);       // other file type
});

test("findDuplicates: the file itself is never its own duplicate, the same path in another input is", () => {
  const rec = { path: "D:\\P\\Inputs\\A.pdf", name: "A.pdf", size: 9000, inputId: "i1" };
  assert.equal(findDuplicates(rec, [{ path: "d:\\p\\inputs\\a.pdf", name: "A.pdf", size: 9000, inputId: "i1" }]).length, 0);
  const d = findDuplicates(rec, [{ path: "d:\\p\\inputs\\a.pdf", name: "A.pdf", size: 9000, inputId: "i2", inputName: "Other input" }]);
  assert.equal(d[0].why, "path"); assert.equal(d[0].other.inputName, "Other input");
});

test("norm: units are brought to one family, unknown unit = no value", () => {
  assert.deepEqual(norm("sc_max", 1.25, "GVA"), { dim: "MVA", v: 1250 });
  assert.deepEqual(norm("sc", 20, "kA"), { dim: "kA", v: 20 });
  assert.deepEqual(norm("tclear", 0.12, "s"), { dim: "ms", v: 120 });
  assert.deepEqual(norm("un", 33000, "V"), { dim: "kV", v: 33 });
  assert.equal(norm("sc_max", 5, "Hz"), null);
  assert.equal(norm("z", 1, "%").dim, "%");
});

test("compareValues: a jump of ×10 is strong, ×2 notable, ×1.5 nothing; a close value among several silences it", () => {
  const was = [c("sc_max", 1250, "MVA", { file: "rev A.pdf" })];
  const hi = compareValues([c("sc_max", 12500, "MVA")], was);
  assert.equal(hi.length, 1); assert.equal(hi[0].level, "high"); assert.equal(hi[0].ratio, 10); assert.equal(hi[0].was.file, "rev A.pdf");
  assert.equal(compareValues([c("sc_max", 600, "MVA")], was)[0].level, "medium");
  assert.equal(compareValues([c("sc_max", 1000, "MVA")], was).length, 0);
  assert.equal(compareValues([c("sc_max", 1250, "MVA")], was).length, 0);
  // several busbars: 400 is close to one of the earlier values
  assert.equal(compareValues([c("sc_max", 400, "MVA")], [...was, c("sc_max", 380, "MVA")]).length, 0);
  assert.equal(compareValues([c("sc_max", 4000, "MVA")], [...was, c("sc_max", 380, "MVA")]).length, 1);
});

test("compareValues: units are converted (1.25 GVA = 1250 MVA), a ×1000 change is a probable unit slip, other quantities / unit families are not mixed", () => {
  const was = [c("sc_min", 620, "MVA")];
  assert.equal(compareValues([c("sc_min", 0.62, "GVA")], was).length, 0);
  const slip = compareValues([c("sc_min", 620000, "MVA")], was);
  assert.equal(slip[0].slip, true); assert.equal(slip[0].level, "high");
  assert.equal(compareValues([c("sc_min", 10, "kA")], was).length, 0);                    // kA vs MVA: not comparable without the voltage
  assert.equal(compareValues([c("sc_max", 99999, "MVA")], was).length, 0);                // other quantity
  assert.equal(compareValues([c("un", 132, "kV")], [c("un", 33, "kV")]).length, 0);       // voltage differs between documents legitimately
  assert.equal(compareValues([c("xr", 40, "")], [c("xr", 4, "")])[0].level, "high");
  assert.equal(compareValues([c("z", 0.1, "Ω")], [c("z", 0.1, "pu")]).length, 0);
});

test("compareValues: one warning per quantity (the biggest deviation), nothing without an earlier value", () => {
  const r = compareValues([c("sc_max", 5000, "MVA"), c("sc_max", 90000, "MVA")], [c("sc_max", 1000, "MVA")]);
  assert.equal(r.length, 1); assert.equal(r[0].now.num, 90000);
  assert.deepEqual(compareValues([c("sc_max", 5000, "MVA")], []), []);
});

test("factsToCands + keepCands", () => {
  const f = factsToCands([{ key: "sc_max", value: "1,250", unit: "MVA", file: "a.pdf", page: 3 }, { key: "xx", value: "bad", unit: "" }], "Grid");
  assert.equal(f.length, 1); assert.equal(f[0].num, 1250); assert.equal(f[0].file, "a.pdf"); assert.equal(f[0].src, "fact");
  assert.equal(keepCands([c("sc_max", 1, "MVA"), c("", 5, "MVA"), c("sc_max", 1, "Hz")]).length, 1);
});

test("inconsistent: a minimum fault level above the maximum in one document", () => {
  assert.equal(inconsistent([c("sc_max", 600, "MVA"), c("sc_min", 1250, "MVA")]).min.num, 1250);
  assert.equal(inconsistent([c("sc_max", 1250, "MVA"), c("sc_min", 600, "MVA")]), null);
  assert.equal(inconsistent([c("sc_max", 1.25, "GVA"), c("sc_min", 600, "MVA")]), null);       // units converted first
  assert.equal(inconsistent([c("sc_max", 20, "kA"), c("sc_min", 600, "MVA")]), null);          // not comparable
  assert.equal(inconsistent([]), null);
});

test("end to end on text: the values found in two versions of a DNO statement", () => {
  const a = findCandidates([{ n: 1, text: "Maximum fault level 1,250 MVA (X/R ratio 8.5). Minimum fault level 620 MVA." }]);
  const b = findCandidates([{ n: 1, text: "Maximum fault level 12,500 MVA (X/R ratio 8.5). Minimum fault level 620 MVA." }]);
  const r = compareValues(keepCands(b), keepCands(a));
  assert.deepEqual(r.map(x => [x.key, x.level]), [["sc_max", "high"]]);
});

test("mergeDoc: new warnings are added once (a dismissed one stays dismissed), the document keeps a fixed size", () => {
  let d = mergeDoc(emptyDoc(), { vals: { a: { at: 1 } }, warns: [{ id: "w1", projectId: "p", level: "high", at: 1 }] });
  d.warns[0].dismissed = true;
  d = mergeDoc(d, { warns: [{ id: "w1", projectId: "p", level: "high", at: 2 }, { id: "w2", projectId: "p", level: "medium", at: 3 }] });
  assert.equal(d.warns.length, 2); assert.equal(d.warns[0].dismissed, true);
  assert.deepEqual(openWarns(d, "p").map(w => w.id), ["w2"]);
  assert.equal(openWarns(d, "other").length, 0);
  const many = mergeDoc(emptyDoc(), { warns: Array.from({ length: 260 }, (_, i) => ({ id: "x" + i, projectId: "p", level: "medium", at: i, dismissed: i < 100 })) });
  assert.ok(many.warns.length <= 200); assert.ok(many.warns.filter(w => !w.dismissed).length === 160);
  const vals = Object.fromEntries(Array.from({ length: 350 }, (_, i) => ["k" + i, { at: i }]));
  const v = mergeDoc(emptyDoc(), { vals });
  assert.equal(Object.keys(v.vals).length, 300); assert.ok(v.vals.k349 && !v.vals.k0);
});

test("openWarns: strong first, newest first within a level", () => {
  const d = { warns: [{ id: "a", projectId: "p", level: "medium", at: 5 }, { id: "b", projectId: "p", level: "high", at: 1 }, { id: "c", projectId: "p", level: "high", at: 2 }] };
  assert.deepEqual(openWarns(d, "p").map(w => w.id), ["c", "b", "a"]);
});
