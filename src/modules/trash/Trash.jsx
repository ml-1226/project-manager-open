// Settings → Data: the app's trash (deleted records, 30 days) and the automatic backups of the data folder.
import React, { useEffect, useState } from "react";
import { t, loc } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { ask } from "../../core/dialog.jsx";

const ICON = { tasks: "✅", notes: "📝", projects: "📁", stickies: "🗒", events: "📅", leave: "🏖", boards: "🧩", docctl: "📄", submissions: "📮", standards: "📚",
  presets: "💾", diagrams: "📈", "diagram-templates": "📈", media: "🎞", inputs: "📋", waiting: "⏳" };
const nameOf = r => String(r.title || r.name || r.label || r.subject || (r.text || "").split("\n")[0] || r.id || "").slice(0, 60);
/** short label of a deleted batch: the first record (+ how many more) */
export const labelOf = items => {
  const recs = items.filter(x => x.rec);
  const first = recs[0] ? nameOf(recs[0].rec) : items.find(x => x.file)?.file.id || "?";
  return first + (recs.length > 1 ? " (" + t("trMore", { n: recs.length - 1 }) + ")" : "");
};
const days = s => Number(s?.trashDays) || 30;

export async function restoreBatch(b, ctx) {
  const pm = window.pm;
  for (const x of b.items) {
    if (x.rec) await pm.colSave(x.col, x.rec);
    else if (x.file) await pm.fileWrite(x.col, x.file.id, x.file.ext, x.file.text);
    else if (x.relink) await pm.colUpsert(x.col, x.relink.ids.map(id => ({ id, [x.relink.field]: x.relink.value })));
  }
  await api.remove("trash", b.id);
  await ctx.refresh();
  ctx.toast("↶ " + t("trRestored", { n: b.label }));
}

/** on start: drop what is older than the retention */
export async function purgeOld(ctx) {
  const d = await window.pm.getData(["trash"], []);
  const lim = Date.now() - days(ctx.settings()) * 864e5;
  const old = (d.trash || []).filter(x => (x.at || x.created || 0) < lim).map(x => x.id);
  if (old.length) await api.remove("trash", old);
}

const when = ms => new Date(ms).toLocaleString(loc(), { day: "numeric", month: "numeric", year: "2-digit", hour: "2-digit", minute: "2-digit" });

export function TrashPanel({ data, actions }) {
  const list = [...(data.trash || [])].sort((a, b) => (b.at || 0) - (a.at || 0));
  const s = data.settings;
  return (
    <section className="panel">
      <h2>🗑 {t("trTitle")} <em>{list.length}</em></h2>
      <p className="muted" style={{ margin: 0 }}>{t("trHelp", { d: days(s) })}</p>
      <label className="inl">{t("trDays")}
        <select value={days(s)} onChange={e => window.pm.saveSettings({ trashDays: Number(e.target.value) })}>
          {[7, 14, 30, 60, 90].map(n => <option key={n} value={n}>{t("trDaysN", { n })}</option>)}
        </select>
      </label>
      {!list.length && <p className="muted">{t("trEmpty")}</p>}
      <div className="tr-list">
        {list.map(b => {
          const cols = [...new Set(b.items.filter(x => x.rec || x.file).map(x => x.col))];
          return (
            <div key={b.id} className="tr-row">
              <span className="tr-ic">{cols.map(c => ICON[c] || "•").join("")}</span>
              <span className="tr-tx"><b>{b.label}</b><small>{when(b.at || b.created)}</small></span>
              <button className="sm" onClick={() => restoreBatch(b, actions)}>↶ {t("trRestore")}</button>
              <button className="ghost sm danger" title={t("delete")} onClick={async () => { if (await ask(t("trForeverQ", { n: b.label }))) await api.remove("trash", b.id); }}>✕</button>
            </div>
          );
        })}
      </div>
      {list.length > 0 && <button className="ghost danger sm" onClick={async () => { if (await ask(t("trEmptyQ", { n: list.length }))) await api.remove("trash", list.map(x => x.id)); }}>🗑 {t("trEmptyAll")}</button>}
    </section>
  );
}

