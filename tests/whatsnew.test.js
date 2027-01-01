import { test } from "node:test";
import assert from "node:assert/strict";
import { parseVer, cmpVer, collect, entriesFor, groupByVersion, startSeen, resolveRoute, pick, BASELINE } from "../plugins/whatsnew/logic.js";

const E = (id, since, extra = {}) => ({ id, since, title: { sk: id, en: id }, ...extra });

test("versions", () => {
  assert.deepEqual(parseVer("v1.7"), [1, 7, 0]);
  assert.deepEqual(parseVer("1.10.2-beta"), [1, 10, 2]);
  assert.equal(parseVer("x"), null);
  assert.equal(cmpVer("1.10.0", "1.9.9"), 1);
  assert.equal(cmpVer("1.6.0", "1.6"), 0);
  assert.equal(cmpVer("1.6.0", "1.6.1"), -1);
  assert.equal(cmpVer("nope", "0.0.1"), -1);
});

test("collect drops broken and duplicate entries", () => {
  const out = collect([E("a", "1.7.0"), E("a", "1.8.0"), { since: "1.7.0", title: "x" }, E("b", "zz"), { id: "c", since: "1.7.0" }, null, E("d", "1.7", { title: "key" })]);
  assert.deepEqual(out.map(e => e.id + ":" + e.since), ["a:1.7.0", "d:1.7.0"]);
});

test("entriesFor: after seen, up to the running version, newest first, by order", () => {
  const list = [E("old", "1.6.0"), E("b", "1.7.0", { order: 2 }), E("a", "1.7.0", { order: 1 }), E("c", "1.7.1"), E("future", "1.8.0")];
  assert.deepEqual(entriesFor(list, { from: "1.6.0", current: "1.7.1" }).map(e => e.id), ["c", "a", "b"]);
  assert.deepEqual(entriesFor(list, { from: "1.7.0", current: "1.7.1" }).map(e => e.id), ["c"]);
  assert.deepEqual(entriesFor(list, { from: "1.7.1", current: "1.7.1" }), []);
  assert.deepEqual(entriesFor(list, { from: null, current: "1.7.0" }).map(e => e.id), ["a", "b", "old"]);
  assert.deepEqual(entriesFor(list, { from: "1.9.0", current: "1.7.0" }), []); // downgrade: nothing
});

test("groupByVersion", () => {
  const g = groupByVersion(entriesFor([E("a", "1.7.0"), E("b", "1.7.0"), E("c", "1.6.5")], { current: "1.7.0" }));
  assert.deepEqual(g.map(x => [x.version, x.items.length]), [["1.7.0", 2], ["1.6.5", 1]]);
});

test("startSeen: a record wins, an old installation starts from the baseline, a new one sees nothing", () => {
  assert.equal(startSeen("1.6.5", { current: "1.7.0", hasData: true }), "1.6.5");
  assert.equal(startSeen("", { current: "1.7.0", hasData: true }), BASELINE);
  assert.equal(startSeen(null, { current: "1.7.0", hasData: false }), "1.7.0");
  assert.equal(startSeen("garbage", { current: "1.7.0", hasData: false }), "1.7.0");
});

test("resolveRoute: $project = first active project", () => {
  const ps = [{ id: "p1", status: "done" }, { id: "p2", status: "active" }];
  assert.deepEqual(resolveRoute({ view: "project", projectId: "$project", tab: "assume" }, ps), { view: "project", projectId: "p2", tab: "assume" });
  assert.deepEqual(resolveRoute({ view: "project", projectId: "$project" }, []), { view: "projects" });
  assert.deepEqual(resolveRoute({ view: "today" }, ps), { view: "today" });
  assert.equal(resolveRoute(null, ps), null);
});

test("pick", () => {
  assert.equal(pick({ sk: "a", en: "b" }, "en"), "b");
  assert.equal(pick({ sk: "a" }, "en"), "a");
  assert.equal(pick("x", "en"), "x");
});
