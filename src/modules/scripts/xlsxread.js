// Minimal .xlsx reader for the run comparison: zip (stored / deflate) + sheet XML → tables of cell texts.
// Values only (no formulas, styles, dates stay serial numbers). Needs DecompressionStream (WebView2 and Node 18+ have it).
import { tableOf } from "./compare.js";

const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const dec = new TextDecoder("utf-8");

async function inflateRaw(bytes) {
  const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

/** { "xl/workbook.xml": () => Promise<Uint8Array>, … } from the central directory of a zip */
export function zipEntries(b) {
  let e = b.length - 22;
  while (e >= 0 && u32(b, e) !== 0x06054b50) e--;
  if (e < 0) throw new Error("not a zip");
  const n = u16(b, e + 10);
  let p = u32(b, e + 16);
  const out = {};
  for (let i = 0; i < n && u32(b, p) === 0x02014b50; i++) {
    const method = u16(b, p + 10), csize = u32(b, p + 20), nl = u16(b, p + 28), xl = u16(b, p + 30), cl = u16(b, p + 32), off = u32(b, p + 42);
    const name = dec.decode(b.subarray(p + 46, p + 46 + nl));
    out[name] = async () => {
      const start = off + 30 + u16(b, off + 26) + u16(b, off + 28);
      const data = b.subarray(start, start + csize);
      if (method === 0) return data;
      if (method === 8) return inflateRaw(data);
      throw new Error("zip method " + method);
    };
    p += 46 + nl + xl + cl;
  }
  return out;
}

const unxml = s => s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (_, m) => {
  if (m[0] === "#") return String.fromCodePoint(m[1] === "x" || m[1] === "X" ? parseInt(m.slice(2), 16) : parseInt(m.slice(1), 10));
  return { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" }[m.toLowerCase()];
});
const textOf = xml => [...xml.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(m => unxml(m[1])).join("");
const colIndex = ref => { let n = 0; for (const c of ref.match(/^[A-Z]+/)?.[0] || "A") n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };

/** bytes of an .xlsx → [{ name, cols, rows }] (the first non-empty row of a sheet is its header) */
export async function readXlsx(bytes, { maxRows = 20000, maxCols = 200 } = {}) {
  const z = zipEntries(bytes);
  const get = async n => (z[n] ? dec.decode(await z[n]()) : "");
  const shared = [...(await get("xl/sharedStrings.xml")).matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map(m => textOf(m[1]));
  const wb = await get("xl/workbook.xml");
  const rels = Object.fromEntries([...(await get("xl/_rels/workbook.xml.rels")).matchAll(/<Relationship\b[^>]*>/g)].map(m => {
    const id = /\bId="([^"]*)"/.exec(m[0])?.[1], target = /\bTarget="([^"]*)"/.exec(m[0])?.[1];
    return [id, target];
  }));
  const sheets = [...wb.matchAll(/<sheet\b[^>]*>/g)].map((m, i) => {
    const rid = /\br:id="([^"]*)"/.exec(m[0])?.[1];
    const t = rels[rid] || `worksheets/sheet${i + 1}.xml`;
    return { name: unxml(/\bname="([^"]*)"/.exec(m[0])?.[1] || "Sheet" + (i + 1)), path: t.startsWith("/") ? t.slice(1) : "xl/" + t };
  });
  const out = [];
  for (const sh of sheets) {
    const xml = await get(sh.path);
    if (!xml) continue;
    const grid = [];
    for (const rm of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      if (grid.length >= maxRows) break;
      const rr = /\br="(\d+)"/.exec(rm[1])?.[1];
      const rowNo = rr ? Number(rr) - 1 : grid.length;
      const cells = [];
      for (const cm of (rm[2] || "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = cm[1], body = cm[2] || "";
        const ref = /\br="([A-Z]+\d+)"/.exec(attrs)?.[1];
        const ci = ref ? colIndex(ref) : cells.length;
        if (ci >= maxCols) continue;
        const type = /\bt="([^"]*)"/.exec(attrs)?.[1] || "n";
        const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
        let val = "";
        if (type === "s") val = shared[Number(v)] ?? "";
        else if (type === "inlineStr") val = textOf(body);
        else if (type === "b") val = v === "1" ? "TRUE" : "FALSE";
        else if (v != null) val = unxml(v);
        cells[ci] = val;
      }
      while (grid.length < rowNo) grid.push([]);
      grid[rowNo] = Array.from(cells, c => c ?? "");
    }
    const rows = grid.map(r => r || []);
    const first = rows.findIndex(r => r.some(c => c !== ""));
    out.push({ name: sh.name, ...tableOf(first < 0 ? [] : rows.slice(first)) });
  }
  return out;
}
