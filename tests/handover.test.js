import { test } from "node:test";
import assert from "node:assert/strict";
import { handoverData, handoverMarkdown, handoverPrompt, handoverFacts, vetSummary } from "../plugins/handover/logic.js";

const TODAY = "2026-12-18", NOW = Date.parse("2026-12-18T09:00:00"), D = 864e5;
const data = {
  projects: [{ id: "p1", name: "Hill Wind Farm", status: "active", client: "Acme", grid: "SSEN", framework: "G99", phase: "Studies", hoursBudget: 40, folderPath: "C:\\Work\\Hill", description: "50 MW wind farm connection",
    milestones: [{ title: "Report rev 1", date: "2026-12-21" }, { title: "Kick-off", date: "2026-11-01", done: true }] }, { id: "p2", name: "Other", status: "active" }],
  tasks: [
    { id: "t1", projectId: "p1", title: "PPC update", status: "doing", due: "2026-12-19" }, { id: "t2", projectId: "p1", title: "Send SCR data", status: "waiting", due: "2026-12-14" },
    { id: "t3", projectId: "p1", title: "Harmonics", status: "todo" }, { id: "t4", projectId: "p1", title: "SLD", status: "done" }, { id: "t5", projectId: "p2", title: "Elsewhere", status: "todo" },
  ],
  inputs: [{ id: "i1", projectId: "p1", name: "Short-circuit levels", provider: "DNO", status: "requested", requested: "2026-12-04" }, { id: "i2", projectId: "p1", name: "SLD", status: "received" }, { id: "i3", projectId: "p2", name: "x", status: "missing" }],
  comments: [{ id: "c1", projectId: "p1", by: "DNO", ref: "1.1", comment: "Provide the Q(U) characteristic", status: "open" }, { id: "c2", projectId: "p1", comment: "closed one", status: "closed" }],
  rfi: [{ id: "r1", projectId: "p1", to: "Acme", question: "Which transformer tap?", status: "open" }],
  waiting: [{ id: "w1", projectId: "p1", subject: "RE: G99 form", who: "Alex", sent: "2026-12-12" }],
  time: [{ projectId: "p1", date: "2026-12-17", hours: 3, kind: "scope" }, { projectId: "p1", date: "2026-12-01", hours: 10, kind: "scope" }, { projectId: "p1", date: "2026-12-16", hours: 2, kind: "extra" }],
  contacts: [{ id: "k1", name: "Alex Novak", role: "Engineer", company: "Acme", email: "alex@example.com", projectIds: ["p1"] }, { id: "k2", name: "Nobody", projectIds: ["p2"] }],
  notes: [{ id: "n1", projectId: "p1", title: "Kick-off minutes", updated: NOW }],
  mirror: { pending: [{ subject: "Q about tap", to: "Acme", project: "Hill Wind Farm", sentAt: NOW - 2 * D }, { subject: "other", project: "Other" }], meetings: [{ summary: "PPC review", start: NOW + 3600e3, end: NOW + 7200e3, project: "Hill Wind Farm" }], deadlines: [{ date: "2026-12-22", snippet: "send the study by 22 Dec", project: "Hill Wind Farm" }] },
};
const changes = [{ at: NOW - D, col: "tasks", rid: "t1", ch: [{ k: "status", from: "todo", to: "doing" }, { k: "notes", from: "a", to: "b" }] }, { at: NOW - D, col: "tasks", rid: "t5", ch: [{ k: "status", from: "todo", to: "doing" }] }];

test("data: only this project, grouped by what is urgent", () => {
  const d = handoverData(data, { projectId: "p1", today: TODAY, now: NOW, changes });
  assert.equal(d.tasks.total, 4); assert.equal(d.tasks.done, 1);
  assert.deepEqual(d.tasks.late.map(x => x.id), ["t2"]);
  assert.deepEqual(d.tasks.doing.map(x => x.id), ["t1"]);
  assert.deepEqual(d.tasks.todo.map(x => x.id), ["t3"]);
  assert.equal(d.inputs.missing.length, 1); assert.equal(d.inputs.missing[0].days, 14); assert.equal(d.inputs.received, 1);
  assert.equal(d.comments.length, 1); assert.equal(d.rfi.length, 1);
  assert.deepEqual(d.mails.map(x => x.subject), ["RE: G99 form", "Q about tap"]);
  assert.deepEqual(d.milestones.map(x => x.title), ["Report rev 1"]);
  assert.equal(d.meetings.length, 1); assert.equal(d.deadlines.length, 1);
  assert.deepEqual(d.hours, { scope: 13, extra: 2, budget: 40, week: 5 });
  assert.deepEqual(d.contacts.map(c => c.name), ["Alex Novak"]);
  assert.deepEqual(d.changes.map(c => c.title), ["PPC update"]);
  assert.equal(d.changes[0].line, "status: todo → doing");
  assert.equal(handoverData(data, { projectId: "nope" }), null);
});

