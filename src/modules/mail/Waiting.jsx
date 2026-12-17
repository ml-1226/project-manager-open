// Own "waiting for reply" items: the add-on only spots sent mails without an answer – here you add / edit your own
// (sent by Teams, phone, a portal…), with a date, who it is from and a note. Stored in collection "waiting".
import React, { useEffect, useState } from "react";
import { t } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { todayIso } from "../../core/util.js";

export function WaitingEdit({ item, projectId, data, actions, close }) {
  const [v, setV] = useState({ subject: "", who: "", sent: todayIso(), remind: "", note: "", projectId: projectId || "", ...(item || {}) });
  const set = o => setV(x => ({ ...x, ...o }));
  useEffect(() => {
    const k = e => e.key === "Escape" && close();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [close]);
  const save = async () => {
    if (!v.subject.trim()) return;
    await api.save("waiting", { ...v, subject: v.subject.trim() });
    await actions.refresh();
    close();
  };
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal" onMouseDown={e => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}>⏳ {item?.id ? t("wtEdit") : t("wtAdd")}</h2>
        <input autoFocus value={v.subject} placeholder={t("wtSubject")} onChange={e => set({ subject: e.target.value })} />
        <div className="form-grid">
          <label>{t("wtWho")}<input value={v.who} placeholder="Ángel / DNO / client" onChange={e => set({ who: e.target.value })} /></label>
          <label>{t("wtSent")}<input type="date" value={v.sent} onChange={e => set({ sent: e.target.value })} /></label>
          <label>{t("wtRemind")}<input type="date" value={v.remind} onChange={e => set({ remind: e.target.value })} /></label>
          <label>{t("project")}<select value={v.projectId} onChange={e => set({ projectId: e.target.value })}>
            <option value="">—</option>{data.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></label>
        </div>
        <textarea rows={3} value={v.note} placeholder={t("wtNote")} onChange={e => set({ note: e.target.value })} />
        <div className="modal-foot">
          {item?.id && <button className="danger" onClick={async () => { await api.remove("waiting", item.id); await actions.refresh(); close(); }}>{t("delete")}</button>}
          {item?.id && <button onClick={async () => { await api.save("waiting", { ...v, done: true, doneOn: todayIso() }); await actions.refresh(); close(); }}>✓ {t("wtAnswered")}</button>}
          <span className="sp" />
          <button onClick={close}>{t("cancel")}</button>
          <button className="primary" disabled={!v.subject.trim()} onClick={save}>{t("save")}</button>
        </div>
      </div>
    </div>
  );
}

const days = iso => Math.max(0, Math.round((Date.now() - new Date(iso + "T12:00").getTime()) / 864e5));
export function OwnWaitingRows({ data, actions, projectId }) {
  const list = (data.waiting || []).filter(w => !w.done && (projectId === undefined || w.projectId === projectId)).sort((a, b) => (a.sent || "").localeCompare(b.sent || ""));
  const pname = id => data.projects.find(p => p.id === id);
  return list.map(w => {
    const p = pname(w.projectId);
    const late = w.remind && w.remind <= todayIso();
    return (
      <div className="row click" key={w.id} onClick={() => actions.open("waitingEdit", { item: w })} title={w.note || ""}>
        <span className="bar" style={{ background: p?.color || "#94a3b8" }} />
        <input type="checkbox" className="dl-done" title={t("wtAnswered")} onClick={e => e.stopPropagation()}
          onChange={async () => { await api.save("waiting", { ...w, done: true, doneOn: todayIso() }); actions.refresh(); }} />
        <div className="row-tx"><b>{w.subject}</b><small>{[w.who, projectId === undefined && p?.name, w.sent && t("wtDays", { n: days(w.sent) })].filter(Boolean).join(" · ")}{w.note ? " · 📝" : ""}</small></div>
        <span className={"badge" + (late ? " late" : "")}>{late ? "⏰ " : ""}✋</span>
      </div>
    );
  });
}
