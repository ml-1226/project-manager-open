import { test } from "node:test";
import assert from "node:assert/strict";
import { rankByWords, fitOptions, combine } from "../src/core/suggest.js";
import { droppedFiles, destOptions, ruleDest, ruleProject, planFiles, destSpec, projectSpec, groupPlan, inputPatch, docPatch, newInput, parseEml, nameOf, extOf } from "../plugins/dropsort/logic.js";
import { sortPrompt, parseSort } from "../src/modules/ai/sort.js";

const data = {
  projects: [
    { id: "p1", name: "Hill Wind Farm", client: "Acme", status: "active", folderPath: "D:\\Projects\\Hill Wind Farm" },
    { id: "p2", name: "Plymouth BESS", client: "Beta", status: "active", folderPath: "D:\\Projects\\Plymouth" },
    { id: "p3", name: "Old job", status: "done" },
  ],
  inputs: [
    { id: "i1", projectId: "p1", name: "Short-circuit levels at PoC", category: "Grid", status: "requested", order: 1 },
    { id: "i2", projectId: "p1", name: "Single line diagram (SLD)", category: "Plant", status: "received", order: 2, file: "D:\\x\\sld.pdf" },
    { id: "i3", projectId: "p1", name: "Harmonic background", category: "Grid", status: "missing", order: 3 },
    { id: "i4", projectId: "p1", name: "Not needed", status: "na", order: 4 },
    { id: "i5", projectId: "p2", name: "Other project", status: "missing" },
  ],
  docctl: [{ id: "d1", projectId: "p1", title: "Connection study report", docNo: "HW-REP-001", revs: [{ rev: "A", files: [{ path: "C:\\a.pdf" }] }, { rev: "B" }] }, { id: "d2", projectId: "p1", title: "Empty", revs: [] }],
};

test("nameOf / extOf / droppedFiles", () => {
  assert.equal(nameOf("C:\\a\\b\\Report.PDF"), "Report.PDF");
  assert.equal(extOf("C:\\a\\Report.PDF"), "pdf");
  assert.deepEqual(droppedFiles(["C:\\a\\x.pdf", "C:\\a\\x.pdf", "C:\\folder", "/home/u/y.eml", 5]), ["C:\\a\\x.pdf", "/home/u/y.eml"]);
});

test("destOptions: open inputs of the project (not-yet-received first), documents with a revision", () => {
  const o = destOptions(data, "p1");
  assert.deepEqual(o.map(x => x.id), ["in:i1", "in:i3", "in:i2", "doc:d1"]);
  assert.equal(destOptions(data, "p2").length, 1);
  assert.deepEqual(destOptions(data, ""), []);
});

test("ruleDest: word match of file name / folder with the destinations", () => {
  const o = destOptions(data, "p1");
  assert.equal(ruleDest("C:\\in\\short circuit levels PoC.xlsx", o, rankByWords).id, "in:i1");
  assert.equal(ruleDest("C:\\in\\Harmonic_background_v2.pdf", o, rankByWords).id, "in:i3");
  assert.equal(ruleDest("C:\\in\\holiday.jpg", o, rankByWords), null);
});

test("ruleProject: folder wins, else words, a tie or done project = no suggestion", () => {
  assert.deepEqual(ruleProject(["d:\\projects\\hill wind farm\\in\\x.pdf"], data.projects, rankByWords), { id: "p1", score: 3 });
  assert.equal(ruleProject(["C:\\dl\\Plymouth BESS fault levels.pdf"], data.projects, rankByWords).id, "p2");
  assert.equal(ruleProject(["C:\\dl\\Old job.pdf"], data.projects, rankByWords), null);
  assert.equal(ruleProject(["C:\\dl\\photo.jpg"], data.projects, rankByWords), null);
});

test("planFiles: rule destination, new input without a rule, mail for .eml, already linked left out", () => {
  const o = destOptions(data, "p1");
  const plan = planFiles(["C:\\in\\short circuit levels PoC.xlsx", "C:\\in\\random.pdf", "C:\\in\\RE request.eml", "D:\\x\\sld.pdf"], o, rankByWords, { linked: new Set(["d:\\x\\sld.pdf"]) });
  assert.deepEqual(plan.map(p => p.pick), ["in:i1", "new", "mail", ""]);
  assert.equal(plan[0].src, "rules");
  assert.equal(plan[3].already, true);
});

