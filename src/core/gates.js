// Gates: before an important step (project → done, milestone → submitted) the modules' `gates` look for what is missing.
// Nothing is blocked silently – the user sees the list and decides (go back and fix it, or continue anyway).
//   if (!(await passGates("project-done", { project, data }, actions))) return;
import { t } from "./i18n.js";
import { registry } from "./registry.js";
import { askList } from "./dialog.jsx";

/** all findings of the gates for this step: [{ level, text, tab? }] (a failing gate never stops the step) */
export function collectGates(kind, ctx) {
  const out = [];
  for (const g of registry.gates) {
    try { out.push(...(g.run({ ...ctx, kind }) || [])); } catch (e) { console.warn("gate", g.module, e); }
  }
  return out;
}

/** true = go on (nothing found, only notes, or the user chose to continue) */
export async function passGates(kind, ctx, actions) {
  const list = collectGates(kind, ctx);
  if (!list.some(x => x.level === "warn")) return true;
  const sorted = [...list.filter(x => x.level === "warn"), ...list.filter(x => x.level !== "warn")];
  const items = sorted.map(x => ({ ...x, go: x.tab && actions?.go ? () => actions.go({ view: "project", projectId: ctx.project.id, tab: x.tab }) : null }));
  return askList(t(kind === "milestone" ? "gateMsMsg" : "gateDoneMsg", { n: list.filter(x => x.level === "warn").length, p: ctx.project.name, m: ctx.milestone?.title || "" }), items, { ok: t("gateGo"), cancel: t("gateBack") });
}
