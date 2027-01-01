// Density of the whole UI: compact (more rows on screen) · normal · airy (more space). Setting `density`, html[data-density] (see density.css).
export const DENSITIES = ["compact", "normal", "airy"];
export const normDensity = d => (DENSITIES.includes(d) ? d : "normal");
export const nextDensity = d => DENSITIES[(DENSITIES.indexOf(normDensity(d)) + 1) % DENSITIES.length];
export const applyDensity = (root, d) => { root.dataset.density = normDensity(d); };
// the icon of each step: 4 tight lines / 3 lines / 2 lines far apart
export const DENSITY_ICON = {
  compact: "M4 5h16M4 9.7h16M4 14.3h16M4 19h16",
  normal: "M4 6h16M4 12h16M4 18h16",
  airy: "M4 8h16M4 16h16",
};
// space between boxes / cards that is computed in JS (Boxes): 16 px → 10 / 16 / 24
export const scaleGap = g => g * ({ compact: 0.625, airy: 1.5 }[document.documentElement.dataset.density] || 1);
