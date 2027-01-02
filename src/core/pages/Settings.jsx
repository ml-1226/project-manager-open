import { errText } from "../errors.js";
import React, { useEffect, useRef, useState } from "react";
import { t, setLang, loc } from "../i18n.js";
import { registry, allModules, enabledModules } from "../registry.js";
import { brandOf, DEFAULT_BRAND } from "../brand.js";
import { pickLogo } from "../logo.js";
import Boxes, { BoxesBar, setDefaultMaxCols, useDefaultMaxCols } from "../Boxes.jsx";
import { usePref } from "../ui.jsx";
import { extState } from "../extmods.js";
import { LAYOUTS, normLayout } from "../layouts/look.js";
import { ask, askText } from "../dialog.jsx";
import { DENSITIES, normDensity } from "../density.js";
import ThemePicker from "../ThemePicker.jsx";

const fmtBytes = n => (n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(0) + " kB" : n < 1073741824 ? (n / 1048576).toFixed(1) + " MB" : (n / 1073741824).toFixed(2) + " GB");
import TEMPLATE from "../module-template.txt?raw";

// Settings → Exports: the company (name, logo, e-mail – used by the transmittal sheet)
function CompanyPanel({ data, save }) {
  const c = data.settings.company || {};
  const set = o => save({ company: { ...c, ...o } });
  const text = (k, label, ph) => (
    <label key={k}>{label}<input defaultValue={c[k] || ""} placeholder={ph} onBlur={e => e.target.value !== (c[k] || "") && set({ [k]: e.target.value.trim() })} /></label>
  );
  return (
    <section className="panel">
      <h2>🏢 {t("coTitle")}</h2>
      <p className="muted" style={{ margin: 0 }}>{t("coHelp")}</p>
      <div className="form-grid">{text("name", t("coName"), "")}{text("short", t("coShort"), "ACME")}{text("email", t("coEmail"), "name@company.com")}</div>
      <div className="inline co-logo">
        {c.logo ? <img src={c.logo} alt="" /> : <span className="muted">{t("coNoLogo")}</span>}
        <button onClick={() => pickLogo().then(l => l && set(l)).catch(() => {})}>🖼 {t("coLogo")}</button>
        {c.logo && <button className="ghost" onClick={() => set({ logo: "", logoW: 0, logoH: 0 })}>✕ {t("coLogoDel")}</button>}
      </div>
    </section>
  );
}

