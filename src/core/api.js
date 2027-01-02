// Data API for modules – thin, generic layer over the platform (Rust backend or browser mock).
// Every module stores its records in collections: api.save("tasks", task), api.remove("tasks", id) …
// After every write the app reloads what changed (debounced, see App.jsx setOnWrite): only that collection / document,
// not all data. The backend's "data-changed" event is ignored by the window that wrote, so this keeps it current.
const pm = () => window.pm;
let onWrite = null;
/** called by the app shell: what to do after a write – gets { col } or { doc } (reload just that) */
export const setOnWrite = f => { onWrite = f; };
let onFail = null;
/** called by the app shell: a write failed (disk full, file locked by OneDrive …) – shown to the user instead of silently lost */
export const setOnFail = f => { onFail = f; };
// which(…args) tells what changed: a collection, a document, or nothing the loaded data contains (per-record files)
const w = (fn, which = col => ({ col })) => async (...a) => {
  let r;
  try { r = await fn(...a); } catch (e) { try { onFail?.(e); } catch { /* the message must never hide the error */ } throw e; }
  const h = which(...a);
  if (h) onWrite?.(h);
  return r;
};
const doc = name => ({ doc: name });
const none = () => null;
// the trash module (modules/trash) is told what is about to be deleted, so it can keep a copy for 30 days + Undo
let trash = null;
/** set by the trash module: trash(kind, col, arg) is awaited before every delete */
export const setTrash = f => { trash = f; };
const keep = async (...a) => { try { await trash?.(...a); } catch (e) { console.warn("trash", e); } };
// the history module keeps the previous version of a record / note text before it is overwritten
let hist = null;
export const setHistory = f => { hist = f; };
const snap = async (...a) => { try { await hist?.(...a); } catch (e) { console.warn("history", e); } };
// undo (core/undo.js): while a recorder is active, every write first remembers the records it is about to change
let rec = null;
/** start recording (returns null when a recorder is already running – the outer one records everything) */
export const beginRec = () => (rec ? null : (rec = { cols: new Map(), docs: new Map() }));
export const endRec = r => { if (r && rec === r) rec = null; return r; };
const bucket = (r, col) => { let m = r.cols.get(col); if (!m) r.cols.set(col, (m = new Map())); return m; };
/** remember the current state of the records `pick` selects from the collection (first state wins) */
const grab = async (col, pick) => {
  const r = rec;
  if (!r) return;
  const list = ((await pm().getData([col], []))[col]) || [];
  const m = bucket(r, col);
  for (const x of pick(list)) if (x && !m.has(x.id)) m.set(x.id, x);
};
/** records that did not exist before the write: undo removes them */
const born = (col, out) => {
  const r = rec;
  if (!r) return;
  const m = bucket(r, col);
  for (const x of [].concat(out || [])) if (x?.id && !m.has(x.id)) m.set(x.id, null);
};
export const api = {
  save: w(async (col, item) => {
    await snap("rec", col, { items: [item] });
    if (rec && item?.id) await grab(col, l => l.filter(x => x.id === item.id));
    const out = await pm().colSave(col, item);
    born(col, out);
    return out;
  }),
  upsert: w(async (col, items) => {
    await snap("rec", col, { items });
    if (rec) { const ids = new Set(items.map(x => x?.id).filter(Boolean)); await grab(col, l => l.filter(x => ids.has(x.id))); }
    const out = await pm().colUpsert(col, items);
    born(col, out);
    return out;
  }),
  remove: w(async (col, ids) => {
    await keep("rec", col, { ids: [].concat(ids) });
    if (rec) { const set = new Set([].concat(ids)); await grab(col, l => l.filter(x => set.has(x.id))); }
    return pm().colRemove(col, ids);
  }),
  replace: w((col, items) => pm().colReplace(col, items)),
  /** remove without trash / Undo – for records that were turned into something else (Inbox item → task) */
  discard: w((col, ids) => pm().colRemove(col, ids)),
  /** delete (set omitted) or update (set = {...}) all records where field === value */
  where: w(async (col, field, value, set) => {
    await keep(set ? "relink" : "rec", col, { field, value, set });
    if (rec) await grab(col, l => l.filter(x => x[field] === value));
    return pm().colWhere(col, field, value, set);
  }),
  readFile: (col, id, ext) => pm().fileRead(col, id, ext),
  writeFile: w(async (col, id, ext, text) => { await snap("file", col, { id, ext, text }); return pm().fileWrite(col, id, ext, text); }, none),
  removeFile: w(async (col, id, ext) => { await keep("file", col, { id, ext }); return pm().fileRemove(col, id, ext); }, none),
  searchFiles: (col, ext, q) => pm().fileSearch(col, ext, q),
  readDoc: name => pm().docRead(name),
  writeDoc: w(async (name, value) => {
    const r = rec;
    if (r && !r.docs.has(name)) r.docs.set(name, await pm().docRead(name));
    return pm().docWrite(name, value);
  }, doc),
  /** module-specific native command (e.g. Excel export) */
  call: (cmd, args) => pm().call(cmd, args),
  sys: new Proxy({}, { get: (_, k) => pm()[k] }),
};
