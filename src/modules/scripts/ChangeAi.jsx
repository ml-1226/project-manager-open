// "Change by describing": one sentence → the local AI proposes a few changes of the open block script (add / change / delete a block).
// Nothing is applied before the user accepts; accepting is one undo step of the builder.
import React, { useState } from "react";
import { t } from "../../core/i18n.js";
import { L } from "./blocks.js";
import { useAiReady, aiChangeFor } from "./AiBits.jsx";

const show = v => (typeof v === "boolean" ? t(v ? "bkYes" : "bkNo") : v === "" || v == null ? "–" : String(v));

export default function ChangeAi({ program, defs, lang, onUse, toast }) {
  const ready = useAiReady();
  const [q, setQ] = useState("");
  const [st, setSt] = useState(null);   // { busy } | { error } | { empty } | { res }
  if (!ready) return null;
  const go = async () => {
    if (!q.trim() || st?.busy) return;
    setSt({ busy: true });
    try {
      const res = await aiChangeFor(q.trim(), program, defs, lang);
      setSt(res && res.changes.length ? { res } : { empty: true, res: res || null });
    } catch (e) { setSt({ error: String(e?.message || e) }); }
  };
  const res = st?.res;
  const dropped = res?.notes?.length ? res.notes.map(n => t("bkChgWhy" + n.k[0].toUpperCase() + n.k.slice(1))).filter((x, i, a) => a.indexOf(x) === i).join(", ") : "";
  const name = type => { const d = defs.get(type); return <>{d?.icon} {L(d?.name, lang) || type}</>; };
  const use = () => { onUse(res.program); toast?.("✓ " + t("bkChgDone", { n: res.changes.length })); setSt(null); setQ(""); };
  return (
    <div className="bk-chg">
      <div className="inline">
        <b>✨ {t("bkChg")}</b>
        <input className="grow" value={q} placeholder={t("bkChgPh")} onChange={e => { setQ(e.target.value); setSt(null); }} onKeyDown={e => e.key === "Enter" && go()} />
        <button onClick={go} disabled={!q.trim() || !!st?.busy} title={t("bkChgHint")}>{t("bkChgGo")}</button>
      </div>
      {st?.busy && <small className="muted">⏳ {t("bkChgBusy")}</small>}
      {st?.error && <small className="warn-note">⚠ {t("aiErr", { msg: st.error })}</small>}
      {st?.empty && <small className="muted">{t("bkChgEmpty")}{dropped ? " " + t("bkChgDropped", { n: res.notes.length, why: dropped }) : ""}</small>}
      {st?.res && !st.empty && (
        <>
          <small className="muted">{t("bkChgTitle")}</small>
          <ul className="bk-chg-list">
            {res.changes.map((c, i) => (
              <li key={i}>
                {c.k === "add" && <><span className="chip">➕ {t("bkChgAdd")}</span> <b>{name(c.type)}</b>{c.after ? <small className="muted">({t("bkChgAfter", { n: c.after })})</small> : null}</>}
                {c.k === "remove" && <><span className="chip">🗑 {t("bkChgDel")}</span> <b>{c.n}. {name(c.type)}</b>{c.inner > 0 && <small className="muted">({t("bkChgInner", { n: c.inner })})</small>}</>}
                {c.k === "set" && <><span className="chip">✎ {t("bkChgSet")}</span> <b>{c.n}. {name(c.type)}</b>
                  {c.keys.map(k => { const q = (defs.get(c.type)?.params || []).find(p => p.k === k.k); return <span key={k.k}>{L(q?.label, lang) || k.k}: <s>{show(k.from)}</s> → <b>{show(k.to)}</b></span>; })}</>}
              </li>
            ))}
          </ul>
          {dropped && <small className="muted">⚠ {t("bkChgDropped", { n: res.notes.length, why: dropped })}</small>}
          <div className="inline"><button className="primary sm" onClick={use}>{t("bkChgUse")}</button><button className="ghost sm" onClick={() => setSt(null)}>{t("bkChgNo")}</button><small className="muted">{t("bkChgNote")}</small></div>
        </>
      )}
    </div>
  );
}
