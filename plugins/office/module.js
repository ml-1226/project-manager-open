// Edit spreadsheets and documents inside the app with ArtCraft's web editors (GridCraft / WordCraft), from local files:
// src-tauri/src/office.rs downloads them once and serves them with no network access. The editor gets the file's bytes
// and hands the saved bytes back; they are written to a copy "<name> (PM).<ext>" – the original is never overwritten.
export default sdk => {
  const { html, useState, useEffect, useRef, t, api, dialog } = sdk;
  const ORIGIN = "http://pmoffice.localhost";
  const NAMES = { gridcraft: "GridCraft", wordcraft: "WordCraft" };
  const KINDS = { xlsx: "gridcraft", xlsm: "gridcraft", xls: "gridcraft", csv: "gridcraft", docx: "wordcraft", doc: "wordcraft", odt: "wordcraft", rtf: "wordcraft" };
  const ext = p => (String(p).match(/\.(\w+)$/)?.[1] || "").toLowerCase();
  const officeKind = p => (window.pm.native ? KINDS[ext(p)] || null : null);
  const toB64 = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };

  // a free name for our copy next to the original: "x (PM).xlsx", "x (PM 2).xlsx" …
  const copyName = async (path, e) => {
    const base = path.replace(/\.\w+$/, "").replace(/ \(PM( \d+)?\)$/, "");
    const all = [...Array(50).keys()].map(i => `${base} (PM${i ? " " + (i + 1) : ""}).${e}`);
    const stats = await api.call("file_stats", { paths: all });
    return stats.find(s => !s.exists)?.path || all[0];
  };

  // newer releases of the installed editors; asked at most once a day by the editor, always by the Settings button
  const CHECK = "pm-office-check";
  const check = async force => {
    try {
      const last = JSON.parse(localStorage.getItem(CHECK) || "null");
      if (!force && last && Date.now() - last.at < 864e5) return last.list;
    } catch { /* ignore */ }
    const list = await api.call("office_check");
    try { localStorage.setItem(CHECK, JSON.stringify({ at: Date.now(), list })); } catch { /* ignore */ }
    return list;
  };
  const forget = () => { try { localStorage.removeItem(CHECK); } catch { /* ignore */ } };

  function Settings({ actions }) {
    const [list, setList] = useState([]);
    const [updates, setUpdates] = useState(null);
    const [busy, setBusy] = useState("");
    const refresh = () => api.call("office_status").then(setList).catch(() => {});
    useEffect(() => { refresh(); }, []);
    if (!window.pm.native) return null;
    const run = async (key, fn, done) => {
      setBusy(key);
      try { await fn(); if (done) actions.toast("✓ " + done); } catch (e) { actions.toast("⚠ " + sdk.errText(e)); }
      setBusy("");
      refresh();
    };
    return html`<section className="panel"><h2>📝 ${t("ofTitle")}<span className="sp"></span>
        <button className="ghost sm" disabled=${!!busy} onClick=${() => run("check", async () => { const u = await check(true); setUpdates(u); if (!u.length) actions.toast("✓ " + t("ofUpToDate")); })}>${busy === "check" ? "…" : "↻ " + t("ofCheck")}</button></h2>
      <div className="of-list">${list.map(x => {
        const u = updates?.find(y => y.id === x.id && y.latest !== x.version);
        const put = version => async () => { await api.call("office_install", { id: x.id, version }); forget(); setUpdates(null); };
        return html`<div key=${x.id} className="of-item">
          <b>${NAMES[x.id]}</b><small className="muted">${x.installed ? x.version : t("ofMissing")}</small><span className="sp"></span>
          ${!x.installed && html`<button className="sm" disabled=${!!busy} onClick=${() => run(x.id, put(null), NAMES[x.id])}>${busy === x.id ? t("ofLoading") : "⤓ " + t("ofInstall", { mb: x.mb })}</button>`}
          ${u && html`<button className="sm primary" disabled=${!!busy} onClick=${() => run(x.id, put(u.latest), `${NAMES[x.id]} ${u.latest}`)}>${busy === x.id ? t("ofLoading") : "⬆ " + t("ofUpdate", { v: u.latest, mb: u.mb })}</button>`}
          ${x.previous && html`<button className="sm ghost" disabled=${!!busy} title=${t("ofBackHint")} onClick=${() => run(x.id, async () => { await api.call("office_rollback", { id: x.id }); forget(); setUpdates(null); }, `${NAMES[x.id]} ${x.previous}`)}>↶ ${x.previous}</button>`}
        </div>`;
      })}</div>
      <p className="muted">${t("ofUpdHelp")}</p></section>`;
  }

  function Editor({ path, actions, close }) {
    const app = officeKind(path);
    const name = path.split(/[\\/]/).pop();
    const [info, setInfo] = useState(null); // { installed, mb, version }
    const [busy, setBusy] = useState(false);
    const [update, setUpdate] = useState(null);
    const [state, setState] = useState({ ready: false, dirty: false, saved: "", error: "" });
    const frame = useRef(null);
    const target = useRef(/ \(PM( \d+)?\)\.\w+$/.test(path) ? path : ""); // opened a copy of ours: save into it
    const refresh = () => api.call("office_status").then(l => setInfo(l.find(x => x.id === app))).catch(e => setState(s => ({ ...s, error: String(e) })));
    useEffect(() => { refresh(); check(false).then(l => setUpdate(l.find(x => x.id === app) || null)).catch(() => {}); }, []); // eslint-disable-line

    useEffect(() => {
      const send = (msg, transfer) => frame.current?.contentWindow?.postMessage(msg, ORIGIN, transfer || []);
      const onMessage = async e => {
        if (e.origin !== ORIGIN || e.source !== frame.current?.contentWindow) return;
        const m = e.data || {};
        const kind = String(m.type || "").split(":")[1];
        try {
          if (kind === "ready") {
            const { bytes } = await sdk.readBinary(path);
            send({ type: app + ":open", name, bytes: bytes.buffer }, [bytes.buffer]);
            setState(s => ({ ...s, ready: true }));
          } else if (kind === "dirty") {
            setState(s => ({ ...s, dirty: !!m.dirty }));
          } else if (kind === "failed") {
            setState(s => ({ ...s, error: String(m.error || "") }));
          } else if (kind === "save") {
            const u8 = new Uint8Array(m.bytes);
            const saveExt = ext(m.name) || ext(path);
            // a PDF or another export: where, the user says; the document itself goes to our copy
            if (m.export || !["xlsx", "docx"].includes(saveExt)) {
              const p = await api.call("save_b64", { name: m.name.replace(/\.\w+$/, ""), ext: saveExt, b64: toB64(u8) });
              if (p) actions.toast("✓ " + p);
            } else {
              if (!target.current || ext(target.current) !== saveExt) target.current = await copyName(path, saveExt);
              await api.call("save_b64", { name: "", ext: saveExt, b64: toB64(u8), path: target.current });
              setState(s => ({ ...s, saved: target.current.split(/[\\/]/).pop(), error: "" }));
            }
            if (m.id !== undefined) send({ type: app + ":saved", id: m.id });
          }
        } catch (er) {
          setState(s => ({ ...s, error: String(er.message || er) }));
        }
      };
      addEventListener("message", onMessage);
      return () => removeEventListener("message", onMessage);
    }, [path]); // eslint-disable-line

    const install = async () => {
      setBusy(true);
      try { await api.call("office_install", { id: app }); await refresh(); } catch (e) { actions.toast("⚠ " + sdk.errText(e)); }
      setBusy(false);
    };
    const leave = async () => { if (!state.dirty || (await dialog.ask(t("ofLeaveQ")))) close(); };

    return html`<div className="of-wrap">
      <div className="of-bar">
        <b title=${path}>📄 ${name}</b>
        <small className=${state.error ? "of-err" : "muted"}>${state.error || (state.dirty ? "● " + t("ofDirty") : state.saved ? "✓ " + t("ofSaved", { f: state.saved }) : t("ofHint"))}</small>
        <span className="sp"></span>
        <small className="muted">${NAMES[app]} ${info?.version || ""}</small>
        ${update && info && update.latest !== info.version && html`<button className="sm ghost" disabled=${busy} title=${t("ofUpdHelp")} onClick=${async () => {
          if (state.dirty) return actions.toast("⚠ " + t("ofDirty"));
          setBusy(true);
          try { await api.call("office_install", { id: app, version: update.latest }); forget(); setUpdate(null); close(); actions.toast("✓ " + `${NAMES[app]} ${update.latest}`); } catch (e) { actions.toast("⚠ " + sdk.errText(e)); setBusy(false); }
        }}>${busy ? t("ofLoading") : "⬆ " + t("ofUpdate", { v: update.latest, mb: update.mb })}</button>`}
        <button className="ghost sm" onClick=${() => window.pm.openPath(path)}>↗ ${t("ofOutside")}</button>
        <button className="sm" onClick=${leave}>✕ ${t("close")}</button>
      </div>
      ${info && !info.installed && html`<div className="of-setup">
        <h2>${NAMES[app]}</h2>
        <p>${t("ofSetup", { mb: info.mb })}</p>
        <button className="primary" disabled=${busy} onClick=${install}>${busy ? t("ofLoading") : "⤓ " + t("ofInstall", { mb: info.mb })}</button>
      </div>`}
      ${info?.installed && html`<iframe ref=${frame} className="of-frame" title=${NAMES[app]} src=${`${ORIGIN}/wrap.html?app=${app}`} allow="clipboard-read; clipboard-write; local-fonts"></iframe>`}
    </div>`;
  }

  return {
    id: "office",
    order: 67,
    i18n: {
      sk: { ofTitle: "Editor dokumentov (ArtCraft)", ofCheck: "Skontrolovať aktualizácie", ofUpToDate: "Editory sú aktuálne", ofUpdate: "Aktualizovať na {v} ({mb} MB)", ofMissing: "nestiahnutý", ofBackHint: "Vrátiť predošlú verziu", ofUpdHelp: "Aktualizuje sa len na tvoje kliknutie, z github.com/storytold s kontrolou súčtu. Predošlá verzia ostane – keby nová robila problémy, vrátiš ju tlačidlom ↶.", ofEdit: "Upraviť v appke", ofDirty: "neuložené zmeny (Ctrl+S)", ofSaved: "uložené ako {f}", ofHint: "Ctrl+S uloží kópiu „(PM)“ vedľa originálu – originál ostane", ofOutside: "Otvoriť mimo", ofLeaveQ: "Zmeny nie sú uložené. Naozaj zavrieť?",
        ofSetup: "Editor sa stiahne raz ({mb} MB z github.com/storytold, s kontrolou súčtu). Potom funguje bez internetu a nikam nič neposiela.", ofInstall: "Stiahnuť editor ({mb} MB)", ofLoading: "Sťahujem a rozbaľujem…" },
      en: { ofTitle: "Document editor (ArtCraft)", ofCheck: "Check for updates", ofUpToDate: "The editors are up to date", ofUpdate: "Update to {v} ({mb} MB)", ofMissing: "not downloaded", ofBackHint: "Back to the previous version", ofUpdHelp: "Updates only when you click, from github.com/storytold with a checksum check. The previous version is kept – if the new one misbehaves, ↶ brings it back.", ofEdit: "Edit in the app", ofDirty: "unsaved changes (Ctrl+S)", ofSaved: "saved as {f}", ofHint: "Ctrl+S saves a “(PM)” copy next to the original – the original stays", ofOutside: "Open outside", ofLeaveQ: "The changes are not saved. Close anyway?",
        ofSetup: "The editor is downloaded once ({mb} MB from github.com/storytold, checksum verified). After that it works offline and sends nothing anywhere.", ofInstall: "Download the editor ({mb} MB)", ofLoading: "Downloading and unpacking…" },
    },
    overlays: { office: Editor },
    settings: [{ order: 34, view: Settings }],
    services: { officeKind, officeEdit: (actions, path) => actions.open("office", { path }) },
    css: `
.of-list { display: flex; flex-direction: column; gap: 6px; } .of-item { display: flex; align-items: center; gap: 8px; } .of-item .sp { flex: 1; }
.of-wrap { position: fixed; inset: 34px 0 0 0; z-index: 95; background: var(--bg); display: flex; flex-direction: column; }
.of-bar { display: flex; align-items: center; gap: 10px; padding: 6px 12px; border-bottom: 1px solid var(--border); background: var(--card); }
.of-bar b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 40vw; } .of-bar .sp { flex: 1; } .of-bar small.of-err { color: var(--late); }
.of-frame { flex: 1; width: 100%; border: 0; background: var(--card); }
.of-setup { margin: auto; max-width: 440px; text-align: center; display: flex; flex-direction: column; gap: 10px; align-items: center; }
`,
  };
};
