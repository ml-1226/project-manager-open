// Assumptions and decisions of a study project – pure helpers (tests/assume.test.js).
// A record: { id, projectId, kind: "assumption" | "decision", text, status: "open" | "confirmed" | "rejected",
//             by (who confirmed), on (YYYY-MM-DD of the confirmation), source, note, created, order }
export const KINDS = ["assumption", "decision"];
export const STATUSES = ["open", "confirmed", "rejected"];

export const kindOf = r => (KINDS.includes(r?.kind) ? r.kind : "assumption");
export const statusOf = r => (STATUSES.includes(r?.status) ? r.status : "open");

/** records of one project: open first, then confirmed, then rejected; inside a group by order / creation */
export function forProject(list, projectId) {
  const rank = r => STATUSES.indexOf(statusOf(r));
  return (list || [])
    .filter(r => r && r.projectId === projectId)
    .slice()
    .sort((a, b) => rank(a) - rank(b) || (a.order ?? a.created ?? 0) - (b.order ?? b.created ?? 0) || String(a.id).localeCompare(String(b.id)));
}

export function counts(list, projectId) {
  const c = { open: 0, confirmed: 0, rejected: 0, total: 0 };
  for (const r of list || []) {
    if (!r || r.projectId !== projectId) continue;
    c[statusOf(r)]++; c.total++;
  }
  return c;
}

/** next status when the chip is clicked: open → confirmed → rejected → open */
export const nextStatus = s => STATUSES[(STATUSES.indexOf(STATUSES.includes(s) ? s : "open") + 1) % STATUSES.length];

/** patch for a new status: confirming stamps the date, going back to "open" clears who / when */
export function statusPatch(rec, status, today) {
  if (status === "open") return { status, on: "", by: "" };
  return { status, on: rec?.on || today, by: rec?.by || "" };
}

/** filter: "all" | "open" | "confirmed" | "rejected" | "decision" */
export function filterRows(rows, f) {
  if (!f || f === "all") return rows;
  if (f === "decision") return rows.filter(r => kindOf(r) === "decision");
  return rows.filter(r => statusOf(r) === f);
}

const LB = {
  sk: { no: "Č.", kind: "Druh", text: "Text", status: "Stav", by: "Potvrdil", on: "Dňa", source: "Zdroj", note: "Poznámka", assumption: "Predpoklad", decision: "Rozhodnutie", open: "na potvrdenie", confirmed: "potvrdené", rejected: "zamietnuté", title: "Predpoklady a rozhodnutia", none: "Žiadne záznamy.", askIntro: "Dobrý deň,\n\npri štúdii {p} potrebujem potvrdiť tieto predpoklady (ak s niektorým nesúhlasíte, napíšte mi prosím správnu hodnotu):", askOutro: "Ďakujem a s pozdravom" },
  en: { no: "No.", kind: "Type", text: "Text", status: "Status", by: "Confirmed by", on: "On", source: "Source", note: "Note", assumption: "Assumption", decision: "Decision", open: "to be confirmed", confirmed: "confirmed", rejected: "rejected", title: "Assumptions and decisions", none: "No records.", askIntro: "Hello,\n\nfor the study {p} I need these assumptions confirmed (if you disagree with any of them, please send me the correct value):", askOutro: "Thank you and best regards" },
};
export const label = (lang, key) => (LB[lang] || LB.en)[key] ?? key;

const cell = s => String(s ?? "").replace(/\r?\n+/g, " ").replace(/\|/g, "\\|").trim();

/** Markdown table for the report appendix; rows = already sorted / filtered records */
export function toMarkdown(rows, { lang = "sk", project = "", fmt = x => x } = {}) {
  const L = k => label(lang, k);
  const out = [`## ${L("title")}${project ? " – " + project : ""}`, ""];
  if (!rows.length) return out.concat(`_${L("none")}_`, "").join("\n");
  out.push(`| ${[L("no"), L("kind"), L("text"), L("status"), L("by"), L("on"), L("source")].join(" | ")} |`, `|${" --- |".repeat(7)}`);
  rows.forEach((r, i) => out.push(`| ${[i + 1, L(kindOf(r)), cell(r.text), L(statusOf(r)), cell(r.by), r.on ? fmt(r.on) : "", cell(r.source)].join(" | ")} |`));
  out.push("");
  return out.join("\n");
}

/** plain-text e-mail asking for confirmation of the open records */
export function askMail(rows, { lang = "sk", project = "", name = "" } = {}) {
  const open = rows.filter(r => statusOf(r) === "open");
  if (!open.length) return null;
  const L = k => label(lang, k);
  const lines = open.map((r, i) => `${i + 1}. ${String(r.text).replace(/\s*\n+\s*/g, " ").trim()}${r.source ? ` (${r.source})` : ""}`);
  return { subject: `${project}: ${L("title")}`, body: [L("askIntro").replace("{p}", project), "", ...lines, "", L("askOutro") + (name ? ",\n" + name : "")].join("\n") };
}

/** sheet description for sdk.xlsx (cells 1-based) */
export function sheetOf(rows, { lang = "sk", project = "" } = {}) {
  const L = k => label(lang, k);
  const H = { bold: true, border: true, bg: "1F3B73", color: "FFFFFF", align: "center" }, b = { border: true, wrap: true };
  const heads = [L("no"), L("kind"), L("text"), L("status"), L("by"), L("on"), L("source"), L("note")];
  const cells = [{ r: 1, c: 1, v: `${L("title")}${project ? " – " + project : ""}`, fmt: { bold: true, size: 14 } }, ...heads.map((h, i) => ({ r: 3, c: i + 1, v: h, fmt: H }))];
  rows.forEach((x, i) => [i + 1, L(kindOf(x)), x.text || "", L(statusOf(x)), x.by || "", x.on || "", x.source || "", x.note || ""].forEach((v, j) => cells.push({ r: 4 + i, c: j + 1, v, fmt: b })));
  return { name: L("title").slice(0, 31), cols: [6, 14, 60, 16, 20, 12, 28, 30], cells, freeze: [3, 0] };
}
