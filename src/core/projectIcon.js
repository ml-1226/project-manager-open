// Project icon: emoji code points that the "PM Icons" font draws as Lucide line icons (scripts/icon-map.json).
// [glyph, name (shown as tooltip)]. Only glyphs from the map, so every icon looks the same in every look.
export const PROJECT_ICONS = [
  ["⚡", "Zap"], ["🔋", "Battery"], ["☀", "Sun"], ["💧", "Droplet"], ["🔥", "Flame"], ["🌙", "Moon"],
  ["🏗", "Construction"], ["🏢", "Building"], ["🏠", "House"], ["🏥", "Hospital"], ["🌐", "Globe"], ["🗺", "Map"],
  ["📊", "Chart"], ["📈", "Trend"], ["📐", "Ruler"], ["🧮", "Calculator"], ["⚙", "Settings"], ["🧲", "Magnet"],
  ["🧪", "Flask"], ["🧩", "Puzzle"], ["🎯", "Target"], ["🚀", "Rocket"], ["🚗", "Car"], ["✈", "Plane"],
  ["💼", "Briefcase"], ["📦", "Package"], ["📚", "Library"], ["🎓", "Study"], ["💡", "Idea"], ["🏁", "Flag"],
  ["⭐", "Star"], ["🔒", "Lock"],
];
const OK = new Set(PROJECT_ICONS.map(x => x[0]));

/** the icon of a project: one of the offered glyphs (a stray value in old or hand-edited data shows as no icon; the variation selector is ignored) */
export const projectIcon = p => {
  const g = typeof p?.icon === "string" ? p.icon.replace(/\uFE0F/g, "") : "";
  return OK.has(g) ? g : "";
};
