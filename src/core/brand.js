// Company look of every Excel export (Settings → Exports). Modules describe their sheets as usual; before saving,
// the base program recolours them: header cells (bold + background) → company colour, other filled cells → light
// tint, titles (bold, ≥ 12 pt) → company colour. Charts keep their own series colours.
export const DEFAULT_BRAND = { primary: "1F3B73", text: "FFFFFF", light: "E8EEF7" };

const hex = v => String(v || "").replace(/^#/, "").toUpperCase();
export const brandOf = settings => ({ ...DEFAULT_BRAND, ...(settings?.exportBrand || {}) });

function recolor(fmt, b) {
  if (!fmt) return fmt;
  if (fmt.bg && fmt.bold) return { ...fmt, bg: hex(b.primary), color: hex(b.text) };
  if (fmt.bg) return { ...fmt, bg: hex(b.light) };
  if (fmt.bold && (fmt.size || 0) >= 12) return { ...fmt, color: hex(b.primary) };
  return fmt;
}

export function brandSpec(spec, settings) {
  const b = brandOf(settings);
  return {
    ...spec,
    sheets: (spec.sheets || []).map(sh => ({
      ...sh,
      cells: (sh.cells || []).map(c => (c.fmt ? { ...c, fmt: recolor(c.fmt, b) } : c)),
      merges: (sh.merges || []).map(m => (m.fmt ? { ...m, fmt: recolor(m.fmt, b) } : m)),
    })),
  };
}

/** wrap pm.call once in the main window: every xlsx_save gets the company colours */
export function installBrand(getSettings) {
  const pm = window.pm, orig = pm.call;
  pm.call = (cmd, args) => (cmd === "xlsx_save" && args?.spec ? orig(cmd, { ...args, spec: brandSpec(args.spec, getSettings()) }) : orig(cmd, args));
  return () => { pm.call = orig; };
}
