// Stickers & GIFs: built-in packs (own cat/dog stickers, OpenMoji) + your own GIFs/images stored in the data folder.
import { useEffect, useState } from "react";
import { api } from "../../core/api.js";
import PACKS from "./packs.json";

export { PACKS };
const BUILTIN = new Map(PACKS.flatMap(p => p.items.map(i => [i.id, i])));
const cache = new Map(); // id → url (blob URL for own media)

export const isOwn = id => String(id).startsWith("u:");
export function builtin(id) {
  return BUILTIN.get(id);
}
export async function mediaUrl(id, data) {
  if (cache.has(id)) return cache.get(id);
  const b = BUILTIN.get(id);
  if (b) return b.src;
  if (!isOwn(id)) return "";
  const rid = id.slice(2);
  const meta = (data?.media || []).find(m => m.id === rid);
  const ext = meta?.ext || "gif";
  const p = (async () => {
    const b64 = await api.call("blob_read", { col: "media", id: rid, ext });
    const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    return URL.createObjectURL(new Blob([bin], { type: ext === "jpg" ? "image/jpeg" : "image/" + ext }));
  })().catch(() => "");
  cache.set(id, p);
  const url = await p;
  cache.set(id, url);
  return url;
}
export function useMediaUrl(id, data) {
  const [url, setUrl] = useState(() => (typeof cache.get(id) === "string" ? cache.get(id) : BUILTIN.get(id)?.src || ""));
  useEffect(() => {
    let live = true;
    Promise.resolve(mediaUrl(id, data)).then(u => live && setUrl(u));
    return () => (live = false);
  }, [id]); // eslint-disable-line
  return url;
}

// favourites + recently used (JSON documents, shared by all windows)
export async function toggleFav(data, id) {
  const favs = data.docs?.["media-favs"] || [];
  await api.writeDoc("media-favs", favs.includes(id) ? favs.filter(x => x !== id) : [id, ...favs]);
}
export async function markUsed(data, id) {
  const rec = (data.docs?.["media-recent"] || []).filter(x => x !== id);
  await api.writeDoc("media-recent", [id, ...rec].slice(0, 40));
}

const extOf = n => (String(n).match(/\.([a-z0-9]+)$/i)?.[1] || "").toLowerCase();
export async function importFiles(paths) {
  const out = [];
  for (const p of paths) {
    const ext = extOf(p);
    if (!["gif", "png", "jpg", "jpeg", "webp"].includes(ext)) continue;
    const name = p.split(/[\\/]/).pop().replace(/\.[^.]+$/, "");
    const m = await api.save("media", { name, ext, tags: "" });
    try {
      await api.call("blob_import", { col: "media", id: m.id, path: p });
      out.push(m);
    } catch (e) {
      await api.remove("media", m.id);
    }
  }
  return out;
}
export async function importBlob(file) {
  const ext = (file.type.split("/")[1] || "png").replace("jpeg", "jpg");
  if (!["gif", "png", "jpg", "webp"].includes(ext)) return null;
  const buf = new Uint8Array(await file.arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  const m = await api.save("media", { name: file.name && file.name !== "image.png" ? file.name.replace(/\.[^.]+$/, "") : "paste " + new Date().toLocaleString(), ext, tags: "" });
  await api.call("blob_write", { col: "media", id: m.id, ext, b64: btoa(bin) });
  return m;
}
export async function removeOwn(m) {
  await api.remove("media", m.id);
  await api.call("blob_remove", { col: "media", id: m.id, ext: m.ext });
  cache.delete("u:" + m.id);
}

// markdown: ![name](sticker:ID) → <img data-media> (filled in after rendering)
export const stickerMd = (id, name) => `![${String(name || "sticker").replace(/[[\]]/g, "")}](sticker:${id})`;
export const expandStickers = md => String(md || "").replace(/!\[([^\]]*)\]\(sticker:([\w:.\-]+)\)/g, (m, alt, id) => `<img class="md-sticker" data-media="${id}" alt="${alt.replace(/"/g, "")}">`);
export async function hydrate(root, data) {
  if (!root) return;
  for (const img of root.querySelectorAll("img[data-media]")) {
    if (img.dataset.done === img.dataset.media) continue;
    img.dataset.done = img.dataset.media;
    img.src = await mediaUrl(img.dataset.media, data);
  }
}
