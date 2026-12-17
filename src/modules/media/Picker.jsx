import React, { useEffect, useMemo, useState } from "react";
import { t, getLang } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import { PACKS, useMediaUrl, toggleFav, markUsed, importFiles, importBlob, removeOwn, builtin } from "./media.js";
import { ask } from "../../core/dialog.jsx";

function Tile({ id, name, data, fav, onPick, onFav, onDel }) {
  const url = useMediaUrl(id, data);
  return (
    <div className="gif-tile" title={name}>
      <button className="gif-img" onClick={() => onPick(id, name)}>{url ? <img src={url} alt={name} loading="lazy" draggable={false} /> : <span>…</span>}</button>
      <button className={"gif-fav" + (fav ? " on" : "")} title={t("gifFav")} onClick={() => onFav(id)}>★</button>
      {onDel && <button className="gif-del" title={t("delete")} onClick={onDel}>✕</button>}
    </div>
  );
}

// GIF / sticker picker: favourites, recent, packs, own uploads; Ctrl+V pastes an image from the clipboard
export default function GifPicker({ data, onPick, close, refresh }) {
  const favs = data.docs?.["media-favs"] || [];
  const recent = data.docs?.["media-recent"] || [];
  const own = data.media || [];
  const [tab, setTab] = useState(favs.length ? "fav" : recent.length ? "recent" : "cat");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const lang = getLang() === "en" ? "en" : "sk";
  const reload = () => (refresh ? refresh() : null);

  const item = id => (id.startsWith("u:") ? (() => { const m = own.find(x => "u:" + x.id === id); return m && { id, name: m.name, tags: m.tags, own: m }; })() : builtin(id));
  const list = useMemo(() => {
    let l;
    if (q.trim()) {
      const s = q.toLowerCase();
      l = [...own.map(m => ({ id: "u:" + m.id, name: m.name, tags: m.tags, own: m })), ...PACKS.flatMap(p => p.items)]
        .filter(i => `${i.name} ${i.tags || ""}`.toLowerCase().includes(s));
    } else if (tab === "fav") l = favs.map(item).filter(Boolean);
    else if (tab === "recent") l = recent.map(item).filter(Boolean);
    else if (tab === "own") l = own.slice().reverse().map(m => ({ id: "u:" + m.id, name: m.name, tags: m.tags, own: m }));
    else l = PACKS.find(p => p.id === tab)?.items || [];
    return l;
  }, [q, tab, own.length, favs.join(), recent.join()]); // eslint-disable-line

  useEffect(() => {
    const onPaste = async e => {
      const f = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith("image/"))?.getAsFile();
      if (!f) return;
      e.preventDefault();
      setBusy(true);
      await importBlob(f);
      await reload();
      setTab("own");
      setBusy(false);
    };
    const onKey = e => e.key === "Escape" && close();
    addEventListener("paste", onPaste);
    addEventListener("keydown", onKey);
    return () => {
      removeEventListener("paste", onPaste);
      removeEventListener("keydown", onKey);
    };
  }, []); // eslint-disable-line

  const pick = async (id, name) => {
    onPick(id, name);
    markUsed(data, id).then(reload);
    close();
  };
  const add = async () => {
    const fs = await api.call("pick_files", { def: null });
    if (!fs?.length) return;
    setBusy(true);
    await importFiles(fs);
    await reload();
    setTab("own");
    setBusy(false);
  };
  const pack = PACKS.find(p => p.id === tab);
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="gif-pop" onMouseDown={e => e.stopPropagation()}>
        <div className="gif-head">
          <input autoFocus value={q} placeholder={t("gifSearch")} onChange={e => setQ(e.target.value)} />
          <button className="ghost" onClick={close}>✕</button>
        </div>
        <div className="gif-tabs">
          <button className={tab === "fav" && !q ? "on" : ""} onClick={() => (setQ(""), setTab("fav"))}>⭐ <span>{t("gifFavs")}</span></button>
          <button className={tab === "recent" && !q ? "on" : ""} onClick={() => (setQ(""), setTab("recent"))}>🕘 <span>{t("gifRecent")}</span></button>
          {PACKS.map(p => <button key={p.id} className={tab === p.id && !q ? "on" : ""} onClick={() => (setQ(""), setTab(p.id))}>{p.icon} <span>{p.name[lang]}</span></button>)}
          <button className={tab === "own" && !q ? "on" : ""} onClick={() => (setQ(""), setTab("own"))}>📁 <span>{t("gifOwn")}</span> {own.length > 0 && <em>{own.length}</em>}</button>
        </div>
        <div className="gif-grid">
          {list.map(i => (
            <Tile key={i.id} id={i.id} name={i.name} data={data} fav={favs.includes(i.id)} onPick={pick}
              onFav={id => toggleFav(data, id).then(reload)}
              onDel={i.own ? async () => { if (await ask(t("deleteConfirm"))) { await removeOwn(i.own); reload(); } } : null} />
          ))}
          {!list.length && <div className="empty gif-empty">{tab === "fav" ? t("gifNoFav") : tab === "own" ? t("gifNoOwn") : t("search_none")}</div>}
        </div>
        <div className="gif-foot">
          <button className="primary" disabled={busy} onClick={add}>{busy ? "…" : "＋ " + t("gifAdd")}</button>
          <span className="muted">{t("gifPaste")}</span>
          <span className="sp" />
          {pack && <small className="muted" title={pack.license}>{pack.license}</small>}
        </div>
      </div>
    </div>
  );
}

// small image used inside notes / sticky notes
export function MediaImg({ id, data, className, onRemove }) {
  const url = useMediaUrl(id, data);
  return (
    <span className={"media-img " + (className || "")}>
      {url && <img src={url} alt="" draggable={false} />}
      {onRemove && <button className="media-x" title="✕" onClick={onRemove}>✕</button>}
    </span>
  );
}
