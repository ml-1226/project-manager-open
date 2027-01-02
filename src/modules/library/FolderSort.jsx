// "Sort into folders": rules (designation → folder) + the optional local AI, which may also propose a NEW folder.
// Everything is a proposal: the dialog shows every standard with its target folder (changeable), new folders are listed with an editable
// name / short label / colour, and only "Apply" creates the folders and files the standards. AI off = the rules still work.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { t, getLang } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { undoable } from "../../core/undo.js";
import { registry } from "../../core/registry.js";
import { useAiReady, SugRun } from "../../core/suggest.jsx";
import { baseName } from "../inputs/stats.js";
import { headText } from "./pdfask.js";
import { unfiled, ruleFolders, folderOptions, newFolderBook, planRow, applyPlan } from "./foldersort.js";

const DOTS = { high: "●●●", medium: "●●○", low: "●○○" };
/** what the model reads about a standard: designation, title, edition, notes, tags, file names, start of the PDF text */
export const itemOf = async s => ({
  designation: s.code, title: s.title, edition: [s.edition, s.year].filter(Boolean).join(" "), notes: s.notes, tags: s.tags,
  files: (s.files || []).map(f => baseName(f.path)).slice(0, 4).join("; "), text: await headText(s).catch(() => ""),
});
const aiFolderCall = (item, folders) => registry.services.aiFolder({ item, folders, lang: getLang() });

export function FolderSort({ data, flags, close, actions }) {
  const aiOn = useAiReady();
  const list = useMemo(() => unfiled(data.standards || []), []); // eslint-disable-line react-hooks/exhaustive-deps
  const book = useRef(newFolderBook(flags));
  const [rows, setRows] = useState(() => list.map(s => {
    const r = planRow(s, ruleFolders(s, flags), null);
    return r ? { ...r, on: true } : { std: s, target: "", extra: [], src: "", conf: "", on: false };
  }));
  const [pending, setPending] = useState([]);
  const [run, setRun] = useState(null);
  const [err, setErr] = useState("");
  const stop = useRef({ v: false });
  const started = useRef(false);
  const set = (i, o) => setRows(r => r.map((x, j) => (j === i ? { ...x, ...o } : x)));
  const setPend = (id, o) => setPending(p => p.map(x => (x.id === id ? { ...x, ...o } : x)));

  const askAi = async () => {
    const rest = rows.map((r, i) => ({ r, i })).filter(({ r }) => !r.target);
    if (!rest.length) return;
    setErr(""); stop.current = { v: false }; setRun({ i: 0, n: rest.length });
    let done = 0;
    try {
      for (const { r, i } of rest) {
        if (stop.current.v) break;
        const folders = folderOptions(flags, data.standards || [], book.current.list());
        const res = await aiFolderCall(await itemOf(r.std), folders);
        let row = null;
        if (res?.name) { if (book.current.add(res.name, r.std.code)) { row = planRow(r.std, [], res); setPending(book.current.list().map(x => ({ ...x }))); } }
        else if (res) row = planRow(r.std, [], res);
        if (row) set(i, { ...row, on: row.conf !== "low" });
        setRun({ i: ++done, n: rest.length });
      }
    } catch (e) { setErr(String(e?.message || e)); }
    setRun(null);
  };
  useEffect(() => { if (aiOn && !started.current) { started.current = true; askAi(); } }, [aiOn]); // eslint-disable-line react-hooks/exhaustive-deps

  const chosen = rows.filter(r => r.on && r.target);
  const usedNew = pending.filter(p => chosen.some(r => r.target === p.id));
  const apply = async () => {
    const plan = applyPlan(chosen, pending, flags);
    const msg = `✨ ${t("lbAutoDone", { n: plan.updates.length })}${plan.created ? " · " + t("fsCreated", { n: plan.created }) : ""}`;
    await undoable(t("lbAutoDone", { n: plan.updates.length }), async () => {
      if (plan.created) await api.writeDoc("library-flags", plan.flags);
      if (plan.updates.length) await api.upsert("standards", plan.updates);
    }, { ctx: actions, msg });
    await actions.refresh();
    close();
  };
  const label = id => flags.find(f => f.id === id)?.name || pending.find(p => p.id === id)?.name || "";
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal sweep" onMouseDown={e => e.stopPropagation()}>
        <h2>🗂 {t("fsTitle")}</h2>
        <p className="muted">{t("fsHelp", { n: list.length })}</p>
        <div className="inline">
          <button className="sm" onClick={() => setRows(r => r.map(x => ({ ...x, on: !!x.target })))}>{t("lbAll")}</button>
          <button className="sm" onClick={() => setRows(r => r.map(x => ({ ...x, on: false })))}>{t("lbNone")}</button>
          {aiOn && !run && rows.some(r => !r.target) && <button className="sm" onClick={askAi}>✨ {t("fsAskAi")}</button>}
          {!aiOn && <span className="muted">{t("fsNoAi")}</span>}
          <SugRun run={run} onStop={() => (stop.current.v = true)} />
        </div>
        {err && <p className="warn-note">⚠ {t("aiErr", { msg: err })}</p>}
        {pending.length > 0 && (
          <div className="fs-new">
            <b>＋ {t("fsNewFolders")}</b>
            {pending.map(p => (
              <div key={p.id} className="inline fs-newrow">
                <input type="color" value={p.color} onChange={e => setPend(p.id, { color: e.target.value })} />
                <input value={p.name} aria-label={t("lbFolderName")} onChange={e => setPend(p.id, { name: e.target.value })} />
                <input className="fold-short" value={p.short} maxLength={5} onChange={e => setPend(p.id, { short: e.target.value })} />
                <span className="muted">{rows.filter(r => r.target === p.id).length}× · {p.codes.slice(0, 3).join(", ")}</span>
              </div>
            ))}
          </div>
        )}
        <div className="sweep-list">
          {rows.map((r, i) => (
            <div key={r.std.id} className={"sweep-row fs-row" + (r.on ? " on" : "")}>
              <input type="checkbox" checked={r.on} disabled={!r.target} onChange={e => set(i, { on: e.target.checked })} />
              <b className="sw-code">{r.std.code || "—"}</b>
              <span className="sw-title">{r.std.title}</span>
              <select value={r.target} onChange={e => set(i, { target: e.target.value, on: !!e.target.value, extra: [] })}>
                <option value="">— {t("lbNoFolder")}</option>
                {flags.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                {pending.map(p => <option key={p.id} value={p.id}>＋ {p.name} ({t("fsNew")})</option>)}
              </select>
              {r.target && r.src && <span className={"sug conf-" + r.conf} title={t("sgConf_" + r.conf) + " · " + t(r.src === "rules" ? "sgSrcRules" : "sgSrcAi")}><i className="sug-dots" style={{ padding: "0 8px" }}>{r.src === "rules" ? "💡" : "✨"} {DOTS[r.conf]}</i></span>}
            </div>
          ))}
          {!rows.length && <div className="empty">{t("fsNothing")}</div>}
        </div>
        <div className="modal-foot">
          <span className="muted">{t("lbChosen", { n: chosen.length })}{usedNew.length ? " · " + t("fsWillCreate", { n: usedNew.length, x: usedNew.map(p => p.name).join(", ") }) : ""}</span>
          <span className="sp" />
          <button onClick={close}>{t("cancel")}</button>
          <button className="primary" disabled={!chosen.length} onClick={apply}>{t("fsApply")}</button>
        </div>
      </div>
    </div>
  );
}

