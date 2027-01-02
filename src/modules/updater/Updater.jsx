// Updates from GitHub Releases. Checks quietly (start + every 6 h), shows a small pill in the sidebar footer
// (next to the Thunderbird status); one click opens the release notes, "Update" downloads, swaps and restarts.
import { errText } from "../../core/errors.js";
import React, { useEffect, useState, useSyncExternalStore } from "react";
import { t } from "../../core/i18n.js";

// ---- tiny shared store (sidebar pill + settings panel)
let state = { status: "idle", rel: null, error: "", checkedAt: 0, open: false, tok: false };
// the GitHub token is in the Windows Credential Manager (Rust adds it to every GitHub request); the UI only knows
// whether one is stored. A token from older versions (settings.updToken, synced via OneDrive) is moved there once.
export async function tokenState(settings) {
  if (!window.pm.native) return false;
  if (settings?.updToken) {
    await window.pm.call("secret_set", { name: "github-token", value: settings.updToken });
    await window.pm.saveSettings({ updToken: "" });
  }
  const tok = await window.pm.call("secret_has", { name: "github-token" }).catch(() => false);
  setState({ tok });
  return tok;
}
/** open the update dialog (from the sidebar pill, Settings or Ctrl+K) */
export const openUpdate = () => setState({ open: true });
const subs = new Set();
const setState = o => { state = { ...state, ...o }; subs.forEach(f => f()); };
const useUpd = () => useSyncExternalStore(f => (subs.add(f), () => subs.delete(f)), () => state);

