import { test } from "node:test";
import assert from "node:assert/strict";
import { THEMES, themeById, normTheme, themeCss, themeIsPure, contrast, mix } from "../src/core/themes.js";

const ids = THEMES.map(t => t.id);

test("themes: unique ids, default first, unknown id = default", () => {
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids[0], "default");
  assert.equal(normTheme("nope"), "default");
  assert.equal(themeById("forest").id, "forest");
});

test("themes: every colour is a #rrggbb hex", () => {
  for (const t of THEMES) {
    assert.match(t.accent, /^#[0-9a-f]{6}$/i, t.id);
    for (const m of ["light", "dark"]) for (const [k, v] of Object.entries(t[m])) assert.match(v, /^#[0-9a-f]{6}$/i, `${t.id} ${m} ${k}`);
  }
});

test("themes: text is readable (WCAG AA 4.5:1) on every surface in both modes", () => {
  for (const t of THEMES) for (const m of ["light", "dark"]) {
    const c = t[m];
    for (const surf of ["bg", "side", "card", "card2"]) {
      assert.ok(contrast(c.text, c[surf]) >= 7, `${t.id} ${m} text on ${surf}`);
      assert.ok(contrast(c.muted, c[surf]) >= 4.5, `${t.id} ${m} muted on ${surf}: ${contrast(c.muted, c[surf]).toFixed(2)}`);
    }
  }
});

test("themes: accent text (links, active menu item) and white on the primary button are readable", () => {
  for (const t of THEMES) {
    // light: --accent-text = 72 % accent + black; dark: --accent-2 = 70 % accent + white
    assert.ok(contrast(mix(t.accent, "#000000", 0.72), t.light.card) >= 4.5, `${t.id} light accent text`);
    assert.ok(contrast(mix(t.accent, "#ffffff", 0.7), t.dark.card) >= 4.5, `${t.id} dark accent text`);
    // primary button: white on --accent-solid (88 % accent + black)
    assert.ok(contrast("#ffffff", mix(t.accent, "#000000", 0.88)) >= 4.5, `${t.id} primary button`);
  }
});

test("themes: the Studio frame ink is dark enough for its light text", () => {
  for (const t of THEMES) for (const m of ["light", "dark"]) assert.ok(contrast("#eceef6", t[m].ink) >= 12, `${t.id} ${m} ink`);
});

test("themeCss: default has none, others cover both modes + the Studio frame", () => {
  assert.equal(themeCss("default"), "");
  const css = themeCss("sand");
  assert.match(css, /\[data-palette="sand"\]\[data-theme="light"\]\[data-glass="off"\] \{ --bg: #f8f4ec/);
  assert.match(css, /\[data-theme="dark"\]\[data-glass="off"\] \{ --bg: #1a1712/);
  assert.equal((css.match(/data-skin="studio"/g) || []).length, 2);
  assert.ok(!css.includes("undefined"));
});

test("themeIsPure: a custom accent is not the theme any more", () => {
  assert.equal(themeIsPure("forest", "#0B7A5C"), true);
  assert.equal(themeIsPure("forest", "#ff0000"), false);
  assert.equal(themeIsPure("forest", ""), true);
});