const mb = n => (n / 1048576).toFixed(n > 1048576 * 10 ? 0 : 1) + " MB";
// backup folders are named by UTC time (yyyy-mm-dd-hh-mm) – shown in local time
const bname = n => {
  const m = n.match(/^(\d{4})-(\d\d)-(\d\d)-(\d\d)-(\d\d)(.*)$/);
  if (!m) return n;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
  return d.toLocaleString(loc(), { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" }) + (m[6] ? " ·" + m[6] : "");
};

export function BackupPanel({ data, actions }) {
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState(false);
  const s = data.settings;
  const load = () => window.pm.call("backup_list").then(setInfo).catch(() => setInfo({ items: [] }));
  useEffect(() => { if (window.pm.native) load(); }, []);
  if (!window.pm.native) return null;
  const run = async fn => { setBusy(true); try { await fn(); } catch (e) { actions.toast("⚠ " + e); } setBusy(false); load(); };
  return (
    <section className="panel">
      <h2>🛟 {t("buTitle")}</h2>
      <p className="muted" style={{ margin: 0 }}>{t("buHelp")}</p>
      <label className="check"><input type="checkbox" checked={s.autoBackup !== false} onChange={e => window.pm.saveSettings({ autoBackup: e.target.checked })} /> {t("buOn")}</label>
      <label className="inl">{t("buKeep")}
        <select value={s.backupKeep || 14} onChange={e => window.pm.saveSettings({ backupKeep: Number(e.target.value) })}>
          {[3, 7, 14, 30, 60].map(n => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <div className="inline">
        <button className="primary" disabled={busy} onClick={() => run(async () => { await window.pm.call("backup_now"); actions.toast("✓ " + t("buMade")); })}>💾 {t("buNow")}</button>
        {info?.dir && <button className="ghost" onClick={() => window.pm.openPath(info.dir)}>📂 {t("buOpen")}</button>}
        <button className="ghost" disabled={busy} title={t("buManual")} onClick={() => run(async () => { const d = await window.pm.backup(); actions.toast("✓ " + d); })}>⧉ {t("buManual")}</button>
      </div>
      <div className="inline">
        <span className="muted">{t("buDir2")}:</span><code className="path">{s.backupDir2 || "—"}</code>
        <button className="ghost sm" onClick={async () => { const d = await window.pm.pickFolder(s.backupDir2 || ""); if (d) await window.pm.saveSettings({ backupDir2: d }); }}>{t("change")}</button>
        {s.backupDir2 && <button className="ghost sm" onClick={() => window.pm.saveSettings({ backupDir2: "" })}>✕</button>}
      </div>
      {s.backupDir2 && <small className="muted">{t("buDir2Help")}</small>}
      {info && !info.items.length && <p className="muted">{t("buNone")}</p>}
      <div className="tr-list">
        {(info?.items || []).map(b => (
          <div key={b.name} className="tr-row">
            <span className="tr-ic">🛟</span>
            <span className="tr-tx"><b>{bname(b.name)}</b><small>{mb(b.size)}</small></span>
            <button className="sm" disabled={busy} onClick={async () => { if (await ask(t("buRestoreQ", { n: bname(b.name) }), { danger: true })) run(async () => { const p = await window.pm.call("backup_restore", { name: b.name }); await actions.refresh(); actions.toast("✓ " + t("buRestored", { p: bname(p.split(/[\\/]/).pop()) })); }); }}>↶ {t("buRestore")}</button>
            <button className="ghost sm danger" disabled={busy} title={t("delete")} onClick={async () => { if (await ask(t("buDelQ", { n: bname(b.name) }))) run(() => window.pm.call("backup_delete", { name: b.name })); }}>✕</button>
          </div>
        ))}
      </div>
    </section>
  );
}
