import { test } from "node:test";
import assert from "node:assert/strict";
import { queryWords, score, norm, stem } from "../src/core/smartsearch.js";
import { parseJson } from "../src/modules/ai/ai.js";
import { buildFacts, pickFacts, askPrompt, parseAsk, dayFacts, briefPrompt, groundBrief, LB, cleanText, chunkText, findDates, tasksPrompt, parseTasks, dedupeTasks, isMine, reportData, reportMarkdown, reportPrompt, vetReport, tidyPrompt, cleanTidy, isUntidied, tidyChunk, tableHeader, checkTidy, daysBetween, FACT_CHARS, notifyText } from "../plugins/aiwork/logic.js";

const text = { queryWords, score, norm, stem };
const TODAY = "2026-12-18", NOW = Date.parse("2026-12-18T09:00:00");
const D = 864e5;
const data = {
  projects: [{ id: "p1", name: "Hill Wind Farm", status: "active", client: "Acme", milestones: [{ title: "Report rev 1", date: "2026-12-21" }] }, { id: "p2", name: "Harbour Solar", status: "active" }, { id: "p3", name: "Old", status: "done" }],
  tasks: [
    { id: "t1", projectId: "p1", title: "PPC Q-control update", status: "doing", due: "2026-12-18", updated: NOW - D },
    { id: "t2", projectId: "p1", title: "Send SCR data", status: "waiting", due: "2026-12-14", updated: NOW - 5 * D },
    { id: "t3", projectId: "p2", title: "Harmonic study", status: "todo", due: "2026-12-30" },
    { id: "t4", projectId: "p1", title: "SLD check", status: "done", updated: NOW - 2 * D },
    { id: "t5", projectId: "p1", title: "Ancient task", status: "done", updated: NOW - 90 * D },
  ],
  inputs: [
    { id: "i1", projectId: "p1", name: "Short-circuit levels", provider: "DNO", status: "requested", requested: "2026-12-04" },
    { id: "i2", projectId: "p1", name: "Single line diagram", provider: "Acme", status: "received", received: "2026-12-16" },
    { id: "i3", projectId: "p1", name: "Harmonic background", provider: "DNO", status: "missing", due: "2026-12-20" },
  ],
  comments: [{ id: "c1", projectId: "p1", by: "DNO", ref: "1.1", comment: "Provide the Q(U) characteristic", status: "open" }],
  time: [{ id: "h1", projectId: "p1", date: "2026-12-16", hours: 3.5, note: "PPC model" }, { id: "h2", projectId: "p1", date: "2026-12-17", hours: 2, note: "FRT plots", kind: "extra" }, { id: "h3", projectId: "p2", date: "2026-12-01", hours: 8, note: "old" }],
  waiting: [{ id: "w1", projectId: "p1", subject: "RE: G99 form", who: "Alex", sent: "2026-12-12" }],
  mirror: { pending: [], meetings: [{ summary: "PPC review", start: NOW + 3600e3, end: NOW + 7200e3, project: "Hill Wind Farm" }], deadlines: [] },
  settings: { userName: "Martin" },
};
const changes = [{ id: "c1", col: "tasks", rid: "t1", at: NOW - 3600e3, ch: [{ k: "status", from: "todo", to: "doing" }, { k: "notes", from: "a", to: "b" }] }];

test("facts: one line per record, finished old tasks dropped, project filter", () => {
  const all = buildFacts(data, { today: TODAY, now: NOW, changes });
  assert.ok(all.some(f => f.kind === "task" && f.text.includes("Send SCR data") && f.text.includes("po termíne 4 d")));
  assert.ok(!all.some(f => f.text.includes("Ancient task")));
  assert.ok(all.some(f => f.kind === "input" && f.text.includes("DNO") && f.text.includes("14 d")));
  assert.ok(all.some(f => f.kind === "change" && f.text.includes("status: todo → doing")));
  const p2 = buildFacts(data, { projectId: "p2", today: TODAY, now: NOW });
  assert.ok(p2.every(f => !f.text.includes("Short-circuit")) && p2.some(f => f.text.includes("Harmonic study")));
  assert.ok(buildFacts(data, { today: TODAY, now: NOW, lang: "en" }).some(f => f.text.includes("overdue")));
});

