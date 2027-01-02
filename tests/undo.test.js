import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

// small in-memory stand-in for window.pm (same merge rule as the Rust store: a saved record overwrites only the keys it has)
let db, docs;
const merge = (c, item) => {
  const arr = (db[c] ||= []);
  if (!item.id) item = { ...item, id: c[0] + (arr.length + 100) };
  const i = arr.findIndex(x => x.id === item.id);
  const out = { ...(arr[i] || {}), ...item, updated: Date.now() };
  if (i >= 0) arr[i] = out; else arr.push(out);
  return out;
};
globalThis.window = {
  pm: {
    getData: async cols => Object.fromEntries(cols.map(c => [c, JSON.parse(JSON.stringify(db[c] || []))])),
    colSave: async (c, item) => merge(c, item),
    colUpsert: async (c, items) => items.map(i => merge(c, i)),
    colRemove: async (c, ids) => (db[c] = (db[c] || []).filter(x => ![].concat(ids).includes(x.id))),
    colWhere: async (c, f, v, set) => { const hit = (db[c] || []).filter(x => x[f] === v); if (set) hit.forEach(x => Object.assign(x, set)); else db[c] = db[c].filter(x => x[f] !== v); return hit.map(x => x.id); },
    docRead: async n => JSON.parse(JSON.stringify(docs[n] ?? null)),
    docWrite: async (n, v) => (docs[n] = v),
  },
};
const { api } = await import("../src/core/api.js");
const { undoable, undoLast, undoDepth, clearUndo, pushUndo, undoToast, TTL } = await import("../src/core/undo.js");
const ctx = { refresh: async () => {}, toast: (m, a) => (ctx.last = { m, a }) };

beforeEach(() => {
  db = { tasks: [{ id: "t1", title: "A", status: "todo", order: 1 }, { id: "t2", title: "B", status: "todo" }] };
  docs = { flags: [{ id: "f1" }] };
  clearUndo();
});

test("a move (save) is undone: changed fields back, fields added by the move removed", async () => {
  await undoable("A", () => api.save("tasks", { ...db.tasks[0], status: "done", myDay: "2027-01-02" }));
  assert.equal(db.tasks[0].status, "done");
  assert.equal(undoDepth(), 1);
  const e = await undoLast(ctx);
  assert.equal(e.label, "A");
  assert.equal(db.tasks[0].status, "todo");
  assert.equal(db.tasks[0].myDay, null);
  assert.equal(db.tasks[0].order, 1);
  assert.equal(undoDepth(), 0);
});

test("bulk upsert, created records, deleted records and documents are all put back by one Ctrl+Z", async () => {
  await undoable("bulk", async () => {
    await api.upsert("tasks", [{ id: "t1", status: "done" }, { id: "t2", status: "done" }]);
    await api.save("tasks", { title: "new", status: "todo" });
    await api.remove("tasks", ["t2"]);
    await api.writeDoc("flags", [{ id: "f2" }]);
  });
  assert.equal(db.tasks.length, 2);
  assert.deepEqual(docs.flags, [{ id: "f2" }]);
  await undoLast(ctx);
  assert.deepEqual(db.tasks.map(x => x.id).sort(), ["t1", "t2"]);
  assert.equal(db.tasks.find(x => x.id === "t1").status, "todo");
  assert.equal(db.tasks.find(x => x.id === "t2").status, "todo");
  assert.deepEqual(docs.flags, [{ id: "f1" }]);
});

test("where() updates are undone too", async () => {
  await undoable("rel", () => api.where("tasks", "status", "todo", { status: "waiting" }));
  assert.ok(db.tasks.every(x => x.status === "waiting"));
  await undoLast(ctx);
  assert.ok(db.tasks.every(x => x.status === "todo"));
});

test("nothing written = no entry; nested undoable joins the outer one", async () => {
  await undoable("none", async () => {});
  assert.equal(undoDepth(), 0);
  await undoable("outer", async () => {
    await undoable("inner", () => api.save("tasks", { id: "t1", status: "done" }));
    await api.save("tasks", { id: "t2", status: "done" });
  });
  assert.equal(undoDepth(), 1);
  await undoLast(ctx);
  assert.ok(db.tasks.every(x => x.status === "todo"));
});

test("newest first; a stale entry (returns false) is skipped", async () => {
  const order = [];
  pushUndo({ label: "one", fn: async () => { order.push("one"); } });
  pushUndo({ label: "stale", fn: async () => false });
  pushUndo({ label: "three", fn: async () => { order.push("three"); } });
  assert.equal((await undoLast(ctx)).label, "three");
  assert.equal((await undoLast(ctx)).label, "one");
  assert.equal(await undoLast(ctx), null);
  assert.deepEqual(order, ["three", "one"]);
});

test("a record deleted after the move is brought back with its old fields", async () => {
  await undoable("A", () => api.save("tasks", { id: "t1", status: "done" }));
  db.tasks = db.tasks.filter(x => x.id !== "t1");
  await undoLast(ctx);
  assert.equal(db.tasks.find(x => x.id === "t1").status, "todo");
});

test("the toast button and Ctrl+Z use the same entry once", async () => {
  let n = 0;
  undoToast(ctx, "moved", "Undo", "x", async () => { n++; });
  assert.equal(undoDepth(), 1);
  await ctx.last.a.fn();
  assert.equal(n, 1);
  assert.equal(undoDepth(), 0);
  assert.equal(await undoLast(ctx), null);
});

test("old entries expire", async () => {
  pushUndo({ label: "old", fn: async () => {}, at: Date.now() - TTL - 1000 });
  assert.equal(undoDepth(), 0);
});

test("a failed write inside undoable still gives no half entry", async () => {
  await assert.rejects(undoable("x", async () => { throw new Error("boom"); }));
  assert.equal(undoDepth(), 0);
  await undoable("after", () => api.save("tasks", { id: "t1", status: "done" })); // the recorder was released
  assert.equal(undoDepth(), 1);
});
