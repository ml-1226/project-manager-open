// "Sort dropped files": pure functions of the module (tested in tests/dropsort.test.js). Nothing here touches data or the model –
// the module passes the helpers in (`rank` = rankByWords from the SDK), so the logic runs the same in the tests and in the app.
//
// A dropped file goes to ONE destination of a project:
//   in:<inputId>   an input the project is waiting for (the file is attached, the input becomes "received")
//   doc:<docId>    a document of Document control (the file is added to the files sent with its last revision)
//   mail           an e-mail file (.eml) → the "task from e-mail" dialog
//   new            a new received input (what the drop always did)
//   ""             leave it out
// The rules propose, the optional local model may pick one entry of the short list (0 = none), the person confirms.

export const nameOf = p => String(p || "").split(/[\\/]/).pop();
export const extOf = p => (/\.([a-z0-9]{1,6})$/i.exec(nameOf(p)) || [, ""])[1].toLowerCase();
export const baseOf = p => nameOf(p).replace(/\.[^.]+$/, "");
export const dirOf = p => String(p || "").replace(/[\\/][^\\/]*$/, "");
const norm = s => String(s || "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();

/** only real files (with an extension) and each path once – a dropped folder has no extension and is left out */
export const droppedFiles = paths => [...new Set((paths || []).filter(p => typeof p === "string" && /\.[a-z0-9]{1,6}$/i.test(nameOf(p))))];

/** destinations a project offers: its inputs (not "n/a") and its documents that already have a revision */
export function destOptions(data, projectId) {
  const ins = (data.inputs || []).filter(i => i.projectId === projectId && i.status !== "na")
    .sort((a, b) => (a.status === "received") - (b.status === "received") || (a.order || 0) - (b.order || 0))
    .map(i => ({ id: "in:" + i.id, kind: "input", label: i.name || "—", hint: i.category || "", text: `${i.name || ""} ${i.description || ""} ${i.category || ""}` }));
  const docs = (data.docctl || []).filter(d => d.projectId === projectId && (d.revs || []).length)
    .map(d => ({ id: "doc:" + d.id, kind: "doc", label: d.title || d.docNo || "—", hint: d.docNo || "", text: `${d.title || ""} ${d.docNo || ""} ${d.idExternal || ""}` }));
  return [...ins, ...docs];
}

/** word match of the file name (and its folder) with the destinations → { id, score } | null ; a file already linked to an input is not offered again */
export function ruleDest(file, options, rank) {
  const best = rank(`${baseOf(file)} ${nameOf(dirOf(file))}`, options.map(o => ({ id: o.id, text: o.text })))[0];
  return best && best.score >= 1 ? best : null;
}

/** the project of a file: lying in the project's folder = certain, else words of the name / folder against name, client, grid … → { id, score } | null */
export function ruleProject(paths, projects, rank) {
  const open = projects.filter(p => p.status !== "done");
  for (const f of paths) {
    const hit = open.find(p => p.folderPath && norm(f).startsWith(norm(p.folderPath) + "/"));
    if (hit) return { id: hit.id, score: 3 };
  }
  const text = paths.map(p => `${baseOf(p)} ${nameOf(dirOf(p))}`).join(" ");
  const r = rank(text, open.map(p => ({ id: p.id, text: `${p.name || ""} ${p.client || ""} ${p.code || ""}` })));
  return r[0] && r[0].score >= 1 && (!r[1] || r[0].score > r[1].score) ? r[0] : null;          // a tie between two projects is no suggestion
}

/** first plan of a drop: per file the best rule (pick = its destination, "new" when no rule, "mail" for an .eml) */
export function planFiles(paths, options, rank, { linked = new Set() } = {}) {
  return droppedFiles(paths).map(path => {
    const already = linked.has(path.toLowerCase());
    const rule = already ? null : ruleDest(path, options, rank);
    const mail = extOf(path) === "eml";
    return { path, name: nameOf(path), ext: extOf(path), rule, already, pick: already ? "" : rule && rule.score >= 1 ? rule.id : mail ? "mail" : "new", conf: rule ? (rule.score >= 2 ? "high" : "medium") : "", src: rule ? "rules" : "" };
  });
}

/** specification for the model (core/sort.js → sortOne): which entry is the file? fields.target = the list, 0 = none of them */
export function destSpec({ file, excerpt = "", options, rankIds = [], fit, lang = "sk" }) {
  const { options: opts } = fit(options.map(o => ({ id: o.id, label: o.label, hint: o.hint })), rankIds, 30);
  return {
    task: "Decide which expected document of the project the file is (an input the project waits for, or one of our own documents). Use the file name, its folder and the start of its text.",
    fields: [{ key: "target", title: "which entry the file is", options: opts }],
    item: { kind: "file", fields: { name: nameOf(file), folder: nameOf(dirOf(file)), text: excerpt } }, lang,
  };
}

/** spec for the project of the dropped files (names only, one call for the whole drop) */
export function projectSpec({ paths, projects, excerpt = "", fit, rankIds = [], lang = "sk" }) {
  const open = projects.filter(p => p.status !== "done").map(p => ({ id: p.id, label: p.name, hint: p.client || "" }));
  const { options } = fit(open, rankIds, 30);
  return {
    task: "Decide which project the dropped files belong to. Use the file names, their folder and the start of the text.",
    fields: [{ key: "project", title: "project", options }],
    item: { kind: "files", fields: { name: paths.slice(0, 6).map(nameOf).join("; "), folder: nameOf(dirOf(paths[0] || "")), text: excerpt } }, lang,
  };
}

/** ---- what the confirmed plan writes (plain data, applied with api.upsert by the module) ---- */
export const filesOf = v => (Array.isArray(v.files) && v.files.length ? v.files : v.file ? [{ path: v.file }] : []);

/** an input gets the files; "missing" / "requested" → received today */
export function inputPatch(input, paths, today, now = Date.now()) {
  const have = filesOf(input);
  const o = { id: input.id, files: [...have, ...paths.filter(p => !have.some(f => f.path === p)).map(p => ({ path: p, added: now }))], file: "" };
  if (input.status === "missing" || input.status === "requested") Object.assign(o, { status: "received", received: input.received || today });
  return o;
}

/** a document: the files are sent files of its LAST revision */
export function docPatch(doc, paths) {
  const revs = (doc.revs || []).map(r => ({ ...r }));
  const last = revs[revs.length - 1];
  if (!last) return null;
  const have = last.files || [];
  last.files = [...have, ...paths.filter(p => !have.some(f => f.path === p)).map(p => ({ path: p }))];
  return { id: doc.id, revs };
}

/** a new received input for a file (name from the file name) */
export const newInput = (projectId, path, { category, today, order, now = Date.now() }) =>
  ({ projectId, category, name: baseOf(path).replace(/_+/g, " ").trim() || nameOf(path), status: "received", received: today, order, files: [{ path, added: now }] });

/** group a plan → { inputs: { id: [paths] }, docs: { id: [paths] }, news: [paths], mails: [paths] } */
export function groupPlan(items) {
  const g = { inputs: {}, docs: {}, news: [], mails: [] };
  for (const it of items) {
    const v = it.pick || "";
    if (v.startsWith("in:")) (g.inputs[v.slice(3)] ||= []).push(it.path);
    else if (v.startsWith("doc:")) (g.docs[v.slice(4)] ||= []).push(it.path);
    else if (v === "new") g.news.push(it.path);
    else if (v === "mail") g.mails.push(it.path);
  }
  return g;
}

/** ---- .eml: subject, sender, date and text (no attachments) – enough for "task from e-mail" ---- */
const decodeWord = s => String(s || "").replace(/=\?([\w-]+)\?([bq])\?([^?]*)\?=/gi, (m, cs, enc, txt) => {
  try {
    const bytes = enc.toLowerCase() === "b" ? Uint8Array.from(atob(txt), c => c.charCodeAt(0))
      : Uint8Array.from(txt.replace(/_/g, " ").replace(/=([0-9a-f]{2})/gi, (x, h) => String.fromCharCode(parseInt(h, 16))), c => c.charCodeAt(0));
    return new TextDecoder(cs).decode(bytes);
  } catch { return m; }
}).replace(/\?=\s+=\?/g, "");
const qp = (s, cs = "utf-8") => {
  const raw = s.replace(/=\r?\n/g, "").replace(/=([0-9a-f]{2})/gi, (m, h) => String.fromCharCode(parseInt(h, 16)));
  try { return new TextDecoder(cs).decode(Uint8Array.from(raw, c => c.charCodeAt(0) & 255)); } catch { return raw; }
};
const b64 = (s, cs = "utf-8") => { try { return new TextDecoder(cs).decode(Uint8Array.from(atob(s.replace(/\s+/g, "")), c => c.charCodeAt(0))); } catch { return ""; } };
const headers = block => {
  const h = {};
  for (const line of block.replace(/\r/g, "").replace(/\n[ \t]+/g, " ").split("\n")) {
    const m = /^([A-Za-z-]+):\s*(.*)$/.exec(line);
    if (m && !(m[1].toLowerCase() in h)) h[m[1].toLowerCase()] = m[2];
  }
  return h;
};
const bodyOf = (block, h) => {
  const ct = h["content-type"] || "text/plain", cs = (/charset="?([\w-]+)/i.exec(ct) || [, "utf-8"])[1];
  const enc = (h["content-transfer-encoding"] || "").toLowerCase();
  const b = enc === "quoted-printable" ? qp(block, cs) : enc === "base64" ? b64(block, cs) : block;
  return /text\/html/i.test(ct) ? b.replace(/<(style|script)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&") : b;
};
/** raw .eml text → { subject, from, date (YYYY-MM-DD | ""), text } ; never throws */
export function parseEml(raw) {
  try {
    const src = String(raw || "").replace(/\r\n/g, "\n");
    const cut = src.indexOf("\n\n");
    const h = headers(cut < 0 ? src : src.slice(0, cut));
    const body = cut < 0 ? "" : src.slice(cut + 2);
    let text = "";
    const bm = /boundary="?([^";\s]+)"?/i.exec(h["content-type"] || "");
    if (bm) {
      const parts = body.split("--" + bm[1]).slice(1).filter(p => !/^--/.test(p.trim()) && p.trim());
      let html = "";
      for (const part of parts) {
        const i = part.indexOf("\n\n"), ph = headers(part.slice(0, i < 0 ? 0 : i)), pb = i < 0 ? "" : part.slice(i + 2);
        if (/multipart\//i.test(ph["content-type"] || "")) { const inner = parseEml("Content-Type: " + ph["content-type"] + "\n\n" + pb); if (inner.text && !text) text = inner.text; continue; }
        if (/attachment/i.test(ph["content-disposition"] || "")) continue;
        if (/text\/plain/i.test(ph["content-type"] || "text/plain") && !text) text = bodyOf(pb, ph);
        else if (/text\/html/i.test(ph["content-type"] || "") && !html) html = bodyOf(pb, ph);
      }
      text = text || html;
    } else text = bodyOf(body, h);
    const d = h.date ? new Date(h.date) : null;
    return { subject: decodeWord(h.subject || "").trim(), from: decodeWord(h.from || "").trim(), date: d && !isNaN(d) ? d.toISOString().slice(0, 10) : "", text: text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, 6000) };
  } catch { return { subject: "", from: "", date: "", text: "" }; }
}
