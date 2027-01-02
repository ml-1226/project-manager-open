import { errText } from "../../core/errors.js";
import React, { useMemo, useState } from "react";
import { t, getLang } from "../../core/i18n.js";
import { todayIso, dueLabel, fmtDate } from "../../core/util.js";
import { api } from "../../core/api.js";
import { useRecord } from "../../core/useRecord.js";
import { IN_ST, inputStats, filesOf, baseName, fileIcon } from "./stats.js";
import { keyLabel } from "./extract.js";
import { InputFiles } from "./Files.jsx";
import UK_TPL from "./uk-templates.json"; // built-in UK checklists (currently empty in the public edition – add your own in Template manager)
import { ListText, ListView, ViewSort, usePref, cmpText } from "../../core/ui.jsx";
import TemplateManager from "./Templates.jsx";
import ScanInputs from "./Scan.jsx";
import { InputChecks } from "./Checks.jsx";
import { inputsSpec } from "./preview.js";
import { exportSheets } from "../../core/exporter.jsx";
import { ask } from "../../core/dialog.jsx";
import { Cog, Pen, Empty } from "../../core/ui.jsx";
import Menu from "../../core/Menu.jsx";
export { inputStats };

const IN_ICON = { missing: "○", requested: "✉", partial: "◐", received: "●", na: "–" };

// Generic starting list for a grid-connection / compliance study of an inverter-based plant (editable, no standard-specific forms)
const GENERIC = {
  sk: [
    ["Sieť / pripojenie", "Dáta miesta pripojenia (PoC)", "Napätie, skratové pomery min/max, X/R", "Prevádzkovateľ siete"],
    ["Sieť / pripojenie", "Ekvivalent / model siete", "Pre simulácie (RMS / EMT)", "Prevádzkovateľ siete"],
    ["Sieť / pripojenie", "Harmonické pozadie a impedančné charakteristiky siete", "", "Prevádzkovateľ siete"],
    ["Sieť / pripojenie", "Požiadavky z pripojovacích podmienok / zmluvy", "Q-rozsah, napäťové pásmo, FRT, riadenie f/P", "Prevádzkovateľ siete"],
    ["Elektráreň", "Jednopólová schéma (SLD)", "", "Klient"],
    ["Elektráreň", "Situačný plán / layout", "", "Klient"],
    ["Elektráreň", "Káblová tabuľka", "Typy, prierezy, dĺžky, uloženie", "Klient"],
    ["Elektráreň", "Hlavný transformátor", "Sn, uk, X/R, zapojenie, odbočky, regulácia", "Klient"],
    ["Elektráreň", "Blokové transformátory", "Sn, uk, zapojenie", "Klient"],
    ["Elektráreň", "Kompenzácia / filtre", "Ak sú súčasťou", "Klient"],
    ["Elektráreň", "Vlastná spotreba", "", "Klient"],
    ["Zariadenia a modely", "Datasheet meniča / PCS", "", "Výrobca"],
    ["Zariadenia a modely", "Simulačný model meniča + dokumentácia", "PowerFactory RMS / EMT", "Výrobca"],
    ["Zariadenia a modely", "Model a nastavenia PPC", "Riadenie P, Q, U, f", "Výrobca PPC"],
    ["Zariadenia a modely", "Harmonické emisie meniča", "", "Výrobca"],
    ["Zariadenia a modely", "Dáta batérie (BESS)", "Kapacita, výkon, limity SoC", "Klient"],
    ["Ochrany", "Nastavenia ochrán", "Napäťové / frekvenčné, ochrana rozhrania", "Klient"],
  ],
  en: [
    ["Grid / connection", "Point of connection (PoC) data", "Voltage, min/max short-circuit levels, X/R", "Network operator"],
    ["Grid / connection", "Network equivalent / model", "For simulations (RMS / EMT)", "Network operator"],
    ["Grid / connection", "Harmonic background and network impedance loci", "", "Network operator"],
    ["Grid / connection", "Requirements from connection conditions / agreement", "Q range, voltage band, FRT, f/P control", "Network operator"],
    ["Plant", "Single-line diagram (SLD)", "", "Client"],
    ["Plant", "Site layout", "", "Client"],
    ["Plant", "Cable schedule", "Types, cross-sections, lengths, installation", "Client"],
    ["Plant", "Main transformer", "Sn, uk, X/R, vector group, taps, regulation", "Client"],
    ["Plant", "Unit transformers", "Sn, uk, vector group", "Client"],
    ["Plant", "Compensation / filters", "If present", "Client"],
    ["Plant", "Auxiliary loads", "", "Client"],
    ["Equipment and models", "Inverter / PCS datasheet", "", "Manufacturer"],
    ["Equipment and models", "Inverter simulation model + documentation", "PowerFactory RMS / EMT", "Manufacturer"],
    ["Equipment and models", "PPC model and settings", "P, Q, U, f control", "PPC supplier"],
    ["Equipment and models", "Inverter harmonic emissions", "", "Manufacturer"],
    ["Equipment and models", "Battery data (BESS)", "Capacity, rating, SoC limits", "Client"],
    ["Protection", "Protection settings", "Voltage / frequency, interface protection", "Client"],
  ],
};



