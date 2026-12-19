// Project card: scripts that have saved values for this project – ▶ runs one with a click (values from the Scripts page).
import React, { useEffect, useState } from "react";
import "./jobs.css";
import { t } from "../../core/i18n.js";
import { listScripts, runScript, missingInputs, lastLine } from "./runner.js";
import { BIND, saveBind } from "./bind.js";

export function CardScripts({ data, project, actions }) {
  const bound = data.docs?.[BIND]?.[project.id] || {};
  const ids = Object.keys(bound);
  const [lib, setLib] = useState(null);
  const [busy, setBusy] = useState({});
  useEffect(() => { if (ids.length) listScripts().then(setLib).catch(() => setLib([])); }, [ids.join("|")]); // eslint-disable-line
  const list = ids.map(id => ({ id, s: (lib || []).find(x => x.id === id), b: bound[id] })).filter(x => x.s && !/^pf$/.test(x.s.parsed.meta.runtime?.a || ""));
  if (!list.length) return null;
  const run = async (e, x) => {
    e.stopPropagation();
    const miss = missingInputs(x.s.content, x.s.file, x.b.vals || {});
    if (miss.length) { actions.toast("⚠ " + t("scMissing", { x: miss.join(", ") })); return actions.go({ view: "scripts", script: x.id }); }
    setBusy(b => ({ ...b, [x.id]: true }));
    let last;
    try { const r = await runScript({ content: x.s.content, file: x.s.file, vals: x.b.vals || {}, id: x.id, src: "project" }); last = { at: Date.now(), ok: r.ok, msg: lastLine(r.lines) || (r.ok ? "OK" : "exit " + r.code) }; }
    catch (err) { last = { at: Date.now(), ok: false, msg: String(err?.message || err) }; }
    await saveBind(project.id, x.id, { last }).catch(() => {});
    actions.toast((last.ok ? "✓ " : "⚠ ") + x.s.parsed.meta.name + ": " + last.msg.slice(0, 100));
    setBusy(b => ({ ...b, [x.id]: false }));
    actions.refresh?.();
  };
  return (
    <div className="pcard-sc" onClick={e => e.stopPropagation()}>
      <span>🧩 {t("scripts")}</span>
      {list.map(x => (
        <button key={x.id} className={"chip-btn pcard-sc-b" + (x.b.last ? (x.b.last.ok ? " ok" : " bad") : "")} disabled={busy[x.id]} title={x.b.last ? `${x.b.last.ok ? "✓" : "⚠"} ${new Date(x.b.last.at).toLocaleString()} – ${x.b.last.msg}` : t("scRunProject")} onClick={e => run(e, x)}>
          {busy[x.id] ? "⏳" : "▶"} {x.s.parsed.meta.icon} {x.s.parsed.meta.name}
        </button>
      ))}
    </div>
  );
}
