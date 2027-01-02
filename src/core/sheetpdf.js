// Sheet descriptions (the ones of the Excel export: cols, rows, cells, merges, images) → a PDF that looks the same:
// text you can select, clickable links, the logo; A4 with printable margins, wide sheets landscape, scaled to the page width,
// a footer with page numbers, optional repeated header rows (sheet.repeatRows = n) and landscape / portrait choice (sheet.landscape).
// No library: the TrueType font is embedded as it is (Identity-H) and the logo as a JPEG. Pure – fonts and picture come in as bytes.
import { zlibSync, strToU8 } from "fflate";
import { cellText, colsOf } from "./cellfmt.js";

// ---------- TrueType: what is needed to measure and encode text ----------
export function parseFont(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = o => v.getUint16(o), i16 = o => v.getInt16(o), u32 = o => v.getUint32(o);
  const tables = {};
  for (let i = 0; i < u16(4); i++) {
    const o = 12 + i * 16;
    tables[String.fromCharCode(...bytes.subarray(o, o + 4))] = u32(o + 8);
  }
  const head = tables.head, hhea = tables.hhea, hmtx = tables.hmtx, cmap = tables.cmap;
  const upm = u16(head + 18), nH = u16(hhea + 34);
  const subs = [];
  for (let i = 0; i < u16(cmap + 2); i++) {
    const o = cmap + 4 + i * 8;
    subs.push({ platform: u16(o), enc: u16(o + 2), at: cmap + u32(o + 4) });
  }
  const sub = subs.find(s => s.platform === 3 && s.enc === 10 && u16(s.at) === 12) || subs.find(s => s.platform !== 1 && u16(s.at) === 4);
  if (!sub) throw new Error("unsupported font");
  const t = sub.at;
  const glyph = code => {
    if (u16(t) === 12) {
      for (let i = 0, n = u32(t + 12); i < n; i++) {
        const g = t + 16 + i * 12;
        if (code >= u32(g) && code <= u32(g + 4)) return u32(g + 8) + code - u32(g);
      }
      return 0;
    }
    const seg = u16(t + 6) / 2, ends = t + 14, starts = ends + seg * 2 + 2, deltas = starts + seg * 2, offsets = deltas + seg * 2;
    for (let i = 0; i < seg; i++) {
      if (code > u16(ends + i * 2)) continue;
      const start = u16(starts + i * 2);
      if (code < start) return 0;
      const ro = u16(offsets + i * 2);
      if (!ro) return (code + i16(deltas + i * 2)) & 0xffff;
      const g = u16(offsets + i * 2 + ro + (code - start) * 2);
      return g ? (g + i16(deltas + i * 2)) & 0xffff : 0;
    }
    return 0;
  };
  const width = g => Math.round((u16(hmtx + Math.min(g, nH - 1) * 4) * 1000) / upm);
  const k = 1000 / upm;
  return {
    bytes, glyph, width,
    bbox: [36, 38, 40, 42].map(o => Math.round(i16(head + o) * k)),
    ascent: Math.round(i16(hhea + 4) * k), descent: Math.round(i16(hhea + 6) * k),
  };
}

const hex4 = n => n.toString(16).padStart(4, "0");
const rgb = h => [0, 2, 4].map(i => (parseInt(String(h).slice(i, i + 2), 16) / 255).toFixed(3)).join(" ");
const num = n => +n.toFixed(2);

// ---------- layout: the grid of the sheet in points ----------
const PAGE_W = 595.28, PAGE_H = 841.89, PX = 0.75;
// printable margins (pt): 10 mm at the sides and on top, 15 mm below – the footer sits in the bottom margin
export const MARGIN = { l: 28.35, r: 28.35, t: 28.35, b: 42.5 };
const colPt = w => Math.floor(w * 7 + 5) * PX;

