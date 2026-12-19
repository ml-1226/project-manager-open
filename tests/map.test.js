import { test } from "node:test";
import assert from "node:assert/strict";
import { mercY, latOf, parseLatLon, searchPlaces, nearestPlace, cluster, fitView, clampView, markerState, ringsToPath, validSite, distKm } from "../plugins/map/geo.js";
import { rings, places } from "../plugins/map/world.js";

test("mercator round trip", () => {
  for (const lat of [-60, -10, 0, 33.3, 51.5, 57.15, 70]) assert.ok(Math.abs(latOf(mercY(lat)) - lat) < 1e-9);
  assert.ok(Math.abs(mercY(0)) < 1e-9);
  assert.ok(mercY(60) < mercY(30)); // north is up (smaller y)
});

test("parseLatLon formats", () => {
  assert.deepEqual(parseLatLon("51.5074, -0.1278"), { lat: 51.5074, lon: -0.1278 });
  assert.deepEqual(parseLatLon("51.5074 -0.1278"), { lat: 51.5074, lon: -0.1278 });
  assert.deepEqual(parseLatLon("51,5074; -0,1278"), { lat: 51.5074, lon: -0.1278 });
  assert.deepEqual(parseLatLon("57.15N 2.09W"), { lat: 57.15, lon: -2.09 });
  assert.deepEqual(parseLatLon("2.09W 57.15N"), { lat: 57.15, lon: -2.09 });
  assert.equal(parseLatLon("91, 0"), null);
  assert.equal(parseLatLon("12"), null);
  assert.equal(parseLatLon("abc"), null);
  assert.equal(parseLatLon(""), null);
});

test("bundled world data is sane", () => {
  assert.ok(rings.length > 100 && places.length > 300);
  const d = ringsToPath(rings);
  assert.ok(d.startsWith("M") && d.length > 50000);
  assert.ok(!/NaN|Infinity/.test(d));
  for (const p of places) assert.ok(Math.abs(p[2]) <= 90 && Math.abs(p[3]) <= 180, p[0]);
});

test("place search is accent-insensitive, GB first, prefix first", () => {
  const r = searchPlaces(places, "aberd");
  assert.ok(r.length && r[0].name.toLowerCase().startsWith("aberd"));
  assert.ok(searchPlaces(places, "Zurich").length > 0 || searchPlaces(places, "Zürich").length > 0);
  assert.deepEqual(searchPlaces(places, "a"), []);
  const lon = searchPlaces(places, "london");
  assert.equal(lon[0].cc, "GB");
});

test("nearest place", () => {
  const n = nearestPlace(places, { lat: 51.51, lon: -0.12 }, 40);
  assert.equal(n.name, "London");
  assert.equal(nearestPlace(places, { lat: 0, lon: -30 }, 40), null);
  assert.ok(Math.abs(distKm({ lat: 0, lon: 0 }, { lat: 1, lon: 0 }) - 111.2) < 0.5);
});

test("marker state", () => {
  assert.equal(markerState({ status: "done" }, { level: "ok" }), "done");
  assert.equal(markerState({ status: "active" }, { level: "bad" }), "bad");
  assert.equal(markerState({ status: "active" }, undefined), "ok");
});

test("cluster merges close markers, worst state wins", () => {
  const c = cluster([{ x: 100, y: 100, state: "ok", id: 1 }, { x: 110, y: 104, state: "bad", id: 2 }, { x: 400, y: 300, state: "warn", id: 3 }]);
  assert.equal(c.length, 2);
  const big = c.find(x => x.items.length === 2);
  assert.equal(big.state, "bad");
  assert.equal(cluster([]).length, 0);
});

test("fitView + clampView", () => {
  assert.ok(fitView([], 1000, 600).k > 10);
  assert.deepEqual(fitView([{ lat: 51, lon: 0 }], 1000, 600).k, 60);
  const v = fitView([{ lat: 50, lon: -5 }, { lat: 58, lon: 1 }], 1000, 600);
  assert.ok(v.k > 10 && v.k <= 90);
  const c = clampView({ cx: 500, cy: 500, k: 1 }, 1000, 600);
  assert.ok(Math.abs(c.cx) <= 180 && c.k >= 1.5);
  assert.ok(Number.isFinite(c.cy));
});

test("validSite", () => {
  assert.ok(validSite({ lat: 1, lon: 2 }));
  assert.ok(!validSite({ lat: "1", lon: 2 }));
  assert.ok(!validSite(null));
  assert.ok(!validSite({ lat: 95, lon: 0 }));
});