// Settings → Exports: company colours used by every Excel export (core/brand.js, inputs export in Rust)
function ExportsPanel({ data, save }) {
  const b = brandOf(data.settings);
  const set = (k, v) => save({ exportBrand: { ...b, [k]: String(v).replace(/^#/, "").toUpperCase() } });
  const field = (k, label) => (
    <label className="br-field" key={k}>
      <span>{label}</span>
      <input type="color" value={"#" + b[k]} onChange={e => set(k, e.target.value)} />
      <input className="br-hex" defaultValue={b[k]} key={b[k]} maxLength={7} onBlur={e => /^#?[0-9a-f]{6}$/i.test(e.target.value) && set(k, e.target.value)} />
    </label>
  );
  return (
    <section className="panel">
      <h2>📊 {t("brTitle")}</h2>
      <p className="muted" style={{ margin: 0 }}>{t("brHelp")}</p>
      {field("primary", t("brPrimary"))}{field("text", t("brText"))}{field("light", t("brLight"))}
      <table className="br-prev"><thead><tr><th style={{ background: "#" + b.primary, color: "#" + b.text }}>{t("brHead")}</th><th style={{ background: "#" + b.primary, color: "#" + b.text }}>2026</th></tr></thead>
        <tbody><tr><td style={{ background: "#" + b.light }}>{t("brRow")}</td><td style={{ background: "#" + b.light }}>12.4</td></tr><tr><td>{t("brRow")}</td><td>8.1</td></tr></tbody></table>
      <button className="ghost sm" onClick={() => save({ exportBrand: DEFAULT_BRAND })}>↺ {t("brReset")}</button>
    </section>
  );
}

// Settings → Modules: the base program + feature modules (packages). Off = hidden everywhere, data stays.
function ModulesPanel({ data, save }) {
  const off = data.settings.modulesOff || [];
  const on = new Set(enabledModules(off).map(m => m.id));
  const lang = loc() === "sk-SK" ? "sk" : "en";
  const tx = (m, k) => m[k]?.[lang] || m[k]?.sk || (k === "title" ? m.id : "");
  const pkgs = [...new Set(allModules.filter(m => !m.core).map(m => m.pkg || "other"))];
  const toggle = m => save({ modulesOff: off.includes(m.id) ? off.filter(x => x !== m.id) : [...off, m.id] });
  return (
    <section className="panel mods">
      <h2>🧩 {t("modTitle")}</h2>
      <p className="muted" style={{ margin: 0 }}>{t("modHelp")}</p>
      <div className="mod-head">{t("modCore")}</div>
      <div className="mod-core">{allModules.filter(m => m.core).map(m => <span key={m.id} className="chip" title={tx(m, "desc")}>{tx(m, "title")}</span>)}</div>
      {pkgs.map(pk => (
        <React.Fragment key={pk}>
          <div className="mod-head">{t("modPkg_" + pk)}</div>
          {allModules.filter(m => !m.core && (m.pkg || "other") === pk).map(m => {
            const isOn = on.has(m.id), wanted = !off.includes(m.id);
            const blocked = wanted && !isOn; // a module it needs is off
            return (
              <label key={m.id} className={"mod-row" + (isOn ? " on" : "")}>
                <input type="checkbox" checked={wanted} onChange={() => toggle(m)} />
                <span className="mod-tx"><b>{tx(m, "title")}{m.external && m.external !== "bundled" && <small className="muted"> · v{m.version} 🔌</small>}</b><small>{blocked ? "⚠ " + t("modNeeds", { m: (m.requires || []).join(", ") }) : tx(m, "desc")}</small></span>
              </label>
            );
          })}
        </React.Fragment>
      ))}
    </section>
  );
}

// a new module = a folder in <data>\modules\<id> (synced with OneDrive); edit module.js, then ↻ reload
const scaffold = id => ({
  "module.json": JSON.stringify({ id, version: "0.1.0", sdk: 1, title: { sk: id, en: id }, desc: { sk: "", en: "" } }, null, 2),
  "module.js": TEMPLATE.replaceAll("__ID__", id),
  "manual.md": `# ${id}

…
`,
});

// Settings → Modules: modules from the folders (own / next to the app / shipped), errors, new module
function ExtModulesPanel({ actions }) {
  const make = async () => {
    const id = (await askText(t("emNewQ"), "my-module"))?.trim().toLowerCase();
    if (!id) return;
    try {
      const dir = await window.pm.call("modules_scaffold", { id, files: scaffold(id) });
      actions.toast("✓ " + dir, { label: t("open"), fn: () => window.pm.openPath(dir) });
    } catch (e) { actions.toast("⚠ " + errText(e)); }
  };
  const dataDir = extState.dirs.find(d => d.source === "data")?.path;
  return (
    <section className="panel">
      <h2>🔌 {t("emTitle")}</h2>
      <p className="muted" style={{ margin: 0 }}>{t("emHelp")}</p>
      <div className="tr-list">
        {extState.items.map((x, i) => (
          <div key={i} className="tr-row" title={x.dir}>
            <span className="tr-ic">{x.error ? "⚠" : x.skipped ? "⏭" : "🧩"}</span>
            <span className="tr-tx"><b>{x.id || "?"} {x.version && <small className="muted">v{x.version}</small>}</b>
              <small>{t("emSrc_" + x.source)}{x.replaces ? " · " + t("emReplaces", { v: x.replaces }) : ""}{x.skipped ? " · " + x.skipped : ""}{x.error && <span className="late"> · {x.error}</span>}</small></span>
          </div>
        ))}
        {!extState.items.length && <p className="muted">{t("emNone")}</p>}
      </div>
      {window.pm.native && <div className="inline">
        {dataDir && <button className="ghost" onClick={() => window.pm.openPath(dataDir)}>📂 {t("emOpen")}</button>}
        <button className="ghost" onClick={make}>＋ {t("emNew")}</button>
        <button className="ghost" onClick={() => location.reload()}>↻ {t("emReload")}</button>
      </div>}
    </section>
  );
}

export default function Settings({ data, actions }) {
  const s = data.settings;
  const maxCols = useDefaultMaxCols();
  const [cat, setCat] = usePref("settings-cat", "general");
  const [q, setQ] = useState("");
  const mainRef = useRef(null);
  // search: hide the panels whose text does not contain the query (and show a note when none is left)
  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    const needle = q.trim().toLowerCase();
    let visible = 0;
    for (const it of el.querySelectorAll(".bx-root > .m-item")) {
      const hit = !needle || it.textContent.toLowerCase().includes(needle);
      it.style.display = hit ? "" : "none";
      if (hit) visible++;
    }
    const none = el.querySelector(".set-none");
    if (none) none.style.display = needle && !visible ? "" : "none";
  });
  const save = async obj => {
    await window.pm.saveSettings(obj);
    if (obj.lang) setLang(obj.lang);
    await actions.refresh();
  };
  const native = !!window.pm.appOptions;
  const [opt, setOpt] = useState(null);
  const [sc, setSc] = useState("");
  const [ssc, setSsc] = useState("");
  const [optMsg, setOptMsg] = useState("");
  useEffect(() => {
    if (native) window.pm.appOptions().then(o => (setOpt(o), setSc(o.shortcut), setSsc(o.stickyShortcut || "")));
  }, []);
  const setO = async o => {
    try {
      const r = await window.pm.setAppOptions(o);
      setOpt(r);
      setSc(r.shortcut);
      setSsc(r.stickyShortcut || "");
      setOptMsg(t("applied"));
    } catch (e) {
      setOptMsg("⚠ " + errText(e));
    }
    setTimeout(() => setOptMsg(""), 2500);
  };
  const content = (
    <>
        <ModulesPanel key="modules" data={data} save={save} />
        <CompanyPanel key="company" data={data} save={save} />
        <ExportsPanel key="exports" data={data} save={save} />
        <ExtModulesPanel key="extmods" actions={actions} />
        {registry.settings.map(x => <x.view key={x.module + "~" + x.order} data={data} actions={actions} />)}

        <section key="profile" className="panel">
          <h2>👤 {t("profile")}</h2>
          <h3 style={{ marginTop: 0 }}>{t("userName")}</h3>
          <div className="inline">
            <input defaultValue={s.userName || ""} placeholder={t("userNamePh")} onBlur={e => e.target.value !== (s.userName || "") && save({ userName: e.target.value.trim() })} onKeyDown={e => e.key === "Enter" && e.target.blur()} />
            <select value={s.userEmoji || ""} title={t("userEmoji")} onChange={e => save({ userEmoji: e.target.value })}>
              <option value="">{t("userEmojiAuto")}</option>
              {["👋", "😺", "🐱", "🚀", "⚡", "🔌", "😎", "🤓", "🔥", "🌞", "🎧", "☕", "🦾", "🐸"].map(x => <option key={x} value={x}>{x}</option>)}
            </select>
          </div>
          <p className="muted">{t("userNameHelp")}</p>
          <h3>{t("language")}</h3>
          <div className="seg">
            {[["sk", "Slovensky"], ["en", "English"]].map(([k, l]) => <button key={k} className={(s.lang || "sk") === k ? "on" : ""} onClick={() => save({ lang: k })}>{l}</button>)}
          </div>
        </section>

        {native && opt && (
          <section key="app" className="panel">
            <h2>🖥 {t("app")} {optMsg && <small className="ok-msg">{optMsg}</small>}</h2>
            <label className="check"><input type="checkbox" checked={opt.closeToTray} onChange={e => setO({ closeToTray: e.target.checked })} /> {t("closeToTray")}</label>
            <label className="check"><input type="checkbox" checked={opt.autostart} onChange={e => setO({ autostart: e.target.checked })} /> {t("autostart")}</label>
            <h3>{t("shortcut")}</h3>
            <div className="inline">
              <input className="sc-input" value={sc} onChange={e => setSc(e.target.value)} onKeyDown={e => e.key === "Enter" && setO({ shortcut: sc })} />
              <button onClick={() => setO({ shortcut: sc })}>{t("save")}</button>
            </div>
            <p className="muted">{t("shortcutHelp")}</p>
            <h3>{t("stickyShortcut")}</h3>
            <div className="inline">
              <input className="sc-input" value={ssc} onChange={e => setSsc(e.target.value)} onKeyDown={e => e.key === "Enter" && setO({ stickyShortcut: ssc })} />
              <button onClick={() => setO({ stickyShortcut: ssc })}>{t("save")}</button>
            </div>
            <p className="muted">{t("stickyShortcutHelp")}</p>
            <h3>{t("reminders")}</h3>
            <label className="check"><input type="checkbox" checked={s.reminders !== false} onChange={e => save({ reminders: e.target.checked })} /> {t("reminders")}</label>
            <div className="inline">
              <span className="muted">{t("remLead")}</span>
              <select value={s.remLead ?? 10} onChange={e => save({ remLead: Number(e.target.value) })}>
                {[0, 5, 10, 15, 30].map(m => <option key={m} value={m}>{m} {t("min")}</option>)}
              </select>
              <span className="muted">{t("remHour")}</span>
              <select value={s.remHour ?? 8} onChange={e => save({ remHour: Number(e.target.value) })}>
                {[6, 7, 8, 9, 10].map(h => <option key={h} value={h}>{h}:00</option>)}
              </select>
            </div>
          </section>
        )}

        <section key="data" className="panel">
          <h2>💾 {t("dataDir")}</h2>
          <p className="muted">{t("offlineNote")}</p>
          <code className="path">{data.dataDir}</code>
          <p className="muted" style={{ margin: 0 }}>{t("dataSwitchHint")}</p>
          <div className="inline">
            <button onClick={() => window.pm.openPath(data.dataDir)}>{t("open")}</button>
            <button onClick={async () => {
              const d = await window.pm.pickFolder(data.dataDir);
              if (!d) return;
              try { const r = await window.pm.moveDataDir(d, false); actions.toast("✓ " + t("dataSwitched", { dir: r?.dataDir || d })); } catch (e) { actions.toast("⚠ " + errText(e)); }
              actions.refresh();
            }}>{t("change")}</button>
            <button className="ghost" onClick={async () => {
              const d = await window.pm.pickFolder(data.dataDir);
              if (!d) return;
              try {
                const st = await window.pm.dataDirStats();
                if (st.tooBig) { actions.toast("⚠ " + t("dataCopyBig")); return; }
                if (!await ask(t("dataCopyAsk", { files: st.files, size: fmtBytes(st.bytes), dir: d }))) return;
                const r = await window.pm.moveDataDir(d, true);
                actions.toast("✓ " + t("dataSwitched", { dir: r?.dataDir || d }));
              } catch (e) { actions.toast("⚠ " + errText(e)); }
              actions.refresh();
            }}>{t("dataCopy")}</button>
          </div>
        </section>

        <section key="look" className="panel">
          <h2>🎨 {t("theme")}</h2>
          <div className="seg">
            {["auto", "light", "dark"].map(x => <button key={x} className={s.theme === x ? "on" : ""} onClick={() => save({ theme: x })}>{t(x)}</button>)}
          </div>
          <h3>{t("thmTitle")}</h3>
          <ThemePicker s={s} save={save} toast={actions.toast} />
          <h3>{t("accent")}</h3>
          <div className="colors">
            {["#6366f1", "#0b7a5c", "#2563eb", "#d946ef", "#e8590c", "#0891b2", "#dc2626"].map(c => (
              <button key={c} className={s.accent === c ? "on" : ""} style={{ background: c }} onClick={() => save({ accent: c })} />
            ))}
            <input type="color" value={s.accent || "#6366f1"} onChange={e => save({ accent: e.target.value })} />
          </div>
          <h3>{t("layoutTitle")}</h3>
          <div className="seg">
            {LAYOUTS.map(l => <button key={l} className={normLayout(s.layout) === l ? "on" : ""} onClick={() => save({ layout: l })}>{t("layout_" + l)}</button>)}
          </div>
          <p className="muted">{t("layoutHelp")}</p>
          <h3>{t("densTitle")}</h3>
          <div className="seg">
            {DENSITIES.map(x => <button key={x} className={normDensity(s.density) === x ? "on" : ""} onClick={() => save({ density: x })}>{t("dens_" + x)}</button>)}
          </div>
          <p className="muted">{t("densHelp")}</p>
        </section>

        <section key="look2" className="panel">
          <h2>⚙ {t("lookMore")}</h2>
          {window.pm.setZoom && <>
            <h3 style={{ marginTop: 0 }}>{t("uiScale")}</h3>
            <div className="seg">
              {[0.85, 0.9, 1, 1.1, 1.25, 1.4].map(z => (
                <button key={z} className={(s.uiScale || 1) === z ? "on" : ""} onClick={async () => { await window.pm.setZoom(z); save({ uiScale: z }); }}>{Math.round(z * 100)} %</button>
              ))}
            </div>
            <p className="muted">{t("uiScaleHelp")}</p>
          </>}
          {window.pm.native && <>
            <h3>{t("glass")}</h3>
            <div className="seg">
              {["off", "mica", "acrylic"].map(g => (
                <button key={g} className={(s.glass || "off") === g ? "on" : ""} onClick={async () => {
                  await save({ glass: g });
                  const r = await window.pm.call("set_glass", { mode: g });
                  if (r === "restart") actions.toast(t("glassRestart"), { label: t("restartNow"), fn: () => window.pm.call("restart_app") });
                }}>{t("glass_" + g)}</button>
              ))}
            </div>
            {(s.glass || "off") !== "off" && (
              <label className="inl">{t("glassLevel")}<input type="range" min="0.35" max="0.9" step="0.05" value={s.glassLevel ?? 0.62} onChange={e => save({ glassLevel: Number(e.target.value) })} /></label>
            )}
            <p className="muted">{t("glassHelp")}</p>
          </>}
          <h3>{t("chartTheme")}</h3>
          <div className="seg">
            {["light", "auto", "dark"].map(x => <button key={x} className={(s.chartTheme || "light") === x ? "on" : ""} onClick={() => save({ chartTheme: x })}>{t("chartTheme_" + x)}</button>)}
          </div>
          <p className="muted">{t("chartThemeHelp")}</p>
          <h3>{t("bxDefaultCols")}</h3>
          <div className="seg">
            {[0, 1, 2, 3, 4].map(n => <button key={n} className={maxCols === n ? "on" : ""} onClick={() => setDefaultMaxCols(n)}>{n ? n : t("bxColsAuto")}</button>)}
          </div>
          <p className="muted">{t("bxDefaultColsHelp")}</p>
          <label className="check"><input type="checkbox" checked={s.anim !== false} onChange={e => save({ anim: e.target.checked })} /> 🎞 {t("animations")}</label>
        </section>
    </>
  );
  // categories on the left (each panel belongs to one), search over the text of all panels
  const items = React.Children.toArray(content.props.children).filter(Boolean).map(el => {
    const key = String(el.key).replace(/^.*\$/, ""); // ".$app" / ".2:$mail~10" → "app" / "mail~10"
    return { el, key, cat: catOf(key), w: weightOf(key) };
  }).sort((a, b) => a.w - b.w); // stable: the panels of a category in a sensible order (profile first, data folder early, the rest by module order)
  const cats = SET_CATS.filter(c => items.some(i => i.cat === c.id));
  const cur = q.trim() ? null : cats.find(c => c.id === cat)?.id || cats[0]?.id;
  const shown = cur ? items.filter(i => i.cat === cur) : items;
  return (
    <div className="page settings-page">
      <div className="page-head"><h1>{t("settings")}</h1><span className="sp" />
        <input data-search className="set-search" value={q} placeholder={t("setSearch")} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === "Escape" && setQ("")} />
        <BoxesBar id="settings" /></div>
      <div className="set-wrap">
        <nav className="set-cats">
          {cats.map(c => (
            <button key={c.id} className={cur === c.id ? "on" : ""} onClick={() => { setQ(""); setCat(c.id); }}>
              <span className="set-ic">{c.icon}</span><span>{t("setCat_" + c.id)}</span>
            </button>
          ))}
        </nav>
        <div className="set-main" ref={mainRef}>
          {q.trim() && <small className="muted">{t("setSearchHint", { q: q.trim() })}</small>}
          <Boxes id="settings" min={380} className="settings-m" foldable fold={["extmods", "look2"]}>{shown.map(i => i.el)}</Boxes>
          {q.trim() && <p className="muted set-none" style={{ display: "none" }}>{t("setNone")}</p>}
        </div>
      </div>
    </div>
  );
}

// which category a panel belongs to (core panels by key, module panels by module id). Seven categories; "other" only for modules not listed here
const SET_CATS = [
  { id: "general", icon: "🖥" }, { id: "look", icon: "🎨" }, { id: "files", icon: "📁" }, { id: "mail", icon: "✉️" },
  { id: "ai", icon: "✨" }, { id: "exports", icon: "📊" }, { id: "modules", icon: "🧩" }, { id: "other", icon: "⋯" },
];
// AI = the model, the helpers on Today / notes / mail, dictation, the auto day plan and auto hours
const MOD_CAT = {
  ai: "ai", aiwork: "ai", dayplan: "ai", dictate: "ai", autohours: "ai",
  mail: "mail", calendar: "mail",
  files: "files", inputs: "files", dropsort: "files", chaser: "files", trash: "files", office: "files",
  docreport: "exports",
  scripts: "modules", licenses: "modules",
  sticky: "general", inbox: "general", updater: "general", calc: "general", whatsnew: "general", frolic: "general",
};
function catOf(key) {
  if (["modules", "exports", "look"].includes(key)) return key;
  if (key === "look2") return "look";
  if (key === "data") return "files";
  if (key === "extmods") return "modules";
  if (key === "app" || key === "profile") return "general";
  if (key === "company") return "exports";
  const mod = key.split("~")[0];
  return MOD_CAT[mod] || "other";
}
const CORE_W = { profile: 0, app: 1, look: 0, look2: 1, modules: 0, company: 0, exports: 1, data: 5, extmods: 80 };
const weightOf = key => CORE_W[key] ?? (Number(key.split("~")[1]) || 50);
