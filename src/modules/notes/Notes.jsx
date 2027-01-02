import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { t, loc } from "../../core/i18n.js";
import { todayIso, fmtDay } from "../../core/util.js";
import { api } from "../../core/api.js";
import { registry } from "../../core/registry.js";
import Menu from "../../core/Menu.jsx";
import { Pen, Empty } from "../../core/ui.jsx";
import { ask, askText } from "../../core/dialog.jsx";

const GifPicker = lazy(() => import("../media/Picker.jsx"));

const readNote = id => api.readFile("notes", id, "md");
const saveNote = async (meta, text) => {
  const m = await api.save("notes", meta);
  await api.writeFile("notes", m.id, "md", text);
  return m;
};
const deleteNote = async id => {
  await api.remove("notes", id);
  await api.removeFile("notes", id, "md");
};


const TEMPLATES = () => ({
  empty: "",
  meeting: `# ${loc() === "sk-SK" ? "Zápis zo stretnutia" : "Meeting minutes"} – ${todayIso()}\n\n**${loc() === "sk-SK" ? "Účastníci" : "Attendees"}:** \n\n## ${loc() === "sk-SK" ? "Dohodnuté" : "Agreed"}\n- \n\n## ${loc() === "sk-SK" ? "Úlohy" : "Actions"}\n- [ ] \n\n## ${loc() === "sk-SK" ? "Otvorené otázky" : "Open questions"}\n- \n`,
  checklist: `# ${loc() === "sk-SK" ? "Checklist štúdie" : "Study checklist"}\n\n- [ ] ${loc() === "sk-SK" ? "Vstupné dáta (SLD, parametre meničov, transformátory)" : "Input data (SLD, inverter data, transformers)"}\n- [ ] PowerFactory model + PPC\n- [ ] Load flow / reactive capability (P-Q)\n- [ ] Voltage control Q(U), PF, Q setpoint\n- [ ] FRT (LVRT / HVRT)\n- [ ] Frequency response (LFSM-O/U, FSM)\n- [ ] Harmonics / power quality\n- [ ] RMS model validation\n- [ ] Report + ${loc() === "sk-SK" ? "kontrola" : "review"}\n`,
});

