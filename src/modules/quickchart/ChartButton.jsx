// "📈 Chart from the result" button for the places where a script writes its output folder (Scripts, builder ▶ Run).
import React from "react";
import { t } from "../../core/i18n.js";
import { registry } from "../../core/registry.js";

export default function ChartFromDir({ dir, actions, projectId = "" }) {
  if (!dir || !registry.overlays?.quickChart) return null;
  return <button className="ghost" title={t("qcChartHint")} onClick={() => actions.open("quickChart", { dir, projectId })}>📈 {t("qcChart")}</button>;
}
