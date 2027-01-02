// Map of projects: every project can have a site (place or coordinates); the map shows the sites coloured by project
// health. Fully offline – the base map is a simplified outline from Natural Earth (public domain, world.js).
import { ringsToPath, mercY, latOf, validSite, parseLatLon, searchPlaces, nearestPlace, cluster, fitView, clampView, markerState } from "./geo.js";

export default sdk => {
  const { html, useState, useEffect, useMemo, useRef, t, services, ui } = sdk;
  const { usePref } = ui;

  // ---- data: loaded once, only when the map is opened (≈200 kB) ----
  let worldP = null;
  const loadWorld = () => (worldP ||= import("./world.js").then(w => ({ path: ringsToPath(w.rings), places: w.places })));
  function useWorld() {
    const [w, setW] = useState(null);
    useEffect(() => { let on = true; loadWorld().then(x => on && setW(x)); return () => { on = false; }; }, []);
    return w;
  }

  // "pick the place on the map" – the dialog / project panel asks the map page to enter that mode
  let pending = null;
  const requestPick = (actions, projectId) => { pending = projectId; dispatchEvent(new CustomEvent("mp-pick", { detail: projectId })); actions.go({ view: "map" }); };

  const STATES = ["bad", "warn", "ok", "done"];
  const COL = { bad: "#ef4444", warn: "#f59e0b", ok: "#22c55e", done: "#94a3b8" };
  const healthOf = (p, data) => (services.healthOf ? services.healthOf(p, data) : { level: "ok", why: [] });
  const stateOf = (p, data) => markerState(p, healthOf(p, data));
  const hollow = p => p.status === "hold" || p.status === "idea";
  const fmtLL = s => `${Math.abs(s.lat).toFixed(4)}° ${s.lat >= 0 ? "N" : "S"}, ${Math.abs(s.lon).toFixed(4)}° ${s.lon >= 0 ? "E" : "W"}`;
  const siteLabel = s => (s.name ? s.name : fmtLL(s));
  const saveSite = (actions, p, site) => actions.saveProject({ ...p, site });
  const goProject = (actions, p) => actions.go({ view: "project", projectId: p.id, tab: "overview" });

  // ---------- dialog: set the site of one project ----------
  function SiteDialog({ actions, close, data, projectId }) {
    const p = data.projects.find(x => x.id === projectId);
    const world = useWorld();
    const [q, setQ] = useState("");
    const [ll, setLl] = useState("");
    const [nm, setNm] = useState("");
    const ref = useRef(null);
    useEffect(() => { ref.current?.focus(); const k = e => e.key === "Escape" && close(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [close]);
    if (!p) return null;
    const res = world ? searchPlaces(world.places, q) : [];
    const parsed = parseLatLon(ll);
    const choose = async r => { await saveSite(actions, p, { name: r.name, lat: r.lat, lon: r.lon }); actions.toast("📍 " + p.name + ": " + r.name); close(); };
    const saveLL = async () => { if (!parsed) return; await saveSite(actions, p, { name: nm.trim() || nearestPlace(world?.places || [], parsed, 15)?.name || "", ...parsed }); actions.toast("📍 " + p.name); close(); };
    return html`<div className="overlay dlg-overlay" onMouseDown=${close}>
      <div className="modal dlg mp-dlg" onMouseDown=${e => e.stopPropagation()}>
        <b>📍 ${t("mpSite")} · ${p.name}</b>
        ${validSite(p.site) && html`<small className="muted">${t("mpNow")}: ${siteLabel(p.site)} (${fmtLL(p.site)})</small>`}
        <input ref=${ref} placeholder=${t("mpSearchPh")} value=${q} onChange=${e => setQ(e.target.value)} onKeyDown=${e => e.key === "Enter" && res[0] && choose(res[0])} />
        ${q.trim().length >= 2 && html`<div className="mp-res">
          ${res.map((r, i) => html`<button key=${i} className="ghost" onClick=${() => choose(r)}><b>${r.name}</b><small>${r.cc} · ${r.lat.toFixed(2)}, ${r.lon.toFixed(2)}</small></button>`)}
          ${world && !res.length && html`<small className="muted">${t("mpNoHit")}</small>`}
        </div>`}
        <div className="mp-or">${t("mpOrCoords")}</div>
        <div className="mp-ll">
          <input placeholder="57.1497, -2.0943" value=${ll} onChange=${e => setLl(e.target.value)} onKeyDown=${e => e.key === "Enter" && saveLL()} className=${ll && !parsed ? "bad" : ""} />
          <input placeholder=${t("mpNamePh")} value=${nm} onChange=${e => setNm(e.target.value)} onKeyDown=${e => e.key === "Enter" && saveLL()} />
          <button className="primary" disabled=${!parsed} onClick=${saveLL}>${t("save")}</button>
        </div>
        <div className="mp-foot">
          <button onClick=${() => { close(); requestPick(actions, p.id); }}>🗺 ${t("mpPickMap")}</button>
          <span className="sp"></span>
          ${validSite(p.site) && html`<button className="ghost danger" onClick=${async () => { await saveSite(actions, p, null); actions.toast(t("mpRemoved")); close(); }}>${t("mpRemove")}</button>`}
          <button className="ghost" onClick=${close}>${t("close")}</button>
        </div>
      </div>
    </div>`;
  }

  // ---------- panel in the project overview ----------
  function SitePanel({ project: p, actions }) {
    const has = validSite(p.site);
    return html`<section className="panel mp-panel">
      <h2>📍 ${t("mpSite")}</h2>
      <div className="mp-prow">
        <div className="mp-ptx">${has ? html`<b>${siteLabel(p.site)}</b>${p.site.name && html`<small className="muted">${fmtLL(p.site)}</small>`}` : html`<span className="muted">${t("mpNoSite")}</span>`}</div>
        <div className="mp-pbtn">
          ${has && html`<button className="ghost" onClick=${() => { pending = null; actions.go({ view: "map", focus: p.id }); }}>🗺 ${t("mpShowMap")}</button>`}
          <button onClick=${() => actions.open("mapSite", { projectId: p.id })}>${has ? t("mpChange") : t("mpSet")}</button>
        </div>
      </div>
    </section>`;
  }

  // ---------- the map page ----------
  function MapPage({ data, actions, route }) {
    const world = useWorld();
    const wrap = useRef(null);
    const [size, setSize] = useState({ w: 800, h: 520 });
    const [view, setViewRaw] = useState({ cx: -4, cy: mercY(54.5), k: 20 });
    const [all, setAll] = usePref("map-all", false);
    const [sel, setSel] = useState(route?.focus || null);
    const [focus, setFocus] = useState(null);
    const [pickFor, setPickFor] = useState(() => { const x = pending; pending = null; return x; });
    const [hover, setHover] = useState(null);
    const fitted = useRef(false);
    const viewRef = useRef(view), sizeRef = useRef(size);
    viewRef.current = view; sizeRef.current = size;
    const setView = v => setViewRaw(clampView(v, sizeRef.current.w, sizeRef.current.h));

    useEffect(() => {
      const ro = new ResizeObserver(([e]) => { const r = e.contentRect; if (r.width > 50 && r.height > 50) setSize({ w: Math.round(r.width), h: Math.round(r.height) }); });
      wrap.current && ro.observe(wrap.current);
      return () => ro.disconnect();
    }, []);
    useEffect(() => {
      const on = e => { setPickFor(e.detail); pending = null; setSel(null); };
      addEventListener("mp-pick", on);
      const k = e => e.key === "Escape" && setPickFor(null);
      addEventListener("keydown", k);
      return () => { removeEventListener("mp-pick", on); removeEventListener("keydown", k); };
    }, []);

    const projects = data.projects.filter(p => all || p.status !== "done");
    const placed = projects.filter(p => validSite(p.site));
    const unplaced = projects.filter(p => !validSite(p.site));
    const stateMap = useMemo(() => Object.fromEntries(projects.map(p => [p.id, stateOf(p, data)])), [data, all]); // eslint-disable-line
    const selP = sel && data.projects.find(p => p.id === sel);

    const fit = pts => setView(fitView(pts, size.w, size.h));
    // first fit once the world and the size are known (or to the project we were asked to show)
    useEffect(() => {
      if (!world || fitted.current) return;
      fitted.current = true;
      const f = route?.focus && data.projects.find(p => p.id === route.focus && validSite(p.site));
      setViewRaw(clampView(f ? { ...fitView([f.site], size.w, size.h), k: 40 } : fitView(placed.map(p => p.site), size.w, size.h), size.w, size.h));
    }, [world, size.w]); // eslint-disable-line

    // wheel zoom around the cursor (non-passive listener so the page does not scroll)
    useEffect(() => {
      const el = wrap.current;
      if (!el) return;
      const on = e => {
        e.preventDefault();
        const v = viewRef.current, s = sizeRef.current, r = el.getBoundingClientRect();
        const mx = e.clientX - r.left - s.w / 2, my = e.clientY - r.top - s.h / 2;
        const k = Math.max(1.5, Math.min(400, v.k * Math.exp(-e.deltaY * 0.0016)));
        setViewRaw(clampView({ k, cx: v.cx + mx / v.k - mx / k, cy: v.cy + my / v.k - my / k }, s.w, s.h));
      };
      el.addEventListener("wheel", on, { passive: false });
      return () => el.removeEventListener("wheel", on);
    }, []);

    const zoomBy = f => { const v = viewRef.current; setView({ ...v, k: v.k * f }); };
    const toLL = ev => {
      const r = wrap.current.getBoundingClientRect(), v = viewRef.current, s = sizeRef.current;
      let lon = v.cx + (ev.clientX - r.left - s.w / 2) / v.k;
      lon = ((((lon + 180) % 360) + 360) % 360) - 180;
      return { lat: Math.round(latOf(v.cy + (ev.clientY - r.top - s.h / 2) / v.k) * 1e5) / 1e5, lon: Math.round(lon * 1e5) / 1e5 };
    };
    const place = async ev => {
      const p = data.projects.find(x => x.id === pickFor);
      setPickFor(null);
      if (!p) return;
      const ll = toLL(ev), near = world && nearestPlace(world.places, ll, 40);
      await saveSite(actions, p, { name: near ? near.name : "", ...ll });
      actions.toast("📍 " + p.name + (near ? ": " + near.name : ""));
      setSel(p.id);
    };

    // drag to pan; a click without movement = click on the empty map
    const drag = useRef(null);
    const down = e => {
      if (e.button !== 0) return;
      drag.current = { x: e.clientX, y: e.clientY, v: viewRef.current, moved: false };
      const mv = ev => {
        const d = drag.current;
        if (!d) return;
        const dx = ev.clientX - d.x, dy = ev.clientY - d.y;
        if (!d.moved && Math.hypot(dx, dy) < 4) return;
        d.moved = true;
        setView({ ...d.v, cx: d.v.cx - dx / d.v.k, cy: d.v.cy - dy / d.v.k });
      };
      const up = ev => {
        removeEventListener("pointermove", mv); removeEventListener("pointerup", up);
        const d = drag.current; drag.current = null;
        if (d && !d.moved) { if (pickFor) place(ev); else { setSel(null); setFocus(null); } }
      };
      addEventListener("pointermove", mv); addEventListener("pointerup", up);
    };

    // markers → screen positions → clusters
    const scr = s => ({ x: (s.lon - view.cx) * view.k + size.w / 2, y: (mercY(s.lat) - view.cy) * view.k + size.h / 2 });
    const clusters = useMemo(() => cluster(placed.map(p => ({ ...scr(p.site), id: p.id, p, state: stateMap[p.id] || "ok" }))), [data, all, view, size]); // eslint-disable-line
    const labelAll = placed.length <= 12;
    const clickCluster = c => {
      if (c.items.length === 1) { setSel(c.items[0].id); setFocus(null); return; }
      const sites = c.items.map(i => i.p.site);
      const spread = Math.max(...sites.map(s => Math.abs(s.lon - sites[0].lon) + Math.abs(s.lat - sites[0].lat)));
      if (spread < 0.002 || view.k > 250) { setFocus(c.items.map(i => i.id)); setSel(null); } else { setFocus(null); setView(fitView(sites, size.w, size.h, { pad: 110, maxK: 300 })); }
    };
    const fly = p => { setSel(p.id); setFocus(null); setView({ cx: p.site.lon, cy: mercY(p.site.lat), k: Math.max(view.k, 30) }); };

    const counts = Object.fromEntries(STATES.map(s => [s, placed.filter(p => stateMap[p.id] === s).length]));
    const listed = (focus ? placed.filter(p => focus.includes(p.id)) : placed).slice().sort((a, b) => STATES.indexOf(stateMap[a.id]) - STATES.indexOf(stateMap[b.id]) || a.name.localeCompare(b.name));
    const pickP = pickFor && data.projects.find(p => p.id === pickFor);

    const Card = ({ p }) => {
      const h = healthOf(p, data), has = validSite(p.site);
      return html`<section className="panel mp-card" style=${{ "--pc": p.color || "var(--accent)" }}>
        <h2><span className="mp-dot" style=${{ background: COL[stateMap[p.id] || "ok"] }}></span><span className="mp-cname">${p.name}</span></h2>
        <div className="mp-chips"><span className="chip">${t("st_" + p.status)}</span>${h.level !== "done" && html`<span className=${"chip mp-h-" + h.level}>${t("hl_" + h.level)}</span>`}</div>
        <dl className="mp-dl">
          ${p.client && html`<dt>${t("client")}</dt><dd>${p.client}</dd>`}
          ${p.grid && html`<dt>${t("grid")}</dt><dd>${p.grid}</dd>`}
          ${has && html`<dt>${t("mpSite")}</dt><dd>${siteLabel(p.site)}${p.site.name && html`<small className="muted">${fmtLL(p.site)}</small>`}</dd>`}
        </dl>
        ${h.why.length > 0 && html`<ul className="mp-why">${h.why.slice(0, 4).map((w, i) => html`<li key=${i}>${w}</li>`)}</ul>`}
        <div className="mp-btns">
          <button className="primary" onClick=${() => goProject(actions, p)}>${t("mpOpen")}</button>
          <button onClick=${() => actions.open("mapSite", { projectId: p.id })}>${t("mpChange")}</button>
        </div>
      </section>`;
    };

    return html`<div className="page page-full mp-page">
      <div className="page-head">
        <h1>${t("mpTitle")}</h1>
        <span className="sub">${placed.length} / ${projects.length} ${t("mpPlaced")}</span>
        <span className="sp"></span>
        <div className="seg sm"><button className=${!all ? "on" : ""} onClick=${() => setAll(false)}>${t("mpOpenOnly")}</button><button className=${all ? "on" : ""} onClick=${() => setAll(true)}>${t("mpAll")}</button></div>
      </div>
      <div className="mp-body">
        <div className=${"mp-map" + (pickFor ? " picking" : "")} ref=${wrap}>
          ${!world && html`<div className="mp-load">${t("mpLoading")}</div>`}
          <svg width=${size.w} height=${size.h} viewBox=${`0 0 ${size.w} ${size.h}`} onPointerDown=${down} role="img" aria-label=${t("mpTitle")}>
            ${world && html`<g transform=${`translate(${size.w / 2 - view.cx * view.k} ${size.h / 2 - view.cy * view.k}) scale(${view.k})`}>
              <path className="mp-land" d=${world.path} />
            </g>`}
            <g style=${{ pointerEvents: pickFor ? "none" : "auto" }}>
              ${clusters.map(c => {
                const one = c.items.length === 1, p = c.items[0].p, on = one && sel === p.id, col = COL[c.state];
                const key = c.items.map(i => i.id).join(",");
                const showLabel = one && (labelAll || on || hover === key);
                return html`<g key=${key} className=${"mp-mk" + (on ? " on" : "")} transform=${`translate(${c.x.toFixed(1)} ${c.y.toFixed(1)})`} tabIndex="0" role="button"
                  aria-label=${one ? p.name : c.items.length + " " + t("mpProjects")}
                  onPointerDown=${e => e.stopPropagation()} onClick=${e => { e.stopPropagation(); clickCluster(c); }} onKeyDown=${e => (e.key === "Enter" || e.key === " ") && clickCluster(c)}
                  onMouseEnter=${() => setHover(key)} onMouseLeave=${() => setHover(null)}>
                  <title>${one ? p.name + (p.client ? " · " + p.client : "") : c.items.map(i => i.p.name).join("\n")}</title>
                  ${on && html`<circle r="15" className="mp-sel" />`}
                  ${one
                    ? (hollow(p) ? html`<circle r="8" className="mp-pin" fill=${col + "33"} stroke=${col} strokeWidth="2.5" />` : html`<circle r="8" className="mp-pin" fill=${col} />`)
                    : html`<circle r="13" className="mp-pin" fill=${col} /><text className="mp-n" textAnchor="middle" dy="4.5">${c.items.length}</text>`}
                  ${showLabel && (c.x > size.w - p.name.length * 7.5 - 40
                    ? html`<text className="mp-lbl" x="-14" dy="4" textAnchor="end">${p.name}</text>`
                    : html`<text className="mp-lbl" x="14" dy="4">${p.name}</text>`)}
                </g>`;
              })}
            </g>
          </svg>
          ${pickFor && html`<div className="mp-banner"><b>📍 ${pickP ? pickP.name : ""}</b> ${t("mpPickHint")} <button className="sm ghost" onClick=${() => setPickFor(null)}>${t("cancel")}</button></div>`}
          <div className="mp-ctl">
            <button className="ghost" title="+" onClick=${() => zoomBy(1.6)}>＋</button>
            <button className="ghost" title="−" onClick=${() => zoomBy(1 / 1.6)}>－</button>
            <button className="ghost" title=${t("mpFit")} onClick=${() => fit(placed.map(p => p.site))}>⌖</button>
          </div>
          <div className="mp-legend">
            ${STATES.filter(s => counts[s] > 0 || s !== "done").map(s => html`<span key=${s} className="chip"><i style=${{ background: COL[s] }}></i>${s === "done" ? t("st_done") : t("hl_" + s)}${counts[s] > 0 ? " · " + counts[s] : ""}</span>`)}
            ${placed.some(hollow) && html`<span className="chip"><i className="mp-hol"></i>${t("mpHollow")}</span>`}
          </div>
          <div className="mp-attr">${t("mpAttr")}</div>
        </div>
        <div className="mp-side">
          ${selP && html`<${Card} p=${selP} />`}
          <section className="panel">
            <h2>${focus ? t("mpHere") : t("mpOnMap")} <em>${listed.length}</em>${focus && html`<button className="ghost sm" onClick=${() => setFocus(null)}>${t("mpAllShort")}</button>`}</h2>
            ${!listed.length && html`<p className="muted">${t("mpEmpty")}</p>`}
            <div className="mp-list">${listed.map(p => html`<button key=${p.id} className=${"mp-item" + (sel === p.id ? " on" : "")} onClick=${() => fly(p)}>
              <span className="mp-dot" style=${{ background: COL[stateMap[p.id]] }}></span><span className="mp-in"><b>${p.name}</b><small>${siteLabel(p.site)}</small></span></button>`)}</div>
          </section>
          ${unplaced.length > 0 && html`<section className="panel">
            <h2>${t("mpNoSiteList")} <em>${unplaced.length}</em></h2>
            <div className="mp-list">${unplaced.map(p => html`<div key=${p.id} className="mp-item un">
              <span className="mp-dot" style=${{ background: p.color || "var(--muted)" }}></span><span className="mp-in"><b>${p.name}</b><small>${p.client || t("st_" + p.status)}</small></span>
              <button className="ghost sm" onClick=${() => actions.open("mapSite", { projectId: p.id })}>📍 ${t("mpSet")}</button></div>`)}</div>
          </section>`}
        </div>
      </div>
    </div>`;
  }

  const css = `
.mp-page { gap: 0; }
.mp-body { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) 310px; gap: 14px; }
.mp-map { position: relative; min-height: 360px; border-radius: 16px; overflow: hidden; border: 1px solid var(--border); box-shadow: var(--shadow);
  background: color-mix(in srgb, var(--accent) 8%, var(--side)); }
.mp-map svg { position: absolute; inset: 0; display: block; cursor: grab; touch-action: none; user-select: none; }
.mp-map svg:active { cursor: grabbing; }
.mp-map.picking svg { cursor: crosshair; }
[data-theme="dark"] .mp-map { background: color-mix(in srgb, var(--accent) 7%, #0c0d11); }
[data-theme="dark"] .mp-land { fill: color-mix(in srgb, var(--card-2) 86%, #fff); stroke: color-mix(in srgb, var(--text) 30%, transparent); }
.mp-land { fill: var(--card); stroke: color-mix(in srgb, var(--text) 22%, transparent); stroke-width: .7; vector-effect: non-scaling-stroke; stroke-linejoin: round; }
.mp-load { position: absolute; inset: 0; display: grid; place-items: center; color: var(--muted); font-size: 13px; }
.mp-mk { cursor: pointer; outline: none; }
.mp-pin { stroke: var(--card); stroke-width: 2.5; filter: drop-shadow(0 1px 3px rgba(0, 0, 0, .35)); transition: r .12s; }
.mp-mk[tabindex] circle[stroke] { stroke-width: 2.5; }
.mp-mk:hover .mp-pin, .mp-mk:focus-visible .mp-pin { r: 10; }
.mp-sel { fill: none; stroke: var(--accent); stroke-width: 2.5; opacity: .9; }
.mp-n { fill: #fff; font: 700 12px/1 inherit; pointer-events: none; }
.mp-lbl { font: 600 12.5px/1 inherit; fill: var(--text); paint-order: stroke; stroke: var(--card); stroke-width: 4px; stroke-linejoin: round; pointer-events: none; }
.mp-ctl { position: absolute; top: 12px; right: 12px; display: flex; flex-direction: column; gap: 6px; }
.mp-ctl button { width: 34px; height: 34px; padding: 0; display: grid; place-items: center; font-size: 16px; box-shadow: var(--shadow); }
.mp-legend { position: absolute; left: 12px; bottom: 12px; right: 12px; display: flex; gap: 6px; flex-wrap: wrap; pointer-events: none; }
.mp-legend .chip { background: color-mix(in srgb, var(--card) 92%, transparent); backdrop-filter: blur(6px); }
.mp-legend i { width: 9px; height: 9px; border-radius: 50%; display: inline-block; }
.mp-legend i.mp-hol { background: transparent; border: 2px solid var(--muted); width: 10px; height: 10px; box-sizing: border-box; }
.mp-attr { position: absolute; right: 12px; bottom: 12px; font-size: 10.5px; color: var(--muted); opacity: .75; pointer-events: none; display: none; }
.mp-banner { position: absolute; top: 12px; left: 50%; transform: translateX(-50%); max-width: calc(100% - 90px); display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
  padding: 8px 12px; border-radius: 12px; background: var(--card); border: 1px solid var(--accent); box-shadow: var(--shadow); font-size: 13px; }
.mp-side { display: flex; flex-direction: column; gap: 12px; overflow: auto; min-height: 0; padding-bottom: 4px; }
.mp-side .panel { padding: 14px 16px; }
.mp-side .panel h2 { margin-bottom: 10px; }
.mp-side .panel h2 .ghost { margin-left: auto; text-transform: none; letter-spacing: 0; }
.mp-dot { width: 10px; height: 10px; border-radius: 50%; flex: none; box-shadow: 0 0 0 3px color-mix(in srgb, currentColor 0%, transparent); }
.mp-card { border-top: 3px solid var(--pc); }
.mp-card h2 { text-transform: none; letter-spacing: 0; font-size: 15px; color: var(--text); }
.mp-cname { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mp-chips { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 10px; }
.mp-h-ok { color: #15803d; } .mp-h-warn { color: #b45309; } .mp-h-bad { color: #b91c1c; }
[data-theme="dark"] .mp-h-ok { color: #4ade80; } [data-theme="dark"] .mp-h-warn { color: #fbbf24; } [data-theme="dark"] .mp-h-bad { color: #f87171; }
.mp-dl { display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; margin: 0 0 10px; font-size: 13px; }
.mp-dl dt { color: var(--muted); } .mp-dl dd { margin: 0; min-width: 0; overflow-wrap: anywhere; } .mp-dl small { display: block; }
.mp-why { margin: 0 0 12px; padding-left: 18px; font-size: 12.5px; color: var(--muted); }
.mp-btns { display: flex; gap: 8px; flex-wrap: wrap; }
.mp-list { display: flex; flex-direction: column; gap: 4px; }
.mp-item { display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; padding: 7px 9px; border-radius: 10px; background: transparent; border: 1px solid transparent; font: inherit; color: inherit; cursor: pointer; }
.mp-item:hover { background: var(--card-2); }
.mp-item.on { background: var(--card-2); border-color: var(--border); }
.mp-item.un { cursor: default; } .mp-item.un:hover { background: transparent; }
.mp-in { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.mp-in b { font-size: 13.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mp-in small { color: var(--muted); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mp-panel .mp-prow { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.mp-ptx { flex: 1; min-width: 160px; display: flex; flex-direction: column; }
.mp-pbtn { display: flex; gap: 8px; flex-wrap: wrap; }
.mp-dlg { display: flex; flex-direction: column; gap: 10px; width: min(560px, 94vw); }
.mp-res { display: flex; flex-direction: column; gap: 4px; max-height: 240px; overflow: auto; }
.mp-res button { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; text-align: left; }
.mp-res small { color: var(--muted); white-space: nowrap; }
.mp-or { font-size: 11.5px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); margin-top: 4px; }
.mp-ll { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) auto; gap: 8px; }
.mp-ll input.bad { border-color: var(--late, #ef4444); }
.mp-foot { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-top: 4px; }
@media (max-width: 960px) {
  .mp-body { grid-template-columns: 1fr; grid-template-rows: minmax(340px, 58vh) auto; overflow: auto; }
  .mp-side { overflow: visible; }
  .mp-ll { grid-template-columns: 1fr; }
}
`;

  return {
    id: "map",
    order: 42,
    css,
    i18n: {
      sk: {
        mpTitle: "Mapa projektov", mpSite: "Poloha", mpNow: "Teraz", mpSearchPh: "Hľadať miesto (napr. Aberdeen)…", mpNoHit: "Nič som nenašiel – skús súradnice alebo výber na mape.",
        mpOrCoords: "alebo súradnice", mpNamePh: "Názov miesta (voliteľné)", mpPickMap: "Vybrať na mape", mpRemove: "Odstrániť polohu", mpRemoved: "Poloha odstránená",
        mpNoSite: "Projekt zatiaľ nemá polohu.", mpShowMap: "Na mape", mpChange: "Zmeniť polohu", mpSet: "Nastaviť", mpPlaced: "na mape", mpOpenOnly: "Rozbehnuté", mpAll: "Všetky",
        mpLoading: "Načítavam mapu…", mpProjects: "projektov", mpPickHint: "– klikni na mapu na miesto projektu (Esc zruší)", mpFit: "Zobraziť všetky", mpAttr: "Podklad: Natural Earth",
        mpHere: "Na tomto mieste", mpOnMap: "Projekty na mape", mpAllShort: "Všetky", mpEmpty: "Zatiaľ žiadny projekt nemá polohu. Nastav ju nižšie, alebo v prehľade projektu.",
        mpHollow: "pozastavené / príprava", mpNoSiteList: "Bez polohy", mpOpen: "Otvoriť projekt",
      },
      en: {
        mpTitle: "Project map", mpSite: "Site", mpNow: "Now", mpSearchPh: "Search a place (e.g. Aberdeen)…", mpNoHit: "Nothing found – try coordinates or pick on the map.",
        mpOrCoords: "or coordinates", mpNamePh: "Place name (optional)", mpPickMap: "Pick on the map", mpRemove: "Remove site", mpRemoved: "Site removed",
        mpNoSite: "This project has no site yet.", mpShowMap: "On map", mpChange: "Change site", mpSet: "Set", mpPlaced: "on the map", mpOpenOnly: "In progress", mpAll: "All",
        mpLoading: "Loading the map…", mpProjects: "projects", mpPickHint: "– click the map where the project is (Esc cancels)", mpFit: "Show all", mpAttr: "Base map: Natural Earth",
        mpHere: "At this place", mpOnMap: "Projects on the map", mpAllShort: "All", mpEmpty: "No project has a site yet. Set it below, or in the project overview.",
        mpHollow: "on hold / preparation", mpNoSiteList: "No site", mpOpen: "Open project",
      },
    },
    nav: { hub: "plan", rare: true, order: 44, icon: "🗺", label: "mpTitle", view: MapPage, full: true },
    overview: [{ order: 14, view: SitePanel }],
    overlays: { mapSite: SiteDialog },
  };
};
