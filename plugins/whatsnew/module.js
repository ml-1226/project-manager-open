// "What's new": after an update to a newer version the app shows a short tour of the new things; every entry has a Try button that
// opens the feature. Entries come from the manifest key `whatsNew` of any module (registry.whatsNew) and from entries.js.
// The last seen version is remembered per computer (localStorage) – each PC shows the tour after its own update.
import ENTRIES from "./entries.js";
import { entriesFor, groupByVersion, startSeen, resolveRoute, pick} from "./logic.js";

export default sdk => {
  const { html, useState, useEffect, useRef, t, registry, ui } = sdk;
  const lang = () => (sdk.getLang() === "en" ? "en" : "sk");
  const KEY = "pm-whatsnew-seen";
  const getSeen = () => { try { return localStorage.getItem(KEY) || ""; } catch { return ""; } };
  const setSeen = v => { try { localStorage.setItem(KEY, v); } catch { /* ignore */ } };
  const all = () => [...(registry.whatsNew || []), ...ENTRIES];
  const tx = v => (typeof v === "string" ? t(v) : pick(v, lang()));

  // ---------- the window ----------
  function Tour({ data, actions, close, from = null }) {
    const list = entriesFor(all(), { from, current: data.version });
    const groups = groupByVersion(list);
    const shut = () => { setSeen(data.version); close(); };
    useEffect(() => { const k = e => e.key === "Escape" && shut(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); });
    const go = e => {
      const back = () => actions.toast(t("wnBack"), { label: t("wnShow"), fn: () => actions.open("whatsNew", { from }) });
      setSeen(data.version);
      close();
      const x = e.try || {};
      if (x.route) actions.go(resolveRoute(x.route, data.projects));
      else if (x.overlay) actions.open(x.overlay, x.props);
      else if (typeof x.run === "function") x.run(actions, data);
      back();
    };
    return html`<div className="overlay dlg-overlay" onMouseDown=${shut}><div className="modal dlg wn-dlg" role="dialog" aria-label=${t("wnTitle")} onMouseDown=${e => e.stopPropagation()}>
      <h2 className="wn-h">✨ ${from != null ? t("wnTitleNew", { v: data.version }) : t("wnTitle")}</h2>
      ${!groups.length && html`<p className="muted">${t("wnNone")}</p>`}
      <div className="wn-list">${groups.map(g => html`<section key=${g.version}>
        <h3 className="wn-v">v${g.version}</h3>
        ${g.items.map(e => html`<div className="wn-card" key=${e.id}>
          <span className="wn-ic">${e.icon || "✨"}</span>
          <div className="wn-tx"><b>${tx(e.title)}</b>${e.text && html`<small>${tx(e.text)}</small>`}</div>
          ${e.try && html`<button className="primary sm" onClick=${() => go(e)}>${t("wnTry")}</button>`}
        </div>`)}
      </section>`)}</div>
      <div className="wn-foot"><button className="primary" autoFocus onClick=${shut}>${t("wnDone")}</button></div>
    </div></div>`;
  }

  // ---------- opens itself once after an update ----------
  function Auto({ data, actions }) {
    const done = useRef(false);
    const [off] = ui.usePref("whatsnew-off", false);
    useEffect(() => {
      if (done.current || !data || !data.version) return;
      done.current = true;
      const hasData = (data.projects || []).length > 0 || (data.tasks || []).length > 0;
      const from = startSeen(getSeen(), { current: data.version, hasData });
      const list = entriesFor(all(), { from, current: data.version });
      if (off || !list.length) { setSeen(data.version); return; }
      const id = setTimeout(() => actions.open("whatsNew", { from }), 900);
      return () => clearTimeout(id);
    }, [data && data.version]);
    return null;
  }

  function Settings({ actions }) {
    const [off, setOff] = ui.usePref("whatsnew-off", false);
    return html`<section className="panel"><h2>✨ ${t("wnTitle")}</h2>
      <p className="muted" style=${{ margin: 0 }}>${t("wnSetHelp")}</p>
      <label className="inl"><input type="checkbox" checked=${!off} onChange=${e => setOff(!e.target.checked)} /> ${t("wnSetAuto")}</label>
      <div><button onClick=${() => actions.open("whatsNew", {})}>${t("wnOpen")}</button></div>
    </section>`;
  }

  return {
    id: "whatsnew",
    order: 90,
    i18n: {
      sk: { wnTitle: "Čo je nové", wnTitleNew: "Čo je nové vo verzii {v}", wnNone: "Zatiaľ tu nie sú žiadne novinky.", wnTry: "Vyskúšať", wnDone: "Hotovo", wnBack: "Novinky sú stále po ruke.", wnShow: "Späť na novinky",
        wnOpen: "Zobraziť novinky", wnSetHelp: "Po aktualizácii sa raz ukáže krátky prehľad noviniek s tlačidlom Vyskúšať. Pamätá si to každý počítač zvlášť.", wnSetAuto: "Ukázať novinky po aktualizácii", wnCmd: "Čo je nové" },
      en: { wnTitle: "What's new", wnTitleNew: "What's new in version {v}", wnNone: "No news yet.", wnTry: "Try it", wnDone: "Done", wnBack: "The news are always at hand.", wnShow: "Back to the news",
        wnOpen: "Show the news", wnSetHelp: "After an update a short overview of the new things is shown once, each with a Try button. Every computer remembers it separately.", wnSetAuto: "Show the news after an update", wnCmd: "What's new" },
    },
    overlays: { whatsNew: Tour },
    floating: [{ order: 90, view: Auto }],
    settings: [{ order: 90, view: Settings }],
    commands: a => [{ id: "whatsnew", icon: "✨", label: t("wnCmd"), keys: "novinky čo je nové what's new news changelog", run: () => a.open("whatsNew", {}) }],
    css: `.wn-dlg { width: min(560px, 94vw); max-height: 84vh; } .wn-h { margin: 0; } .wn-list { overflow: auto; display: flex; flex-direction: column; gap: 10px; min-height: 0; padding-right: 2px; }
      .wn-v { margin: 2px 0 6px; font-size: 12px; letter-spacing: .04em; color: var(--muted); font-weight: 600; }
      .wn-card { display: flex; align-items: center; gap: 12px; padding: 10px 12px; margin-bottom: 6px; border-radius: 10px; background: var(--card-2); border: 1px solid var(--border); }
      .wn-ic { font-size: 22px; line-height: 1; width: 30px; text-align: center; flex: none; } .wn-tx { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; line-height: 1.35; }
      .wn-tx small { color: var(--muted); } .wn-card button { flex: none; } .wn-foot { display: flex; justify-content: flex-end; }`,
  };
};