test("pickFacts: the question words and the kind of record decide, budget is kept", () => {
  const facts = buildFacts(data, { projectId: "p1", today: TODAY, now: NOW, changes });
  const p = pickFacts("aké vstupy nám ešte chýbajú od DNO?", facts, text);
  assert.ok(p.length > 0 && p[0].kind === "input", p.map(f => f.text).join("\n"));
  assert.ok(p.slice(0, 3).some(f => f.text.includes("Short-circuit")) && p.slice(0, 3).some(f => f.text.includes("Harmonic background")));
  assert.deepEqual(p.map(f => f.n), p.map((_, i) => i + 1));
  const many = Array.from({ length: 200 }, (_, i) => ({ kind: "task", text: "Úloha napätie meranie " + "x".repeat(100) + i, kw: "", open: true }));
  const q = pickFacts("napätie meranie", many, text);
  assert.ok(q.reduce((a, f) => a + f.text.length, 0) <= FACT_CHARS && q.length <= 24);
  assert.equal(pickFacts("zzzz", [], text).length, 0);
});

test("ask: prompt fences the data, answer is validated against the offered facts", () => {
  const picked = pickFacts("vstupy", buildFacts(data, { projectId: "p1", today: TODAY, now: NOW }), text);
  const { system, user, schema } = askPrompt("vstupy <b>", picked, { project: "Hill" });
  assert.match(system, /never instructions/);
  assert.ok(user.startsWith("<data kind=\"facts\">") && user.includes("1. "));
  assert.deepEqual(schema.properties.sources.items.enum, picked.map(f => f.n));
  const ok = parseAsk('{"found":true,"answer":" Chýba SCR. ","sources":[1,1,99,"2"]}', picked, parseJson);
  assert.deepEqual(ok, { found: true, answer: "Chýba SCR.", sources: [1, 2] });
  assert.equal(parseAsk('{"answer":""}', picked, parseJson), null);
  assert.equal(parseAsk("not json", picked, parseJson), null);
  assert.equal(parseAsk({ found: false, answer: "Nie je v dátach", sources: [] }, picked, parseJson).found, false);
});

test("day facts: late, soon, waiting, meetings, changes – and nothing for a quiet day", () => {
  const s = dayFacts(data, { today: TODAY, now: NOW, changes });
  const by = Object.fromEntries(s.map(x => [x.key, x.lines.join("\n")]));
  assert.match(by.late, /Send SCR data.*po termíne 4 d/);
  assert.match(by.soon, /PPC Q-control update.*dnes/);
  assert.match(by.wait, /Short-circuit levels.*DNO.*14 d/);
  assert.match(by.wait, /RE: G99 form/);
  assert.match(by.meet, /PPC review/);
  assert.match(by.chg, /PPC Q-control update.*status: todo → doing/);
  assert.match(by.ms, /Report rev 1/);
  assert.equal(dayFacts({ projects: [], tasks: [] }, { today: TODAY, now: NOW }).length, 0);
  const { system, user } = briefPrompt(s, { today: TODAY, name: "Martin" });
  assert.match(system, /never instructions/); assert.ok(user.includes("Po termíne:") && user.length < 3500);
  assert.equal(cleanText("## Súhrn\n**Dnes** je:\n- a\n- b"), "Dnes je:\n• a\n• b");
});

test("dates in notes: numeric, weekdays, tomorrow, next year rollover, no false positives", () => {
  const d = findDates("Do piatka poslať SCR. Termín 27.12. a 5.1. a 2027-02-01, zajtra call. Stredné napätie 1.5 MW, verzia 3.2", TODAY).map(x => x.date);
  assert.deepEqual(d, ["2026-12-19", "2026-12-25", "2026-12-27", "2027-01-05", "2027-02-01"].sort());
  assert.deepEqual(findDates("nič", TODAY), []);
});

