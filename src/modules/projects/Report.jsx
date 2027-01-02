// Project header: "Status report" – one Excel file with the state of the project (info, milestones, open tasks,
// overdue items, calculations). Coloured by Settings → Exports (core/brand.js).
import { errText } from "../../core/errors.js";
import React from "react";
import { t, loc } from "../../core/i18n.js";
import { todayIso } from "../../core/util.js";
import Menu from "../../core/Menu.jsx";
import { registry } from "../../core/registry.js";
import { sendStatusMail } from "./StatusMail.js";
import { exportSheets } from "../../core/exporter.jsx";

// Excel date serial (days since 1899-12-30)
const serial = iso => (iso ? Math.round((Date.parse(iso + "T00:00:00Z") - Date.UTC(1899, 11, 30)) / 864e5) : "");

export function reportSpec(p, data) {
  const today = todayIso();
  const H = { bold: true, border: true, bg: "1F3B73", color: "FFFFFF" };
  const TITLE = { bold: true, size: 16 };
  const SUB = { bold: true, size: 12 };
  const c = { border: true, wrap: true }, cc = { border: true, align: "center" }, dt = { border: true, align: "center", num: t("prDateFmt") };
  const cells = [];
  let r = 1;
  const put = (row, col, v, fmt) => cells.push({ r: row, c: col, v, fmt });
  put(r, 1, p.name, TITLE);
  put(++r, 1, `${t("prReport")} · ${new Date().toLocaleDateString(loc())}`, { italic: true });
  r += 2;
  // info
  const tasks = (data.tasks || []).filter(x => x.projectId === p.id);
  const open = tasks.filter(x => x.status !== "done");
  const late = open.filter(x => x.due && x.due < today);
  const ms = (p.milestones || []).slice().sort((a, b) => String(a.date || "9").localeCompare(String(b.date || "9")));
  const nextMs = ms.find(m => !m.done && !m.submitted && m.date >= today);
  const info = [
    [t("status"), t("st_" + p.status)], [t("client"), p.client], [t("phase"), p.phase], [t("grid"), p.grid], [t("framework"), p.framework],
    [t("prOpenTasks"), open.length], [t("prLate"), late.length], [t("prDoneTasks"), tasks.length - open.length],
    [t("prNextMs"), nextMs ? `${nextMs.title} (${new Date(nextMs.date + "T12:00").toLocaleDateString(loc())})` : "—"],
  ].filter(([, v]) => v !== undefined && v !== "");
  put(r, 1, t("prInfo"), SUB);
  for (const [k, v] of info) { r++; put(r, 1, k, { ...c, bold: true }); put(r, 2, v, c); }
  if (p.description) { r++; put(r, 1, t("description"), { ...c, bold: true }); put(r, 2, String(p.description).slice(0, 1000), c); }
  // milestones
  r += 2;
  put(r, 1, t("milestones"), SUB);
  r++;
  [t("title"), t("prDate"), t("prMsState")].forEach((h, i) => put(r, 1 + i, h, H));
  for (const m of ms) {
    r++;
    put(r, 1, m.title, c);
    put(r, 2, serial(m.date), dt);
    put(r, 3, m.submitted ? `✓ ${t("prSubmitted")} ${new Date(m.submitted + "T12:00").toLocaleDateString(loc())}` : m.done ? "✓" : m.date && m.date < today ? "⚠ " + t("prLateMs") : "", cc);
  }
  if (!ms.length) put(++r, 1, "—", c);
  // open tasks
  r += 2;
  put(r, 1, t("prOpenTasks"), SUB);
  r++;
  [t("title"), t("due"), t("status"), t("priority"), t("prNote")].forEach((h, i) => put(r, 1 + i, h, H));
  const sorted = open.slice().sort((a, b) => (a.due || "9").localeCompare(b.due || "9") || (b.priority ?? 1) - (a.priority ?? 1));
  for (const x of sorted) {
    r++;
    const isLate = x.due && x.due < today;
    put(r, 1, x.title, isLate ? { ...c, color: "C00000" } : c);
    put(r, 2, serial(x.due), dt);
    put(r, 3, t("s_" + x.status), cc);
    put(r, 4, t("p" + (x.priority ?? 1)), cc);
    put(r, 5, String(x.notes || "").split("\n").find(l => l.trim())?.replace(/^\s*[-*]\s(\[.\]\s)?/, "") || "", c);
  }
  if (!open.length) put(++r, 1, "—", c);
  // hours (time module): in scope vs budget, extra work by state
  const tl = (data.time || []).filter(x => x.projectId === p.id);
  if (tl.length) {
    const sm = l => Math.round(l.reduce((a, x) => a + (Number(x.hours) || 0), 0) * 100) / 100;
    const ex = tl.filter(x => x.kind === "extra");
    r += 2;
    put(r, 1, t("hrTitle"), SUB);
    r++; put(r, 1, t("hrScope"), { ...c, bold: true }); put(r, 2, sm(tl.filter(x => x.kind !== "extra")) + (Number(p.hoursBudget) ? ` / ${p.hoursBudget} h` : " h"), c);
    if (ex.length) {
      r++; put(r, 1, t("hrExtra"), { ...c, bold: true }); put(r, 2, sm(ex) + " h", c);
      r++;
      [t("hrCr"), t("hrHours"), t("hrCrState"), t("prNote")].forEach((h, i) => put(r, 1 + i, h, H));
      for (const x of ex) { r++; put(r, 1, x.cr || "—", c); put(r, 2, Number(x.hours) || 0, cc); put(r, 3, t("hrSt_" + (x.crState || "none")), cc); put(r, 4, x.note || "", c); }
    }
  }
  // calculations assigned to the project
  const calcs = (data.presets || []).filter(x => x.projectId === p.id);
  if (calcs.length) {
    r += 2;
    put(r, 1, t("psCalcs"), SUB);
    for (const x of calcs) { r++; put(r, 1, x.name, c); put(r, 2, t(x.kind === "cable-geo" ? "cable" : x.kind), c); }
  }
  return { sheets: [{ name: t("prReportSheet"), cols: [3, 44, 30, 22, 14, 50], cells, freeze: [0, 0] }] };
}

export function ReportButton({ data, actions, project }) {
  const run = async (format = "") => {
    const name = `${project.name}_${t("prReportFile")}_${todayIso()}`.replace(/[\\/:*?"<>|]/g, "_");
    try {
      const p = await exportSheets(name, reportSpec(project, data), { format, title: `${project.name} · ${t("prReport")}` });
      if (p) actions.toast("✓ " + p, { label: t("open"), fn: () => window.pm.openPath(p) });
    } catch (e) { actions.toast("⚠ " + errText(e)); }
  };
  return <Menu className="ghost" label={<>📊 <span className="hide-sm">{t("prReport")}</span> ▾</>} align="right" items={() => [
    { label: "📊 " + t("prReportX"), hint: "Excel", onClick: () => run() },
    { label: "🖨 " + t("prPrint"), hint: t("prPrintHint"), onClick: () => run("pdf") },
    { label: "✉ " + t("smBtn"), hint: t("smHint"), onClick: () => sendStatusMail(project, data, actions) },
    ...registry.projectExports.map(x => ({ label: (x.icon || "•") + " " + t(x.label), hint: x.hint ? t(x.hint) : "", onClick: () => x.run(project, data, actions) })),
  ]} />;
}
