// Recognize standards from file names and group several files (editions, parts, amendments) under one standard.
// Heuristic – everything can be corrected by hand in the library.

const ORGS = ["BS EN IEC", "BS EN", "BS IEC", "EN IEC", "IEC TS", "IEC TR", "IEC", "IEEE Std", "IEEE", "ISO IEC", "ISO", "CLC TS", "CLC TR", "CLC", "CENELEC",
  "ENA EREC", "ENA ER", "ENA ETR", "EREC", "ETR", "ER", "VDE AR N", "VDE", "DIN EN", "DIN VDE", "DIN", "STN EN", "STN", "NF EN", "CEI", "UNE EN", "OVE", "Synergrid", "NC", "EN", "BS"];
const ORG_RE = new RegExp("(?:^|\\s)(" + ORGS.map(o => o.replace(/ /g, "[\\s-]?")).join("|") + ")[\\s-]?(?=[A-Z]{0,3}\\d)", "i");
const CODE_RE = /^([A-Z]{0,3}\d{1,6}[A-Z]?(?:[-./]\d{1,5}[A-Z]?){0,4})/i;
// codes that are known without an organisation prefix (UK engineering recommendations, Synergrid …)
const BARE_RE = /(?:^|\s)((?:EREC\s?)?(?:G|P)\d{1,3}(?:[-/]\d{1,3})?|C\d{1,2}[\s\-/]\d{1,2})(?=[\s_.,]|$)/i;
const ED_RES = [
  [/\bed(?:ition)?\.?\s?(\d+(?:\.\d+)?)\b/i, m => `Ed. ${m[1]}`],
  [/\biss(?:ue)?\.?\s?(\d+)\b/i, m => `Issue ${m[1]}`],
  [/\brev(?:ision)?\.?\s?([0-9]+[A-Z]?|[A-Z])\b/i, m => `Rev ${m[1].toUpperCase()}`],
  [/\b(?:amd|amendment)\.?\s?(\d+)\b/i, m => `Amd ${m[1]}`],
  [/\+\s?A(\d+)(?::\d{4})?/i, m => `+A${m[1]}`],
  [/\bv(\d+(?:\.\d+)*)\b/i, m => `v${m[1]}`],
];
const YEAR_RE = /(?:^|[\s:_\-(])((?:19|20)\d{2})(?=$|[\s)_.\-+])/;

const clean = s => s.replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
// BS EN 50549-1 = EN 50549-1, IEC TR 61000-3-6 = IEC 61000-3-6, ENA EREC G99 = EREC G99, Synergrid C10/11 = C10-11
const stripNational = code => code.replace(/^(BS|DIN|STN|NF|UNE|OVE)\s+(?=(EN|IEC))/i, "").replace(/^(ENA|Synergrid)\s+/i, "").replace(/^EREC\s+/i, "").replace(/\b(TR|TS)\s+/i, "");

export function parseName(fileName) {
  let s = clean(fileName.replace(/\.[^.]+$/, ""));
  const out = { org: "", code: "", title: "", edition: [], year: "" };
  let m = s.match(ORG_RE);
  if (m) {
    const after = s.slice(m.index + m[0].length);
    const c = after.match(CODE_RE);
    if (c) {
      out.org = clean(m[1].replace(/-/g, " ")).toUpperCase().replace("STD", "Std").replace("SYNERGRID", "Synergrid");
      out.code = c[1].replace(/\//g, "-").toUpperCase();
      // "50549-1-2019", "519-2022": the last part is the year, not part of the number
      const ym = out.code.match(/^(.+?)[-.]((?:19|20)\d{2})$/);
      if (ym) {
        out.code = ym[1];
        out.year = ym[2];
      }
      s = (s.slice(0, m.index) + " " + after.slice(c[0].length)).trim();
    }
  }
  if (!out.code) {
    m = s.match(BARE_RE);
    if (m) {
      out.code = m[1].replace(/[\s/]+(?=\d)/g, "-").replace(/\//g, "-").replace(/\s+/g, " ").toUpperCase();
      s = (s.slice(0, m.index) + " " + s.slice(m.index + m[0].length)).trim();
    }
  }
  for (const [re, f] of ED_RES) {
    const e = s.match(re);
    if (e) {
      out.edition.push(f(e));
      s = s.replace(e[0], " ");
    }
  }
  // all years: the first one is the edition year, a later one belongs to the amendment (+A1:2023)
  const years = [];
  let y;
  while ((y = s.match(YEAR_RE))) {
    years.push(y[1]);
    s = s.replace(y[1], " ");
  }
  if (!out.year && years.length) out.year = years.shift();
  const amd = out.edition.findIndex(e => /^\+A\d+$/.test(e));
  if (amd >= 0 && years.length) out.edition[amd] += ":" + years.shift();
  out.edition = out.edition.join(" ");
  out.title = clean(s.replace(/^[\s\-–:,.()]+|[\s\-–:,.(]+$/g, "").replace(/\(\s*\)/g, ""));
  const full = [out.org, out.code].filter(Boolean).join(" ");
  // grouping key: national adoptions (BS EN …) group with the EN / IEC standard
  out.key = out.code ? stripNational(full).toUpperCase().replace(/\s+/g, " ") : "T:" + out.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  out.display = full;
  return out;
}

// newer edition first: year, then numbers inside the edition text
export function edRank(e) {
  const nums = String(e.edition || "").match(/\d+(?:\.\d+)?/g) || [];
  return [Number(e.year) || 0, ...nums.map(Number)];
}
export const cmpEd = (a, b) => {
  const x = edRank(a), y = edRank(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (y[i] || 0) - (x[i] || 0);
  return 0;
};

/** files: [{path, name, size, modified}] → groups [{key, org, code, title, edition, year, files:[{path, edition, year}]}] */
export function groupFiles(files) {
  const groups = new Map();
  for (const f of files) {
    const p = parseName(f.name);
    if (!p.key || p.key === "T:") continue;
    let g = groups.get(p.key);
    if (!g) groups.set(p.key, (g = { key: p.key, org: p.org, code: p.display || "", title: p.title, files: [] }));
    if (!g.title && p.title) g.title = p.title;
    g.files.push({ path: f.path, name: f.name, edition: p.edition, year: p.year, size: f.size, modified: f.modified });
  }
  for (const g of groups.values()) {
    g.files.sort(cmpEd);
    g.edition = g.files[0].edition;
    g.year = g.files[0].year;
    if (!g.code) g.title = g.title || g.files[0].name;
  }
  return [...groups.values()].sort((a, b) => (a.code || "~" + a.title).localeCompare(b.code || "~" + b.title, undefined, { numeric: true }));
}

export const keyOf = std => (std.code ? stripNational(std.code).toUpperCase().replace(/\s+/g, " ") : "T:" + String(std.title || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim());
