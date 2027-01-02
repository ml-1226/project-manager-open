// The week as a sheet for the export window (Excel / PDF / print): one block per day – header with the load, then
// milestones and other dated things, tasks, logged hours – and the overdue tasks at the end. Pure (no UI); tested in tests/weekprint.test.js.
// o = { title, sub, dayTitle(iso), H(hours), pname(projectId), kindLabel(kind), statusLabel(status), L: { status, item, project, hours, late, none, h } }

const num = v => Number(String(v ?? "").replace(",", ".")) || 0;
/** the day's own label + load: "Monday 28. 12. · holiday X · plan 6 h · free 8 h" */
const dayLine = (d, o) => [
  o.dayTitle(d.iso), d.holiday, d.leave && o.L.leave,
  d.logged > 0 && `${o.L.logged} ${o.H(d.logged)} ${o.L.h}`, d.est > 0 && `${o.L.plan} ${o.H(d.est)} ${o.L.h}`, !d.off && `${o.L.free} ${o.H(d.free)} ${o.L.h}`,
].filter(Boolean).join(" · ");

export function weekSheet(w, others, o) {
  const cells = [], merges = [];
  const HEAD = { bold: true, border: true, bg: "1F3B73", color: "FFFFFF" };
  const DAY = { bold: true, border: true, bg: "1F3B73", color: "FFFFFF", wrap: true };
  const c = { border: true, wrap: true }, cc = { border: true, align: "center", wrap: true }, cn = { border: true, align: "right" };
  const put = (r, col, v, fmt) => cells.push({ r, c: col, v, fmt });
  let r = 0;
  put(r, 0, o.title, { bold: true, size: 16 });
  if (o.sub) put(++r, 0, o.sub, { italic: true });
  r += 2;
  const row = (kind, title, project, hours, fmt = c) => {
    put(r, 0, kind, { ...cc, ...(fmt.color ? { color: fmt.color } : {}) });
    put(r, 1, title, fmt);
    put(r, 2, project || "", fmt);
    put(r, 3, hours ? `${o.H(hours)} ${o.L.h}` : "", { ...cn, ...(fmt.color ? { color: fmt.color } : {}) });
    r++;
  };
  const header = () => { [o.L.status, o.L.item, o.L.project, o.L.hours].forEach((v, i) => put(r, i, v, HEAD)); r++; };
  for (const d of w.days) {
    merges.push({ r1: r, c1: 0, r2: r, c2: 3, v: dayLine(d, o), fmt: DAY });
    r++;
    const its = others[d.iso] || [];
    if (!its.length && !d.tasks.length && !d.time.length) { row("", "—", "", 0); continue; }
    for (const it of its) row(o.kindLabel(it.k), it.title, o.pname(it.projectId), 0, it.done ? { ...c, color: "7F7F7F" } : c);
    for (const x of d.tasks) row(o.statusLabel(x.status), x.title, o.pname(x.projectId), num(x.est), x.status === "done" ? { ...c, color: "7F7F7F" } : c);
    for (const x of d.time) row(o.L.hoursKind, x.note || o.pname(x.projectId) || "", o.pname(x.projectId), num(x.hours), { ...c, italic: true });
    r++;
  }
  if (w.late.length) {
    merges.push({ r1: r, c1: 0, r2: r, c2: 3, v: `${o.L.late} (${w.late.length})`, fmt: { ...DAY, bg: "C00000" } });
    r++;
    for (const x of w.late) row(o.dueLabel ? o.dueLabel(x.due) : x.due, x.title, o.pname(x.projectId), num(x.est));
  }
  return { name: o.sheetName || "Week", cols: [14, 58, 26, 10], cells, merges, landscape: false };
}
