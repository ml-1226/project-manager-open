// Ready-made colour themes (Settings → Look → Colour theme).
// A theme = an accent colour + the surfaces of the light and the dark mode, tuned together (contrast is checked in tests/themes.test.js).
// Pure data + pure functions (no DOM) – the CSS of the active theme is built by themeCss() and put into one <style> by applyTheme().
// "default" has no CSS: the look of the layout stays as it is.

export const DEFAULT_THEME = "default";

// bg = canvas, side = menu / side panel, card / card2 = panels, text / muted = text, ink = the dark frame of the Studio look
export const THEMES = [
  { id: "default", accent: "#6366f1",
    light: { bg: "#f4f5f9", side: "#eceef4", card: "#ffffff", card2: "#f7f8fb", text: "#111827", muted: "#596070", ink: "#14161e" },
    dark: { bg: "#17181d", side: "#121318", card: "#1f2128", card2: "#262833", text: "#e8e9ef", muted: "#9aa1b2", ink: "#08090c" } },
  { id: "forest", accent: "#0b7a5c",
    light: { bg: "#f2f6f3", side: "#e5ede7", card: "#ffffff", card2: "#f6f9f7", text: "#10201a", muted: "#4f6058", ink: "#0f1b16" },
    dark: { bg: "#121816", side: "#0d1210", card: "#19211e", card2: "#202a26", text: "#e6efe9", muted: "#93a59b", ink: "#080d0b" } },
  { id: "ocean", accent: "#0b6fb8",
    light: { bg: "#f1f6fa", side: "#e3ecf3", card: "#ffffff", card2: "#f5f9fc", text: "#0f1d2a", muted: "#506378", ink: "#0d1822" },
    dark: { bg: "#0f1720", side: "#0a1118", card: "#162029", card2: "#1d2935", text: "#e5eef6", muted: "#8fa4b8", ink: "#060b10" } },
  { id: "sunset", accent: "#c2410c",
    light: { bg: "#fbf5f0", side: "#f3e8df", card: "#ffffff", card2: "#fbf7f3", text: "#261810", muted: "#6a594d", ink: "#1e1410" },
    dark: { bg: "#1a1411", side: "#130e0c", card: "#241b17", card2: "#2d221d", text: "#f3e9e3", muted: "#b0a095", ink: "#0d0908" } },
  { id: "plum", accent: "#9333ea",
    light: { bg: "#f7f3fa", side: "#ede6f3", card: "#ffffff", card2: "#f9f6fc", text: "#1d1426", muted: "#5e536f", ink: "#170f1f" },
    dark: { bg: "#171220", side: "#110d19", card: "#201a2c", card2: "#282136", text: "#ece6f5", muted: "#a094b5", ink: "#0a0710" } },
  { id: "rose", accent: "#be185d",
    light: { bg: "#fbf3f5", side: "#f3e6ea", card: "#ffffff", card2: "#fcf6f7", text: "#26141a", muted: "#6c5860", ink: "#1e1014" },
    dark: { bg: "#1a1216", side: "#130c10", card: "#251a20", card2: "#2e2128", text: "#f3e7ec", muted: "#b49ba5", ink: "#0d070a" } },
  { id: "sand", accent: "#b45309",
    light: { bg: "#f8f4ec", side: "#eee7d9", card: "#fffdf8", card2: "#faf6ee", text: "#231d12", muted: "#665c4a", ink: "#1a160e" },
    dark: { bg: "#1a1712", side: "#13110d", card: "#241f18", card2: "#2d271e", text: "#efe9dc", muted: "#b0a68f", ink: "#0d0b08" } },
  { id: "graphite", accent: "#52607a",
    light: { bg: "#f5f5f6", side: "#ebebed", card: "#ffffff", card2: "#f7f7f8", text: "#18181b", muted: "#5a5a62", ink: "#141416" },
    dark: { bg: "#161618", side: "#101012", card: "#1e1e21", card2: "#27272b", text: "#ececee", muted: "#9d9da6", ink: "#09090a" } },
];

export const themeById = id => THEMES.find(t => t.id === id) || THEMES[0];
export const normTheme = id => themeById(id).id;

// the theme a user is on: the chosen one, as long as the accent is still the theme's own (a custom accent = "own")
export const themeIsPure = (id, accent) => !accent || String(accent).toLowerCase() === themeById(id).accent;

// CSS of one theme (both modes). Only when the transparency (glass) is off – with glass on the desktop shines through, only the accent applies.
// :root raises the specificity over the layouts (calm, workbench) and the Studio skin; [data-skin="studio"] gives the frame its ink colour.
export function themeCss(id) {
  const th = themeById(id);
  if (th.id === DEFAULT_THEME) return "";
  const out = [];
  for (const mode of ["light", "dark"]) {
    const c = th[mode];
    const sel = `:root[data-palette="${th.id}"][data-theme="${mode}"][data-glass="off"]`;
    const bd = mode === "light" ? "rgba(17, 24, 39, .1)" : "rgba(255, 255, 255, .085)";
    out.push(`${sel} { --bg: ${c.bg}; --side: ${c.side}; --chrome: ${c.side}; --card: ${c.card}; --card-2: ${c.card2}; --text: ${c.text}; --muted: ${c.muted}; --border: ${bd}; }`);
    out.push(`${sel}[data-skin="studio"] { --chrome: ${c.ink}; --side: ${c.ink}; }`);
  }
  return out.join("\n");
}

// puts the theme on <html> (data-palette) + its CSS into <style id="pm-palette">; the accent itself is set by the caller (settings.accent)
export function applyTheme(root, id) {
  const th = themeById(id);
  if (th.id === DEFAULT_THEME) root.removeAttribute("data-palette"); else root.dataset.palette = th.id;
  const doc = root.ownerDocument;
  let el = doc.getElementById("pm-palette");
  if (!el) { el = doc.createElement("style"); el.id = "pm-palette"; doc.head.appendChild(el); }
  const css = themeCss(th.id);
  if (el.textContent !== css) el.textContent = css;
}

// ---- colour maths (used by the tests and by nothing at run time) ----
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export const luminance = h => { const [r, g, b] = hex(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// colour-mix(in srgb, a p%, b) as a hex
export const mix = (a, b, p) => { const A = hex(a), B = hex(b); return "#" + A.map((v, i) => Math.round(v * p + B[i] * (1 - p)).toString(16).padStart(2, "0")).join(""); };
