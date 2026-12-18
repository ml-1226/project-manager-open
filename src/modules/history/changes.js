// Pure helpers for the "what changed" timeline: compare the stored record with the one being saved,
// keep only what a person would call a change (field, old → new) and merge quick successive edits.
export const WATCH = ["projects", "tasks"];       // collections with a timeline
export const MERGE_MS = 2 * 60e3;                 // edits of one record closer than this form one entry
export const KEEP_DAYS = 365, KEEP_PER_REC = 200;
const IGN = new Set(["id", "created", "updated", "order", "descFloats", "mail", "links"]);
const MAXS = 140;

const empty = v => v == null || v === "" || (Array.isArray(v) && !v.length);
const cut = s => (s.length > MAXS ? s.slice(0, MAXS) + "…" : s);
const prim = v => v == null || typeof v !== "object";
const label = e => prim(e) ? String(e) : cut(String(e.name || e.title || e.text || e.label || "") + (e.date ? " " + e.date : "")) || JSON.stringify(e).slice(0, 40);

/** summary of one value that is shown in the timeline (short string / number / boolean) */
export const brief = v => (v == null ? "" : typeof v === "string" ? cut(v) : typeof v === "object" ? "" : v);

/** [{ k, from, to }] for a plain field, [{ k, add, del }] for a list, [{ k, edited }] for something we cannot show */
export function diffRecord(old, next) {
  const out = [];
  for (const k of Object.keys(next || {})) {
    if (IGN.has(k)) continue;
    const a = old?.[k], b = next[k];
    if (empty(a) && empty(b)) continue;
    if (JSON.stringify(a ?? "") === JSON.stringify(b ?? "")) continue;
    if (Array.isArray(a) || Array.isArray(b)) {
      const la = (Array.isArray(a) ? a : []).map(label), lb = (Array.isArray(b) ? b : []).map(label);
      const add = lb.filter(x => !la.includes(x)), del = la.filter(x => !lb.includes(x));
      out.push(add.length || del.length ? { k, add: add.slice(0, 6), del: del.slice(0, 6) } : { k, edited: true });
    } else if (prim(a) && prim(b)) out.push({ k, from: brief(a), to: brief(b) });
    else out.push({ k, edited: true });
  }
  return out;
}

/** add the new changes to the previous entry of the same record (kept from-values stay, to-values move on) */
export function mergeChanges(prev, cur) {
  const by = new Map(prev.map(c => [c.k, c]));
  for (const c of cur) {
    const p = by.get(c.k);
    if (!p) { by.set(c.k, c); continue; }
    if ("from" in p && "from" in c) by.set(c.k, { k: c.k, from: p.from, to: c.to });
    else if (p.add || c.add) {
      const add = [...(p.add || [])], del = [...(p.del || [])];
      for (const x of c.add || []) { const i = del.indexOf(x); if (i >= 0) del.splice(i, 1); else add.push(x); }
      for (const x of c.del || []) { const i = add.indexOf(x); if (i >= 0) add.splice(i, 1); else del.push(x); }
      by.set(c.k, { k: c.k, add, del });
    } else by.set(c.k, c);
  }
  // an edit that went back to the original value is no change
  return [...by.values()].filter(c => !("from" in c) || c.from !== c.to).filter(c => !c.add || c.add.length || c.del.length);
}
