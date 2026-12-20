// Warnings of the automatic check of new input files (checks.js / guard.js): shown in the Inputs tab and on the project Overview, only when there is something to see.
// The user dismisses them one by one; nothing is changed by the check itself.
import React, { useState } from "react";
import { t, getLang } from "../../core/i18n.js";
import { openWarns, DOC } from "./checks.js";
import { keyLabel } from "./extract.js";
import { dismissWarns } from "./guard.js";

const val = v => `${v.value}${v.unit ? " " + v.unit : ""}`;
const times = r => { const x = Math.max(r, 1 / r); return x >= 100 ? String(Math.round(x)) : x >= 10 ? x.toFixed(0) : x.toFixed(1); };
const ICON = { dup: "📑", jump: "📈", inc: "⚖" };

/** the sentence of a warning (from the stored facts, in the language of the app) */
export function warnText(w) {
  const d = w.d || {};
  if (w.kind === "dup") {
    const inp = d.other?.inputName ? t("gdIn", { n: d.other.inputName }) : "";
    const [a, b] = d.rev || [];
    const rev = d.why === "samerev" && b ? ` (rev ${b})` : d.why === "version" && a && b && a !== b ? ` (rev ${a} → ${b})` : "";
    return t("gdDup_" + d.why, { o: d.other?.name || "", in: inp, rev });
  }
  if (w.kind === "inc") return t("gdInc", { min: val(d.min), p: d.min.page, max: val(d.max), p2: d.max.page });
  const q = keyLabel(d.key, getLang() === "en" ? "en" : "sk");
  const base = { q, now: val(d.now), p: d.now.page, was: val(d.was), f: d.was.file || "", r: d.ratio ? times(d.ratio) : "" };
  return t(!d.ratio ? "gdJumpDiff" : d.ratio >= 1 ? "gdJumpUp" : "gdJumpDown", base) + (d.slip ? " " + t("gdSlip") : "");
}

export function InputChecks({ data, project, actions, onOpen }) {
  const list = openWarns(data.docs?.[DOC], project.id);
  const [all, setAll] = useState(false);
  if (!list.length) return null;
  const shown = all ? list : list.slice(0, 3);
  const open = w => (onOpen ? onOpen(w.inputId) : actions.go({ view: "project", projectId: project.id, tab: "inputs" }));
  return (
    <section className="gd-box" aria-label={t("gdTitle")}>
      <div className="inline">
        <b>⚠ {t("gdTitle")}</b> <em className="gd-n">{list.length}</em>
        <span className="sp" />
        <small className="muted">{t("gdNote")}</small>
        <button className="ghost sm" onClick={() => dismissWarns(list.map(w => w.id))}>{t("gdDismissAll")}</button>
      </div>
      {shown.map(w => (
        <div key={w.id} className={"gd-row " + w.level}>
          <span className="gd-ic" title={t("gdLevel_" + w.level)}>{ICON[w.kind]}</span>
          <div className="gd-tx"><span>{warnText(w)}</span><small className="muted" title={w.path}>{w.file}</small></div>
          <button className="ghost sm" title={t("gdOpenInput")} onClick={() => open(w)}>↗</button>
          <button className="ghost sm" title={t("gdDismiss")} onClick={() => dismissWarns([w.id])}>✕</button>
        </div>
      ))}
      {list.length > 3 && <button className="ghost sm gd-more" onClick={() => setAll(!all)}>{all ? t("gdLess") : t("gdMore", { n: list.length })}</button>}
    </section>
  );
}

export function OverviewChecks({ data, project, actions }) {
  return <InputChecks data={data} project={project} actions={actions} />;
}

export function GuardSettings({ data, actions }) {
  const on = (data.settings || {}).inputGuard !== false;
  return (
    <section className="panel">
      <h2>🛡 {t("gdSetTitle")}</h2>
      <label className="check"><input type="checkbox" checked={on} onChange={async e => { await window.pm.saveSettings({ inputGuard: e.target.checked }); actions.refresh(); }} /> {t("gdSetOn")}</label>
      <p className="muted">{t("gdSetHelp")}</p>
    </section>
  );
}
