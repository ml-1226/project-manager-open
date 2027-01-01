import React, { useMemo, useState } from "react";
import { t } from "../../core/i18n.js";
import { parseQuick } from "./quick.js";
import { dueLabel, PCOL } from "../../core/util.js";
import { TagField } from "../../core/TagField.jsx";
import { ProjectMark } from "../../core/ProjectMark.jsx";

export default function QuickAdd({ data, actions, close, defaultProject }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [tags, setTags] = useState("");
  const projects = useMemo(() => data.projects.filter(p => p.status !== "done"), [data.projects]);
  const q = parseQuick(text, projects);
  const projectId = q.projectId || defaultProject || "";
  const pname = projects.find(p => p.id === projectId);
  const save = async keepOpen => {
    if (!q.title.trim() || busy) return;
    setBusy(true);
    await actions.saveTask({ title: q.title.trim(), projectId, priority: q.priority, due: q.due, status: "todo", notes: "", tags, order: Date.now() });
    setBusy(false);
    actions.toast(`✓ ${t("qaSaved")}: ${q.title.trim()}`);
    if (keepOpen) (setText(""), setTags(""));
    else close();
  };
  const dl = dueLabel(q.due);
  return (
    <div className="overlay" onMouseDown={close}>
      <div className="palette quick" onMouseDown={e => e.stopPropagation()}>
        <div className="palette-in">
          <span className="qa-plus">＋</span>
          <input autoFocus value={text} placeholder={t("qaPlaceholder")} onChange={e => setText(e.target.value)}
            onKeyDown={e => {
              if (e.key === "Escape") close();
              if (e.key === "Enter") save(e.shiftKey);
            }} />
          <kbd>Enter</kbd>
        </div>
        <div className="qa-chips">
          <span className={"chip" + (pname ? " on" : "")}>{pname ? <><ProjectMark p={pname} />{pname.name}</> : t("noProject")}</span>
          <span className={"chip" + (q.due ? " on " + dl.cls : "")}>📅 {q.due ? dl.text : t("due")}</span>
          <span className="chip on"><i style={{ background: PCOL[q.priority] }} />{t("p" + q.priority)}</span>
        </div>
        {q.title.trim().length > 2 && <TagField compact value={tags} onChange={setTags} data={data} kind="task" text={q.title} />}
        <div className="qa-help">{t("qaHelp")}</div>
      </div>
    </div>
  );
}
