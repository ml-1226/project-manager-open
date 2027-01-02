// Scripting lessons in the block builder: a coach card above the program (current step, hint, "Show me", the step's button)
// and the list of lessons (welcome screen + menu). The state is tiny and lives in a pref: { id, marked: { lesson: [stepIds] }, done: { lesson: true } }.
import { errText } from "../../core/errors.js";
import React, { useEffect, useState } from "react";
import "./lessons.css";
import { t } from "../../core/i18n.js";
import { usePref } from "../../core/ui.jsx";
import { LESSONS, lessonById, progress, lessonCtx, sampleCsv } from "./lessons.js";

const pick = (o, lang) => (o && (o[lang] ?? o.sk)) || "";
const EMPTY = { id: null, marked: {}, done: {} };

/** state + actions of the lessons; `b` = what the builder gives: { program, defs, runState, dirty, file, lang, empty, use(program), reset(program), runNow, save, discardOk(), toast } */
export function useLessons(b) {
  const [st0, setSt] = usePref("blocks-lessons", EMPTY);
  const st = { ...EMPTY, ...st0 };
  const lesson = lessonById(st.id);
  const marked = (lesson && st.marked[lesson.id]) || [];
  const ctx = lesson ? lessonCtx({ program: b.program, defs: b.defs, runState: b.runState, dirty: b.dirty, file: b.file, manual: marked }) : null;
  const prog = lesson ? progress(lesson, ctx) : null;

  // the lesson is finished once every step is done – remember it (the coach then shows the end card)
  const finished = !!prog?.done;
  useEffect(() => { if (lesson && finished && !st.done[lesson.id]) setSt({ ...st, done: { ...st.done, [lesson.id]: true } }); }, [lesson?.id, finished]); // eslint-disable-line

  const start = async id => {
    const l = lessonById(id);
    if (!l) return;
    if (b.program.blocks.length && !(await b.discardOk())) return;
    b.reset();
    setSt({ ...st, id, marked: { ...st.marked, [id]: [] } });
  };
  const stop = () => setSt({ ...st, id: null });
  const mark = stepId => setSt({ ...st, marked: { ...st.marked, [lesson.id]: [...new Set([...marked, stepId])] } });
  const resetAll = () => setSt(EMPTY);
  const step = lesson && prog && prog.at >= 0 ? lesson.steps[prog.at] : null;
  const show = () => { if (step?.do) b.use(step.do(b.program, b.defs)); };
  const sample = async () => {
    try {
      const p = await window.pm.call("save_text", { name: "vzorka_napatie", ext: "csv", content: sampleCsv() });
      if (p) { b.toast("✓ " + p); mark(step.id); }
    } catch (e) { b.toast("⚠ " + errText(e)); }
  };
  const next = lesson ? LESSONS[LESSONS.findIndex(l => l.id === lesson.id) + 1] || null : null;
  return { st, lesson, prog, step, start, stop, mark, show, sample, resetAll, next, on: !!lesson };
}

export function LessonCoach({ L, b }) {
  const lang = b.lang;
  const { lesson, prog, step } = L;
  const [hint, setHint] = useState(false);
  useEffect(() => setHint(false), [step?.id, lesson?.id]);
  if (!lesson) return null;
  const total = lesson.steps.length;
  return (
    <section className={"bk-coach" + (prog.done ? " done" : "")} aria-label={t("lsTitle")}>
      <header>
        <b>🎓 {lesson.icon} {pick(lesson.name, lang)}</b>
        <span className="bk-coach-dots" aria-hidden="true">{lesson.steps.map((s, i) => <i key={s.id} className={prog.flags[i] ? "on" : i === prog.at ? "cur" : ""} />)}</span>
        <span className="sp" />
        <button className="ghost sm" onClick={L.stop}>✕ {t("lsEnd")}</button>
      </header>
      {prog.done ? (
        <div className="bk-coach-body" role="status">
          <p><b>🎉 {t("lsFinished")}</b> {t("lsFinishedSub")}</p>
          <div className="inline">
            {L.next && <button className="primary" onClick={() => L.start(L.next.id)}>{L.next.icon} {t("lsNextLesson")}: {pick(L.next.name, lang)}</button>}
            <button onClick={L.stop}>{t("lsClose")}</button>
          </div>
        </div>
      ) : (
        <div className="bk-coach-body" role="status" aria-live="polite">
          {prog.at === 0 && <p className="muted">{pick(lesson.intro, lang)}</p>}
          <p className="bk-coach-step"><span className="bk-coach-n">{t("lsStepN", { n: prog.at + 1, m: total })}</span> {pick(step.text, lang)}</p>
          {hint && step.hint && <p className="bk-coach-hint">💡 {pick(step.hint, lang)}</p>}
          <div className="inline">
            {step.act === "run" && <button className="primary" onClick={b.runNow} disabled={b.empty}>▶ {t("bkRun")}</button>}
            {step.act === "save" && <button className="primary" onClick={b.save} disabled={b.empty}>💾 {t("bkSave")}</button>}
            {step.act === "sample" && <button className="primary" onClick={L.sample}>📄 {t("lsSample")}</button>}
            {step.act === "sample" && <button onClick={() => L.mark(step.id)}>{t("lsOwnCsv")}</button>}
            {step.act === "next" && <button className="primary" onClick={() => L.mark(step.id)}>{t("lsNext")} →</button>}
            {step.do && <button onClick={L.show} title={t("lsShowHint")}>👀 {t("lsShow")}</button>}
            {step.hint && <button className="ghost" onClick={() => setHint(!hint)}>💡 {t("lsHint")}</button>}
            {!step.act?.match(/next|sample/) && <button className="ghost" onClick={() => L.mark(step.id)} title={t("lsSkipHint")}>{t("lsSkip")}</button>}
          </div>
        </div>
      )}
    </section>
  );
}

/** the list of lessons (welcome screen) */
export function LessonList({ L, lang }) {
  const doneN = LESSONS.filter(l => L.st.done[l.id]).length;
  return (
    <div className="bk-lessons">
      <div className="inline">
        <b>🎓 {t("lsTitle")}</b>
        <small className="muted">{t("lsSub")} · {doneN}/{LESSONS.length}</small>
        <span className="sp" />
        {doneN > 0 && <button className="ghost sm" onClick={L.resetAll}>{t("lsResetAll")}</button>}
      </div>
      <div className="bk-recipes">
        {LESSONS.map((l, i) => (
          <button key={l.id} className={"bk-recipe bk-lesson" + (L.st.done[l.id] ? " done" : "")} onClick={() => L.start(l.id)}>
            <span className="bk-ic big">{L.st.done[l.id] ? "✅" : l.icon}</span>
            <span className="bk-tx"><b>{i + 1}. {pick(l.name, lang)}</b><small>{pick(l.desc, lang)} · {t("lsMin", { n: l.min })}</small></span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** entries of the "⋯" menu */
export const lessonMenu = (L, lang) => [
  { head: "🎓 " + t("lsTitle") },
  ...LESSONS.map((l, i) => ({ label: `${L.st.done[l.id] ? "✓" : l.icon} ${i + 1}. ${pick(l.name, lang)}`, hint: t("lsMin", { n: l.min }), onClick: () => L.start(l.id) })),
  ...(L.on ? [{ label: "✕ " + t("lsEnd"), onClick: L.stop }] : []),
];
