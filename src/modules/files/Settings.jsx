import React from "react";
import { t } from "../../core/i18n.js";

// Settings → Files: where folders open
export function FilesSettings({ data, actions }) {
  const s = data.settings || {};
  const cur = s.fileOpenIn || "app";
  const save = async o => { await window.pm.saveSettings(o); await actions.refresh(); };
  return (
    <section className="panel">
      <h2>📁 {t("files")}</h2>
      <h3>{t("fmOpenIn")}</h3>
      <div className="seg">
        {["app", "explorer"].map(k => <button key={k} className={cur === k ? "on" : ""} onClick={() => save({ fileOpenIn: k })}>{t("fmOpenIn_" + k)}</button>)}
      </div>
      <p className="muted">{t("fmSettingsHelp")}</p>
    </section>
  );
}
