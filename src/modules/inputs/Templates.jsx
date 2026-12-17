// Manage input templates: own templates (create, edit rows, rename, delete), copy a built-in one to edit it.
import React, { useEffect, useState } from "react";
import { t } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { toJson, toCsv, parseTemplates } from "./tplio.js";
import { ask } from "../../core/dialog.jsx";

export default function TemplateManager({ builtin, own, actions, close, startWith }) {
  const [list, setList] = useState(own);
  const [sel, setSel] = useState(startWith ?? (own.length ? 0 : -1));
  const [dirty, setDirty] = useState(false);
  const cur = list[sel];
  useEffect(() => {
    const k = e => e.key === "Escape" && close();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [close]);
  const upd = fn => {
    setList(l => l.map((x, i) => (i === sel ? fn(x) : x)));
    setDirty(true);
  };
  const setRow = (r, c, v) => upd(x => ({ ...x, rows: x.rows.map((row, i) => (i === r ? row.map((cell, j) => (j === c ? v : cell)) : row)) }));
  const addTpl = (name, rows) => {
    let n = name, k = 2;
    while (list.some(x => x.name === n)) n = `${name} (${k++})`;
    setList(l => [...l, { name: n, rows: rows.map(r => r.slice()) }]);
    setSel(list.length);
    setDirty(true);
  };
  const save = async () => {
    const clean = list.map(x => ({ name: x.name.trim() || t("inTplName"), rows: x.rows.filter(r => (r[1] || "").trim()) }));
    await api.writeDoc("input-templates", clean);
    await actions.refresh();
    setDirty(false);
    actions.toast("✓ " + t("saved"));
  };
  const uniq = (name, taken) => { let n = name, k = 2; while (taken.some(x => x.name === n)) n = `${name} (${k++})`; return n; };
  const exportJson = async which => {
    const p = await window.pm.call("save_text", { name: which.length === 1 ? which[0].name : "input-templates", ext: "json", content: toJson(which) });
    if (p) actions.toast("✓ " + t("tmExported", { p }));
  };
  const exportCsv = async () => {
    const p = await window.pm.call("save_text", { name: cur.name, ext: "csv", content: toCsv(cur) });
    if (p) actions.toast("✓ " + t("tmExported", { p }));
  };
  const importFile = async () => {
    try {
      const f = await window.pm.call("open_text", { exts: ["json", "csv", "txt"] });
      if (!f) return;
      const got = parseTemplates(f.text, f.name);
      const next = list.slice();
      for (const g of got) next.push({ ...g, name: uniq(g.name, next) });
      setList(next); setSel(list.length); setDirty(true);
      actions.toast("✓ " + t("tmImported", { n: got.length, r: got.reduce((a, g) => a + g.rows.length, 0) }));
    } catch (e) {
      actions.toast("⚠ " + t("tmImportErr") + " (" + (e.message || e) + ")");
    }
  };
  const move = (r, d) => upd(x => {
    const rows = x.rows.slice();
    const j = r + d;
    if (j < 0 || j >= rows.length) return x;
    [rows[r], rows[j]] = [rows[j], rows[r]];
    return { ...x, rows };
  });
  const cats = cur ? [...new Set(cur.rows.map(r => r[0]).filter(Boolean))] : [];
  return (
    <div className="overlay" onMouseDown={async () => (!dirty || await ask(t("tmUnsaved"))) && close()}>
      <div className="modal tpl-modal" onMouseDown={e => e.stopPropagation()}>
        <div className="tpl-head"><h2>📋 {t("tmTitle")}</h2><span className="sp" /><button className="ghost" onClick={async () => (!dirty || await ask(t("tmUnsaved"))) && close()}>✕</button></div>
        <div className="tpl-body">
          <aside className="tpl-side">
            <div className="fold-sec">{t("tmOwn")}</div>
            {list.map((x, i) => (
              <button key={i} className={"fold" + (i === sel ? " on" : "")} onClick={() => setSel(i)}>📋 {x.name || "—"}<em>{x.rows.length}</em></button>
            ))}
            {!list.length && <p className="muted">{t("tmNoOwn")}</p>}
            <button className="fold add" onClick={() => addTpl(t("tmNew"), [["", "", "", ""]])}>＋ {t("tmNew")}</button>
            <button className="fold add" onClick={importFile} title={t("tmImportHint")}>⬆ {t("tmImport")}</button>
            {list.length > 0 && <button className="fold add" onClick={() => exportJson(list)}>⬇ {t("tmExportAll")}</button>}
            <div className="fold-sec">{t("tmBuiltin")}</div>
            {builtin.map(b => (
              <button key={b.name} className="fold" title={t("tmCopy")} onClick={() => addTpl(b.name + " – " + t("tmMine"), b.rows)}>⧉ {b.name}<em>{b.rows.length}</em></button>
            ))}
            <p className="muted fold-hint">{t("tmCopyHint")}</p>
          </aside>
          <div className="tpl-edit">
            {!cur ? <div className="empty big"><img src="./cat.svg" alt="" /><p>{t("tmPick")}</p></div> : (
              <>
                <div className="inline">
                  <input className="tpl-name" value={cur.name} placeholder={t("inTplName")} onChange={e => upd(x => ({ ...x, name: e.target.value }))} />
                  <button className="ghost" onClick={() => exportJson([cur])} title="JSON">⬇ JSON</button>
                  <button className="ghost" onClick={exportCsv} title={t("tmCsvHint")}>⬇ CSV</button>
                  <button className="ghost danger" onClick={async () => { if (await ask(t("deleteConfirm"))) { setList(l => l.filter((_, i) => i !== sel)); setSel(-1); setDirty(true); } }}>🗑 {t("delete")}</button>
                </div>
                <datalist id="tm-cats">{cats.map(c => <option key={c} value={c} />)}</datalist>
                <div className="tpl-rows">
                  <div className="tpl-row tpl-rh"><span>{t("inCategory")}</span><span>{t("inName")}</span><span>{t("inDesc")}</span><span>{t("inProvider")}</span><span /></div>
                  {cur.rows.map((r, i) => (
                    <div className="tpl-row" key={i}>
                      <input list="tm-cats" value={r[0] || ""} onChange={e => setRow(i, 0, e.target.value)} />
                      <input value={r[1] || ""} placeholder={t("inName")} onChange={e => setRow(i, 1, e.target.value)} />
                      <input value={r[2] || ""} onChange={e => setRow(i, 2, e.target.value)} />
                      <input value={r[3] || ""} onChange={e => setRow(i, 3, e.target.value)} />
                      <span className="tpl-act">
                        <button className="ghost sm" onClick={() => move(i, -1)}>↑</button>
                        <button className="ghost sm" onClick={() => move(i, 1)}>↓</button>
                        <button className="ghost sm" onClick={() => upd(x => ({ ...x, rows: x.rows.filter((_, j) => j !== i) }))}>✕</button>
                      </span>
                    </div>
                  ))}
                </div>
                <button onClick={() => upd(x => ({ ...x, rows: [...x.rows, [x.rows[x.rows.length - 1]?.[0] || "", "", "", ""]] }))}>＋ {t("tmAddRow")}</button>
              </>
            )}
          </div>
        </div>
        <div className="modal-foot">
          <span className="muted">{dirty ? t("tmUnsavedShort") : ""}</span>
          <span className="sp" />
          <button onClick={async () => (!dirty || await ask(t("tmUnsaved"))) && close()}>{t("close")}</button>
          <button className="primary" disabled={!dirty} onClick={save}>{t("save")}</button>
        </div>
      </div>
    </div>
  );
}
