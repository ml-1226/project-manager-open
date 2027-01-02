import React, { useMemo, useRef, useState } from "react";
import { t } from "../../core/i18n.js";
import { parseQuick } from "./quick.js";
import { parseQuickHours, parseQuickNote } from "./quickmulti.js";
import { dueLabel, PCOL, fmtDay } from "../../core/util.js";
import { api } from "../../core/api.js";
import { TagField } from "../../core/TagField.jsx";
import { ProjectMark } from "../../core/ProjectMark.jsx";

// One window for a task, a note and hours (Tab / Alt+1-3 switches). Notes and hours are offered only while their modules are on.
const MODES = ["task", "note", "hours"];

export default function QuickAdd({ data, actions, close, defaultProject, mode: start }) {
  const off = data.settings?.modulesOff || [];
  const modes = MODES.filter(m => m === "task" || (m === "note" && !off.includes("notes")) || (m === "hours" && !!actions.logTime));
  const [mode, setMode] = useState(modes.includes(start) ? start : "task");
  const [texts, setTexts] = useState({ task: "", note: "", hours: "" });
  const [extra, setExtra] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tags, setTags] = useState("");
  const box = useRef(null);
  const text = texts[mode];
  const setText = v => setTexts(x => ({ ...x, [mode]: v }));
  const projects = useMemo(() => data.projects.filter(p => p.status !== "done"), [data.projects]);
  const def = defaultProject || "";
  const q = mode === "task" ? parseQuick(text, projects) : null;
  const n = mode === "note" ? parseQuickNote(text, projects) : null;
  const h = mode === "hours" ? parseQuickHours(text, projects) : null;
  const projectId = (q || n || h).projectId || def;
  const pname = projects.find(p => p.id === projectId);
  const ready = mode === "task" ? !!q.title.trim() : mode === "note" ? !!n.title : !!h.hours;

  const switchTo = m => { setMode(m); setTimeout(() => box.current?.focus(), 0); };
  const cycle = dir => switchTo(modes[(modes.indexOf(mode) + dir + modes.length) % modes.length]);

  const save = async keepOpen => {
    if (!ready || busy) return;
    setBusy(true);
    try {
      if (mode === "task") {
        await actions.saveTask({ title: q.title.trim(), projectId, priority: q.priority, due: q.due, status: "todo", notes: "", tags, order: Date.now() });
        actions.toast(`✓ ${t("qaSaved")}: ${q.title.trim()}`);
      } else if (mode === "note") {
        const m = await api.save("notes", { projectId, title: n.title, updated: Date.now() });
        await api.writeFile("notes", m.id, "md", n.body);
        await actions.refresh();
        actions.toast(`✓ ${t("qaNoteSaved")}: ${n.title}`, { label: t("open"), fn: () => actions.go(projectId ? { view: "project", projectId, tab: "notes", noteId: m.id } : { view: "notes", noteId: m.id }) });
      } else {
        await api.save("time", { date: h.date, projectId, taskId: "", note: h.note, hours: h.hours, kind: extra ? "extra" : "scope", crState: "none", billable: true });
        await actions.refresh();
        actions.toast(`✓ ${t("qaHoursSaved", { h: h.hours })}${pname ? " · " + pname.name : ""}`);
      }
    } catch (e) {
      setBusy(false);
      actions.toast("⚠ " + String(e?.message || e));
      return;
    }
    setBusy(false);
    if (keepOpen) { setText(""); setTags(""); setTimeout(() => box.current?.focus(), 0); }
    else close();
  };
  const onKey = e => {
    if (e.key === "Escape") close();
    else if (e.key === "Tab" && modes.length > 1) { e.preventDefault(); cycle(e.shiftKey ? -1 : 1); }
    else if (e.altKey && /^[1-3]$/.test(e.key) && modes[Number(e.key) - 1]) { e.preventDefault(); switchTo(modes[Number(e.key) - 1]); }
    else if (e.key === "Enter" && !(mode === "note" && e.shiftKey)) { e.preventDefault(); save(e.shiftKey || e.ctrlKey); }
  };
  const dl = q ? dueLabel(q.due) : null;
  const props = { ref: box, autoFocus: true, value: text, placeholder: t("qaPh_" + mode), onChange: e => setText(e.target.value), onKeyDown: onKey };
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="palette quick" onMouseDown={e => e.stopPropagation()}>
        {modes.length > 1 && (
          <div className="seg qa-modes">
            {modes.map((m, i) => <button key={m} className={m === mode ? "on" : ""} title={`Alt+${i + 1}`} onClick={() => switchTo(m)}>{t("qaMode_" + m)}</button>)}
          </div>
        )}
        <div className="palette-in">
          <span className="qa-plus">＋</span>
          {mode === "note" ? <textarea className="qa-area" rows={3} {...props} /> : <input {...props} />}
          <kbd>Enter</kbd>
        </div>
        <div className="qa-chips">
          <span className={"chip" + (pname ? " on" : "")}>{pname ? <><ProjectMark p={pname} />{pname.name}</> : t("noProject")}</span>
          {mode === "task" && <>
            <span className={"chip" + (q.due ? " on " + dl.cls : "")}>📅 {q.due ? dl.text : t("due")}</span>
            <span className="chip on"><i style={{ background: PCOL[q.priority] }} />{t("p" + q.priority)}</span>
          </>}
          {mode === "hours" && <>
            <span className={"chip" + (h.hours ? " on" : "")}>⏱ {h.hours ? `${h.hours} h` : t("hrHours")}</span>
            <span className="chip on">📅 {fmtDay(new Date(h.date + "T12:00"))}</span>
            <button className={"chip qa-toggle" + (extra ? " on" : "")} onClick={() => { setExtra(x => !x); box.current?.focus(); }}>➕ {t("hrExtra")}</button>
          </>}
          {mode === "note" && n.title && <span className="chip on qa-title" title={n.title}>{n.title}</span>}
        </div>
        {mode === "task" && q.title.trim().length > 2 && <TagField compact value={tags} onChange={setTags} data={data} kind="task" text={q.title} />}
        <div className="qa-help">{t("qaHelp_" + mode)}{modes.length > 1 ? " · " + t("qaTab") : ""}</div>
      </div>
    </div>
  );
}
