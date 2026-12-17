// Flow diagram of a block program: pure function program → SVG text (no DOM, testable in node).
// Used by the "Schéma" tab of the builder and for the SVG / PNG export.
import { catOf, summaryOf, outsOf, L, ASKABLE } from "./blocks.js";

const esc = s => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// text width is estimated (no DOM): average glyph ≈ 0.56 em for a proportional UI font
const cut = (s, px, size) => { s = String(s ?? ""); const max = Math.max(3, Math.floor(px / (size * 0.56))); return s.length > max ? s.slice(0, max - 1) + "…" : s; };
const FONT = "Segoe UI, system-ui, -apple-system, Roboto, Helvetica, Arial, sans-serif";
const C = { ink: "#0f172a", mute: "#64748b", line: "#cbd5e1", edge: "#e2e8f0", bg: "#ffffff", warn: "#b45309" };
const T = {
  sk: { start: "Štart", end: "Hotovo", inputs: n => (n === 1 ? "1 vstup sa pýta pri spustení" : n + " vstupy sa pýtajú pri spustení"), loop: "opakuj", yes: "ak platí", no: "inak sa preskočí", empty: "Prázdny skript – pridaj bloky", made: "Vytvorené v Project Manageri" },
  en: { start: "Start", end: "Done", inputs: n => (n === 1 ? "1 input is asked at run" : n + " inputs are asked at run"), loop: "repeat", yes: "if true", no: "otherwise skipped", empty: "Empty script – add blocks", made: "Made in Project Manager" },
};

const askedOf = (def, b) => (def?.params || []).filter(p => ASKABLE.includes(p.type) && b.ask?.[p.k]).map(p => "🎛 " + L(p.label, "sk"));