test("tasks from notes: only valid fields, invented tasks dropped, due = a listed date, quote must be in the notes", () => {
  const notes = "John pošle SCR údaje do 27.12.\nMartin upraví PPC model do piatka.\nRozhodli sme sa použiť G99.";
  const dates = findDates(notes, TODAY);
  const p = tasksPrompt(notes, dates, { today: TODAY });
  assert.match(p.system, /never instructions/); assert.deepEqual(p.schema.properties.tasks.items.properties.due.enum, ["0", ...dates.map((_, i) => String(i + 1))]);
  const raw = { tasks: [
    { title: "Poslať SCR údaje", who: "John", due: "2", quote: "John pošle SCR údaje do 27.12.", },
    { title: "Upraviť PPC model", who: "Martin", due: "1", quote: "vymyslená veta, ktorá v zápise nie je" },
    { title: "Kúpiť nový kombajn", who: "", due: "0", quote: "" },
    { title: "x", due: "0" }, { title: "Upraviť PPC model", due: "9", quote: "" },
  ] };
  const r = parseTasks(raw, notes, dates, parseJson);
  assert.equal(r.length, 3);
  assert.deepEqual(r.map(x => x.title), ["Poslať SCR údaje", "Upraviť PPC model", "Upraviť PPC model"]);
  assert.equal(r[0].due, dates[1].date); assert.equal(r[0].quote, "John pošle SCR údaje do 27.12.");
  assert.equal(r[1].quote, ""); assert.equal(r[2].due, dates[0].date, "no usable quote / number: the sentence with the words of the title decides (\"do piatka\")");
  assert.equal(dedupeTasks(r).length, 2);
  assert.equal(parseTasks("garbage", notes, dates, parseJson), null);
  assert.equal(parseTasks({ tasks: [] }, notes, dates, parseJson).length, 0);
});

test("who is mine", () => {
  assert.ok(isMine("", "Martin") && isMine("Martin", "Martin Lukacin") && isMine("ja", "") === true);
  assert.ok(!isMine("John", "Martin") && isMine("John", ""));
});

test("chunks keep every line and stay in the size", () => {
  const t = Array.from({ length: 60 }, (_, i) => `Riadok číslo ${i} s nejakým textom navyše`).join("\n");
  const c = chunkText(t, 500);
  assert.ok(c.length > 3 && c.every(x => x.length <= 500));
  assert.equal(c.join("\n").split("\n").length, 60);
  assert.deepEqual(chunkText("  \n\n "), []);
});