/** one standard (editor): "✨ AI folder" → a proposal chip "→ Cables (new folder)"; a click creates the folder (if new) and puts the standard there */
export function AiFolderBtn({ std, flags, data, onPick, actions }) {
  const aiOn = useAiReady();
  const [st, setSt] = useState(null); // { busy } | { id } | { name } | { none } | { err }
  const ask = async () => {
    setSt({ busy: true });
    try {
      const res = await aiFolderCall(await itemOf(std), folderOptions(flags, data.standards || []));
      setSt(res?.id ? { id: res.id } : res?.name ? { name: res.name } : { none: true });
    } catch (e) { setSt({ err: String(e?.message || e) }); }
  };
  const take = async () => {
    let id = st.id;
    if (st.name) {
      const e = newFolderBook(flags).add(st.name);
      if (!e) return setSt({ none: true });
      id = "f" + Date.now().toString(36);
      await api.writeDoc("library-flags", [...flags, { id, name: e.name, short: e.short, color: e.color }]);
      await actions.refresh();
    }
    onPick(id);
    setSt(null);
  };
  if (!aiOn) return null;
  const nm = st?.id ? flags.find(f => f.id === st.id)?.name : st?.name;
  return (
    <>
      <button className="ghost sm" disabled={!!st?.busy} onClick={ask}>✨ {st?.busy ? t("tgAiBusy") : t("fsAiOne")}</button>
      {nm && <span className="sug conf-medium" title={t("sgSrcAi")}><button className="sug-ok" onClick={take}>✨ {st.name ? t("fsCreateIn", { x: nm }) : nm}</button><button className="tag-x" title={t("tgDismiss")} onClick={() => setSt(null)}>×</button></span>}
      {st?.none && <span className="muted">{t("fsNone")}</span>}
      {st?.err && <span className="late">{t("tgAiErr", { msg: st.err })}</span>}
    </>
  );
}
