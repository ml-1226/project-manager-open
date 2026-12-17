// Settings → Licenses: the app's own license + third-party notices, readable offline (also in the portable exe).
import React, { useState } from "react";
import { t } from "../../core/i18n.js";

// lazy chunks – loaded only when the user opens a text
const TEXTS = {
  app: () => import("../../../LICENSE?raw"),
  notice: () => import("../../../NOTICE?raw"),
  third: () => import("../../../THIRD-PARTY-NOTICES.md?raw"),
  agpl: () => import("../../../LICENSES/AGPL-3.0-or-later.txt?raw"),
};

export function LicenseSettings() {
  const [key, setKey] = useState(null);
  const [text, setText] = useState("");
  const show = async k => {
    if (k === key) { setKey(null); return; }
    setKey(k); setText("…");
    try { setText((await TEXTS[k]()).default); } catch (e) { setText(String(e)); }
  };
  return (
    <section className="panel">
      <h2>⚖ {t("licTitle")}</h2>
      <p className="muted" style={{ margin: 0 }}>{t("licHelp")}</p>
      <div className="inline" style={{ flexWrap: "wrap" }}>
        {[["app", "licApp"], ["notice", "licNotice"], ["third", "licThird"], ["agpl", "licAgpl"]].map(([k, l]) =>
          <button key={k} className={key === k ? "primary" : "ghost sm"} onClick={() => show(k)}>{t(l)}</button>)}
      </div>
      {key && <pre className="lic-text">{text}</pre>}
    </section>
  );
}