// Notes list + WYSIWYG editor (you write directly into the formatted text; stored as .md files)
const RichText = lazy(() => import("../media/RichText.jsx"));
export function NotesPane({ data, actions, projectId, initial }) {
  const notes = useMemo(() => data.notes.filter(n => projectId === undefined || n.projectId === projectId).sort((a, b) => b.updated - a.updated), [data.notes, projectId]);
  const [sel, setSel] = useState(initial || notes[0]?.id || "");
  const [text, setText] = useState(null);
  const [title, setTitle] = useState("");
  const [saved, setSaved] = useState("");
  const timer = useRef(null);
  const gifCb = useRef(null);
  const [gif, setGif] = useState(false);
  const cur = data.notes.find(n => n.id === sel);
  // free stickers of the note (stored with the note record, the .md stays plain text)
  const [floats, setFloats] = useState([]);
  const floatsRef = useRef([]);

  useEffect(() => {
    if (!sel) return;
    let live = true;
    setText(null);
    const f = data.notes.find(n => n.id === sel)?.floats || [];
    setFloats(f);
    floatsRef.current = f;
    readNote(sel).then(x => live && setText(x || ""));
    setTitle(data.notes.find(n => n.id === sel)?.title || "");
    return () => (live = false);
  }, [sel]); // eslint-disable-line

  const persist = (nt, nx) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      await saveNote({ ...cur, id: sel, title: nt || t("untitled"), floats: floatsRef.current }, nx);
      setSaved(new Date().toLocaleTimeString(loc(), { hour: "2-digit", minute: "2-digit" }));
      actions.refresh();
    }, 600);
  };
  const own = data.docs?.["note-templates"] || [];
  const [tplMgr, setTplMgr] = useState(false);
  const saveTpl = async () => {
    const name = await askText(t("ntTplNameQ"), title || t("untitled"));
    if (!name?.trim()) return;
    if (own.some(x => x.name === name.trim()) && !await ask(t("ntTplOverwrite", { n: name.trim() }))) return;
    await api.writeDoc("note-templates", [...own.filter(x => x.name !== name.trim()), { name: name.trim(), body: text ?? "" }]);
    await actions.refresh();
    actions.toast("✓ " + t("ntTplSaved", { n: name.trim() }));
  };
  const create = async (tpl, bodyArg) => {
    const body = bodyArg ?? TEMPLATES()[tpl] ?? "";
    const first = body.split("\n")[0].replace(/^#\s*/, "") || t("untitled");
    const m = await saveNote({ projectId: projectId || "", title: first }, body);
    await actions.refresh();
    setSel(m.id);
  };
  const pname = id => data.projects.find(p => p.id === id)?.name || "";
  // meeting minutes → tasks: every unchecked "- [ ] …" line becomes a task (once); "@12.12." or "@2026-12-12" = due date
  const toTasks = async () => {
    const lines = String(text || "").split("\n").map(l => l.match(/^\s*[-*]\s\[ \]\s+(.+?)\s*$/)).filter(Boolean).map(m => m[1]).filter(s => s.replace(/[@\s]/g, ""));
    const doneSet = new Set(cur?.taskLines || []);
    const todo = lines.filter(l => !doneSet.has(l));
    if (!todo.length) return actions.toast(lines.length ? t("ntToTasksDone") : t("ntToTasksNone"));
    if (!await ask(t("ntToTasksQ", { n: todo.length }))) return;
    const y = new Date().getFullYear();
    const due = l => { const a = l.match(/@(\d{4}-\d\d-\d\d)/); if (a) return a[1]; const b = l.match(/@(\d{1,2})\.(\d{1,2})\.(\d{4})?/); return b ? `${b[3] || y}-${String(b[2]).padStart(2, "0")}-${String(b[1]).padStart(2, "0")}` : ""; };
    await api.upsert("tasks", todo.map((l, i) => ({ title: l.replace(/@\S+/g, "").trim(), due: due(l), status: "todo", priority: 1, projectId: cur?.projectId || projectId || "", notes: "↳ " + (title || ""), order: Date.now() + i })));
    await api.save("notes", { id: sel, taskLines: [...doneSet, ...todo] });
    await actions.refresh();
    actions.toast("☑ " + t("ntToTasksOk", { n: todo.length }));
  };

  return (
    <div className="notes">
      <div className="notes-list">
        <div className="notes-new">
          <button className="primary" onClick={() => create("empty")}>+ {t("newNote")}</button>
          <Menu className="ghost" label={"📄 " + t("tplFrom") + " ▾"} items={() => [
            { label: t("tplMeeting"), onClick: () => create("meeting") },
            { label: t("tplChecklist"), onClick: () => create("checklist") },
            { head: t("ntOwnTpls") },
            ...(own.length ? own.map(x => ({ label: x.name, onClick: () => create("", x.body) })) : [{ label: t("ntNoOwn"), disabled: true }]),
            { sep: true },
            cur && { label: "💾 " + t("ntSaveTpl"), onClick: saveTpl },
            own.length > 0 && { label: <><Pen size={13} /> {t("ntManageTpls")}</>, onClick: () => setTplMgr(true) },
          ]} />
        </div>
        {notes.map(n => (
          <button key={n.id} className={"note-item" + (n.id === sel ? " on" : "")} onClick={() => setSel(n.id)}>
            <b>{n.title || t("untitled")}</b>
            <small>{fmtDay(n.updated)}{projectId === undefined && n.projectId ? ` · ${pname(n.projectId)}` : ""}{n.source === "thunderbird" ? " · ✉" : ""}</small>
          </button>
        ))}
        {!notes.length && <Empty title={t("em_notes_t")} hint={t("em_notes_h")} />}
      </div>
      {cur ? (
        <div className="note-ed">
          <div className="note-bar">
            <input className="note-title" value={title} onChange={e => { setTitle(e.target.value); persist(e.target.value, text ?? ""); }} />
            <span className="muted">{saved && `✓ ${t("saved")} ${saved}`}</span>
            <button className="ghost" title={t("ntToTasksHint")} onClick={() => toTasks()}>☑→</button>
            {actions.history && <button className="ghost" title={t("hiBtn") + " – " + t("hiText")} onClick={() => actions.history("notes", sel, "md")}>🕘</button>}
            <button className="ghost danger" title={t("delete")} onClick={async () => { if (await ask(t("deleteConfirm"))) { await deleteNote(sel); await actions.refresh(); setSel(""); } }}>🗑</button>
          </div>
          {text !== null && registry.textTools.filter(x => x.slot === "note").map(x => (
            <x.view key={x.module + x.order + sel} kind="note" id={sel} title={title} text={text} projectId={cur.projectId || ""} data={data} actions={actions}
              append={md => { const nx = (text ?? "").replace(/\s+$/, "") + (text ? "\n\n" : "") + md; setText(nx); persist(title, nx); }} />
          ))}
          <div className="note-body">
            {text === null ? null : (
              <Suspense fallback={null}>
                <RichText key={sel} value={text} data={data} actions={actions} onChange={md => { setText(md); persist(title, md); }}
                  floats={floats} onFloats={f => { setFloats(f); floatsRef.current = f; persist(title, text ?? ""); }}
                  onGif={cb => { gifCb.current = cb; setGif(true); }} />
              </Suspense>
            )}
          </div>
        </div>
      ) : null}
      {tplMgr && <NoteTplManager own={own} actions={actions} close={() => setTplMgr(false)} />}
      {gif && <Suspense fallback={null}><GifPicker data={data} refresh={actions.refresh} close={() => setGif(false)} onPick={id => { gifCb.current?.(id); setGif(false); }} /></Suspense>}
      {cur ? null : <div className="note-ed empty-big"><img src="./cat.svg" alt="" /><p>{t("notesHint")}</p><button className="primary" onClick={() => create("empty")}>+ {t("newNote")}</button></div>}
    </div>
  );
}

