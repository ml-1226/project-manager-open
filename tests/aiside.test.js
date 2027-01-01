import { test } from "node:test";
import assert from "node:assert/strict";
import { sideProject, followUp, pushTurn, turnText, MAX_TURNS, ALL } from "../plugins/aiwork/side.js";

const projects = [{ id: "p1", name: "Hill Wind Farm" }, { id: "p2", name: "Harbour Solar" }];

test("side panel follows the open project page, then the last one, then all projects", () => {
  assert.deepEqual(sideProject({ view: "project", projectId: "p2" }, projects, { last: "p1" }), { id: "p2", follow: true });
  assert.deepEqual(sideProject({ view: "tasks" }, projects, { last: "p1" }), { id: "p1", follow: true });
  assert.deepEqual(sideProject({ view: "tasks" }, projects, { last: "gone" }), { id: "", follow: true });
  assert.deepEqual(sideProject(undefined, projects), { id: "", follow: true });
});

test("a pin beats the page; a deleted pinned project falls back to the page", () => {
  assert.deepEqual(sideProject({ view: "project", projectId: "p2" }, projects, { pin: "p1" }), { id: "p1", follow: false });
  assert.deepEqual(sideProject({ view: "project", projectId: "p2" }, projects, { pin: ALL }), { id: "", follow: false });
  assert.deepEqual(sideProject({ view: "project", projectId: "p2" }, projects, { pin: "deleted" }), { id: "p2", follow: true });
});

test("short follow-up questions get the previous question, full questions do not", () => {
  assert.equal(followUp("A kto to poslal?", "Aké vstupy nám chýbajú?"), "Aké vstupy nám chýbajú? A kto to poslal?");
  assert.equal(followUp("a DNO?", "Aké vstupy chýbajú?"), "Aké vstupy chýbajú? a DNO?");
  assert.equal(followUp("Čo je po termíne v tomto projekte?", "Aké vstupy chýbajú?"), "Čo je po termíne v tomto projekte?");
  assert.equal(followUp("Kto", ""), "Kto");
  assert.equal(followUp("", "x"), "");
  assert.ok(followUp("a?", "x".repeat(600)).length <= 300);
});

test("turns are capped and copy text lists the sources", () => {
  let l = [];
  for (let i = 0; i < MAX_TURNS + 5; i++) l = pushTurn(l, { q: String(i) });
  assert.equal(l.length, MAX_TURNS);
  assert.equal(l[l.length - 1].q, String(MAX_TURNS + 4));
  const txt = turnText({ q: "Q?", answer: "A.", sources: ["s1", "s2"] }, "en");
  assert.match(txt, /^Q\?\n\nA\.\n\nBased on:\n- s1\n- s2$/);
  assert.equal(turnText({ q: "Q?", answer: "", sources: [] }), "Q?");
});