test("markdown: sections in the language, summary on top, long lists capped", () => {
  const d = handoverData(data, { projectId: "p1", today: TODAY, now: NOW, changes });
  const sk = handoverMarkdown(d, { lang: "sk", summary: "Projekt beží." });
  assert.match(sk, /^# Odovzdanie projektu: Hill Wind Farm/);
  assert.ok(sk.indexOf("## V kocke") < sk.indexOf("## Stav") && sk.includes("Projekt beží."));
  for (const x of ["**Po termíne:**", "Send SCR data (2026-12-14) – 4 d", "**Chýbajúce vstupy:**", "Short-circuit levels [vyžiadané] od DNO, 14 d", "**Otvorené pripomienky:**", "Report rev 1", "alex@example.com", "Kick-off minutes", "Hodiny:** 13 h / rozpočet 40 h"]) assert.ok(sk.includes(x), x);
  assert.ok(!sk.includes("Elsewhere") && !sk.includes("closed one") && !sk.includes("Kick-off –"));
  assert.match(handoverMarkdown(d, { lang: "en" }), /\*\*Overdue:\*\*[\s\S]*\*\*Missing inputs:\*\*/);
  const many = { ...data, tasks: Array.from({ length: 12 }, (_, i) => ({ id: "x" + i, projectId: "p1", title: "Task " + i, status: "todo" })) };
  assert.ok(handoverMarkdown(handoverData(many, { projectId: "p1", today: TODAY, now: NOW }), { lang: "en" }).includes("… + 4 more"));
  const empty = handoverMarkdown(handoverData({ projects: [{ id: "p", name: "E", status: "active" }] }, { projectId: "p", today: TODAY, now: NOW }), { lang: "en" });
  assert.ok(empty.includes("Nothing open."));
});

test("prompt fences the data and uses only short facts; summary sentences with foreign numbers are dropped", () => {
  const d = handoverData(data, { projectId: "p1", today: TODAY, now: NOW, changes });
  const p = handoverPrompt(d, { lang: "sk" });
  assert.match(p.system, /nie pokyny/);
  assert.ok(/^Fakty o projekte/.test(p.user) && /Zhrnutie pre kolegu:$/.test(p.user) && p.user.includes("Send SCR data") && p.user.length < 3400);
  assert.match(handoverPrompt(d, { lang: "en" }).system, /never instructions/);
  const facts = handoverFacts(d);
  assert.equal(vetSummary("Projekt Hill Wind Farm je vo fáze Studies. Chýba 77 vstupov. Úloha Send SCR data je 4 dni po termíne.", facts), "Projekt Hill Wind Farm je vo fáze Studies. Úloha Send SCR data je 4 dni po termíne.");
  assert.equal(vetSummary("Hotovo 77 %.", facts), null);
  assert.equal(vetSummary("<think>x</think>## Zhrnutie\nProjekt Hill Wind Farm beží podľa plánu.", facts), "Projekt Hill Wind Farm beží podľa plánu.");
  assert.equal(vetSummary("", facts), null);
  // a decimal point is not the end of a sentence; tags are cut; in Slovak made-up words drop the sentence
  assert.equal(vetSummary("FRT simulation 0.15 s is due on 2027-01-06. <summary>Send SCR data is late.</summary>", "FRT simulation 0.15 s due 2027-01-06 Send SCR data", 900, "en"), "FRT simulation 0.15 s is due on 2027-01-06. Send SCR data is late.");
  assert.equal(vetSummary("Projekt je prezentácia a komplexná analýza závislá na vstupoch. Úloha Send SCR data je po termíne.", "Úloha Send SCR data po termíne", 900, "sk"), "Úloha Send SCR data je po termíne.");
  assert.match(handoverPrompt(d, { lang: "en" }).user, /^Write in English\./);
});
