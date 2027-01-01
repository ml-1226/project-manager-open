// Module "inputs": register of study inputs per project (have / missing), templates, request mail, Excel export (Rust: excel.rs)
import MANUAL from "./manual.md?raw";
import { lazy } from "react";
import { t } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { todayIso } from "../../core/util.js";
import i18n from "./i18n.js";
import { inputStats } from "./stats.js";
import { TodayInputs, CardInputs, lateInputs } from "./widgets.jsx";
import { OverviewChecks, GuardSettings } from "./Checks.jsx";
import { guardFiles } from "./guard.js";
import { DOC as CHECKS_DOC, openWarns } from "./checks.js";

const InputExtract = lazy(() => import("./Extract.jsx").then(m => ({ default: m.InputExtract })));
const InputsPane = lazy(() => import("./Inputs.jsx").then(m => ({ default: m.InputsPane })));

export default {
  id: "inputs",
  // Settings → Modules
  pkg: "basic", title: { sk: "Vstupy", en: "Inputs" }, desc: { sk: "Vstupné podklady projektu, šablóny, sken priečinka", en: "Project inputs, templates, folder scan" },
  manual: [{ order: 12, id: "inputs", title: "Vstupy", md: MANUAL }],
  order: 30,
  collections: ["inputs"],
  overlays: { inputExtract: InputExtract },
  docs: ["input-templates", CHECKS_DOC],
  i18n: {
    sk: { ...i18n.sk, remInputs: "vstupy po termíne: {n}" },
    en: { ...i18n.en, remInputs: "overdue inputs: {n}" },
  },
  projectTab: {
    order: 30,
    label: (d, p) => {
      const s = inputStats((d.inputs || []).filter(x => x.projectId === p.id));
      const w = openWarns(d.docs?.[CHECKS_DOC], p.id).length;
      return `${t("inputs")} ${s.total ? `${s.done}/${s.total}` : ""}${w ? ` ⚠${w}` : ""}`;
    },
    view: InputsPane,
  },
  projectCard: [{ order: 20, view: CardInputs }],
  overview: [{ order: 1, view: OverviewChecks }],
  settings: [{ order: 31, view: GuardSettings }],
  // automatic check of files that were just added (duplicates, jumps in the values) – warnings only, see guard.js; for the Inputs tab and Scan inputs
  actions: ctx => ({ guardInputFiles: (paths, opt) => guardFiles(ctx, paths, opt) }),
  // input templates (UK built-ins + own) as [{ name, rows: [category, name, description, provider] }] – used by the study template editor
  services: {
    inputTemplates: async d => [...(await import("./uk-templates.json")).default.map(x => ({ name: "UK " + x.name, rows: x.rows })), ...(d.docs?.["input-templates"] || [])],
  },
  // files dragged onto a project → received inputs (one per file), then the Inputs tab opens
  projectDrop: async (paths, project, ctx) => {
    if (!project) return false;                                              // dropped on nothing: the files have no project yet
    const files = paths.filter(p => /\.[a-z0-9]{1,6}$/i.test(p));
    if (!files.length) return false;
    const today = todayIso();
    const have = (ctx.data()?.inputs || []).filter(x => x.projectId === project.id);
    let order = Math.max(0, ...have.map(x => x.order || 0));
    await api.upsert("inputs", files.map(p => ({ projectId: project.id, category: t("dropCat"), name: p.split(/[\\/]/).pop().replace(/\.[^.]+$/, ""), status: "received", received: today, order: ++order, files: [{ path: p, added: Date.now() }] })));
    await ctx.refresh();
    ctx.toast("📥 " + t("dropAdded", { n: files.length }), { label: t("open"), fn: () => ctx.go({ view: "project", projectId: project.id, tab: "inputs" }) });
    guardFiles(ctx, files, { projectId: project.id });                       // after the toast; the check only warns
    return true;
  },
  today: [{ order: 40, view: TodayInputs }],
  search: (d, q) => {
    const l = q.toLowerCase();
    return (d.inputs || [])
      .filter(i => `${i.name} ${i.description} ${i.provider} ${i.category} ${i.notes}`.toLowerCase().includes(l))
      .map(i => ({ key: "i" + i.id, icon: "📥", title: i.name, projectId: i.projectId, route: { view: "project", projectId: i.projectId, tab: "inputs" } }));
  },
  timelineKinds: { inp: { sym: "📥", label: "inputs", order: 30 } },
  timeline: d =>
    (d.inputs || []).filter(i => i.due && i.status !== "received" && i.status !== "na")
      .map(i => ({ k: "inp", date: i.due, title: i.name, projectId: i.projectId, route: { view: "project", projectId: i.projectId, tab: "inputs" } })),
  morning: d => {
    const n = lateInputs(d).length;
    return n ? [t("remInputs", { n })] : [];
  },
  onProjectDelete: async pid => {
    await api.where("inputs", "projectId", pid);
    const d = await api.readDoc(CHECKS_DOC).catch(() => null);
    if (d) await api.writeDoc(CHECKS_DOC, { vals: Object.fromEntries(Object.entries(d.vals || {}).filter(([, v]) => v.projectId !== pid)), warns: (d.warns || []).filter(w => w.projectId !== pid) });
  },
};