export function sheetPdf(sheets, { regular, bold, logo, footer = "" }) {
  const fonts = [parseFont(regular), parseFont(bold || regular)];
  const used = [new Map(), new Map()]; // glyph → character, per font
  const pages = [];
  let hasImage = false;

  const encode = (s, f) => {
    let out = "", w = 0;
    for (const ch of s) {
      const g = fonts[f].glyph(ch.codePointAt(0));
      if (!g && ch.trim()) continue; // a character the font does not have (emoji …) is left out instead of printing an empty box
      used[f].set(g, ch);
      out += hex4(g);
      w += fonts[f].width(g);
    }
    return { out, w };
  };
  const wrap = (text, f, size, max, wraps) => String(text ?? "").split("\n").flatMap(line => {
    const wid = s => (encode(s, f).w * size) / 1000;
    if (!wraps || wid(line) <= max) return [line];
    const out = [];
    let cur = "";
    for (const word of line.split(/(?<=[\s,;/_-])/)) {
      if (wid(cur + word) <= max) { cur += word; continue; }
      if (cur) out.push(cur);
      cur = "";
      for (const ch of word) { // a word longer than the cell
        if (wid(cur + ch) > max && cur) { out.push(cur); cur = ""; }
        cur += ch;
      }
    }
    return cur ? [...out, cur] : out;
  });

  // ---------- one sheet → its pages ----------
  const draw = sheet => {
  const cols = colsOf(sheet).map(colPt);
  const x = cols.reduce((a, w) => [...a, a[a.length - 1] + w], [0]);
  const nRows = Math.max(0, ...(sheet.cells || []).map(c => c.r + 1), ...(sheet.merges || []).map(m => m.r2 + 1), ...(sheet.rows || []).map(r => r[0] + 1));
  const heights = Array.from({ length: nRows }, () => 15);
  for (const [r, h] of sheet.rows || []) heights[r] = h;
  const total = x[x.length - 1] || PAGE_W;
  const wide = sheet.landscape ?? total > PAGE_W * 1.25; // portrait would make the text too small
  const W = wide ? PAGE_H : PAGE_W, H = wide ? PAGE_W : PAGE_H;
  const k = Math.min((W - MARGIN.l - MARGIN.r) / total, 1.2);
  const boxes = [
    ...(sheet.cells || []).map(c => ({ r1: c.r, c1: c.c, r2: c.r, c2: c.c, v: c.v, fmt: c.fmt || {}, url: c.url })),
    ...(sheet.merges || []).map(m => ({ ...m, fmt: m.fmt || {} })),
  ];
  const fixed = new Set((sheet.rows || []).map(r => r[0]));
  for (const b of boxes) {
    if (!b.fmt.wrap || b.r1 !== b.r2 || fixed.has(b.r1) || b.r1 >= nRows) continue;
    const size = b.fmt.size || 10;
    const n = wrap(cellText(b), b.fmt.bold ? 1 : 0, size, x[b.c2 + 1] - x[b.c1] - 6, true).length;
    heights[b.r1] = Math.max(heights[b.r1], n * size * 1.3 + 2);
  }
  const filled = new Set(boxes.filter(b => String(b.v ?? "") !== "").map(b => b.r1 + ":" + b.c1));

  // rows are not cut; a merged block stays together
  const room = (H - MARGIN.t - MARGIN.b) / k;
  const pageOf = [], topOf = [];
  const newPage = () => pages.push({ W, H, k, fill: [], line: [], text: [], links: [] }) - 1;
  // header rows that repeat on every following page (a table that runs over several pages)
  // sheet.repeatRows = n (rows 0 … n-1) or [from, to) – e.g. [2, 3] repeats only the table header under a title
  const [rFrom, rTo] = [].concat(sheet.repeatRows ?? 0).length > 1 ? [].concat(sheet.repeatRows) : [0, sheet.repeatRows | 0];
  let rep = Math.max(0, Math.min(rTo | 0, nRows)), from = Math.max(0, Math.min(rFrom | 0, rep));
  const repH = heights.slice(from, rep).reduce((a, h) => a + h, 0);
  if (from >= rep || repH > room / 3) rep = from = 0;
  const cont = [];
  let page = newPage(), y = 0;
  for (let r = 0; r < nRows; r++) {
    const block = Math.max(heights[r], ...boxes.filter(b => b.r1 === r && b.r2 > r).map(b => heights.slice(r, b.r2 + 1).reduce((a, h) => a + h, 0)));
    if (y + block > room && y > 0) {
      page = newPage();
      y = 0;
      if (rep && r >= rep) { cont.push(page); y = repH; }
    }
    pageOf[r] = page; topOf[r] = y;
    y += heights[r];
  }

  for (const b of boxes) {
    if (b.r1 >= nRows) continue;
    drawBox(b, pages[pageOf[b.r1]], 0);
    if (b.r1 >= from && b.r2 < rep) for (const pi of cont) drawBox(b, pages[pi], topOf[from]);
  }
  function drawBox(b, p, dy) {
    const left = x[b.c1], w = x[b.c2 + 1] - left;
    const top = topOf[b.r1] - dy, h = heights.slice(b.r1, b.r2 + 1).reduce((a, v) => a + v, 0);
    const bottom = room - top - h;
    if (b.fmt.bg) p.fill.push(`${rgb(b.fmt.bg)} rg ${num(left)} ${num(bottom)} ${num(w + 0.3)} ${num(h + 0.3)} re f`);
    if (b.fmt.border) p.line.push(`0.25 0.25 0.25 RG 0.5 w ${num(left)} ${num(bottom)} ${num(w)} ${num(h)} re S`);
    const text = cellText(b);
    if (!text) return;
    const f = b.fmt.bold ? 1 : 0, size = b.fmt.size || 10;
    const lines = wrap(text, f, size, w - 6, b.fmt.wrap);
    const step = size * 1.3;
    let base = bottom + h / 2 + (lines.length * step) / 2 - size;
    const colour = rgb(b.fmt.color || "000000");
    const align = b.fmt.align || (typeof b.v === "number" ? "right" : "left");
    // too long for the cell: like Excel it runs over empty neighbours, otherwise it is cut at the border
    const clip = !b.fmt.wrap && filled.has(b.r1 + ":" + (b.c2 + 1)) && (encode(text, f).w * size) / 1000 > w - 3;
    if (clip) p.text.push(`q ${num(left)} ${num(bottom)} ${num(w)} ${num(h)} re W n`);
    for (const line of lines) {
      const { out, w: tw } = encode(line, f);
      const lw = (tw * size) / 1000;
      const tx = align === "center" ? left + (w - lw) / 2 : align === "right" ? left + w - lw - 3 : left + 3;
      p.text.push(`BT /F${f} ${size} Tf ${colour} rg ${num(tx)} ${num(base)} Td <${out}> Tj ET`);
      if (b.fmt.underline) p.text.push(`${colour} RG 0.5 w ${num(tx)} ${num(base - 1.5)} m ${num(tx + lw)} ${num(base - 1.5)} l S`);
      base -= step;
    }
    if (clip) p.text.push("Q");
    if (b.url) p.links.push({ url: b.url, rect: [MARGIN.l + left * k, MARGIN.b + bottom * k, MARGIN.l + (left + w) * k, MARGIN.b + (bottom + h) * k].map(num) });
  }
  const image = logo && (sheet.images || [])[0];
  if (image) {
    hasImage = true;
    const px = n => n * PX;
    const w = px(image.w), h = px(image.h);
    pages[pageOf[image.r]].text.push(`q ${num(w)} 0 0 ${num(h)} ${num(x[image.c] + px(image.dx || 0))} ${num(room - topOf[image.r] - px(image.dy || 0) - h)} cm /Im0 Do Q`);
  }
  };
  [sheets].flat().forEach(draw);

  // ---------- footer: text on the left, "page / pages" on the right ----------
  pages.forEach((p, i) => {
    const size = 8, colour = "0.42 0.42 0.42 rg", y = MARGIN.b / 2 - 2;
    const right = pages.length > 1 || footer ? `${i + 1} / ${pages.length}` : "";
    const rw = right ? (encode(right, 0).w * size) / 1000 : 0;
    p.foot = [];
    if (right) p.foot.push(`BT /F0 ${size} Tf ${colour} ${num(p.W - MARGIN.r - rw)} ${num(y)} Td <${encode(right, 0).out}> Tj ET`);
    let text = String(footer || "").replace(/\s+/g, " ").trim();
    const max = p.W - MARGIN.l - MARGIN.r - rw - 16;
    while (text && (encode(text, 0).w * size) / 1000 > max) text = text.slice(0, -2).trimEnd() + "…";
    if (text) p.foot.push(`BT /F0 ${size} Tf ${colour} ${num(MARGIN.l)} ${num(y)} Td <${encode(text, 0).out}> Tj ET`);
  });

  // ---------- the file ----------
  const objs = []; // objs[n - 1] = bytes of object n
  const reserve = () => objs.push(null);
  const set = (n, dict, stream) => {
    const parts = stream ? [strToU8(`<<${dict} /Length ${stream.length}>>\nstream\n`), stream, strToU8("\nendstream")] : [strToU8(`<<${dict}>>`)];
    objs[n - 1] = parts;
    return n;
  };
  const add = (dict, stream) => set(reserve(), dict, stream);
  const packed = (dict, data) => add(`${dict} /Filter /FlateDecode`, zlibSync(data));

  const catalog = reserve(), tree = reserve();
  const fontRefs = fonts.map((f, i) => {
    const name = i ? "PMFont-Bold" : "PMFont";
    const file = packed(`/Length1 ${f.bytes.length}`, f.bytes);
    const desc = add(`/Type /FontDescriptor /FontName /${name} /Flags 32 /FontBBox [${f.bbox.join(" ")}] /ItalicAngle 0 /Ascent ${f.ascent} /Descent ${f.descent} /CapHeight ${f.ascent} /StemV ${i ? 120 : 80} /FontFile2 ${file} 0 R`);
    const widths = [...used[i].keys()].sort((a, b) => a - b).map(g => `${g} [${f.width(g)}]`).join(" ");
    const cid = add(`/Type /Font /Subtype /CIDFontType2 /BaseFont /${name} /CIDSystemInfo <</Registry (Adobe) /Ordering (Identity) /Supplement 0>> /FontDescriptor ${desc} 0 R /CIDToGIDMap /Identity /W [${widths}]`);
    const utf16 = s => [...Array(s.length)].map((_, j) => hex4(s.charCodeAt(j))).join("");
    const pairs = [...used[i]].map(([g, ch]) => `<${hex4(g)}> <${utf16(ch)}>`);
    let map = "/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /PM def /CMapType 2 def 1 begincodespacerange <0000> <FFFF> endcodespacerange ";
    for (let j = 0; j < pairs.length; j += 100) map += `${Math.min(100, pairs.length - j)} beginbfchar ${pairs.slice(j, j + 100).join(" ")} endbfchar `;
    map += "endcmap CMapName currentdict /CMap defineresource pop end end";
    const uni = packed("", strToU8(map));
    return add(`/Type /Font /Subtype /Type0 /BaseFont /${name} /Encoding /Identity-H /DescendantFonts [${cid} 0 R] /ToUnicode ${uni} 0 R`);
  });
  const img = hasImage ? add(`/Type /XObject /Subtype /Image /Width ${logo.width} /Height ${logo.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, logo.jpeg) : 0;
  const resources = `<</Font <</F0 ${fontRefs[0]} 0 R /F1 ${fontRefs[1]} 0 R>>${img ? ` /XObject <</Im0 ${img} 0 R>>` : ""}>>`;
  const esc = s => encodeURI(decodeURI(s)).replace(/[()\\]/g, "\\$&");
  const safe = s => { try { return esc(s); } catch { return s.replace(/[^\x21-\x7e]/g, c => encodeURIComponent(c)).replace(/[()\\]/g, "\\$&"); } };
  const kids = pages.map(p => {
    const content = packed("", strToU8([`q ${num(p.k)} 0 0 ${num(p.k)} ${num(MARGIN.l)} ${num(MARGIN.b)} cm`, ...p.fill, ...p.line, ...p.text, "Q", ...p.foot].join("\n")));
    const annots = p.links.map(l => add(`/Type /Annot /Subtype /Link /Rect [${l.rect.join(" ")}] /Border [0 0 0] /A <</S /URI /URI (${safe(l.url)})>>`));
    return add(`/Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${p.W} ${p.H}] /Resources ${resources} /Contents ${content} 0 R${annots.length ? ` /Annots [${annots.map(a => `${a} 0 R`).join(" ")}]` : ""}`);
  });
  set(catalog, `/Type /Catalog /Pages ${tree} 0 R`);
  set(tree, `/Type /Pages /Kids [${kids.map(n => `${n} 0 R`).join(" ")}] /Count ${kids.length}`);

  const chunks = [strToU8("%PDF-1.7\n%\xE2\xE3\xCF\xD3\n")];
  let length = chunks[0].length;
  const push = b => { chunks.push(b); length += b.length; };
  const offsets = objs.map((parts, i) => {
    const at = length;
    push(strToU8(`${i + 1} 0 obj\n`));
    parts.forEach(push);
    push(strToU8("\nendobj\n"));
    return at;
  });
  const xref = length;
  push(strToU8(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map(o => String(o).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<</Size ${objs.length + 1} /Root ${catalog} 0 R>>\nstartxref\n${xref}\n%%EOF\n`));
  const out = new Uint8Array(length);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}
