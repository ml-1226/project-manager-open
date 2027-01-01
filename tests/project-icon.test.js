import { test } from "node:test";
import assert from "node:assert/strict";
import { projectIcon, PROJECT_ICONS } from "../src/core/projectIcon.js";
import { readFileSync } from "node:fs";

test("projectIcon: offered glyphs pass, anything else is no icon", () => {
  assert.equal(projectIcon({ icon: "⚡" }), "⚡");
  assert.equal(projectIcon({ icon: "⚡\uFE0F" }), "⚡");
  assert.equal(projectIcon({ icon: "<script>" }), "");
  assert.equal(projectIcon({ icon: 5 }), "");
  assert.equal(projectIcon({}), "");
  assert.equal(projectIcon(undefined), "");
});

test("every offered icon is drawn by the line-icon font (listed in scripts/icon-map.json)", () => {
  const map = JSON.parse(readFileSync(new URL("../scripts/icon-map.json", import.meta.url))).map;
  const missing = PROJECT_ICONS.map(x => x[0]).filter(g => !(g.codePointAt(0).toString(16).toUpperCase() in map));
  assert.deepEqual(missing, []);
  assert.equal(new Set(PROJECT_ICONS.map(x => x[0])).size, PROJECT_ICONS.length);
});
