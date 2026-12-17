// Modules are found automatically: every folder src/modules/<id>/ with an index.js manifest is loaded.
// A new feature = a new folder – nothing else in the program has to change (see README.md).
const found = import.meta.glob("./*/index.js", { eager: true });
// English documentation: manual.en.md next to manual.md (the chapter of the module with the same id)
const en = import.meta.glob("./*/manual.en.md", { eager: true, query: "?raw", import: "default" });

export default Object.entries(found).map(([p, m]) => {
  const mod = m.default;
  const md = en[p.replace(/index.js$/, "manual.en.md")];
  if (mod?.manual && md) mod.manual = mod.manual.map((c, i) => (c.id === mod.id || i === 0 ? { titleEn: mod.title?.en, ...c, mdEn: c.mdEn || md } : c));
  return mod;
}).filter(m => m && m.id);
