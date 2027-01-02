import { test } from "node:test";
import assert from "node:assert/strict";
import { THEME_CHOICES, LAYOUT_CHOICES, STEPS, folderKind, firstProject, cleanName, validDate } from "../plugins/welcome/logic.js";
import { THEMES } from "../src/core/themes.js";
import { LAYOUTS } from "../src/core/layouts/look.js";

test("offered themes and layouts are the ones of the core", () => {
  assert.deepEqual(THEME_CHOICES, THEMES.map(x => [x.id, x.accent]));
  assert.deepEqual(LAYOUT_CHOICES, LAYOUTS);
  assert.deepEqual(STEPS, ["data", "look", "project", "done"]);
});

test("folderKind recognises synchronised folders", () => {
  assert.equal(folderKind("C:\\Users\\me\\OneDrive - Firma\\PM"), "onedrive");
  assert.equal(folderKind("C:\\Users\\me\\Dropbox\\PM"), "cloud");
  assert.equal(folderKind("C:\\Users\\me\\Documents\\Project Manager Data"), "local");
  assert.equal(folderKind(""), "local");
});

test("cleanName and validDate", () => {
  assert.equal(cleanName("  Hill   Wind \n Farm "), "Hill Wind Farm");
  assert.equal(cleanName(null), "");
  assert.equal(cleanName("x".repeat(200)).length, 80);
  assert.ok(validDate("2027-01-31")); assert.ok(!validDate("31.1.2027")); assert.ok(!validDate("2027-13-45")); assert.ok(!validDate(""));
});

test("firstProject: name needed, colour rotates, task optional, bad date dropped", () => {
  const colors = ["#a", "#b", "#c"];
  assert.equal(firstProject({ name: "  " }, 0, colors), null);
  const a = firstProject({ name: " Hill ", client: " Acme ", task: "", due: "" }, 4, colors);
  assert.equal(a.project.name, "Hill"); assert.equal(a.project.client, "Acme"); assert.equal(a.project.color, "#b"); assert.equal(a.project.status, "active"); assert.deepEqual(a.project.milestones, []);
  assert.deepEqual(a.tasks, []);
  const b = firstProject({ name: "P", task: " Collect data ", due: "2027-02-01" }, 0, colors);
  assert.equal(b.tasks.length, 1); assert.equal(b.tasks[0].title, "Collect data"); assert.equal(b.tasks[0].due, "2027-02-01"); assert.equal(b.tasks[0].status, "todo");
  assert.equal(firstProject({ name: "P", task: "T", due: "soon" }, 0, colors).tasks[0].due, "");
});
