// The DNO / TSO comment sheet itself (.xlsx / .xlsm): find the comment table, read it, and write the responses back
// into a copy of their file – only the response cells change, formatting and everything else stays as it was.
// Works on the unzipped files { "xl/…": Uint8Array } (fflate), with strFromU8 / strToU8 given by the caller.

const unesc = s => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&").replace(/_x000D_/g, "");
const esc = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
// all text of <t> elements (rich text is split into several), phonetic hints left out
const textOf = xml => [...xml.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, "").matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map(m => unesc(m[1])).join("");

export const colNo = ref => [...ref.match(/^[A-Z]+/)[0]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
export const colName = n => { let s = ""; for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };

const CELL = /<((?:\w+:)?c)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g;
const ROW = /<((?:\w+:)?row)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g;
const attr = (attrs, name) => attrs.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`))?.[1];

/** sheets in workbook order: [{ name, path }] */
export function sheetList(files, str) {
  const wb = str(files["xl/workbook.xml"] || new Uint8Array());
  const rels = str(files["xl/_rels/workbook.xml.rels"] || new Uint8Array());
  const target = Object.fromEntries([...rels.matchAll(/<Relationship\b[^>]*>/g)].map(m => [attr(m[0].slice(13), "Id"), attr(m[0].slice(13), "Target")]));
  return [...wb.matchAll(/<(?:\w+:)?sheet\b([^>]*?)\/?>/g)].map(m => {
    const t = target[attr(m[1], "r:id")] || "";
    return { name: unesc(attr(m[1], "name") || ""), path: t.startsWith("/") ? t.slice(1) : "xl/" + t };
  }).filter(x => files[x.path]);
}

/** rows of one sheet: Map(row number → Map(column number → text)) */
export function readSheet(files, path, str) {
  const sst = files["xl/sharedStrings.xml"];
  const shared = sst ? [...str(sst).matchAll(/<((?:\w+:)?si)\b[^>]*?(?:\/>|>([\s\S]*?)<\/\1>)/g)].map(m => textOf(m[2] || "")) : [];
  const rows = new Map();
  for (const r of str(files[path]).matchAll(ROW)) {
    const cells = new Map();
    let col = 0;
    for (const c of (r[3] || "").matchAll(CELL)) {
      const ref = attr(c[2], "r"), type = attr(c[2], "t");
      col = ref ? colNo(ref) : col + 1;
      const body = c[3] || "";
      const v = body.match(/<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/)?.[1];
      const text = type === "inlineStr" ? textOf(body) : type === "s" ? shared[+v] || "" : v !== undefined ? unesc(v) : "";
      if (text.trim()) cells.set(col, text.trim());
    }
    rows.set(+attr(r[2], "r") || rows.size + 1, cells);
  }
  return rows;
}

// header words → which column is what (their sheets differ; English and Slovak)
const HEAD = {
  response: /(response|reply|answer|resolution|odpove|vyjadren|stanovisko)/,
  comment: /(comment|pripomien|remark|observation|query|finding|question)/,
  ref: /^(no\.?|nr\.?|#|id|ref\.?|item|č\.?|číslo|p\.\s?č\.?)( |$)/,
  clause: /(clause|section|chapter|page|reference|článok|strana|kapitol)/,
  by: /(author|reviewer|raised|originator|autor|from|by)\b/,
  status: /(status|stav)/,
};

/** the first sheet that has a comment table: { sheet, path, header: row, cols: { comment, response, ref, clause, by }, items: [{ row, ref, clause, by, comment, response }] } */
export function findTable(files, str) {
  for (const { name, path } of sheetList(files, str)) {
    const rows = readSheet(files, path, str);
    for (const [n, cells] of rows) {
      if (n > 40) break;
      const cols = {};
      let last = 0;
      for (const [c, raw] of cells) {
        const text = raw.toLowerCase().replace(/\s+/g, " ");
        last = Math.max(last, c);
        if (text.length > 60) continue;
        // "Response to comment" is a response column, "Comment status" is neither
        const key = HEAD.status.test(text) ? null : HEAD.response.test(text) ? "response" : HEAD.comment.test(text) ? "comment"
          : HEAD.ref.test(text) ? "ref" : HEAD.clause.test(text) ? "clause" : HEAD.by.test(text) ? "by" : null;
        if (key && !cols[key]) cols[key] = c;
      }
      if (!cols.comment || cells.size < 2) continue;
      const added = !cols.response;
      if (added) cols.response = last + 1;
      const items = [];
      for (const [r, row] of rows) {
        if (r <= n || !row.get(cols.comment)) continue;
        items.push({ row: r, ref: row.get(cols.ref) || "", clause: row.get(cols.clause) || "", by: row.get(cols.by) || "", comment: row.get(cols.comment), response: added ? "" : row.get(cols.response) || "" });
      }
      return { sheet: name, path, header: n, cols, added, items };
    }
  }
  return null;
}

/** writes [{ row, col, text }] into one sheet (the cell keeps its style); returns the changed files */
export function writeCells(files, path, changes, str, u8) {
  const byRow = new Map();
  for (const c of changes) byRow.set(c.row, [...(byRow.get(c.row) || []), c]);
  const xml = str(files[path]).replace(ROW, (whole, tag, attrs, body = "") => {
    const n = +attr(attrs, "r");
    const todo = byRow.get(n);
    if (!todo) return whole;
    byRow.delete(n);
    const p = tag.includes(":") ? tag.split(":")[0] + ":" : "";
    const cells = [...body.matchAll(CELL)].map(m => ({ col: colNo(attr(m[2], "r") || "A"), xml: m[0], style: attr(m[2], "s") }));
    for (const c of todo) {
      const old = cells.find(x => x.col === c.col);
      // a new cell takes the style of its left neighbour (borders, wrapping)
      const style = old ? old.style : [...cells].reverse().find(x => x.col < c.col)?.style;
      const cell = `<${p}c r="${colName(c.col)}${n}"${style ? ` s="${style}"` : ""} t="inlineStr"><${p}is><${p}t xml:space="preserve">${esc(c.text)}</${p}t></${p}is></${p}c>`;
      if (old) old.xml = cell;
      else cells.push({ col: c.col, xml: cell, style });
    }
    cells.sort((a, b) => a.col - b.col);
    return `<${tag}${attrs.replace(/\s+spans="[^"]*"/, "")}>${cells.map(x => x.xml).join("")}</${tag}>`;
  });
  if (byRow.size) throw new Error("row not found: " + [...byRow.keys()].join(", "));
  return { ...files, [path]: u8(xml) };
}
