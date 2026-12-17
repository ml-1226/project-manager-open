import React from "react";
import { t } from "../../core/i18n.js";
import { fmtDate, todayIso } from "../../core/util.js";
import { InputBar } from "./Inputs.jsx";

export const lateInputs = d => (d.inputs || []).filter(i => i.due && i.due < todayIso() && i.status !== "received" && i.status !== "na");

export function TodayInputs({ data, actions }) {
  const late = lateInputs(data).sort((a, b) => a.due.localeCompare(b.due));
  if (!late.length) return null;
  return (
    <section className="panel">
      <h2>📥 {t("inLate")} <em>{late.length}</em></h2>
      <div className="rows">
        {late.slice(0, 8).map(i => {
          const p = data.projects.find(x => x.id === i.projectId);
          return (
            <div className="row click" key={i.id} onClick={() => actions.go({ view: "project", projectId: i.projectId, tab: "inputs" })}>
              <span className="bar" style={{ background: p?.color }} />
              <div className="row-tx"><b>{i.name}</b><small>{p?.name} · {i.provider || "—"} · <span className="late">{fmtDate(i.due)}</span></small></div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function CardInputs({ data, project }) {
  const list = (data.inputs || []).filter(i => i.projectId === project.id);
  if (!list.length) return null;
  return <div className="pcard-in"><span>📥 {t("inputs")}</span><InputBar list={list} small /></div>;
}