export function NotesView({ data, actions, route }) {
  const initial = route?.noteId;
  return (
    <div className="page page-full">
      <div className="page-head"><h1>{t("notes")}</h1></div>
      <NotesPane data={data} actions={actions} initial={initial} />
    </div>
  );
}

// project tab
export default function ProjectNotes({ data, actions, project, route }) {
  return <NotesPane data={data} actions={actions} projectId={project.id} initial={route.noteId} />;
}

// own note templates: rename / delete (stored in the doc "note-templates")
function NoteTplManager({ own, actions, close }) {
  const save = async list => { await api.writeDoc("note-templates", list); await actions.refresh(); };
  useEffect(() => { const k = e => e.key === "Escape" && close(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [close]);
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="modal" onMouseDown={e => e.stopPropagation()}>
        <div className="inline"><h2 style={{ margin: 0 }}>📄 {t("ntManageTpls")}</h2><span className="sp" /><button className="ghost" onClick={close}>✕</button></div>
        <small className="muted">{t("ntTplHint")}</small>
        {own.map((x, i) => (
          <div key={x.name + i} className="inline nowrap">
            <input defaultValue={x.name} onBlur={e => { const n = e.target.value.trim(); if (n && n !== x.name) save(own.map((y, j) => (j === i ? { ...y, name: n } : y))); }} />
            <button className="ghost danger" title={t("delete")} onClick={async () => await ask(t("deleteConfirm") + " „" + x.name + "“") && save(own.filter((_, j) => j !== i))}>🗑</button>
          </div>
        ))}
      </div>
    </div>
  );
}
