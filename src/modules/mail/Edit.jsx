// Double-click on a meeting / mail deadline / waiting mail → local edit (title, date, mine / not mine, hide, note)
import React, { useEffect, useState } from "react";
import { t } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { Empty } from "../../core/ui.jsx";
import { fmtDate, fmtTime, fmtDayTime } from "../../core/util.js";
import { DOC, keyOf, ovMirror } from "./ov.js";

export function MailEdit({ kind, item, data, actions, close }) {
  const all = data.docs?.[DOC] || {};
  const k = keyOf[kind](item);
  const o = all[k] || {};
  const orig = kind === "meet" ? item.summary : kind === "dl" ? item.snippet : item.subject;
  const origRaw = (data.mirror?.[kind === "meet" ? "meetings" : kind === "dl" ? "deadlines" : "pending"] || []).find(x => keyOf[kind](x) === k);
  const [v, setV] = useState({ title: o.title || "", date: o.date || "", owner: o.owner || "", mine: o.mine !== false, hidden: !!o.hidden, note: o.note || "" });
  const set = p => setV(x => ({ ...x, ...p }));
  useEffect(() => {
    const f = e => e.key === "Escape" && close();
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, [close]);
  const write = async val => {
    const next = { ...all };
    if (val) next[k] = val; else delete next[k];
    await api.writeDoc(DOC, next);
    await actions.refresh();
    close();
  };
  const save = () => {
    const val = {};
    if (v.title.trim() && v.title.trim() !== (origRaw ? (kind === "meet" ? origRaw.summary : kind === "dl" ? origRaw.snippet : origRaw.subject) : "")) val.title = v.title.trim();
    if (kind === "dl" && v.date && v.date !== origRaw?.date) val.date = v.date;
    if (kind === "dl" && v.owner && v.owner !== origRaw?.owner) val.owner = v.owner;
    if (kind === "meet" && !v.mine) val.mine = false;
    if (v.hidden) val.hidden = true;
    if (v.note.trim()) val.note = v.note.trim();
    write(Object.keys(val).length ? val : null);
  };
  const head = kind === "meet" ? `📅 ${fmtDayTime(item.start)}–${fmtTime(item.end)}` : kind === "dl" ? `⏰ ${fmtDate(origRaw?.date || item.date)}` : `⏳ ${item.to || ""}`;
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal" onMouseDown={e => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}>✏️ {t("meEdit_" + kind)}</h2>
        <small className="muted">{head}{item.project ? " · " + item.project : ""} · {t("meFromTb")}</small>
        <label>{t("meTitle")}<input value={v.title} placeholder={orig} onChange={e => set({ title: e.target.value })} /></label>
        {kind === "dl" && (
          <div className="form-grid">
            <label>{t("meDate")}<input type="date" value={v.date || origRaw?.date || ""} onChange={e => set({ date: e.target.value })} /></label>
            <label>{t("meWhose")}<select value={v.owner || origRaw?.owner || "me"} onChange={e => set({ owner: e.target.value })}>
              <option value="me">🙋 {t("meMine")}</option><option value="others">👥 {t("meOthers")}</option><option value="unknown">❔ {t("meUnknown")}</option>
            </select></label>
          </div>
        )}
        {kind === "meet" && <label className="check"><input type="checkbox" checked={v.mine} onChange={e => set({ mine: e.target.checked })} /> {t("meMyMeeting")}</label>}
        {kind === "meet" && !v.mine && <small className="muted">{t("meNotMineHint")}</small>}
        {kind === "dl" && v.owner === "others" && <small className="muted">{t("meOthersHint")}</small>}
        <label className="check"><input type="checkbox" checked={v.hidden} onChange={e => set({ hidden: e.target.checked })} /> {t(kind === "pend" ? "meDonePend" : "meHide")}</label>
        <textarea rows={3} value={v.note} placeholder={t("meNote")} onChange={e => set({ note: e.target.value })} />
        <div className="modal-foot">
          {all[k] && <button onClick={() => write(null)}>↺ {t("meReset")}</button>}
          <span className="sp" />
          <button onClick={close}>{t("cancel")}</button>
          <button className="primary" onClick={save}>{t("save")}</button>
        </div>
      </div>
    </div>
  );
}

// list of hidden / not-mine items with restore
export function MailHidden({ data, actions, close }) {
  const m = ovMirror(data, true) || { meetings: [], deadlines: [], pending: [] };
  const items = [...m.meetings.map(x => ["meet", x, x.summary, fmtDayTime(x.start)]), ...m.deadlines.map(x => ["dl", x, x.snippet, fmtDate(x.date)]), ...m.pending.map(x => ["pend", x, x.subject, x.to || ""])]
    .filter(([, x]) => x._hidden || x._notMine || x._ov?.owner === "others");
  const restore = async k => {
    const all = { ...(data.docs?.[DOC] || {}) };
    delete all[k];
    await api.writeDoc(DOC, all);
    actions.refresh();
  };
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal" onMouseDown={e => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}>🙈 {t("meHiddenTitle")}</h2>
        <div className="rows">
          {items.map(([kind, x, title, sub]) => (
            <div className="row" key={x._k} onDoubleClick={() => actions.open("mailEdit", { kind, item: x })}>
              <div className="row-tx"><b>{kind === "meet" ? "📅" : kind === "dl" ? "⏰" : "⏳"} {title}</b><small>{sub}{x.project ? " · " + x.project : ""}{x._ov?.done ? " · ✓" : x._notMine || x._ov?.owner === "others" ? " · " + t("meNotMine") : ""}</small></div>
              <button className="sm" onClick={() => restore(x._k)}>↺ {t("meRestore")}</button>
            </div>
          ))}
          {!items.length && <Empty title={t("em_hidden_t")} hint={t("em_hidden_h")} />}
        </div>
        <div className="modal-foot"><span className="sp" /><button onClick={close}>{t("close")}</button></div>
      </div>
    </div>
  );
}