/** @returns {{ svg: string, width: number, height: number }} */
export function flowSvg(program, defs, o = {}) {
  const lang = o.lang === "en" ? "en" : "sk";
  const tx = T[lang];
  const W = 400, PAD = 28, GAP = 26;
  let askedTotal = 0;

  const arrow = (cx, y1, y2) => `<path d="M${cx} ${y1} V${y2 - 1}" stroke="${C.line}" stroke-width="2" fill="none" marker-end="url(#ar)"/>`;

  // one list of blocks at (x, y), width w → { svg, y (bottom), first, last (y of the first / last block's centre line) }
  const list = (blocks, x, y, w, prefix) => {
    let svg = "", first = null, last = null, prev = null;
    blocks.forEach((b, i) => {
      if (prev != null) { svg += arrow(x + w / 2, prev, y + GAP); y += GAP; }
      const r = node(b, defs.get(b.type), x, y, w, prefix ? `${prefix}.${i + 1}` : String(i + 1));
      svg += r.svg;
      if (first == null) first = r.mid;
      last = r.lastMid;
      y = r.y; prev = y;
    });
    return { svg, y, first, last };
  };

  const node = (b, def, x, y, w, num) => {
    const cat = catOf(def?.cat);
    const name = def ? L(def.name, lang) : b.type;
    const sum = summaryOf(def, b, lang);
    const outs = def ? outsOf(def, b) : [];
    const asked = askedOf(def, b); askedTotal += asked.length;
    const chips = [...outs.map(n => ({ t: "→ " + n, c: cat.color })), ...asked.map(n => ({ t: n, c: "#d97706" }))];
    const h = 58 + (chips.length ? 24 : 0);
    const s = [];
    s.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${C.bg}" stroke="${C.edge}" stroke-width="1.5"/>`);
    s.push(`<rect x="${x}" y="${y + 14}" width="5" height="${h - 28}" rx="2.5" fill="${cat.color}"/>`);
    s.push(`<circle cx="${x + 32}" cy="${y + 29}" r="17" fill="${cat.color}" fill-opacity="0.16"/>`);
    s.push(`<text x="${x + 32}" y="${y + 35}" font-size="17" text-anchor="middle">${esc(def?.icon || "🧩")}</text>`);
    s.push(`<text x="${x + 58}" y="${y + 25}" font-size="14" font-weight="700" fill="${C.ink}">${esc(cut(name, w - 58 - 40, 14))}</text>`);
    if (sum) s.push(`<text x="${x + 58}" y="${y + 44}" font-size="12" fill="${C.mute}">${esc(cut(sum, w - 58 - 16, 12))}</text>`);
    s.push(`<text x="${x + w - 12}" y="${y + 22}" font-size="11" font-weight="600" fill="${C.mute}" text-anchor="end">${esc(num)}</text>`);
    let cx = x + 58;
    for (let i = 0; i < chips.length; i++) {
      const c = chips[i], label = cut(c.t, 150, 11), cw = Math.round(label.length * 6.3 + 14);
      if (cx + cw > x + w - 12) { s.push(`<text x="${cx}" y="${y + h - 13}" font-size="11" fill="${C.mute}">+${chips.length - i}</text>`); break; }
      s.push(`<rect x="${cx}" y="${y + h - 27}" width="${cw}" height="19" rx="9.5" fill="${c.c}" fill-opacity="0.14"/>`);
      s.push(`<text x="${cx + 7}" y="${y + h - 14}" font-size="11" font-weight="600" fill="${c.c === "#d97706" ? C.warn : C.ink}">${esc(label)}</text>`);
      cx += cw + 6;
    }
    let svg = `<g>${s.join("")}</g>`;
    let yy = y + h;
    const mid = y + h / 2;
    let lastMid = mid;
    if (def?.container) {
      const kids = b.children || [];
      const top = yy + GAP;
      svg += arrow(x + w / 2, yy, top);
      const inner = list(kids, x + 26, top + 34, w - 52, num);
      const bottom = (kids.length ? inner.y : top + 34 + 26) + 18;
      const isLoop = def.id === "each";
      svg += `<rect x="${x + 10}" y="${top}" width="${w - 20}" height="${bottom - top}" rx="14" fill="${cat.color}" fill-opacity="0.045" stroke="${cat.color}" stroke-opacity="0.55" stroke-width="1.5" stroke-dasharray="6 5"/>`
        + `<text x="${x + 24}" y="${top + 21}" font-size="11.5" font-weight="700" fill="${cat.color}">${esc((isLoop ? "↻ " + tx.loop : "? " + tx.yes).toUpperCase())}</text>`;
      if (!isLoop) svg += `<text x="${x + w - 24}" y="${top + 21}" font-size="11" fill="${C.mute}" text-anchor="end">${esc(tx.no)}</text>`;
      svg += kids.length ? inner.svg : `<text x="${x + w / 2}" y="${top + 34 + 16}" font-size="12" fill="${C.mute}" text-anchor="middle">${esc(lang === "sk" ? "(prázdne)" : "(empty)")}</text>`;
      if (isLoop && kids.length) svg += `<path d="M${x + w - 26} ${inner.last} H${x + w - 17} V${inner.first} H${x + w - 27}" stroke="${cat.color}" stroke-width="2" fill="none" marker-end="url(#ar2)" stroke-opacity="0.8"/>`;
      yy = bottom; lastMid = bottom - 10;
    }
    return { svg, y: yy, mid, lastMid };
  };

  // ---- assemble
  const X = 20;
  const name = (program.name || "").trim() || (lang === "sk" ? "Skript" : "Script");
  let y = 20;
  const head = [];
  head.push(`<text x="${X}" y="${y + 18}" font-size="19" font-weight="800" fill="${C.ink}">${esc(cut(name, W + 80, 19))}</text>`);
  y += 28;
  if (program.desc) { head.push(`<text x="${X}" y="${y + 14}" font-size="12.5" fill="${C.mute}">${esc(cut(program.desc, W + 80, 12.5))}</text>`); y += 22; }
  y += 22;
  const startY = y;
  const empty = !(program.blocks || []).length;
  const body = list(program.blocks || [], X, startY + 40 + GAP, W, "");
  const pill = (yy, text, color) => `<rect x="${X + W / 2 - 110}" y="${yy}" width="220" height="40" rx="20" fill="${color}"/><text x="${X + W / 2}" y="${yy + 25.5}" font-size="13.5" font-weight="700" fill="#fff" text-anchor="middle">${esc(text)}</text>`;
  const parts = [pill(startY, "▶ " + tx.start, "#2563eb")];
  let endY;
  if (empty) {
    parts.push(`<text x="${X + W / 2}" y="${startY + 40 + GAP + 14}" font-size="12.5" fill="${C.mute}" text-anchor="middle">${esc(tx.empty)}</text>`);
    endY = startY + 40 + GAP + 40;
  } else {
    parts.push(arrow(X + W / 2, startY + 40, startY + 40 + GAP), body.svg, arrow(X + W / 2, body.y, body.y + GAP));
    endY = body.y + GAP;
  }
  parts.push(pill(endY, "✓ " + tx.end, "#059669"));
  if (askedTotal) parts.push(`<text x="${X + W / 2}" y="${startY - 6}" font-size="11.5" fill="${C.warn}" text-anchor="middle" font-weight="600">🎛 ${esc(tx.inputs(askedTotal))}</text>`);
  const height = endY + 40 + 34;
  const width = W + X * 2;
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${esc(FONT)}">`,
    `<defs><marker id="ar" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto"><path d="M1 1 L9 5 L1 9 z" fill="${C.line}"/></marker><marker id="ar2" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto"><path d="M1 1 L9 5 L1 9 z" fill="#64748b"/></marker></defs>`,
    `<rect width="${width}" height="${height}" fill="${C.bg}"/>`,
    ...head, ...parts,
    `<text x="${width - 14}" y="${height - 12}" font-size="10" fill="${C.line}" text-anchor="end">${esc(tx.made)}</text>`,
    `</svg>`,
  ].join("\n");
  return { svg, width, height };
}
