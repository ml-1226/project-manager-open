// Checklists – pure helpers (tests/checklists.test.js).
// Template (collection "checklists"): { id, name, items: ["text", …] }  – one text per line in the editor.
// Run (collection "checkruns"):       { id, projectId, name, listId, created, items: [{ id, text, done, on }] }
const uid = () => Math.random().toString(36).slice(2, 8);

export const linesOf = text => String(text || "").split(/\r?\n/).map(s => s.replace(/^\s*(?:[-*•]|\[[ xX]?\]|\d+[.)])\s*/, "").trim()).filter(Boolean);

/** a started copy of a template (or of a built-in preset) for a project */
export function newRun(tpl, projectId, { now = Date.now(), id = uid } = {}) {
  return { projectId, listId: tpl.id || "", name: tpl.name || "", created: now, items: (tpl.items || []).map(text => ({ id: id(), text: String(text), done: false, on: "" })) };
}

export function progress(run) {
  const items = run?.items || [];
  const done = items.filter(x => x.done).length;
  return { done, total: items.length, pct: items.length ? Math.round((done / items.length) * 100) : 0, complete: items.length > 0 && done === items.length };
}

/** runs of one project: unfinished first, then the newest */
export function forProject(runs, projectId) {
  return (runs || []).filter(r => r && r.projectId === projectId).slice()
    .sort((a, b) => Number(progress(a).complete) - Number(progress(b).complete) || (b.created || 0) - (a.created || 0));
}

export const openCount = (runs, projectId) => (runs || []).filter(r => r && r.projectId === projectId && !progress(r).complete).length;

/** toggle one item; returns the new items array (the run itself is not changed) */
export const toggle = (run, itemId, today) => run.items.map(x => (x.id === itemId ? { ...x, done: !x.done, on: x.done ? "" : today } : x));
export const setText = (run, itemId, text) => run.items.map(x => (x.id === itemId ? { ...x, text } : x));
export const removeItem = (run, itemId) => run.items.filter(x => x.id !== itemId);
export const addItem = (run, text, id = uid) => (String(text || "").trim() ? [...run.items, { id: id(), text: String(text).trim(), done: false, on: "" }] : run.items);

export function toMarkdown(run, fmt = x => x) {
  const p = progress(run);
  return [`## ${run.name} (${p.done}/${p.total})`, "", ...run.items.map(x => `- [${x.done ? "x" : " "}] ${x.text}${x.done && x.on ? ` _(${fmt(x.on)})_` : ""}`), ""].join("\n");
}

const PRESETS = {
  sk: [
    { name: "Kontrola modelu pred simuláciou", items: ["Load flow konverguje bez varovaní", "Napäťové úrovne a menovité hodnoty zodpovedajú vstupom", "Parametre transformátorov (uk, straty, odbočky) podľa dátového listu", "Skratové parametre vonkajšej siete (Sk'' max / min, R/X) podľa vstupov", "Režim regulácie zdroja (Q(U), PF, P(f)) nastavený podľa požiadavky", "Aktívny správny variant / scenár a study case", "Jednotky skontrolované (MW vs MVA, kV vs V, p.u. vs fyzikálne)", "Riadiaci systém / PPC: parametre a časové konštanty podľa dokumentácie", "Model uložený a pomenovaný s revíziou"] },
    { name: "Pred odoslaním reportu", items: ["Čísla v texte zodpovedajú tabuľkám a grafom", "Predpoklady sú v prílohe a ich stav je jasný", "Titulná strana: revízia, dátum, autor, kontrolór", "Odkazy na články grid code overené", "Grafy: osi, jednotky a legendy sú čitateľné", "Zhrnutie / záver zodpovedá výsledkom", "Interná kontrola druhým človekom", "Prílohy (modely, výstupy) pribalené", "Pravopis a jednotky"] },
    { name: "Štart projektu", items: ["Zadanie a rozsah potvrdené s klientom", "Zoznam vstupov odoslaný poskytovateľovi", "Priečinok projektu a štruktúra vytvorené", "Rozpočet hodín a míľniky zadané", "Kontakty na DNO / TSO zapísané"] },
  ],
  en: [
    { name: "Model check before simulation", items: ["Load flow converges without warnings", "Voltage levels and rated values match the inputs", "Transformer parameters (uk, losses, taps) match the data sheet", "External grid short-circuit data (Sk'' max / min, R/X) match the inputs", "Source control mode (Q(U), PF, P(f)) set as required", "Correct variant / scenario and study case active", "Units checked (MW vs MVA, kV vs V, p.u. vs physical)", "Control system / PPC: parameters and time constants as documented", "Model saved and named with the revision"] },
    { name: "Before sending a report", items: ["Numbers in the text match the tables and plots", "Assumptions are in the appendix and their state is clear", "Cover page: revision, date, author, checker", "References to grid code articles verified", "Plots: axes, units and legends are readable", "Summary / conclusion matches the results", "Internal check by a second person", "Attachments (models, outputs) included", "Spelling and units"] },
    { name: "Project start", items: ["Scope confirmed with the client", "Input list sent to the provider", "Project folder and structure created", "Hours budget and milestones entered", "DNO / TSO contacts noted"] },
  ],
};
export const presets = lang => (PRESETS[lang] || PRESETS.en).map(p => ({ name: p.name, items: [...p.items] }));
