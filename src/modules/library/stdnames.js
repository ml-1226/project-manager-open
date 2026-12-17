// Recognising standards / grid codes by their DESIGNATION in a file name, a requirement or a short text.
// Only designations (no text of any standard is in this repository). Pure (tested in tests/sorting.test.js).
// Used without the AI: the folder scan tags files, the compliance checklist links requirements to library standards.
// The user's own library entries are matched too (see `detectStandards(text, libraryStandards)`).

/** id, label shown as a tag, pattern of the designation (case-insensitive) */
export const KNOWN = [
  ["rfg", "NC RfG", /\bNC[\s-]?RfG\b|\bRfG\b|2016[/\s-]?631/i],
  ["dcc", "NC DCC", /\bNC[\s-]?DCC\b|2016[/\s-]?1388/i],
  ["hvdc", "NC HVDC", /\bNC[\s-]?HVDC\b|2016[/\s-]?1447/i],
  ["g99", "G99", /\bG\s?99\b/i],
  ["g98", "G98", /\bG\s?98\b/i],
  ["g100", "G100", /\bG\s?100\b/i],
  ["g591", "G59", /\bG\s?59\b/i],
  ["p28", "P28", /\bP\s?28\b/i],
  ["p29", "P29", /\bP\s?29\b/i],
  ["g55", "G5/5", /\bG\s?5\s?[/_-]\s?[45]\b/i],
  ["gc", "Grid Code", /\bgrid[\s_-]?code\b/i],
  ["en50549", "EN 50549", /\bEN\s?50549\b/i],
  ["en50160", "EN 50160", /\bEN\s?50160\b/i],
  ["iec6100036", "IEC 61000-3-6", /\b61000[\s-]?3[\s-]?6\b/],
  ["iec6100037", "IEC 61000-3-7", /\b61000[\s-]?3[\s-]?7\b/],
  ["iec6100034", "IEC 61000-3-2/12", /\b61000[\s-]?3[\s-]?(2|12)\b/],
  ["iec6140021", "IEC 61400-21", /\b61400[\s-]?21\b/],
  ["iec60909", "IEC 60909", /\b60909\b/],
  ["ieee1547", "IEEE 1547", /\bIEEE\s?(Std\.?\s?)?1547\b/i],
  ["ieee2800", "IEEE 2800", /\bIEEE\s?(Std\.?\s?)?2800\b/i],
  ["ieee519", "IEEE 519", /\bIEEE\s?(Std\.?\s?)?519\b/i],
  ["vde4110", "VDE-AR-N 4110", /\bVDE[\s-]?AR[\s-]?N[\s-]?4110\b|\bFGW\s?TR\s?3\b/i],
  ["vde4120", "VDE-AR-N 4120", /\bVDE[\s-]?AR[\s-]?N[\s-]?4120\b/i],
  ["vde4105", "VDE-AR-N 4105", /\bVDE[\s-]?AR[\s-]?N[\s-]?4105\b/i],
  ["synergrid", "Synergrid C10/11", /\bC10[\s_/-]?11\b/i],
];

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** the designation of a library entry as a pattern: "EREC G99" → /EREC[\s_-]*G99/ (letters/numbers kept, any separator) */
function libPattern(code) {
  const parts = String(code || "").trim().split(/[^A-Za-z0-9]+/).filter(Boolean);
  if (parts.join("").length < 3) return null;                                 // "A1" would match everything
  return new RegExp("(^|[^A-Za-z0-9])" + parts.map(esc).join("[^A-Za-z0-9]*") + "($|[^A-Za-z0-9])", "i");
}

/** standards mentioned in `text` → [{ key, label, n, stdId? }] by the number of mentions, most first.
 *  extra = library standards [{ id, code }]: matched by their own code, and a KNOWN designation is linked to the library entry
 *  whose code contains it (so "G99 – PPM" points at the library's "EREC G99"). */
export function detectStandards(text, extra = []) {
  const s = String(text || "");
  const found = new Map();
  const add = (key, label, n, stdId) => { const f = found.get(key); if (f) { f.n += n; f.stdId ||= stdId; } else found.set(key, { key, label, n, stdId }); };
  const libs = extra.map(x => ({ id: x.id, code: x.code, re: libPattern(x.code) })).filter(x => x.re);
  for (const [key, label, re] of KNOWN) {
    const m = s.match(new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g"));
    if (!m) continue;
    const own = libs.find(l => l.re.test(label) || re.test(l.code));          // the library entry that is this standard
    add(key, label, m.length, own?.id);
  }
  for (const l of libs) {
    const m = s.match(new RegExp(l.re.source, "gi"));
    if (m && ![...found.values()].some(f => f.stdId === l.id)) add("lib:" + l.id, l.code, m.length, l.id);
  }
  return [...found.values()].sort((a, b) => b.n - a.n);
}

/** tags of a text as plain labels (for the `stds` field of an input) */
export const stdLabels = (text, extra) => detectStandards(text, extra).map(x => x.label);

/** the library standard a requirement most likely belongs to, by its designation alone: { id, n } | null  (only when exactly one) */
export function standardOf(text, library) {
  const hits = detectStandards(text, library).filter(h => h.stdId);
  const ids = [...new Set(hits.map(h => h.stdId))];
  return ids.length === 1 ? { id: ids[0], n: hits.filter(h => h.stdId === ids[0]).reduce((a, h) => a + h.n, 0) } : null;
}
