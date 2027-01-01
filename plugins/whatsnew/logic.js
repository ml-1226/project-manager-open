// "What's new": pure parts (tested in tests/whatsnew.test.js). An entry is declared by any module:
//   whatsNew: [{ id, since: "1.7.0", icon, title, text, try: { route | overlay, props | run }, order }]
// title / text: { sk, en } or an i18n key of the module. The tour shows the entries with  seen < since <= current version.

/** the last version before this feature existed: an existing installation without a record is treated as coming from it */
export const BASELINE = "1.6.0";

export const parseVer = v => {
  const m = String(v ?? "").match(/^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?/);
  return m ? [Number(m[1]), Number(m[2] || 0), Number(m[3] || 0)] : null;
};

/** -1 / 0 / 1; an unreadable version is smaller than any readable one */
export function cmpVer(a, b) {
  const x = parseVer(a), y = parseVer(b);
  if (!x || !y) return x ? 1 : y ? -1 : 0;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i] ? 1 : -1;
  return 0;
}

const txt = v => (typeof v === "string" ? v.trim() : v && typeof v === "object" && (v.sk || v.en) ? v : null);

/** entries of all modules → clean list (no duplicate id – the first wins, no entry without id / version / title) */
export function collect(list) {
  const seen = new Set(), out = [];
  for (const e of list || []) {
    if (!e || typeof e !== "object" || !e.id || !parseVer(e.since) || !txt(e.title) || seen.has(e.id)) continue;
    seen.add(e.id);
    out.push({ ...e, since: parseVer(e.since).join("."), order: Number.isFinite(e.order) ? e.order : 50 });
  }
  return out;
}

/** entries newer than `from` (null = all) and not newer than the running version; newest version first */
export function entriesFor(list, { from = null, current }) {
  return collect(list)
    .filter(e => cmpVer(e.since, current) <= 0 && (from == null || cmpVer(e.since, from) > 0))
    .sort((a, b) => cmpVer(b.since, a.since) || a.order - b.order);
}

export function groupByVersion(entries) {
  const out = [];
  for (const e of entries) {
    const g = out.find(x => x.version === e.since);
    if (g) g.items.push(e); else out.push({ version: e.since, items: [e] });
  }
  return out;
}

/** the version the user has already seen: the stored one; without a record an installation that holds data
 *  comes from BASELINE (so the first update shows the tour), an empty one is new (nothing to show) */
export function startSeen(stored, { current, hasData }) {
  if (parseVer(stored)) return stored;
  return hasData ? BASELINE : current;
}

/** `{ view: "project", projectId: "$project" }` → the first active project (a project tab has no route without one) */
export function resolveRoute(route, projects) {
  if (!route || typeof route !== "object") return null;
  if (route.projectId !== "$project") return route;
  const p = (projects || []).find(x => x.status === "active") || (projects || [])[0];
  return p ? { ...route, projectId: p.id } : { view: "projects" };
}

export const pick = (v, lang) => (v && typeof v === "object" ? v[lang] || v.sk || v.en || "" : String(v ?? ""));
