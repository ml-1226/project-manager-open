// Settings → Data: the app's trash (deleted records, 30 days) and the automatic backups of the data folder.
import { errText } from "../../core/errors.js";
import { dtf } from "../../core/util.js";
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

const WHEN = { day: "numeric", month: "numeric", year: "2-digit", hour: "2-digit", minute: "2-digit" };
const when = ms => dtf(WHEN).format(new Date(ms));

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

// last automatic run of this PC (the result of backup_auto): { at, made, err, mirrorErr } – per PC, so not in settings.json (OneDrive)
const SKEY = "pm-backup-status";
export const noteBackup = (r, err) => {
  try { localStorage.setItem(SKEY, JSON.stringify({ at: Date.now(), made: r?.made || null, err: err ? String(err?.message || err) : null, mirrorErr: r?.mirrorErr || null, mirrored: r?.mirrored || null })); } catch { /* storage blocked */ }
};
const readStatus = () => { try { return JSON.parse(localStorage.getItem(SKEY)) || null; } catch { return null; } };
export const EVERY = [1, 6, 12, 24, 72, 168];
const ago = ms => {
  const h = Math.floor(ms / 36e5);
  return h < 1 ? t("buAgoNow") : h < 48 ? t("buAgoH", { n: h }) : t("buAgoD", { n: Math.floor(h / 24) });
};
const ts = n => { const m = n.match(/^(\d{4})-(\d\d)-(\d\d)-(\d\d)-(\d\d)/); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : 0; };

export function BackupPanel({ data, actions }) {
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState(false);
  const s = data.settings;
  const every = EVERY.includes(Number(s.backupEvery)) ? Number(s.backupEvery) : 24;
  const mirror = s.backupDir2 || "";
  const load = () => window.pm.call("backup_list", { mirror: mirror || null }).then(setInfo).catch(() => setInfo({ items: [] }));
  useEffect(() => { if (window.pm.native) load(); }, [mirror]);
  if (!window.pm.native) return null;
  const run = async fn => { setBusy(true); try { await fn(); } catch (e) { actions.toast("⚠ " + errText(e)); } setBusy(false); load(); };
  const restore = (name, from) => async () => {
    if (!(await ask(t("buRestoreQ", { n: bname(name) }), { danger: true }))) return;
    run(async () => { const p = await window.pm.call("backup_restore", { name, from: from || null }); await actions.refresh(); actions.toast("✓ " + t("buRestored", { p: bname(p.split(/[\\/]/).pop()) })); });
  };
  // status: the newest backup (any kind) and the second place; a warning when the automatic one is late (two intervals + a day of slack)
  const last = info?.items?.[0];
  const lastMs = last ? ts(last.name) : 0;
  const st = readStatus();
  const stale = s.autoBackup !== false && (!lastMs || Date.now() - lastMs > (every * 2 + 24) * 36e5);
  const mi = info?.mirror;
  const mLast = mi?.items?.[0];
  const mErr = mi && !mi.connected ? t("buMirNo") : st?.mirrorErr && st.mirrorErr !== "not connected" ? st.mirrorErr : "";
  return (
    <section className="panel">
      <h2>🛟 {t("buTitle")}</h2>
      <p className="muted" style={{ margin: 0 }}>{t("buHelp")}</p>
      <div className={"bu-status" + (stale || st?.err ? " bad" : "")}>
        <div>
          <b>{stale || st?.err ? "⚠" : "✓"} {t("buLast")}:</b>{" "}
          {lastMs ? <>{bname(last.name)} <small className="muted">({ago(Date.now() - lastMs)})</small></> : t("buNever")}
          {s.autoBackup === false && <small className="muted"> · {t("buOff")}</small>}
        </div>
        {st?.err && <div className="late">{t("buErr", { e: st.err })}</div>}
        {stale && !st?.err && <div className="late">{t("buStale")}</div>}
        {mirror && <div><b>{mErr ? "⚠" : "✓"} {t("buDir2")}:</b> {mErr ? <span className="late">{mErr}</span> : mLast ? <>{bname(mLast.name)} <small className="muted">({ago(Date.now() - ts(mLast.name))})</small></> : <small className="muted">{t("buMirEmpty")}</small>}</div>}
      </div>
      <label className="check"><input type="checkbox" checked={s.autoBackup !== false} onChange={e => window.pm.saveSettings({ autoBackup: e.target.checked })} /> {t("buOn")}</label>
      <div className="inline">
        <label className="inl">{t("buEvery")}
          <select value={every} onChange={e => window.pm.saveSettings({ backupEvery: Number(e.target.value) })}>
            {EVERY.map(n => <option key={n} value={n}>{t("buEvery_" + n)}</option>)}
          </select>
        </label>
        <label className="inl">{t("buKeep")}
          <select value={s.backupKeep || 14} onChange={e => window.pm.saveSettings({ backupKeep: Number(e.target.value) })}>
            {[3, 7, 14, 30, 60].map(n => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </div>
      <div className="inline">
        <button className="primary" disabled={busy} onClick={() => run(async () => { await window.pm.call("backup_now"); actions.toast("✓ " + t("buMade")); })}>💾 {t("buNow")}</button>
        {info?.dir && <button className="ghost" onClick={() => window.pm.openPath(info.dir)}>📂 {t("buOpen")}</button>}
        <button className="ghost" disabled={busy} title={t("buManual")} onClick={() => run(async () => { const d = await window.pm.backup(); actions.toast("✓ " + d); })}>⧉ {t("buManual")}</button>
      </div>
      <div className="inline">
        <span className="muted">{t("buDir2")}:</span><code className="path">{mirror || "—"}</code>
        <button className="ghost sm" onClick={async () => { const d = await window.pm.pickFolder(mirror); if (d) await window.pm.saveSettings({ backupDir2: d }); }}>{t("change")}</button>
        {mirror && <button className="ghost sm" onClick={() => window.pm.saveSettings({ backupDir2: "" })}>✕</button>}
      </div>
      {mirror && <small className="muted">{t("buDir2Help")}</small>}
      {info && !info.items.length && <p className="muted">{t("buNone")}</p>}
      <div className="tr-list">
        {(info?.items || []).map(b => (
          <div key={b.name} className="tr-row">
            <span className="tr-ic">🛟</span>
            <span className="tr-tx"><b>{bname(b.name)}</b><small>{mb(b.size)}</small></span>
            <button className="sm" disabled={busy} onClick={restore(b.name)}>↶ {t("buRestore")}</button>
            <button className="ghost sm danger" disabled={busy} title={t("delete")} onClick={async () => { if (await ask(t("buDelQ", { n: bname(b.name) }))) run(() => window.pm.call("backup_delete", { name: b.name })); }}>✕</button>
          </div>
        ))}
      </div>
      {mi?.connected && mi.items.length > 0 && <>
        <h3>{t("buMirList")}</h3>
        <div className="tr-list">
          {mi.items.map(b => (
            <div key={b.name} className="tr-row">
              <span className="tr-ic">💽</span>
              <span className="tr-tx"><b>{bname(b.name)}</b><small>{mb(b.size)}</small></span>
              <button className="sm" disabled={busy} onClick={restore(b.name, mi.dir)}>↶ {t("buRestore")}</button>
            </div>
          ))}
        </div>
      </>}
    </section>
  );
}
