// Shared library of own blocks: a plain folder (e.g. on OneDrive) with one file `<name>.pmblock.json` per block.
// Nothing else is needed – colleagues point the builder at the same folder (⭐ My blocks → Shared library).
import { ident } from "./blocks.js";

const EXT = ".pmblock.json";
const sepOf = folder => (String(folder).includes("\\") ? "\\" : "/");
export const isBlockDef = b => b && typeof b === "object" && b.name && Array.isArray(b.params) && typeof b.code === "string";

/** blocks of the folder: [{ ...block, shared: true, _path }] – a broken file is skipped */
export async function listShared(folder) {
  if (!folder) return [];
  const r = await window.pm.call("scan_folder", { path: folder, exts: ["json"] });
  const files = (r?.files || []).filter(f => f?.path && String(f.name || f.path).toLowerCase().endsWith(EXT));
  const out = [];
  for (const f of files) {
    try {
      const j = JSON.parse((await window.pm.call("fs_read_text", { path: f.path, max: 2 * 1024 * 1024 })).text);
      const b = j?.block || j;
      if (!isBlockDef(b)) continue;
      out.push({ ...b, id: b.id || "s_" + ident(b.name).toLowerCase(), shared: true, _path: f.path });
    } catch { /* broken file */ }
  }
  return out.sort((a, b) => String(a.name).localeCompare(String(b.name)));
}

/** writes (or overwrites) the block's file; returns its path */
export async function publishBlock(folder, block) {
  const { shared, _path, custom, ...plain } = block;
  const path = _path || folder.replace(/[\\/]+$/, "") + sepOf(folder) + (ident(typeof plain.name === "string" ? plain.name : plain.name?.sk || plain.name?.en || "block").toLowerCase() || "block") + EXT;
  await window.pm.call("save_text", { name: "block", ext: "json", content: JSON.stringify({ pmBlock: 1, block: plain }, null, 2), path });
  return path;
}

export const unpublishBlock = path => window.pm.call("fs_trash", { paths: [path] });