export function InputBar({ list, small }) {
  const s = inputStats(list);
  if (!list.length) return null;
  return (
    <div className={"in-bar" + (small ? " small" : "")} title={`${s.done} / ${s.total} ${t("inProgress")}`}>
      <div className="in-bar-track">
        {["received", "partial", "requested"].map(k => s.c[k] > 0 && <i key={k} className={"st-" + k} style={{ width: (s.c[k] / Math.max(1, s.total)) * 100 + "%" }} />)}
      </div>
      <span>{s.done}/{s.total}</span>
    </div>
  );
}

function Row({ it, cats, actions, onMove, onDelete, open, setOpen }) {
  const [v, patch0, flush] = useRecord(it, async next => {
    await api.save("inputs", next);
    actions.refresh();
  }, 450);
  const patch = (o, now) => patch0(x => {
    const next = { ...x, ...o };
    if (o.status === "requested" && !next.requested) next.requested = todayIso();
    if ((o.status === "received" || o.status === "partial") && !next.received) next.received = todayIso();
    return next;
  }, now);
  const files = filesOf(v);
  const setFiles = list => {
    const seen = new Set();
    const added = list.filter(f => !files.some(x => x.path === f.path)).map(f => f.path);
    if (added.length) actions.guardInputFiles?.(added, { projectId: v.projectId, inputId: v.id });      // duplicates / jumps: only a warning, after the file is saved
    patch({ files: list.filter(f => !seen.has(f.path) && seen.add(f.path)).map(f => ({ path: f.path, added: f.added || Date.now() })), file: "" }, true);
  };
  // write a pending edit first, otherwise it would bring the deleted input back
  const drop = async () => { await flush(); onDelete([v.id]); };
  const due = v.status !== "received" && v.status !== "na" ? dueLabel(v.due) : { text: v.due ? fmtDate(v.due) : "", cls: "" };
  return (
    <>
      <div className={"in-row st-" + v.status + (open ? " open" : "")}>
        <select className={"in-st st-" + v.status} value={v.status} onChange={e => patch({ status: e.target.value }, true)}>
          {IN_ST.map(s => <option key={s} value={s}>{IN_ICON[s]} {t("in_" + s)}</option>)}
        </select>
        <div className="in-name">
          <input value={v.name || ""} title={v.name || ""} placeholder={t("inName")} onChange={e => patch({ name: e.target.value })} />
          {v.stds?.length > 0 && <span className="in-stds" title={t("isStds")}>{v.stds.map(x => <span key={x} className="badge">📚 {x}</span>)}</span>}
          {v.description && <ListView className="in-desc" text={v.description} max={open ? 0 : 8} onClick={() => setOpen(!open)} />}
        </div>
        <input value={v.provider || ""} placeholder="—" list="in-providers" onChange={e => patch({ provider: e.target.value })} />
        <input className="in-req" type="date" value={v.requested || ""} onChange={e => patch({ requested: e.target.value })} />
        <input className="in-rec" type="date" value={v.received || ""} onChange={e => patch({ received: e.target.value })} />
        <div className={"in-due " + due.cls}>
          <input type="date" value={v.due || ""} onChange={e => patch({ due: e.target.value })} />
          {due.cls && <em>{due.text}</em>}
        </div>
        <input className="in-rev" value={v.revision || ""} placeholder="—" onChange={e => patch({ revision: e.target.value })} />
        <div className="in-icons">
          {files.length > 0 && <button className="ghost" title={files.map(f => baseName(f.path)).join("\n")}
            onClick={() => (files.length === 1 ? api.sys.openPath(files[0].path) : setOpen(!open))}>📎{files.length > 1 ? <sub>{files.length}</sub> : null}</button>}
          {v.mail?.hmid && <button className="ghost" title={v.mail.subject} onClick={() => actions.tb({ type: "openMail", hmid: v.mail.hmid })}>✉️</button>}
          {v.notes && <button className="ghost" title={v.notes} onClick={() => setOpen(!open)}>📝</button>}
        </div>
        <button className="ghost in-del danger" title={t("inDel")} onClick={drop}>🗑</button>
        <button className="ghost in-more" title="…" onClick={() => setOpen(!open)}>{open ? "▴" : "▾"}</button>
      </div>
      {open && (
        <div className="in-detail">
          <label>{t("inCategory")}<input list="in-cats" value={v.category || ""} onChange={e => patch({ category: e.target.value })} /></label>
          <label>{t("inRequestedOn")}<input type="date" value={v.requested || ""} onChange={e => patch({ requested: e.target.value })} /></label>
          <label>{t("inReceivedOn")}<input type="date" value={v.received || ""} onChange={e => patch({ received: e.target.value })} /></label>
          <label className="wide">{t("inDesc")}<ListText value={v.description} onChange={x => patch({ description: x })} placeholder={t("inDescHint")} /></label>
          <label className="wide">{t("inNotes")}<ListText value={v.notes} onChange={x => patch({ notes: x })} /></label>
          {(v.facts || []).length > 0 && (
            <div className="wide in-facts">
              <span className="in-files-h">{t("exFacts")} <em>{v.facts.length}</em></span>
              {v.facts.map((f, i) => (
                <div className="in-fact" key={i}>
                  <span>{keyLabel(f.key, getLang() === "en" ? "en" : "sk")}</span>
                  <b>{f.value} {f.unit}</b>
                  <small className="muted">{f.file}{f.page ? ` · ${t("exPage", { p: f.page })}` : ""}</small>
                  <button className="ghost sm" title={t("exFactDel")} onClick={() => patch({ facts: v.facts.filter((_, j) => j !== i) }, true)}>✕</button>
                </div>
              ))}
            </div>
          )}
          <div className="wide in-files">
            <span className="in-files-h">{t("inFiles")} <em>{files.length}</em></span>
            {files.map(f => (
              <div className="in-file" key={f.path}>
                <span className="fx">{fileIcon(f.path)}</span>
                <button className="link" title={f.path} onClick={() => api.sys.openPath(f.path)}>{baseName(f.path)}</button>
                {/\.pdf$/i.test(f.path) && <button className="ghost sm" title={t("exBtnHint")} onClick={() => actions.open("inputExtract", { path: f.path, inputId: v.id })}>🔎 {t("exBtn")}</button>}
                <button className="ghost sm" title={t("inReveal")} onClick={() => api.call("reveal_path", { p: f.path })}>📂</button>
                <button className="ghost sm" title={t("delete")} onClick={() => setFiles(files.filter(x => x.path !== f.path))}>✕</button>
              </div>
            ))}
            <div className="inline">
              <input placeholder={t("inPastePath")} onKeyDown={e => {
                const p = e.target.value.trim().replace(/^"|"$/g, "");
                if (e.key === "Enter" && p) {
                  setFiles([...files, { path: p }]);
                  e.target.value = "";
                }
              }} />
              <button className="primary" onClick={async () => { const fs = await api.call("pick_files", { def: files[0] ? files[0].path.replace(/[\\/][^\\/]*$/, "") : null }); if (fs?.length) setFiles([...files, ...fs.map(p => ({ path: p }))]); }}>＋ {t("inAddFiles")}</button>
            </div>
          </div>
          <div className="inline in-detail-actions">
            <button onClick={() => onMove(v, -1)}>↑ {t("inMoveUp")}</button>
            <button onClick={() => onMove(v, 1)}>↓ {t("inMoveDown")}</button>
            <span className="sp" />
            <button className="ghost danger" onClick={drop}>🗑 {t("delete")}</button>
          </div>
        </div>
      )}
    </>
  );
}