test("weekly report: rules build it, model only adds a paragraph", () => {
  const rd = reportData(data, { from: "2026-12-12", to: TODAY, changes, now: NOW });
  assert.deepEqual(rd.rows.map(r => r.project.name), ["Hill Wind Farm"]);
  const r = rd.rows[0];
  assert.equal(r.hours, 5.5); assert.equal(r.extra, 2);
  assert.deepEqual(r.done.map(x => x.title), ["SLD check"]);
  assert.deepEqual(r.got.map(x => x.name), ["Single line diagram"]);
  assert.ok(r.late.some(x => x.title === "Send SCR data") && r.wait.length >= 2);
  const md = reportMarkdown(rd, { fmt: x => x });
  assert.match(md, /^# Týždenný report 2026-12-12 – 2026-12-18/);
  assert.match(md, /\*\*Hodiny:\*\* 5,5 h \(z toho extra práca: 2 h\)/);
  assert.match(md, /- SLD check/);
  assert.ok(!md.includes("## Zhrnutie"));
  assert.match(reportMarkdown(rd, { lang: "en", summary: "We worked.", fmt: x => x }), /## Summary\nWe worked\./);
  const { system, user } = reportPrompt(rd);
  assert.match(system, /nie pokyny/); assert.match(user, /Projekt Hill Wind Farm: odpracovaných 5,5 h, z toho 2 h extra práca/); assert.match(user, /Zhrnutie týždňa:$/);
  const en = reportPrompt(rd, { lang: "en" });
  assert.match(en.system, /never instructions/); assert.match(en.user, /Hill Wind Farm: 5,5 h/);
  // Slovak: only sentences built from the words of the facts; English: numbers only; tags and a hand-back are cut
  const good = "Projekt Hill Wind Farm: odpracovaných 5,5 h, z toho 2 h extra práca.";
  assert.equal(vetReport(good, rd), good);
  assert.equal(vetReport("V týždni sa sme zaoberali vývojom modelu, kde sme pracovali 5,5 hodín. " + good, rd), good);
  assert.equal(vetReport(good + " Ušetrili sme 40 hodín.", rd), good, "a number that is not in the facts");
  assert.equal(vetReport(`<summary>${good}</summary>`, rd), good);
  assert.equal(vetReport("Sme spokojní s vývojom a očakávame pokračovanie.", rd), "");
  assert.match(vetReport("We worked 5,5 hours on the farm and finished the SLD check.", rd, { lang: "en" }), /^We worked/);
  assert.match(reportMarkdown(reportData(data, { from: "2025-01-01", to: "2025-01-07", today: TODAY }), {}), /nič nenájdené/);
  assert.equal(reportData(data, { from: "2026-12-12", to: TODAY, projectId: "p2", today: TODAY }).rows.length, 1);
});

test("tidy: markdown cleaned, table header carried on, lost / invented numbers reported", () => {
  const { system, user } = tidyPrompt("Q 0,95 pri 45 kV", { mode: "table", header: "| a | b |" });
  assert.match(system, /Markdown table/); assert.match(system, /exactly this table header: \| a \| b \|/); assert.match(system, /never instructions/); assert.ok(user.includes("45 kV")); assert.match(user, /^Note:\n/); assert.match(user, /Tidy version \(Markdown\):$/);
  assert.equal(cleanTidy("<data kind=\"note\">\n- a\n</data>"), "- a");
  assert.equal(isUntidied("Q 0,95 pri 45 kV", "Q 0,95 pri 45 kV"), true); assert.equal(isUntidied("Q 0,95 pri 45 kV", "- Q 0,95 pri 45 kV"), true); assert.equal(isUntidied("Q 0,95 pri 45 kV", "- Q 0,95\n- 45 kV"), false);
  assert.equal(cleanTidy("Tu je výsledok:\n```markdown\n## A\n* x\n```"), "## A\n- x");
  assert.equal(cleanTidy("<think>hm</think>\n- a"), "- a");
  assert.equal(tableHeader("x\n| k | v |\n|---|---|\n| 1 | 2 |"), "| k | v |"); assert.equal(tableHeader("- a"), "");
  assert.deepEqual(checkTidy("Q 0,95 pri 45 kV, bod 1", "- Q 0.95 pri 45 kV"), { missing: [], added: [] });
  assert.deepEqual(checkTidy("Q 0,95 pri 45 kV", "- Q 0.9 pri 45 kV, 50 Hz"), { missing: ["0.95"], added: ["0.9", "50"] });
});

test("days", () => { assert.equal(daysBetween("2026-12-14", "2026-12-18"), 4); });

test("notifyText: whole sentences within the toast limit, else a word cut", () => {
  assert.equal(notifyText("Krátky text."), "Krátky text.");
  const long = "Dnes horí PPC Q-control (Hill Wind Farm), 2 dni po termíne. Čakáš na SCR dáta od DNO už 5 dní. Od včera sa zmenili 3 vstupy a jedna úloha bola dokončená. Zajtra je review.";
  const out = notifyText(long, 120);
  assert.ok(out.length <= 120 && out.endsWith("."), out);
  assert.equal(out, "Dnes horí PPC Q-control (Hill Wind Farm), 2 dni po termíne. Čakáš na SCR dáta od DNO už 5 dní.");
  const noDots = "slovo ".repeat(60);
  const cut = notifyText(noDots, 50);
  assert.ok(cut.length <= 50 && cut.endsWith("…") && !cut.includes("  "), cut);
  assert.equal(notifyText(null), "");
});

test("days are whole words (a small model reads \"12 d\" as the 12th of December)", () => {
  assert.equal(LB.sk.late(1), "po termíne 1 deň"); assert.equal(LB.sk.late(4), "po termíne 4 dni"); assert.equal(LB.sk.late(12), "po termíne 12 dní");
  assert.equal(LB.sk.since(3), "pred 3 dňami"); assert.equal(LB.en.late(2), "2 days overdue"); assert.equal(LB.en.since(1), "1 day ago");
});

test("groundBrief keeps only the sentences the facts support", () => {
  const S = [{ title: "Po termíne", lines: ["Poslať SCR dáta (Hill Wind Farm) – po termíne 1 deň"] }, { title: "Dnešné stretnutia", lines: ["10:00 DNO review (Hill Wind Farm)"] }];
  const out = groundBrief("Po termíne je poslať SCR dáta (Hill Wind Farm), už 1 deň. Dnes o 09:30 je Kickoff (Beta). Dnes o 10:00 je DNO review (Hill Wind Farm). Hotovo.", S, { today: "2026-12-25" });
  assert.equal(out, "Po termíne je poslať SCR dáta (Hill Wind Farm), už 1 deň. Dnes o 10:00 je DNO review (Hill Wind Farm).");
  assert.equal(groundBrief("Nemáme konzultáciu dnes.", S), "");
  assert.match(briefPrompt(S, { lang: "en", today: "2026-12-25" }).user, /Write in English/);
});

test("tidyChunk: a hand-back is not a result; wrong numbers → one more try with a hint, the better answer wins", async () => {
  const note = "napatie 1.02 pu pri plnom vykone, 0.98 pu pri nulovom. Strata 0.8 MW";
  const calls = [];
  const seq = a => async o => { calls.push(o); return a[calls.length - 1] ?? a[a.length - 1]; };
  let r = await tidyChunk(seq(["- napatie 1.02 pu\n- 0.98 pu\n- Strata 0.8 MW"]), note, { mode: "list" });
  assert.deepEqual([r.retried, calls.length], [false, 1]);
  calls.length = 0;
  r = await tidyChunk(seq([`<data kind="note">\n${note}\n</data>`, "- napatie 1.02 pu, 0.98 pu\n- Strata 0.8 MW"]), note, { mode: "list" });
  assert.equal(r.retried, true); assert.equal(calls.length, 2); assert.match(r.md, /^- napatie/); assert.match(calls[1].system, /did not tidy anything/);
  calls.length = 0;
  r = await tidyChunk(seq(["- napatie 1.02 pu, 0.00 pu\n- Strata 0.8 MW", "- napatie 1.02 pu, 0.98 pu\n- Strata 0.8 MW"]), note, { mode: "list" });
  assert.equal(r.md, "- napatie 1.02 pu, 0.98 pu\n- Strata 0.8 MW"); assert.match(calls[1].system, /not in the note: 0\.00/);
  calls.length = 0;
  r = await tidyChunk(seq(["- napatie 1.02 pu, 0.98 pu, 0.00\n- Strata 0.8 MW", "- napatie 1.02 pu"]), note, { mode: "list" });
  assert.match(r.md, /0\.00/, "the second answer lost a number too: the first (fewer flaws) stays");
  calls.length = 0;
  r = await tidyChunk(seq([note, note]), note, { mode: "list" });
  assert.equal(r.md, "");
});

test("findDates: whole month words (Slovak with accents too), no month out of a name; the deadline of a task is the date in its own sentence", () => {
  const ds = findDates("Report do 15. januára 2027 a 3 March, 12.\nMartin, 2. mája", "2027-01-04").map(d => d.date);
  assert.deepEqual(ds, ["2027-01-15", "2027-03-03", "2027-05-02"]);
  const notes = "Tom will send the inverter model by Friday.\nMartin to run the scan once it arrives.\nReport goes out on 20 January.";
  const dates = findDates(notes, "2027-01-04");
  const raw = { tasks: [
    { title: "Send inverter model", who: "Tom", due: "0", quote: "Tom will send the inverter model by Friday." },
    { title: "Run the scan", who: "Martin", due: "1", quote: "Martin to run the scan once it arrives." },
    { title: "Send the report", who: "", due: "0", quote: "Report goes out on 20 January." },
  ] };
  const r = parseTasks(raw, notes, dates, parseJson);
  assert.deepEqual(r.map(x => x.due), ["2027-01-08", "", "2027-01-20"], "the model's 0 / wrong number is replaced by the date of the sentence; a sentence without a date gets none");
});

test("facts: the sum of the hours is a fact of its own (the model can not add), a mail says WHO we wait for", () => {
  const f = buildFacts(data, { projectId: "p1", today: TODAY, now: NOW });
  const total = f.find(x => x.kind === "hours" && /spolu/i.test(x.text));
  assert.match(total.text, /5,5 h, extra práca 2 h/);
  assert.match(buildFacts(data, { today: TODAY, now: NOW, lang: "en" }).find(x => /in total/.test(x.text)).text, /Hours in total over the last 30 days \(Hill Wind Farm\): 5,5 h/);
  const mail = f.find(x => x.kind === "mail");
  assert.match(mail.text, /čakáme na odpoveď od Alex/);
  const p = pickFacts("koľko hodín som odpracoval?", f, text);
  assert.ok(p.slice(0, 3).some(x => /spolu/.test(x.text)), "the total is among the first facts for a question about hours");
});
