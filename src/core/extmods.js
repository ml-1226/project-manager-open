// Loads modules written against the SDK (core/sdk.js) before the app starts:
//  1. shipped with the program: plugins/<id>/ in this repository (bundled into the exe)
//  2. <app folder>\modules\<id>\      – modules next to Project Manager.exe
//  3. <data folder>\modules\<id>\     – your own modules, synced with OneDrive to every PC
// A folder = module.json ({ id, version, title, desc, sdk }) + module.js (export default sdk => manifest) + manual.md.
// The same id in a later place with a higher version replaces the earlier one (fix a module without a new release).
import { sdk, SDK_VERSION } from "./sdk.js";
import { registry } from "./registry.js";

const bundledJson = import.meta.glob("../../plugins/*/module.json", { eager: true, import: "default" });
const bundledCode = import.meta.glob("../../plugins/*/module.js", { eager: true });
const bundledManual = import.meta.glob("../../plugins/*/manual.md", { eager: true, query: "?raw", import: "default" });
const bundledManualEn = import.meta.glob("../../plugins/*/manual.en.md", { eager: true, query: "?raw", import: "default" });

/** what happened at start (Settings → Modules shows it) */
export const extState = { dirs: [], items: [] };

const ver = v => String(v || "0").split(".").map(n => parseInt(n, 10) || 0);
const newer = (a, b) => { const x = ver(a), y = ver(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };

function build(factory, manifest, manual, info, manualEn) {
  if (typeof factory !== "function") throw new Error("module.js must `export default sdk => ({ … })`");
  const m = factory(sdk, { ...info, manifest });
  if (!m || typeof m !== "object") throw new Error("module.js returned no manifest");
  const id = m.id || manifest.id;
  if (!/^[a-z0-9-]+$/.test(id || "")) throw new Error("id: a-z, 0-9, -");
  const out = { pkg: "extra", ...m, id, version: manifest.version || m.version || "0", title: m.title || manifest.title, desc: m.desc || manifest.desc, external: info.source };
  // a module brings its own styles: css: "…" (injected once, replaced on reload)
  if (m.css) {
    const el = document.getElementById("mod-css-" + id) || document.head.appendChild(Object.assign(document.createElement("style"), { id: "mod-css-" + id }));
    el.textContent = m.css;
  }
  if (manual && !out.manual) out.manual = [{ order: m.manualOrder ?? 80, id, title: (manifest.title && (manifest.title.sk || manifest.title.en)) || id, titleEn: manifest.title?.en, md: manual, mdEn: manualEn || undefined }];
  return out;
}

// the desktop app serves module folders through its pmmod:// protocol (Windows: http://pmmod.localhost/…) – the module
// can also import its own further files relatively (import "./util.js"). The browser preview uses a blob URL.
async function importModule(x) {
  if (window.pm?.native) {
    const base = /Windows/.test(navigator.userAgent) ? "http://pmmod.localhost" : "pmmod://localhost";
    const dir = String(x.dir).split(/[\\/]/).pop();
    const entry = (x.manifest.main || "module.js").replace(/[\\/]/g, "");
    return (await import(/* @vite-ignore */ `${base}/${x.source}/${dir}/${entry}?v=${encodeURIComponent(x.manifest.version || "")}-${Date.now()}`)).default;
  }
  const url = URL.createObjectURL(new Blob([x.code], { type: "text/javascript" }));
  try { return (await import(/* @vite-ignore */ url)).default; } finally { URL.revokeObjectURL(url); }
}

export async function loadExternal() {
  const found = new Map(); // id → module
  const note = (dir, source, o) => extState.items.push({ dir, source, ...o });
  // 1. bundled
  for (const [p, manifest] of Object.entries(bundledJson)) {
    const base = p.replace(/module\.json$/, "");
    try {
      const m = build(bundledCode[base + "module.js"]?.default, manifest, bundledManual[base + "manual.md"], { source: "bundled", dir: base }, bundledManualEn[base + "manual.en.md"]);
      found.set(m.id, m);
      note(base, "bundled", { id: m.id, version: m.version, ok: true });
    } catch (e) { note(base, "bundled", { id: manifest.id, error: String(e.message || e) }); }
  }
  // 2. + 3. folders (desktop app)
  if (window.pm?.native) {
    try {
      const r = await window.pm.call("modules_list");
      extState.dirs = r.dirs || [];
      for (const x of r.modules || []) {
        if (x.error || !x.code) { note(x.dir, x.source, { id: x.manifest?.id, error: x.error || "module.js missing" }); continue; }
        if (x.manifest.sdk && x.manifest.sdk > SDK_VERSION) { note(x.dir, x.source, { id: x.manifest.id, error: `needs SDK ${x.manifest.sdk} (app has ${SDK_VERSION}) – update the app` }); continue; }
        const prev = found.get(x.manifest.id);
        if (prev && !newer(x.manifest.version, prev.version)) { note(x.dir, x.source, { id: x.manifest.id, version: x.manifest.version, skipped: `older than ${prev.version}` }); continue; }
        try {
          const m = build(await importModule(x), x.manifest, x.manual, { source: x.source, dir: x.dir }, x.manualEn);
          found.set(m.id, m);
          note(x.dir, x.source, { id: m.id, version: m.version, ok: true, replaces: prev ? prev.version : null });
        } catch (e) { note(x.dir, x.source, { id: x.manifest.id, error: String(e.message || e) }); }
      }
    } catch (e) { note("", "data", { error: "modules_list: " + e }); }
  }
  registry.addModules([...found.values()]);
}