export function InputsPane({ data, actions, project }) {
  const all = useMemo(() => (data.inputs || []).filter(i => i.projectId === project.id).sort((a, b) => (a.order || 0) - (b.order || 0)), [data.inputs, project.id]);
  const [filter, setFilter] = useState("all");
  const [view, setView] = usePref("inputs-view2", "files");
  const [gsort, setGsort] = usePref("inputs-gsort", "order");
  const [gdir, setGdir] = usePref("inputs-gdir", "asc");
  const [q, setQ] = useState("");
  const [menu, setMenu] = useState(null);
  const [open, setOpen] = useState(null);
  const stats = inputStats(all);
  const lang = getLang() === "en" ? "en" : "sk";
  const tpls = data.docs?.["input-templates"] || [];

  const shown = all.filter(i => (filter === "all" || i.status === filter) &&
    (!q || `${i.name} ${i.description} ${i.provider} ${i.category} ${i.notes}`.toLowerCase().includes(q.toLowerCase())));
  const groups = [];
  for (const i of shown) {
    const c = i.category || t("inOther");
    let g = groups.find(x => x.c === c);
    if (!g) groups.push((g = { c, items: [] }));
    g.items.push(i);
  }
  // sorting applies to the groups only – inputs inside a group keep their own order
  {
    const st = g => inputStats(all.filter(i => (i.category || t("inOther")) === g.c));
    const cmp = { name: (a, b) => cmpText(a.c, b.c), progress: (a, b) => st(a).pct - st(b).pct, missing: (a, b) => (st(b).total - st(b).done) - (st(a).total - st(a).done),
      count: (a, b) => b.items.length - a.items.length }[gsort];
    if (cmp) groups.sort((a, b) => (gdir === "desc" ? -1 : 1) * cmp(a, b));
    else if (gdir === "desc") groups.reverse();
  }
  const cats = [...new Set(all.map(i => i.category).filter(Boolean))];
  const providers = [...new Set((data.inputs || []).map(i => i.provider).filter(Boolean))];
  const maxOrder = () => Math.max(0, ...all.map(i => i.order || 0));

  // a new input goes into the given group (top button: the group you used last), its detail opens right away
  const add = async category => {
    const cat = category ?? lastCat ?? "";
    const n = await api.save("inputs", { projectId: project.id, category: cat, name: "", status: "missing", order: maxOrder() + 1 });
    if (category !== undefined) setLastCat(category);
    await actions.refresh();
    setOpen(n.id);
  };
  const [lastCat, setLastCat] = useState(undefined);
  const [renaming, setRenaming] = useState(null);
  const [tm, setTm] = useState(null);
  const [scan, setScan] = useState(false);
  // rename a whole group = change the category of all its inputs
  const renameGroup = async (from, to) => {
    setRenaming(null);
    const name = (to || "").trim();
    const oldCat = from === t("inOther") ? "" : from;
    if (name === oldCat) return;
    await api.upsert("inputs", all.filter(i => (i.category || "") === oldCat).map(i => ({ id: i.id, category: name })));
    actions.refresh();
  };
  const newGroup = async () => {
    const name = t("inNewGroup") + " " + (cats.length + 1);
    const n = await api.save("inputs", { projectId: project.id, category: name, name: "", status: "missing", order: maxOrder() + 1 });
    await actions.refresh();
    setRenaming(name);
    setOpen(n.id);
  };
  const applyTpl = async rows => {
    let o = maxOrder();
    const have = new Set(all.map(i => (i.category + "|" + i.name).toLowerCase()));
    const items = rows.filter(r => !have.has((r[0] + "|" + r[1]).toLowerCase()))
      .map(r => ({ projectId: project.id, category: r[0], name: r[1], description: r[2] || "", provider: r[3] || "", status: "missing", order: ++o }));
    if (items.length) await api.upsert("inputs", items);
    setMenu(null);
    actions.refresh();
  };
  const saveTpl = async () => {
    const name = (document.getElementById("tpl-name")?.value || "").trim() || project.name;
    const rows = all.map(i => [i.category || "", i.name || "", i.description || "", i.provider || ""]);
    await api.writeDoc("input-templates", [...tpls.filter(x => x.name !== name), { name, rows }]);
    setMenu(null);
    actions.refresh();
    actions.toast("✓ " + name);
  };
  // deleted inputs go to the trash (toast with Undo); attached files stay on disk
  const del = async ids => { await api.remove("inputs", ids); actions.refresh(); };
  const delGroup = async g => {
    const ids = all.filter(i => (i.category || t("inOther")) === g).map(i => i.id);
    if (await ask(t("inDelGroupQ", { g, n: ids.length }))) del(ids);
  };
  const delAll = async () => {
    setMenu(null);
    if (await ask(t("inDelAllQ", { n: all.length }))) del(all.map(i => i.id));
  };
  const move = async (it, dir) => {
    const sib = all.filter(i => (i.category || "") === (it.category || ""));
    const k = sib.findIndex(i => i.id === it.id);
    const other = sib[k + dir];
    if (!other) return;
    await api.upsert("inputs", [{ id: it.id, order: other.order || 0 }, { id: other.id, order: it.order || 0 }]);
    actions.refresh();
  };
  const toRequest = all.filter(i => i.status === "missing" || i.status === "partial" || i.status === "requested");
  const byProv = {};
  for (const i of toRequest) (byProv[i.provider || "—"] ||= []).push(i);
  const request = async prov => {
    setMenu(null);
    const list = byProv[prov] || [];
    if (!list.length) return actions.toast(t("inNoMissing"));
    const body = [t("inMailHello"), "", t("inMailIntro", { project: project.name }), "",
      ...list.map((i, n) => `${n + 1}. ${i.name}${i.description ? " – " + i.description : ""}${i.status === "partial" && i.notes ? ` (${i.notes})` : ""}`),
      "", t("inMailThanks")].join("\n");
    const subject = t("inMailSubject", { project: project.name });
    const r = await actions.tb({ type: "compose", to: prov.includes("@") ? [prov] : [], subject, body });
    if (r?.connected) {
      const today = todayIso();
      await api.upsert("inputs", list.filter(i => i.status === "missing").map(i => ({ id: i.id, status: "requested", requested: i.requested || today })));
      actions.refresh();
      actions.toast(t("inMailMarked"));
    } else {
      try {
        await navigator.clipboard.writeText(subject + "\n\n" + body);
      } catch (e) {
        /* clipboard blocked */
      }
      actions.toast(t("inMailCopied"));
    }
  };
  const exportX = async ids => {
    setMenu(null);
    const name = ids.length > 1 ? `${t("inputs")} ${todayIso()}` : `${project.name} – ${t("inputs").toLowerCase()} ${todayIso()}`;
    try {
      const spec = inputsSpec(ids.map(id => data.projects.find(p => p.id === id)), data.inputs || [], lang !== "en", todayIso());
      // Excel comes from the app's own writer (dropdowns, status colours, links); the spec is the preview and the PDF
      const path = await exportSheets(name, spec, { xlsx: () => api.call("export_inputs", { projectIds: ids, fileName: name }) });
      if (path) actions.toast(`✓ ${t("inExported")}`, { label: t("inOpenFile"), fn: () => api.sys.openPath(path) });
    } catch (e) {
      actions.toast("⚠ " + errText(e));
    }
  };
  const allIds = data.projects.filter(p => (data.inputs || []).some(i => i.projectId === p.id)).sort((a, b) => a.name.localeCompare(b.name)).map(p => p.id);

  return (
    <div className="inputs" onClick={() => menu && setMenu(null)}>
      <datalist id="in-cats">{cats.map(c => <option key={c} value={c} />)}</datalist>
      <datalist id="in-providers">{providers.map(c => <option key={c} value={c} />)}</datalist>
      <div className="in-top">
        <ViewSort views={[{ id: "files", icon: "📁", label: t("inFiles") }, { id: "list", icon: "☰", label: t("vList") }, { id: "grid", icon: "▦", label: t("vGrid") }]} view={view} setView={setView}
          sorts={view === "files" ? null : [{ id: "order", label: t("inGroups") + ": " + t("sOrder").toLowerCase() }, { id: "name", label: t("inGroups") + ": " + t("sName").toLowerCase() }, { id: "progress", label: t("inGroups") + ": " + t("sProgress").toLowerCase() }, { id: "missing", label: t("inGroups") + ": " + t("sMissing").toLowerCase() }, { id: "count", label: t("inGroups") + ": " + t("sCount").toLowerCase() }]}
          sort={gsort} setSort={setGsort} dir={gdir} setDir={setGdir} />
        <div className="in-progress">
          <b>{Math.round(stats.pct * 100)} %</b>
          <InputBar list={all} />
        </div>
        <div className="seg">
          <button className={filter === "all" ? "on" : ""} onClick={() => setFilter("all")}>{t("inAll")} {all.length}</button>
          {IN_ST.map(s => stats.c[s] > 0 && (
            <button key={s} className={(filter === s ? "on " : "") + "st-" + s} onClick={() => setFilter(s)}>{IN_ICON[s]} {t("in_" + s)} {stats.c[s]}</button>
          ))}
        </div>
        <input data-search className="in-q" value={q} placeholder={t("inFilter")} onChange={e => setQ(e.target.value)} />
        <span className="sp" />
        <button className="primary" onClick={() => add()}>{t("inAdd")}</button>
        <div className="menu-wrap" onClick={e => e.stopPropagation()}>
          <button onClick={() => setMenu(menu === "tpl" ? null : "tpl")}>📋 {t("inTemplate")} ▾</button>
          {menu === "tpl" && (
            <div className="menu">
              <button onClick={() => applyTpl(GENERIC[lang])}>⚡ {t("inGeneric")}</button>
              {UK_TPL.map(x => <button key={x.name} onClick={() => applyTpl(x.rows)}>🇬🇧 {x.name} <small>({x.rows.length})</small></button>)}
              {tpls.map(x => (
                <div className="menu-row" key={x.name}>
                  <button onClick={() => applyTpl(x.rows)}>📋 {x.name} <small>({x.rows.length})</small></button>
                  <button className="ghost" title={t("inDelTpl")} onClick={async () => { await api.writeDoc("input-templates", tpls.filter(y => y.name !== x.name)); actions.refresh(); }}>✕</button>
                </div>
              ))}
              <button onClick={() => (setMenu(null), setTm({}))}><Cog /> {t("tmManage")}</button>
              {all.length > 0 && <button className="danger" onClick={delAll}>🗑 {t("inDelAll")}</button>}
              <hr />
              <div className="menu-form">
                <input id="tpl-name" placeholder={t("inTplName")} defaultValue={project.framework || project.name} />
                <button disabled={!all.length} onClick={saveTpl}>💾 {t("inSaveTpl")}</button>
              </div>
            </div>
          )}
        </div>
        <div className="menu-wrap" onClick={e => e.stopPropagation()}>
          <button disabled={!toRequest.length} onClick={() => (Object.keys(byProv).length > 1 ? setMenu(menu === "req" ? null : "req") : request(Object.keys(byProv)[0]))}>{t("inRequest")}</button>
          {menu === "req" && (
            <div className="menu">
              <div className="menu-h">{t("inProviderPick")}</div>
              {Object.entries(byProv).map(([p, l]) => <button key={p} onClick={() => request(p)}>{p} <small>({l.length})</small></button>)}
            </div>
          )}
        </div>
        <Menu label="⋯" title={t("projMore")} align="right" items={[
          { label: "＋ " + t("inNewGroup"), onClick: newGroup },
          { label: "🔎 " + t("isBtn"), onClick: () => setScan(true) },
          { sep: true },
          { label: t("inExcel") + ": " + project.name, disabled: !all.length, onClick: () => exportX([project.id]) },
          { label: "📚 " + t("inExcelAll") + " (" + allIds.length + ")", disabled: !allIds.length, onClick: () => exportX(allIds) },
        ]} />
      </div>

      <InputChecks data={data} project={project} actions={actions} onOpen={id => { setView("list"); setOpen(id); }} />
      {scan && <ScanInputs project={project} inputs={all} cats={[...new Set(all.map(i => i.category).filter(Boolean))]} actions={actions} close={() => setScan(false)} />}
      {tm && <TemplateManager builtin={[...UK_TPL.map(x => ({ ...x, name: "UK " + x.name })), { name: t("inGeneric"), rows: GENERIC[lang] }]} own={tpls} actions={actions} close={() => setTm(null)} startWith={tm.start} />}
      {view === "files" ? <InputFiles list={all} onDelete={del} onExtract={(path, inputId) => actions.open("inputExtract", { path, inputId })} /> : view === "grid" && all.length ? (
        <div className="in-grid">
          {groups.map(g => {
            const gs = inputStats(all.filter(i => (i.category || t("inOther")) === g.c));
            return (
              <section className="panel in-card" key={g.c}>
                <h2>{g.c} <em>{gs.done}/{gs.total}</em><span className="sp" /><button className="ghost sm" title={t("inAdd")} onClick={() => { setView("list"); add(g.c === t("inOther") ? "" : g.c); }}>＋</button><button className="ghost sm danger" title={t("inDelGroup")} onClick={() => delGroup(g.c)}>🗑</button></h2>
                <InputBar list={all.filter(i => (i.category || t("inOther")) === g.c)} small />
                <div className="in-card-list">
                  {g.items.map(i => (
                    <div key={i.id} className={"in-card-it st-" + i.status} title={i.description || ""} onClick={() => { setView("list"); setOpen(i.id); }}>
                      <span className={"in-dot st-" + i.status}>{IN_ICON[i.status]}</span>
                      <span className="in-card-n">{i.name || "—"}</span>
                      {filesOf(i).length > 0 && <small>📎{filesOf(i).length}</small>}
                      <button className="ghost sm danger in-card-del" title={t("inDel")} onClick={e => { e.stopPropagation(); del([i.id]); }}>✕</button>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      ) : !all.length ? (
        <div className="empty big">
          <img src="./cat.svg" alt="" />
          <p>{t("inEmpty")}</p>
          <div className="inline">
            {UK_TPL.map(x => <button key={x.name} className="primary" onClick={() => applyTpl(x.rows)}>UK · {x.name} ({x.rows.length})</button>)}
            <button onClick={() => applyTpl(GENERIC[lang])}>⚡ {t("inGeneric")}</button>
            {tpls.map(x => <button key={x.name} onClick={() => applyTpl(x.rows)}>📋 {x.name}</button>)}
            <button onClick={() => add("")}>{t("inAdd")}</button>
          </div>
        </div>
      ) : (
        <div className="in-table">
          <div className="in-row in-head">
            <span>{t("status") || "Stav"}</span><span>{t("inName")}</span><span>{t("inProvider")}</span><span className="in-req">{t("inRequestedOn")}</span>
            <span className="in-rec">{t("inReceivedOn")}</span><span>{t("inDue")}</span><span>{t("inRev")}</span><span /><span /><span />
          </div>
          {groups.map(g => {
            const gs = inputStats(all.filter(i => (i.category || t("inOther")) === g.c));
            return (
              <div className="in-group" key={g.c}>
                <div className="in-gh">
                  {renaming === g.c ? (
                    <input className="in-gh-in" autoFocus defaultValue={g.c === t("inOther") ? "" : g.c} placeholder={t("inGroupName")}
                      onBlur={e => renameGroup(g.c, e.target.value)} onKeyDown={e => { if (e.key === "Enter") e.target.blur(); if (e.key === "Escape") setRenaming(null); }} />
                  ) : (
                    <b className="in-gh-name" title={t("rename")} onClick={() => setRenaming(g.c)}>{g.c} <span><Pen size={12} /></span></b>
                  )}
                  <small>{gs.done}/{gs.total}</small>
                  <button className="ghost sm" title={t("inAdd")} onClick={() => add(g.c === t("inOther") ? "" : g.c)}>＋</button>
                  <button className="ghost sm danger" title={t("inDelGroup")} onClick={() => delGroup(g.c)}>🗑</button>
                </div>
                {g.items.map(i => <Row key={i.id} it={i} cats={cats} actions={actions} onMove={move} onDelete={del} open={open === i.id} setOpen={o => setOpen(o ? i.id : null)} />)}
              </div>
            );
          })}
          {!shown.length && <Empty title={t("em_filter_t")} hint={t("em_filter_h")} actions={[{ label: "✕ " + t("em_filterClear"), onClick: () => { setFilter("all"); setQ(""); } }]} />}
        </div>
      )}
    </div>
  );
}
