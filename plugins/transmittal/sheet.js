// The transmittal sheet: layout of the usual "Document transmittal" form (logo and title, project data, recipients,
// deliverables with their online location, response, signatures). Pure: data + labels in, sheet description out.
// Columns: A and G are margins, B–F carry the form.
const FONT = "Century Gothic";
const base = { font: FONT, size: 10, valign: "center", wrap: true };
const LABEL = { ...base, bold: true, border: true, align: "center", bg: "1F3B73", color: "FFFFFF" };
const VALUE = { ...base, bold: true, border: true, align: "center" };
const TEXT = { ...base, border: true };
const TITLE = { ...base, bold: true, size: 14, border: true, align: "center" };
const LINK = { ...base, border: true, align: "center", color: "0563C1", underline: true };
const PAD = { bg: "E8EEF7" }; // page background, recoloured to the light company colour

export const fileName = d => [`T${d.number}`, d.code, d.short, d.date.replace(/^(\d{4})-(\d\d)-(\d\d)$/, "$3.$2.$1").replace(/\.\d\d(\d\d)$/, ".$1")]
  .map(x => String(x || "").trim()).filter(x => x && x !== "T").join("_");

export function buildSheet(d, L) {
  const cells = [], merges = [], rows = [], used = new Set();
  const take = (r, c1, c2) => { for (let c = c1; c <= c2; c++) used.add(r + ":" + c); };
  const put = (r, c1, c2, v, fmt, extra) => {
    take(r, c1, c2);
    if (c1 === c2) cells.push({ r, c: c1, v, fmt, ...extra });
    else merges.push({ r1: r, c1, r2: r, c2, v: String(v ?? ""), fmt });
  };
  // how tall a row has to be for the text in a cell about `chars` characters wide
  const fit = (min, ...pairs) => Math.max(min, ...pairs.map(([v, chars]) =>
    String(v || "").split("\n").reduce((n, line) => n + Math.max(1, Math.ceil(line.length / chars)), 0) * 15 + 8));
  let r = 0;
  const row = h => { rows.push([r, h]); return r++; };

  row(8);
  const head = row(80);
  put(head, 1, 2, d.logo ? "" : d.company, TITLE);
  put(head, 3, 5, L.title, TITLE);
  let y = row(26);
  put(y, 1, 2, L.project, LABEL); put(y, 3, 3, L.date, LABEL); put(y, 4, 4, L.reference, LABEL); put(y, 5, 5, L.category, LABEL);
  y = row(fit(35, [d.project, 34], [d.reference, 36], [d.category, 38]));
  put(y, 1, 2, d.project, VALUE); put(y, 3, 3, d.dateText, VALUE); put(y, 4, 4, d.reference, VALUE); put(y, 5, 5, d.category, VALUE);
  y = row(21);
  put(y, 1, 2, L.pm, LABEL); put(y, 3, 3, L.number, LABEL); put(y, 4, 4, L.purpose, LABEL); put(y, 5, 5, L.type, LABEL);
  y = row(fit(35, [d.pm, 34], [d.purpose, 36], [d.type, 38]));
  put(y, 1, 2, d.pm, VALUE); put(y, 3, 3, d.number, VALUE); put(y, 4, 4, d.purpose, VALUE); put(y, 5, 5, d.type, VALUE);
  row(12);

  const to = row(fit(40, [d.to, 75]));
  const cc = row(fit(40, [d.cc, 75]));
  take(to, 1, 2); take(cc, 1, 2);
  merges.push({ r1: to, c1: 1, r2: cc, c2: 2, v: L.sentTo, fmt: LABEL });
  put(to, 3, 3, L.to, LABEL); put(to, 4, 5, d.to, VALUE);
  put(cc, 3, 3, L.cc, LABEL); put(cc, 4, 5, d.cc, VALUE);
  y = row(fit(40, [d.from, 75]));
  put(y, 1, 3, L.sentFrom, LABEL); put(y, 4, 5, d.from, VALUE);
  row(12);

  y = row(26);
  put(y, 1, 2, L.no, LABEL); put(y, 3, 3, L.deliverable, LABEL); put(y, 4, 4, L.rev, LABEL); put(y, 5, 5, L.location, LABEL);
  const list = [...d.rows];
  while (list.length < 5) list.push(null); // empty lines of the form
  list.forEach((it, i) => {
    const y = row(fit(30, [it?.title, 32], [it?.rev, 40], [it?.name || it?.url, 42]));
    put(y, 1, 2, it ? i + 1 : "", VALUE);
    put(y, 3, 3, it?.title || "", TEXT);
    put(y, 4, 4, it?.rev ?? "", { ...TEXT, align: "center" });
    const url = /^(https?:\/\/|mailto:)/i.test(it?.url || "") ? it.url : "";
    put(y, 5, 5, it?.name || url, url ? LINK : { ...TEXT, align: "center" }, url ? { url } : undefined);
  });
  row(14);

  y = row(22);
  put(y, 1, 2, L.response, LABEL); put(y, 3, 3, d.response ? L.yes : L.no_, VALUE);
  y = row(22);
  put(y, 1, 2, L.due, LABEL); put(y, 3, 3, d.dueText || "-", VALUE);
  row(14);
  y = row(21);
  put(y, 1, 3, L.contractor, LABEL); put(y, 4, 5, L.signature, LABEL);
  y = row(34);
  put(y, 1, 3, d.company, VALUE); put(y, 4, 5, "", VALUE);
  row(10);
  y = row(fit(54, [d.comments, 105]));
  put(y, 1, 2, L.comments, LABEL); put(y, 3, 5, d.comments, TEXT);
  row(10);
  y = row(21);
  put(y, 1, 3, L.approval, LABEL); put(y, 4, 5, L.approvalDate, LABEL);
  y = row(34);
  put(y, 1, 3, "", VALUE); put(y, 4, 5, "", VALUE);
  row(14);

  for (let i = 0; i < r; i++) for (let c = 0; c <= 6; c++) if (!used.has(i + ":" + c)) cells.push({ r: i, c, v: "", fmt: PAD });

  // logo centred in B2:C2 (about 250 × 106 px)
  const images = [];
  if (d.logo) {
    const k = Math.min(230 / (d.logoW || 230), 92 / (d.logoH || 92));
    const w = Math.round((d.logoW || 230) * k), h = Math.round((d.logoH || 92) * k);
    images.push({ r: head, c: 1, data: d.logo, w, h, dx: Math.max(2, Math.round((252 - w) / 2)), dy: Math.max(2, Math.round((106 - h) / 2)) });
  }
  return { name: `T${d.number}`.slice(0, 31), cols: [3, 31.7, 3.6, 30.7, 38.6, 41.4, 3], cells, merges, rows, images, page: { fitWidth: true, a4: true, noGrid: true } };
}