const ver = s => String(s || "").replace(/^[^\d]*/, "").split(/[.+-]/).slice(0, 3).map(n => parseInt(n, 10) || 0);
export const newer = (a, b) => { const x = ver(a), y = ver(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
// the installer ("…-setup.exe": installs over the installed app, keeps data and Python) if there is one, else the bare
// exe of the portable app, else the zip of the whole app; Linux: the AppImage
const LINUX = /Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent);
const pickAsset = rel => {
  const a = rel?.assets || [];
  if (LINUX) return a.find(x => /\.AppImage$/i.test(x.name)) || null;
  return a.find(x => /setup\.exe$/i.test(x.name)) || a.find(x => /\.exe$/i.test(x.name)) || a.find(x => /\.zip$/i.test(x.name)) || null;
};

export async function checkNow(settings, manual) {
  const repo = settings?.updRepo?.trim();
  if (!repo || !window.pm.native) return;
  setState({ status: "checking", error: "" });
  try {
    const rel = await window.pm.call("update_check", { repo, token: null, pre: !!settings.updPre });
    setState({ status: "done", rel, checkedAt: Date.now() });
    if (manual && !newer(rel.tag, settings.__version)) setState({ status: "latest" });
  } catch (e) {
    setState({ status: "error", error: String(e), checkedAt: Date.now() });
  }
}

export function UpdatePill({ data, actions }) {
  const s = { ...(data.settings || {}), __version: data.version };
  const st = useUpd();
  const open = st.open;
  const setOpen = v => setState({ open: v });
  useEffect(() => {
    if (!s.updRepo || s.updAuto === false) return;
    const first = setTimeout(() => tokenState(s).then(() => checkNow(s)), 8000);
    const iv = setInterval(() => checkNow(s), 6 * 3600e3);
    return () => { clearTimeout(first); clearInterval(iv); };
  }, [s.updRepo, s.updAuto, s.updPre]); // eslint-disable-line
  const rel = st.rel;
  if (!rel || !newer(rel.tag, data.version)) return null;
  // a skipped version: no pill, but Settings / Ctrl+K can still open the dialog
  return (
    <>
      {s.updSkip !== rel.tag && <button className="upd-pill" title={t("updAvail", { v: rel.tag })} onClick={() => setOpen(true)}>⬆ <span>{t("updShort", { v: rel.tag.replace(/^v/, "") })}</span></button>}
      {open && <UpdateModal rel={rel} s={s} data={data} actions={actions} close={() => setOpen(false)} />}
    </>
  );
}

function UpdateModal({ rel, s, data, actions, close }) {
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const asset = pickAsset(rel);
  const install = async () => {
    if (!asset) return;
    setErr("");
    try {
      setBusy(t("updDownloading"));
      let sha = null;
      const sum = rel.assets.find(x => x.name.toLowerCase() === asset.name.toLowerCase() + ".sha256");
      if (sum) sha = (await window.pm.call("update_text", { url: state.tok ? sum.url : sum.download, token: null })).trim().split(/\s+/)[0];
      setBusy(t("updInstalling"));
      await window.pm.call("update_install", { url: state.tok ? asset.url : asset.download, name: asset.name, token: null, sha256: sha });
    } catch (e) { setBusy(""); setErr(errText(e)); }
  };
  useEffect(() => { const k = e => e.key === "Escape" && !busy && close(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [busy, close]);
  return (
    <div className="overlay" onMouseDown={() => !busy && close()}>
      <div className="modal upd-modal" onMouseDown={e => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}>⬆ {t("updTitle", { v: rel.tag })}</h2>
        <small className="muted">{t("updCurrent", { v: data.version })}{rel.published ? " · " + new Date(rel.published).toLocaleDateString() : ""}{rel.pre ? " · pre-release" : ""}</small>
        {rel.notes ? <pre className="upd-notes">{rel.notes}</pre> : <p className="muted">{t("updNoNotes")}</p>}
        {asset ? <small className="muted">{asset.name} · {(asset.size / 1048576).toFixed(1)} MB{/\.zip$/i.test(asset.name) ? " · " + t("updZip") : ""}</small> : <p className="warn-note">⚠ {t("updNoAsset")}</p>}
        {err && <p className="warn-note">⚠ {err}</p>}
        <div className="modal-foot">
          <button className="ghost" disabled={!!busy} onClick={async () => { await window.pm.saveSettings({ updSkip: rel.tag }); await actions.refresh(); close(); }}>{t("updSkip")}</button>
          {rel.html && <button className="ghost" onClick={() => window.pm.call("open_url", { url: rel.html }).catch(() => {})}>GitHub ↗</button>}
          <span className="sp" />
          <button disabled={!!busy} onClick={close}>{t("updLater")}</button>
          <button className="primary" disabled={!asset || !!busy} onClick={install}>{busy || t("updNow")}</button>
        </div>
      </div>
    </div>
  );
}

export function UpdateSettings({ data, actions }) {
  const s = data.settings || {};
  const st = useUpd();
  const [repo, setRepo] = useState(s.updRepo || "");
  const [tok, setTok] = useState("");
  useEffect(() => { tokenState(s); }, []); // eslint-disable-line
  const save = async o => { await window.pm.saveSettings(o); await actions.refresh(); };
  const rel = st.rel;
  return (
    <section className="panel">
      <h2>⬆ {t("updSettings")}</h2>
      <p className="muted" style={{ margin: 0 }}>{t("updHelp")}</p>
      <label>{t("updRepo")}<input value={repo} placeholder="ml-1226/project-manager-open" onChange={e => setRepo(e.target.value)} onBlur={() => repo !== (s.updRepo || "") && save({ updRepo: repo.trim() })} /></label>
      <label>{t("updToken")}<input type="password" value={tok} placeholder={st.tok ? t("updTokenSaved") : t("updTokenPh")} onChange={e => setTok(e.target.value)}
        onBlur={async () => { if (!tok.trim()) return; await window.pm.call("secret_set", { name: "github-token", value: tok.trim() }); setTok(""); await tokenState({}); actions.toast("🔒 " + t("updTokenSaved")); }} /></label>
      {st.tok && <button className="ghost sm" onClick={async () => { await window.pm.call("secret_set", { name: "github-token", value: null }); await tokenState({}); }}>✕ {t("updTokenDel")}</button>}
      <label className="check"><input type="checkbox" checked={s.updAuto !== false} onChange={e => save({ updAuto: e.target.checked })} /> {t("updAuto")}</label>
      <label className="check"><input type="checkbox" checked={!!s.updPre} onChange={e => save({ updPre: e.target.checked })} /> {t("updPre")}</label>
      <div className="inline">
        <button disabled={!s.updRepo || st.status === "checking" || !window.pm.native} onClick={() => checkNow({ ...s, __version: data.version }, true)}>{st.status === "checking" ? "…" : "↻ " + t("updCheck")}</button>
        <small className="muted">{t("updCurrent", { v: data.version })}</small>
        {st.status === "error" && <span className="chip warn" title={st.error}>⚠ {errText(st.error).slice(0, 110)}</span>}
        {rel && (newer(rel.tag, data.version) ? <button className="primary" onClick={openUpdate}>⬆ {t("updNowTo", { v: rel.tag })}</button> : <span className="chip">✓ {t("updLatest")}</span>)}
      </div>
    </section>
  );
}
