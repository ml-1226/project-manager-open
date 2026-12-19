// Pure map logic of the "map" module (no UI) – tested in tests/map.test.js.
const R = Math.PI / 180;
export const MAX_LAT = 82;

/** Mercator y in "degree units" (x = longitude, y grows downwards) */
export const mercY = lat => -Math.log(Math.tan(Math.PI / 4 + (Math.max(-MAX_LAT, Math.min(MAX_LAT, lat)) * R) / 2)) / R;
export const latOf = y => ((2 * Math.atan(Math.exp(-y * R)) - Math.PI / 2) / R);

export const validSite = s => !!s && Number.isFinite(s.lat) && Number.isFinite(s.lon) && Math.abs(s.lat) <= 90 && Math.abs(s.lon) <= 180;

/** world.js rings (delta-coded 1/100°) → one SVG path in Mercator degree units */
export function ringsToPath(rings) {
  const f = n => Math.round(n * 100) / 100;
  let d = "";
  for (const r of rings) {
    let x = 0, y = 0;
    for (let i = 0; i < r.length; i += 2) {
      x += r[i]; y += r[i + 1];
      d += (i ? "L" : "M") + f(x / 100) + " " + f(mercY(y / 100));
    }
    d += "Z";
  }
  return d;
}

/** "51.5074, -0.1278" · "51.5074 -0.1278" · "51.5074;-0.1278" · "51,5074; -0,1278" · "51.5074N 0.1278W" → { lat, lon } | null */
export function parseLatLon(s) {
  let v = String(s || "").trim();
  if (!v) return null;
  const sem = v.includes(";");
  if (sem) v = v.replace(/,/g, "."); // decimal comma only when ";" separates the numbers
  const parts = v.match(/[-+]?\d+(?:[.,]\d+)?\s*[NSEWnsew]?/g);
  if (!parts || parts.length !== 2) return null;
  const val = p => {
    const m = p.match(/^([-+]?\d+(?:[.,]\d+)?)\s*([NSEWnsew]?)$/);
    if (!m) return null;
    let n = parseFloat(m[1].replace(",", "."));
    const h = m[2].toUpperCase();
    if (h === "S" || h === "W") n = -Math.abs(n);
    return { n, h };
  };
  const a = val(parts[0].trim()), b = val(parts[1].trim());
  if (!a || !b) return null;
  let lat = a.n, lon = b.n;
  if (a.h === "E" || a.h === "W" || b.h === "N" || b.h === "S") { lat = b.n; lon = a.n; }
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat: Math.round(lat * 1e5) / 1e5, lon: Math.round(lon * 1e5) / 1e5 };
}

const fold = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** offline place search: names starting with the query first, then containing; GB / IE before the rest */
export function searchPlaces(places, q, limit = 8) {
  const n = fold(q);
  if (n.length < 2) return [];
  const out = [];
  for (const p of places) {
    const f = fold(p[0]);
    const i = f.startsWith(n) ? 0 : f.includes(n) ? 1 : -1;
    if (i < 0) continue;
    out.push({ p, rank: i * 2 + (p[1] === "GB" || p[1] === "IE" ? 0 : 1) });
  }
  return out.sort((a, b) => a.rank - b.rank || a.p[0].length - b.p[0].length).slice(0, limit).map(x => ({ name: x.p[0], cc: x.p[1], lat: x.p[2], lon: x.p[3] }));
}

export const distKm = (a, b) => {
  const dx = (b.lon - a.lon) * Math.cos(((a.lat + b.lat) / 2) * R), dy = b.lat - a.lat;
  return Math.hypot(dx, dy) * 111.2;
};

/** nearest named place within maxKm (for a click on the map) */
export function nearestPlace(places, pt, maxKm = 40) {
  let best = null, bd = maxKm;
  for (const p of places) {
    const d = distKm(pt, { lat: p[2], lon: p[3] });
    if (d < bd) { bd = d; best = { name: p[0], cc: p[1], lat: p[2], lon: p[3], km: d }; }
  }
  return best;
}

/** colour group of a project on the map */
export function markerState(p, health) {
  if (p.status === "done" || health?.level === "done") return "done";
  return health?.level || "ok";
}
export const SEVERITY = { bad: 3, warn: 2, ok: 1, done: 0 };

/** greedy clustering in screen pixels: [{ x, y, items, state }] – worst state wins, nearby markers merge */
export function cluster(points, radius = 22) {
  const sorted = points.slice().sort((a, b) => SEVERITY[b.state] - SEVERITY[a.state] || a.x - b.x);
  const out = [];
  for (const p of sorted) {
    const c = out.find(c => Math.hypot(c.x - p.x, c.y - p.y) < radius);
    if (c) { c.items.push(p); c.x = c.items.reduce((s, i) => s + i.x, 0) / c.items.length; c.y = c.items.reduce((s, i) => s + i.y, 0) / c.items.length; }
    else out.push({ x: p.x, y: p.y, state: p.state, items: [p] });
  }
  return out;
}

/** view (centre in Mercator units + px per degree) that fits the points into w × h; one point → fixed zoom */
export function fitView(pts, w, h, { pad = 70, maxK = 90, single = 60 } = {}) {
  if (!pts.length) return { cx: -4, cy: mercY(54.5), k: Math.max(w, h) / 36 };
  const xs = pts.map(p => p.lon), ys = pts.map(p => mercY(p.lat));
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  if (pts.length === 1 || (x1 - x0 < 1e-4 && y1 - y0 < 1e-4)) return { cx, cy, k: single };
  const k = Math.min((w - 2 * pad) / Math.max(x1 - x0, 1e-6), (h - 2 * pad) / Math.max(y1 - y0, 1e-6), maxK);
  return { cx, cy, k: Math.max(k, 2) };
}

export const clampView = (v, w, h) => {
  const kmin = Math.max(w / 360, h / (2 * mercY(-MAX_LAT)), 1.5);
  const k = Math.max(kmin, Math.min(v.k, 400));
  const hx = w / 2 / k, hy = h / 2 / k, ym = mercY(-MAX_LAT);
  return { k, cx: Math.max(-180 + hx, Math.min(180 - hx, v.cx)) || 0, cy: hy * 2 >= 2 * ym ? 0 : Math.max(-ym + hy, Math.min(ym - hy, v.cy)) };
};
