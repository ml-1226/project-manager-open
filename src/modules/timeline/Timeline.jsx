import React, { useEffect, useMemo, useRef, useState } from "react";
import { t, loc } from "../../core/i18n.js";
import { DAY, isoDay, todayIso, fmtDate } from "../../core/util.js";
import { registry } from "../../core/registry.js";
import { ProjectMark } from "../../core/ProjectMark.jsx";
import { Empty } from "../../core/ui.jsx";

const startOfWeek = ms => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return +d - ((d.getDay() + 6) % 7) * DAY;
};
const weekNo = ms => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const w1 = new Date(d.getFullYear(), 0, 4);
  return 1 + Math.round(((d - w1) / DAY - 3 + ((w1.getDay() + 6) % 7)) / 7);
};
const dayMs = iso => +new Date(iso + "T12:00:00");

export default function Timeline({ data, actions }) {
  const [weeks, setWeeks] = useState(8);
  const [shift, setShift] = useState(0);
  const kindDefs = Object.entries(registry.timelineKinds).sort((x, y) => (x[1].order ?? 50) - (y[1].order ?? 50));
  const [off, setOff] = useState({});
  const kinds = Object.fromEntries(kindDefs.map(([k]) => [k, !off[k]]));
  const setKinds = f => setOff(o => {
    const next = f(kinds);
    return Object.fromEntries(Object.keys(next).map(k => [k, !next[k]]));
  });
  const body = useRef(null);
  const [trackW, setTrackW] = useState(900);
  useEffect(() => {
    const ro = new ResizeObserver(() => body.current && setTrackW(Math.max(200, body.current.querySelector(".tl-track")?.clientWidth || body.current.clientWidth - 210)));
    body.current && ro.observe(body.current);
    return () => ro.disconnect();
  }, []);
  const start = startOfWeek(Date.now()) + (shift - 1) * 7 * DAY;
  const end = start + weeks * 7 * DAY;
  const pos = ms => ((ms - start) / (end - start)) * 100;
  const inRange = ms => ms >= start && ms < end;

  const rows = useMemo(() => {
    const list = data.projects.filter(p => p.status !== "done").map(p => ({ p, items: [] }));
    const none = { p: { id: "", name: t("noProject"), color: "#94a3b8" }, items: [] };
    const rowOf = id => list.find(r => r.p.id === id) || (data.projects.some(p => p.id === id) ? null : none);
    // every module contributes its dated items (module.timeline)
    for (const it of registry.timeline(data)) {
      const row = rowOf(it.projectId);
      if (!row) continue;
      row.items.push({ ...it, at: it.at ?? dayMs(it.date), title: it.title || "—", go: () => (it.run ? it.run(actions) : it.route && actions.go(it.route)) });
    }
    const all = none.items.length ? [...list, none] : list;
    // stack items into lanes so labels never overlap
    return all.map(r => {
      const items = r.items.filter(i => kinds[i.k] && inRange(i.at)).sort((a, b) => a.at - b.at);
      const lanes = [];
      for (const i of items) {
        const x = (pos(i.at) / 100) * trackW - 7;
        const w = i.label ? Math.min(160, 26 + i.title.length * 6.4) : 16;
        let l = lanes.findIndex(right => right < x - 3);
        if (l < 0) l = lanes.push(0) - 1;
        lanes[l] = x + w;
        i.lane = l;
      }
      return { ...r, items, lanes: Math.max(1, lanes.length) };
    });
  }, [data, start, end, off, trackW]); // eslint-disable-line

  // the name column is as wide as the longest project name (+ dot, count, padding) – the same for every row, so the
  // weeks and the red "today" line start at the same point everywhere
  const nameW = useMemo(() => {
    const ctx = document.createElement("canvas").getContext("2d");
    ctx.font = `600 14px ${getComputedStyle(document.body).fontFamily || "sans-serif"}`;
    const w = Math.max(0, ...rows.map(r => ctx.measureText(r.p.name || "").width));
    return Math.round(Math.min(360, Math.max(120, w + 72)));
  }, [rows.map(r => r.p.name).join("|")]); // eslint-disable-line
  const weekCols = Array.from({ length: weeks }, (_, i) => start + i * 7 * DAY);
  // drag an item (task, milestone, event …) to another day – the module's move() saves it
  const [drag, setDrag] = useState(null); // { key, dx }
  const startDrag = (e, i, key) => {
    if (!i.move || e.button !== 0) return;
    const x0 = e.clientX;
    let dx = 0;
    const mv = ev => { dx = ev.clientX - x0; if (Math.abs(dx) > 4) setDrag({ key, dx }); };
    const up = async () => {
      removeEventListener("pointermove", mv);
      removeEventListener("pointerup", up);
      const days = Math.round((dx / trackW) * weeks * 7);
      setDrag(null);
      if (Math.abs(dx) <= 4) return i.go();
      if (days) {
        await i.move(isoDay(i.at + days * DAY), actions);
        actions.toast("📅 " + t("tlMoved", { n: (days > 0 ? "+" : "") + days }));
      }
    };
    addEventListener("pointermove", mv);
    addEventListener("pointerup", up);
  };
  const nowPos = pos(Date.now());
  const sym = Object.fromEntries(kindDefs.map(([k, v]) => [k, v.sym]));
  const lbl = Object.fromEntries(kindDefs.map(([k, v]) => [k, t(v.label)]));

  return (
    <div className="page">
      <div className="page-head">
        <h1>{t("timeline")}</h1>
        <div className="inline">
          {Object.keys(kinds).map(k => (
            <button key={k} className={"chip-btn" + (kinds[k] ? " on" : "")} onClick={() => setKinds(s => ({ ...s, [k]: !s[k] }))}>{sym[k]} {lbl[k]}</button>
          ))}
          <div className="seg">
            {[4, 8, 13].map(w => <button key={w} className={weeks === w ? "on" : ""} onClick={() => setWeeks(w)}>{w} {t("wk")}</button>)}
          </div>
          <div className="seg tl-nav">
            <button onClick={() => setShift(s => s - 1)} aria-label="‹">‹</button>
            <button onClick={() => setShift(0)}>{t("today")}</button>
            <button onClick={() => setShift(s => s + 1)} aria-label="›">›</button>
          </div>
        </div>
      </div>
      <div className="tl" style={{ "--tl-name": nameW + "px" }}>
        <div className="tl-head">
          <div className="tl-name" />
          <div className="tl-track">
            {weekCols.map(w => (
              <div key={w} className="tl-week" style={{ left: pos(w) + "%", width: 100 / weeks + "%" }}>
                <b>{t("wk")} {weekNo(w)}</b><small>{new Date(w).toLocaleDateString(loc(), { day: "numeric", month: "short" })}</small>
              </div>
            ))}
          </div>
        </div>
        <div className="tl-body" ref={body}>
          {rows.map(r => (
            <div className="tl-row" key={r.p.id || "none"}>
              <button className="tl-name" onClick={() => r.p.id && actions.go({ view: "project", projectId: r.p.id })}>
                <ProjectMark p={r.p} /><span>{r.p.name}</span><em>{r.items.length || ""}</em>
              </button>
              <div className="tl-track" style={{ height: Math.max(44, r.lanes * 19 + 14) }}>
                {weekCols.map(w => <div key={w} className="tl-grid" style={{ left: pos(w) + "%" }} />)}
                {nowPos >= 0 && nowPos <= 100 && <div className="tl-now" style={{ left: nowPos + "%" }} />}
                {/* dependencies (task "follows"): line from the predecessor to the task, red when it starts before it ends */}
                <svg className="tl-deps">{r.items.filter(i => i.after).map(i => {
                  const pr = r.items.find(j => j.id === i.after);
                  if (!pr) return null;
                  const x1 = (pos(pr.at) / 100) * trackW, x2 = (pos(i.at) / 100) * trackW, y1 = 15 + pr.lane * 19, y2 = 15 + i.lane * 19;
                  return <path key={i.id} d={`M${x1} ${y1} C${x1 + 24} ${y1}, ${x2 - 24} ${y2}, ${x2 - 8} ${y2}`} className={i.at < pr.at ? "bad" : ""} />;
                })}</svg>
                {r.items.map((i, n) => (
                  <button key={n} className={`tl-item k-${i.k}` + (i.done ? " done" : "") + (i.at < Date.now() - DAY && i.k !== "meet" ? " late" : "") + (i.move ? " movable" : "") + (drag?.key === r.p.id + n ? " dragging" : "")}
                    style={{ left: `calc(${pos(i.at)}% - 7px)`, top: 8 + i.lane * 19, color: i.color || r.p.color, transform: drag?.key === r.p.id + n ? `translateX(${drag.dx}px)` : undefined }}
                    title={`${fmtDate(isoDay(i.at))} · ${i.title}${i.move ? "\n" + t("calDragHint") : ""}`} onPointerDown={e => startDrag(e, i, r.p.id + n)} onClick={i.move ? undefined : i.go}>
                    <span>{sym[i.k]}</span>{i.label && <label>{i.title}</label>}
                  </button>
                ))}
              </div>
            </div>
          ))}
          {!rows.length && <Empty title={t("em_tl_t")} hint={t("em_tl_h")} actions={[{ label: "＋ " + t("newProject"), primary: true, onClick: () => actions.newProject() }]} />}
        </div>
      </div>
      <p className="muted tl-foot">{t("tlHelp")} · {todayIso()}</p>
    </div>
  );
}