test("destSpec / projectSpec go through the constrained-choice prompt of the AI sorting", () => {
  const o = destOptions(data, "p1");
  const spec = destSpec({ file: "C:\\in\\x.pdf", excerpt: "fault level", options: o, fit: fitOptions });
  const { system, user, schema } = sortPrompt(spec);
  assert.match(system, /1\. Short-circuit levels at PoC/);
  assert.match(user, /fault level/);
  assert.deepEqual(schema.properties.target.enum, ["0", "1", "2", "3", "4"]);
  assert.equal(parseSort({ target: "2", certainty: "high" }, spec.fields).values.target, "in:i3");
  assert.equal(parseSort({ target: "0", certainty: "low" }, spec.fields).values.target, "");
  const ps = projectSpec({ paths: ["C:\\a\\x.pdf"], projects: data.projects, fit: fitOptions });
  assert.deepEqual(ps.fields[0].options.map(x => x.id), ["p1", "p2"]);
});

test("combine: agreement of rules and model = high, model alone at most medium", () => {
  assert.equal(combine({ id: "in:i1", score: 1 }, { id: "in:i1", certainty: "high" }).conf, "high");
  assert.equal(combine(null, { id: "in:i1", certainty: "high" }).conf, "medium");
});

test("groupPlan / inputPatch / docPatch / newInput", () => {
  const g = groupPlan([{ path: "a", pick: "in:i1" }, { path: "b", pick: "in:i1" }, { path: "c", pick: "doc:d1" }, { path: "d", pick: "new" }, { path: "e", pick: "mail" }, { path: "f", pick: "" }]);
  assert.deepEqual(g, { inputs: { i1: ["a", "b"] }, docs: { d1: ["c"] }, news: ["d"], mails: ["e"] });
  const p = inputPatch(data.inputs[0], ["a", "b"], "2027-01-01", 5);
  assert.equal(p.status, "received"); assert.equal(p.received, "2027-01-01"); assert.equal(p.files.length, 2);
  const q = inputPatch(data.inputs[1], ["D:\\x\\sld.pdf", "n.pdf"], "2027-01-01", 5);          // the old single `file` is kept, a duplicate is not added twice
  assert.deepEqual(q.files.map(f => f.path), ["D:\\x\\sld.pdf", "n.pdf"]); assert.equal(q.status, undefined);
  const d = docPatch(data.docctl[0], ["c"]);
  assert.deepEqual(d.revs[1].files, [{ path: "c" }]); assert.deepEqual(d.revs[0].files, [{ path: "C:\\a.pdf" }]);
  assert.equal(docPatch(data.docctl[1], ["x"]), null);
  const n = newInput("p1", "C:\\in\\Fault_level_2027.pdf", { category: "Dropped", today: "2027-01-01", order: 9, now: 1 });
  assert.equal(n.name, "Fault level 2027"); assert.equal(n.status, "received");
});

test("parseEml: headers, encoded subject, quoted-printable, multipart (plain preferred over html, attachments skipped)", () => {
  const eml = [
    "From: =?UTF-8?B?SmFuIE5vdsOhaw==?= <jan@example.test>", "Subject: =?UTF-8?Q?Re=3A_Hill_Wind_Farm_=E2=80=93_fault_levels?=", "Date: Tue, 29 Dec 2026 09:15:00 +0000",
    'Content-Type: multipart/mixed; boundary="AAA"', "", "--AAA", 'Content-Type: multipart/alternative; boundary="BBB"', "", "--BBB", "Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: quoted-printable", "",
    "Dobr=C3=BD de=C5=88, po=C5=A1lite n=C3=A1m data do 15.1.2027.", "--BBB", "Content-Type: text/html; charset=utf-8", "", "<p>html only</p>", "--BBB--", "--AAA", "Content-Type: application/pdf", "Content-Disposition: attachment; filename=a.pdf", "", "JVBERi0=", "--AAA--",
  ].join("\r\n");
  const m = parseEml(eml);
  assert.equal(m.subject, "Re: Hill Wind Farm – fault levels");
  assert.equal(m.from, "Jan Novák <jan@example.test>");
  assert.equal(m.date, "2026-12-29");
  assert.equal(m.text, "Dobrý deň, pošlite nám data do 15.1.2027.");
  assert.deepEqual(parseEml(""), { subject: "", from: "", date: "", text: "" });
  assert.equal(parseEml("Subject: plain\n\nhello there").text, "hello there");
});
