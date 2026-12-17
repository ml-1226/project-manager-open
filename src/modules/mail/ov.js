// Local edits of items mirrored from Thunderbird (meetings, mail deadlines, waiting mail).
// Stored in doc "mail-overrides" { key: { hidden, mine, owner, title, date, note } } – Thunderbird data itself is never changed.
export const DOC = "mail-overrides";
export const keyOf = {
  meet: x => `m|${x.uid}|${x.start}`,
  dl: x => `d|${x.key || x.date + "|" + String(x.snippet || "").slice(0, 60)}`,
  pend: x => `p|${x.headerMessageId || x.hmid}`,
};
const patch = (kind, list, ov) =>
  (list || []).map(x => {
    const k = keyOf[kind](x);
    const o = ov[k];
    if (!o) return { ...x, _k: k };
    const y = { ...x, _k: k, _ov: o };
    if (o.title) kind === "meet" ? (y.summary = o.title) : kind === "dl" ? (y.snippet = o.title) : (y.subject = o.title);
    if (o.date && kind === "dl") y.date = o.date;
    if (o.owner && kind === "dl") y.owner = o.owner;
    if (o.mine === false && kind === "meet") y._notMine = true;
    if (o.hidden) y._hidden = true;
    return y;
  });

/** mirror with local edits applied; hidden / not-mine items removed unless `all` */
export function ovMirror(data, all = false) {
  const m = data.mirror;
  if (!m) return m;
  const ov = data.docs?.[DOC] || {};
  const keep = x => all || (!x._hidden && !x._notMine);
  return { ...m, meetings: patch("meet", m.meetings, ov).filter(keep), deadlines: patch("dl", m.deadlines, ov).filter(keep), pending: patch("pend", m.pending, ov).filter(keep) };
}
export const hiddenCount = data => {
  const a = ovMirror(data, true);
  return a ? [...a.meetings, ...a.deadlines, ...a.pending].filter(x => x._hidden || x._notMine || x._ov?.owner === "others").length : 0;
};
