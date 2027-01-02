// Undo for everything the user deletes or moves (Ctrl+Z, the keyboard handler lives in modules/trash).
// A stack of entries { label, fn(ctx), at, quiet }: the newest one is undone first. Entries come from
//   · undoable(label, run)   – runs `run`; every record / document written meanwhile (core/api.js) is remembered
//                              and put back by Undo (moves between columns / days / folders, bulk edits …)
//   · pushUndo({ label, fn }) – anything else that knows how to take itself back (trash batch, file moved …)
// Deleted records already go to the trash (modules/trash) – that module pushes an entry for each delete.
import { beginRec, endRec } from "./api.js";
import { t } from "./i18n.js";

const MAX = 30;
/** entries older than this are dropped (Ctrl+Z an hour later should not undo something forgotten) */
export const TTL = 60 * 60e3;
let stack = [];
const subs = new Set();
const fire = () => subs.forEach(f => f(stack.length));

/** how many entries can be undone right now */
export const undoDepth = () => (stack = stack.filter(e => Date.now() - e.at < TTL)).length;
export const onUndoChange = f => { subs.add(f); return () => subs.delete(f); };
export const clearUndo = () => { stack = []; fire(); };
export const lastUndoLabel = () => (undoDepth() ? stack[stack.length - 1].label : "");

/** add an entry; fn(ctx) returns false when there is nothing to undo any more (stale) – the next entry is tried */
export function pushUndo(e) {
  const entry = { at: Date.now(), ...e };
  stack.push(entry);
  if (stack.length > MAX) stack.shift();
  fire();
  return entry;
}
/** take an entry off the stack (its toast button was pressed, it was undone some other way) */
export const dropUndo = entry => { const i = stack.indexOf(entry); if (i >= 0) { stack.splice(i, 1); fire(); } };

/** undo the newest entry that still has something to undo; returns it (or null) */
export async function undoLast(ctx) {
  undoDepth();
  while (stack.length) {
    const e = stack.pop();
    fire();
    const r = await e.fn(ctx);
    if (r === false) continue; // stale
    await ctx.refresh?.();
    return e;
  }
  return null;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** put a recording back: records that existed get their old fields (fields added since are cleared), created ones are removed */
export async function restoreRec(r, pm = window.pm) {
  let n = 0;
  for (const [col, m] of r.cols) {
    const put = [], gone = [];
    const now = new Map((((await pm.getData([col], []))[col]) || []).map(x => [x.id, x]));
    for (const [id, prior] of m) {
      if (!prior) { if (now.has(id)) gone.push(id); continue; }
      const cur = now.get(id);
      if (cur && same(cur, prior)) continue;
      const o = { ...prior };
      if (cur) for (const k of Object.keys(cur)) if (!(k in prior)) o[k] = null;
      put.push(o);
    }
    if (put.length) await pm.colUpsert(col, put);
    if (gone.length) await pm.colRemove(col, gone);
    n += put.length + gone.length;
  }
  for (const [name, v] of r.docs) { if (!same(await pm.docRead(name), v)) { await pm.docWrite(name, v); n++; } }
  return n;
}
const changed = r => [...r.cols.values()].some(m => m.size) || r.docs.size > 0;

/**
 * Run `run` (an async move / bulk change) so that it can be undone: everything it writes through `api` is remembered.
 * Nested calls join the outer one. Returns what `run` returns; `label` is shown in "Undone: …".
 * `ui` = { ctx, msg }: also show the toast `msg` with an Undo button (same entry as Ctrl+Z).
 */
export async function undoable(label, run, ui) {
  const r = beginRec();
  if (!r) return run();
  let out;
  try { out = await run(); } finally { endRec(r); }
  if (changed(r)) {
    const fn = async () => (await restoreRec(r)) > 0;
    if (ui?.ctx) undoToast(ui.ctx, ui.msg || label, "↶ " + t("trUndo"), label, fn);
    else pushUndo({ label, fn });
  }
  return out;
}

/** toast "<msg> [Undo]" whose button and Ctrl+Z do the same; pressing either one uses the entry up */
export function undoToast(ctx, msg, btn, label, fn, opts) {
  const e = pushUndo({ label, fn, ...opts });
  ctx.toast(msg, { label: btn, fn: async () => { dropUndo(e); if ((await e.fn(ctx)) !== false) await ctx.refresh?.(); } });
  return e;
}
