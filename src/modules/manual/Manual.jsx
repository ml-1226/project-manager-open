// Documentation page: chapters contributed by the modules (module.manual = [{ order, id, title, md }]).
import React, { useEffect, useMemo, useRef, useState } from "react";
import { t, getLang } from "../../core/i18n.js";
import { registry } from "../../core/registry.js";
import { usePref } from "../../core/ui.jsx";
import Markdown, { slug } from "../../core/Markdown.jsx";

export default function Manual() {
  // English: mdEn / titleEn when the chapter has them, else the Slovak text
  const en = getLang() === "en";
  const chapters = useMemo(() => registry.manual.map(c => (en ? { ...c, md: c.mdEn || c.md, title: c.titleEn || c.title } : c)), [en]);
  const [cur, setCur] = usePref("manual-cur", chapters[0]?.id || "");
  const [q, setQ] = useState("");
  const body = useRef(null);
  const ch = chapters.find(c => c.id === cur) || chapters[0];
  const hits = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return null;
    return chapters.flatMap(c => {
      const lines = c.md.split("\n");
      let head = c.title;
      const out = [];
      for (const l of lines) {
        const h = l.match(/^#{1,4}\s+(.*)$/);
        if (h) head = h[1];
        if (l.toLowerCase().includes(s) && out.length < 4) out.push({ c, head, line: l.replace(/[#*`|>]/g, "").trim() });
      }
      return out;
    });
  }, [q, chapters]);
  const heads = ch ? ch.md.split("\n").filter(l => /^###\s/.test(l)).map(l => l.replace(/^###\s+/, "")) : [];
  useEffect(() => { body.current?.scrollTo?.(0, 0); }, [cur]);
  const go = (c, head) => {
    setCur(c.id);
    setQ("");
    setTimeout(() => document.getElementById("man-" + slug(head))?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  };
  return (
    <div className="page manual">
      <div className="page-head"><h1>{t("manual")}</h1><span className="sp" /><input data-search value={q} placeholder={t("manSearch")} onChange={e => setQ(e.target.value)} /></div>
      <div className="man-grid">
        <aside className="man-toc">
          {chapters.map(c => (
            <div key={c.id}>
              <button className={"man-ch" + (c.id === ch?.id ? " on" : "")} onClick={() => setCur(c.id)}>{c.title}</button>
              {c.id === ch?.id && heads.length > 1 && <div className="man-heads">{heads.map(h => <button key={h} onClick={() => go(c, h)}>{h.replace(/[*`]/g, "")}</button>)}</div>}
            </div>
          ))}
        </aside>
        <article className="panel man-body" ref={body}>
          {hits ? (
            <div className="man-hits">
              <h2>{t("manResults", { n: hits.length })}</h2>
              {hits.map((h, i) => <button key={i} className="man-hit" onClick={() => go(h.c, h.head)}><b>{h.c.title} › {h.head}</b><small>{h.line}</small></button>)}
              {!hits.length && <p className="muted">{t("manNone")}</p>}
            </div>
          ) : ch ? <Markdown text={ch.md} idPrefix="man-" /> : null}
        </article>
      </div>
    </div>
  );
}
