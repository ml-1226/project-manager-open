// Project health: green / orange / red from overdue tasks and milestones, inputs, hour budget – with the reasons.
import React from "react";
import { t } from "../../core/i18n.js";
import { todayIso, isoDay } from "../../core/util.js";

export function healthOf(p, data) {
  if (p.status === "done") return { level: "done", why: [] };
  const today = todayIso(), week = isoDay(Date.now() + 7 * 864e5);
  const why = [];
  let level = 0;
  const bump = (l, s) => { level = Math.max(level, l); why.push(s); };
  const tasks = (data.tasks || []).filter(x => x.projectId === p.id && x.status !== "done");
  const late = tasks.filter(x => x.due && x.due < today);
  const lateMs = (p.milestones || []).filter(m => m.date && m.date < today && !m.done && !m.submitted);
  const soonMs = (p.milestones || []).filter(m => m.date && m.date >= today && m.date <= week && !m.done && !m.submitted);
  if (lateMs.length) bump(2, t("hlLateMs", { n: lateMs.length }));
  if (late.length >= 3) bump(2, t("hlLate", { n: late.length }));
  else if (late.length) bump(1, t("hlLate", { n: late.length }));
  if (soonMs.length && tasks.some(x => x.due && x.due <= soonMs[0].date && x.status === "todo")) bump(1, t("hlSoonMs", { m: soonMs[0].title }));
  const inLate = (data.inputs || []).filter(x => x.projectId === p.id && x.status !== "received" && x.status !== "na" && x.due && x.due < today).length;
  if (inLate) bump(1, t("hlInputs", { n: inLate }));
  const budget = Number(p.hoursBudget) || 0;
  if (budget) {
    const used = (data.time || []).filter(x => x.projectId === p.id && x.kind !== "extra").reduce((a, x) => a + (Number(x.hours) || 0), 0);
    if (used >= budget) bump(2, t("hlBudget", { n: Math.round((100 * used) / budget) }));
    else if (used >= 0.8 * budget) bump(1, t("hlBudget", { n: Math.round((100 * used) / budget) }));
  }
  const waitRfi = (data.rfi || []).filter(x => x.projectId === p.id && x.status !== "answered" && x.asked && (Date.now() - new Date(x.asked + "T12:00")) / 864e5 > 10).length;
  if (waitRfi) bump(1, t("hlRfi", { n: waitRfi }));
  return { level: ["ok", "warn", "bad"][level], why };
}

export function HealthDot({ project, data, big }) {
  const h = healthOf(project, data);
  if (h.level === "done") return null;
  return <span className={"hl-dot hl-" + h.level + (big ? " big" : "")} title={t("hl_" + h.level) + (h.why.length ? "\n• " + h.why.join("\n• ") : "")}>{big ? t("hl_" + h.level) : ""}</span>;
}

export const HealthCard = ({ data, project }) => {
  const h = healthOf(project, data);
  if (h.level === "done" || !h.why.length) return null;
  return <div className={"hl-card hl-" + h.level}>{h.why.slice(0, 2).join(" · ")}</div>;
};
export const HealthHeader = ({ data, project }) => <HealthDot project={project} data={data} big />;
