// Block builder: compose a Python script from blocks, no code. The result is a normal .py in My library (with the
// program stored in its last line), so it shows up in Scripts with its form and runs like every other script.
// Own blocks: ⭐ Moje bloky (name, fields, Python template with ${field}) – stored in the doc "script-blocks".
// Right side = inspector with tabs: ▶ Run (inputs + run + log) · 📊 Data (sample file) · 🗺 Diagram (+ export) · 🐍 Code.
import { errText } from "../../core/errors.js";
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import "./blocks.css";
import { t, loc } from "../../core/i18n.js";
import { usePref } from "../../core/ui.jsx";
import Menu from "../../core/Menu.jsx";
import PathField from "../../core/PathField.jsx";
import { ask, askText } from "../../core/dialog.jsx";
import { api } from "../../core/api.js";
import { undoToast } from "../../core/undo.js";
import { mergeLib } from "./lib.js";
import BlocksRun from "./BlocksRun.jsx";
import { useAiReady, aiBlocksFor } from "./AiBits.jsx";
import ExplainBlock from "./ExplainBlock.jsx";
import ChangeAi from "./ChangeAi.jsx";
import { useLessons, LessonCoach, LessonList, lessonMenu } from "./Lessons.jsx";
import { flowSvg } from "./flow.js";
import { listShared, publishBlock, unpublishBlock } from "./shared.js";
import {
  BUILTIN, CATS, KINDS, ASKABLE, PARAM_TYPES, RECIPES, EXAMPLES, catOf, L, ident, defsMap, customToDef, emptyProgram, newBlock, insertBlock, removeBlock, moveBlock, updateBlock, cloneBlock, findBlock,
  locate, scopeAt, scopeEnd, renameVar, generate, readProgram, isBlockScript, summaryOf, previewCode, parsePreview, cmpJs, blockColumns, isExcelPath, PREVIEW_ROWS,
  pushHistory, undoHistory, redoHistory, emptyHistory, suggest, nextBlocks, COMMON,
} from "./blocks.js";

const Ctx = createContext(null);
let drag = null; // uid of the block being dragged
const DOC = "script-blocks";
const ep0 = p => (p.ph || "") + (p.def || "");
const flatten = list => list.flatMap(b => [b, ...flatten(b.children || [])]);
const slug = s => ident(s, "script").toLowerCase();
const isTyping = e => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) || e.target?.isContentEditable;
const TABS = [["run", "▶", "bkTabRun"], ["data", "📊", "bkTabData"], ["flow", "🗺", "bkTabFlow"], ["code", "🐍", "bkTabCode"]];

export default function Blocks({ data, actions, route, close }) {
  const lang = loc() === "sk-SK" ? "sk" : "en";
  const own = data.docs?.[DOC]?.blocks || [];
  const [sharedDir, setSharedDir] = usePref("blocks-shared", "");
  const [shared, setShared] = useState([]);
  const custom = useMemo(() => [...own, ...shared.filter(b => !own.some(o => o.id === b.id))], [own, shared]); // own blocks + the shared folder
  const [draft, setDraft] = usePref("blocks-draft", null);
  const [program, setProgramRaw] = useState(() => draft?.program || emptyProgram(""));
  const [file, setFile] = useState(draft?.file || null);
  const [dirty, setDirty] = useState(!!draft?.dirty);
  const [picker, setPicker] = useState(null);   // { parent, index } – where the picked block goes
  const [editor, setEditor] = useState(null);   // custom block being edited
  const [over, setOver] = useState(null);       // drop marker { uid, pos }
  const [lib, setLib] = useState([]);           // block scripts of My library
  const [tab, setTab] = usePref("blocks-tab", "run");
  const [fullCode, setFullCode] = usePref("blocks-full", false);
  const [wide, setWide] = usePref("blocks-wide", false);   // wider side panel (more room for the result)
  const [env, setEnv] = usePref("scripts-env", { python: "" });
  const [active, setActive] = useState(null); // the block being edited (target of a click in the data preview)
  const [pv, setPv] = useState(null);          // data preview: null | { busy } | { error } | { data }
  const [folded, setFolded] = useState(() => new Set()); // collapsed block cards
  const [runState, setRunState] = useState(null); // null | "ok" | "err" – how the last run ended
  const [steps, setSteps] = useState(null);  // intermediate results of the last run { uid: { n, v: { name: summary } } }
  const [go, setGo] = useState(0);             // ▶ in the header → the run tab starts a script without inputs

  // undo / redo: snapshots of the program tree (typing in one field = one step)
  const hist = useRef(emptyHistory());
  const progRef = useRef(program);
  progRef.current = program;
  const [, bump] = useState(0);

  const defs = useMemo(() => defsMap(custom, program), [custom, program]);
  const gen = useMemo(() => generate(program, defs, { lang }), [program, defs, lang]);
  const genDbg = useMemo(() => generate(program, defs, { lang, debug: true }), [program, defs, lang]);
  // step-by-step run (only built while the Run tab is open): the script stops after every top-level block
  const genStep = useMemo(() => (tab === "run" ? generate(program, defs, { lang, debug: true, step: true }) : null), [program, defs, lang, tab]);
  const stepList = useMemo(() => (genStep?.stepUids || []).map(uid => { const b = program.blocks.find(x => x.uid === uid); return { uid, name: b ? L(defs.get(b.type)?.name, lang) : "" }; }), [genStep, program, defs, lang]);
  const [paused, setPaused] = useState(null);     // uid of the block a step-by-step run waits after
  const warns = useMemo(() => { const m = {}; for (const w of gen.warnings) (m[w.uid] ||= []).push(w.msg); return m; }, [gen]);

  // ---- data preview of a sample file (read by the same Python helpers as the script)
  const flat = useMemo(() => flatten(program.blocks), [program.blocks]);
  const sample = program.sample || "";
  const pvSheet = flat.find(b => b.type === "readxlsx")?.vals.sheet || "";
  const pvDelim = flat.find(b => b.type === "readcsv")?.vals.delim || "auto";
  useEffect(() => {
    if (!sample) { setPv(null); return undefined; }
    let live = true, id = null, off = () => {};
    const evs = [];
    const check = () => {
      if (!live || !id) return;
      const mine = evs.filter(e => e.run === id);
      if (!mine.some(e => e.t === "exit")) return;
      const data = parsePreview(mine.filter(e => e.t === "out").map(e => e.line));
      setPv(data ? { data } : { error: mine.filter(e => e.t === "err").map(e => e.line).slice(-2).join(" ") || "?" });
      off();
    };
    const timer = setTimeout(() => {
      setPv({ busy: true });
      off = window.pm.on("script-event", ev => { evs.push(ev); check(); });
      window.pm.call("script_run", { python: env.python || "", code: previewCode({ path: sample, sheet: pvSheet, delim: pvDelim }), name: "pm_preview", args: [], cwd: null })
        .then(r => { id = r; check(); }).catch(e => live && setPv({ error: String(e) }));
    }, 350);
    return () => { live = false; clearTimeout(timer); off(); };
  }, [sample, pvSheet, pvDelim, env.python]); // eslint-disable-line
  const pvData = pv?.data || null;
  const activeB = active ? flat.find(b => b.uid === active) : null;
  const activeDef = activeB ? defs.get(activeB.type) : null;
  const hl = useMemo(() => {
    const strong = new Set(activeB ? blockColumns(activeDef, activeB) : []);
    const soft = new Set(activeB ? [] : flat.flatMap(b => blockColumns(defs.get(b.type), b)));
    let rowTest = null;
    if (pvData && activeB?.type === "filter") {
      const ci = pvData.cols.indexOf(String(activeB.vals.col ?? ""));
      if (ci >= 0) rowTest = r => cmpJs(r[ci], activeB.vals.op, activeB.vals.val);
    }
    return { strong, soft, rowTest };
  }, [flat, defs, activeB, activeDef, pvData]);

  const edit = (fn, tag = "") => {
    hist.current = pushHistory(hist.current, progRef.current, tag);
    setProgramRaw(fn); setDirty(true); setRunState(null); bump(x => x + 1);
  };
  const reset = (p, f = null, d = false) => { hist.current = emptyHistory(); setProgramRaw(p); setFile(f); setDirty(d); setFolded(new Set()); setActive(null); setSteps(null); bump(x => x + 1); };
  const undo = () => { const r = undoHistory(hist.current, progRef.current); if (!r) return; hist.current = r.h; setProgramRaw(r.program); setDirty(true); bump(x => x + 1); };
  const redo = () => { const r = redoHistory(hist.current, progRef.current); if (!r) return; hist.current = r.h; setProgramRaw(r.program); setDirty(true); bump(x => x + 1); };
  useEffect(() => { setDraft({ program, file, dirty }); }, [program, file, dirty]); // eslint-disable-line

  const loadLib = async () => {
    try { const r = await window.pm.call("script_lib_list", { folders: [] }); setLib(mergeLib(r?.scripts || []).filter(s => s.source === "library" && isBlockScript(s.content))); }
    catch { setLib([]); }
  };
  useEffect(() => { loadLib(); }, []);
  const loadShared = async () => {
    if (!sharedDir) return setShared([]);
    try { setShared(await listShared(sharedDir)); } catch { setShared([]); actions.toast("⚠ " + t("bkSharedErr")); }
  };
  useEffect(() => { loadShared(); }, [sharedDir]); // eslint-disable-line

  // open a script from My library (route.script = its id)
  const openScript = async s => {
    const r = readProgram(s.content);
    if (!r) return;
    if (r.edited && !(await ask(t("bkEditedQ")))) return;
    reset(r.program, s.file, false);
  };
  useEffect(() => {
    if (!route?.script) return;
    (async () => {
      const r = await window.pm.call("script_lib_list", { folders: [] });
      const s = mergeLib(r?.scripts || []).find(x => x.id === route.script);
      if (s && s.file !== file) await openScript(s);
    })().catch(() => {});
  }, [route?.script]); // eslint-disable-line

  // ---- saving
  const save = async () => {
    let name = program.name.trim();
    if (!name) { name = (await askText(t("bkNameQ"), ""))?.trim(); if (!name) return null; }
    const prog = { ...program, name };
    const code = generate(prog, defs, { lang }).code;
    let f = file || slug(name) + ".py";
    try {
      if (!file) {
        try { f = String(await window.pm.call("script_lib_save", { file: f, content: code, overwrite: false })).split(/[\\/]/).pop(); }
        catch { if (!(await ask(t("bkOverwrite", { file: f })))) return null; await window.pm.call("script_lib_save", { file: f, content: code, overwrite: true }); }
      } else await window.pm.call("script_lib_save", { file: f, content: code, overwrite: true });
    } catch (e) { actions.toast("⚠ " + errText(e)); return null; }
    setProgramRaw(prog); setFile(f); setDirty(false);
    actions.toast("✓ " + t("bkSaved") + ": " + f);
    loadLib();
    return f;
  };
  const openInScripts = async () => { const f = await save(); if (f) actions.go({ view: "scripts", script: "library:" + f }); };
  const runNow = () => { setTab("run"); setGo(x => x + 1); document.querySelector(".bk-side")?.scrollIntoView?.({ behavior: "smooth", block: "nearest" }); };
  const fresh = async () => {
    if (dirty && program.blocks.length && !(await ask(t("bkDiscardQ")))) return;
    reset(emptyProgram(""));
  };
  const useProgram = p => {
    hist.current = pushHistory(hist.current, progRef.current, "recipe");
    setProgramRaw(p); setDirty(true); setFolded(new Set()); bump(x => x + 1);
  };

  // ---- scripting lessons (coach card above the program)
  const lessons = useLessons({ program, defs, runState, dirty, file, lang, empty: program.blocks.length === 0, use: useProgram, runNow, save, toast: actions.toast,
    reset: () => reset(emptyProgram("")), discardOk: async () => !dirty || (await ask(t("bkDiscardQ"))) });

  // ---- custom blocks
  const saveCustom = async list => { await api.writeDoc(DOC, { blocks: list.filter(b => !b.shared) }); await actions.refresh?.(); };
  const saveBlock = async c => {
    if (c.shared) { await publishBlock(sharedDir, c); await loadShared(); return; }
    await saveCustom(own.some(x => x.id === c.id) ? own.map(x => (x.id === c.id ? c : x)) : [...own, c]);
  };
  const deleteCustom = async c => {
    if (!(await ask(t("bkDelBlockQ", { name: L(c.name, lang) })))) return;
    const nm = L(c.name, lang);
    if (c.shared) {
      await unpublishBlock(c._path).catch(e => actions.toast("⚠ " + errText(e)));
      await loadShared();
      undoToast(actions, "🗑 " + t("trDeleted", { n: nm }), t("trUndo"), nm, async () => { await window.pm.call("fs_untrash", { paths: [c._path] }); await loadShared(); });
      return;
    }
    await saveCustom(own.filter(x => x.id !== c.id));
    // the block is put back into the stored list as it is now (other blocks may have changed since)
    undoToast(actions, "🗑 " + t("trDeleted", { n: nm }), t("trUndo"), nm, async () => {
      const now = (await api.readDoc(DOC))?.blocks || [];
      await saveCustom(now.some(x => x.id === c.id) ? now : [...now, c]);
    });
  };
  const publish = async c => {
    try { await publishBlock(sharedDir, c); await loadShared(); actions.toast("✓ " + t("bkSharedPublished", { name: L(c.name, lang) })); }
    catch (e) { actions.toast("⚠ " + errText(e)); }
  };
  const pickShared = async () => { const d = await window.pm.pickFolder(sharedDir); if (d) setSharedDir(d); };
  const exportCustom = () => { navigator.clipboard?.writeText(JSON.stringify({ pmBlocks: 1, blocks: own })); actions.toast("✓ " + t("bkCopied")); };
  const importCustom = async () => {
    try {
      const j = JSON.parse(await navigator.clipboard.readText());
      const add = (j?.blocks || []).filter(b => b && b.name && Array.isArray(b.params) && typeof b.code === "string")
        .map(b => ({ ...b, id: custom.some(x => x.id === b.id) || !b.id ? "c_" + ident(b.name).toLowerCase() + "_" + Math.random().toString(36).slice(2, 6) : b.id, custom: undefined }));
      if (!add.length) throw new Error("none");
      await saveCustom([...own, ...add]);
      actions.toast("✓ " + t("bkImported", { n: add.length }));
    } catch { actions.toast("⚠ " + t("bkImportBad")); }
  };

  // ---- editing the tree
  const scopeFor = (parent, index) => {
    const list = parent ? findBlock(program.blocks, parent)?.children || [] : program.blocks;
    return index == null || index >= list.length ? scopeEnd(program, defs, parent) : scopeAt(program, defs, list[index].uid);
  };
  const addBlock = (def, target) => {
    const nb = newBlock(def, scopeFor(target.parent, target.index));
    edit(p => insertBlock(p, target.parent, target.index, nb));
    setPicker(null); setActive(nb.uid);
    // the new card scrolls into view and its first empty field is ready for typing
    setTimeout(() => {
      const el = document.getElementById("bk-" + nb.uid);
      el?.scrollIntoView?.({ block: "center", behavior: "smooth" });
      el?.querySelector?.("input:not([type=checkbox]):not([readonly]), textarea")?.focus?.({ preventScroll: true });
    }, 80);
  };
  const addType = (id, target) => { const d = defs.get(id); if (d) addBlock(d, target); };
  const jumpTo = uid => {
    const w = locate(program.blocks, uid);
    if (w?.parent) fold(w.parent, false);
    fold(uid, false); setActive(uid);
    setTimeout(() => document.getElementById("bk-" + uid)?.scrollIntoView?.({ block: "center", behavior: "smooth" }), 50);
  };
  const setVal = (b, def, k, v) => edit(p => {
    let q = updateBlock(p, b.uid, x => ({ vals: { ...x.vals, [k]: v } }));
    const patch = def.onChange?.({ ...b.vals, [k]: v }, k, scopeAt(q, defs, b.uid));
    return patch ? updateBlock(q, b.uid, x => ({ vals: { ...x.vals, ...patch } })) : q;
  }, "v:" + b.uid + ":" + k);
  const setAsk = (b, k, on) => edit(p => updateBlock(p, b.uid, x => ({ ask: { ...x.ask, [k]: on } })));
  const rename = (b, k, to) => edit(p => renameVar(p, defs, b.uid, k, to));
  const step = (b, d) => edit(p => { const w = locate(p.blocks, b.uid); return w ? moveBlock(p, b.uid, w.parent, w.index + (d > 0 ? 2 : -1)) : p; });
  const dup = b => edit(p => { const w = locate(p.blocks, b.uid); return w ? insertBlock(p, w.parent, w.index + 1, cloneBlock(b)) : p; });
  const del = b => edit(p => removeBlock(p, b.uid));
  const drop = (parent, index) => { if (drag) edit(p => moveBlock(p, drag, parent, index)); drag = null; setOver(null); };
  const toMyBlock = b => setEditor({ name: "", icon: "⭐", desc: "", params: [], code: String(b.vals.code || "") });
  const fold = (uid, on) => setFolded(s => { const n = new Set(s); if (on) n.add(uid); else n.delete(uid); return n; });
  // step-by-step run: show the block the run waits after (unfolded, in view)
  useEffect(() => {
    if (!paused) return undefined;
    fold(paused, false);
    const tm = setTimeout(() => document.getElementById("bk-" + paused)?.scrollIntoView?.({ block: "center", behavior: "smooth" }), 60);
    return () => clearTimeout(tm);
  }, [paused]); // eslint-disable-line
  const foldAll = on => setFolded(on ? new Set(flat.map(b => b.uid)) : new Set());

  // keyboard: Ctrl+Z / Ctrl+Y (not while typing in a field – the browser undoes the text there), "/" = add a block
  const keyRef = useRef(null);
  keyRef.current = e => {
    if (picker || editor) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && !isTyping(e) && (e.key === "z" || e.key === "Z")) { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    else if (mod && !isTyping(e) && (e.key === "y" || e.key === "Y")) { e.preventDefault(); redo(); }
    else if (e.key === "/" && !mod && !isTyping(e)) {
      e.preventDefault();
      const w = active ? locate(program.blocks, active) : null;
      setPicker(w ? { parent: w.parent, index: w.index + 1 } : { parent: null, index: null });
    }
  };
  useEffect(() => { const k = e => keyRef.current(e); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);

  // a click in the data preview fills the field of the block being edited
  const fill = (col, value) => {
    if (!activeB || !activeDef) return actions.toast("ℹ " + t("bkPvPick"));
    if (activeDef.params.some(p => p.k === "col" && p.type === "text")) {
      setVal(activeB, activeDef, "col", col);
      if (activeDef.id === "filter" && value !== undefined) setVal(activeB, activeDef, "val", value == null ? "" : String(value));
      return;
    }
    const ep = activeDef.params.find(p => p.type === "expr" && /row\[/.test(String(ep0(p))));
    if (ep) {
      const snip = `row[${JSON.stringify(col)}]`, cur = String(activeB.vals[ep.k] || "");
      if (!cur.trim() || cur === ep.def) setVal(activeB, activeDef, ep.k, snip);
      else { navigator.clipboard?.writeText(snip); actions.toast("⧉ " + t("bkPvCopied", { x: snip })); }
      return;
    }
    actions.toast("ℹ " + t("bkPvPick"));
  };
  const ctx = { addType, steps, paused, defs, program, warns, lang, setVal, setAsk, rename, step, dup, del, drop, over, setOver, pick: setPicker, toMyBlock, active, setActive, cols: pvData?.cols || [], folded, fold };
  const empty = program.blocks.length === 0;
  const status = empty ? null : gen.warnings.length ? "warn" : "ok";
  const kidsAll = flat.some(b => b.children?.length || defs.get(b.type)?.container) || flat.length > 2;

  return (
    <Ctx.Provider value={ctx}>
      <div className="page bk">
        <div className="bk-head">
          {close && <button className="ghost" title={t("bkBack")} onClick={close}>←</button>}
          <span className="bk-logo">🧩</span>
          <div className="bk-titlebox">
            <input className="bk-title" value={program.name} placeholder={t("bkNamePh")} spellCheck={false} onChange={e => edit(p => ({ ...p, name: e.target.value }), "name")} />
            <input className="bk-desc" value={program.desc || ""} placeholder={t("bkDescPh")} onChange={e => edit(p => ({ ...p, desc: e.target.value }), "desc")} />
          </div>
          {!empty && (dirty ? <span className="chip warn bk-state">● {t("bkUnsaved")}</span> : file ? <span className="chip ok bk-state" title={file}>✓ {t("bkSavedState")}</span> : null)}
          <span className="sp" />
          <span className="bk-hgroup">
            <button className="ghost bk-ic-btn" title={t("bkUndo") + " (Ctrl+Z)"} disabled={!hist.current.past.length} onClick={undo}>↶</button>
            <button className="ghost bk-ic-btn" title={t("bkRedo") + " (Ctrl+Y)"} disabled={!hist.current.future.length} onClick={redo}>↷</button>
          </span>
          <Menu className="ghost" label={"⭐ " + t("bkMine")} align="right" items={() => [
            ...(own.length ? own.map(c => ({ label: `${c.icon || "⭐"} ${L(c.name, lang)}`, hint: t("bkEditBlock"), onClick: () => setEditor(c) })) : [{ head: t("bkMineNone") }]),
            { sep: true },
            { label: "＋ " + t("bkNewCustom"), onClick: () => setEditor({ name: "", icon: "⭐", desc: "", params: [], code: "" }) },
            own.length > 0 && { label: "⧉ " + t("bkExport"), onClick: exportCustom },
            { label: "📋 " + t("bkImport"), onClick: importCustom },
            { sep: true },
            { head: "🔗 " + t("bkShared") },
            ...(sharedDir ? [
              { label: t("bkSharedN", { n: shared.length }), hint: sharedDir, disabled: true },
              ...own.slice(0, 12).map(c => ({ label: "↗ " + t("bkSharedPublish", { name: L(c.name, lang) }), onClick: () => publish(c) })),
              { label: "📂 " + t("bkSharedSet"), onClick: pickShared },
              { label: "✕ " + t("bkSharedOff"), onClick: () => setSharedDir("") },
            ] : [{ label: "📂 " + t("bkSharedSet"), hint: t("bkSharedHint"), onClick: pickShared }]),
          ]} />
          <Menu className="ghost bk-ic-btn" label="⋯" align="right" items={() => [
            { label: "＋ " + t("bkNew"), onClick: fresh },
            { label: "🔗 " + t("bkRunOpenSc"), onClick: openInScripts, disabled: empty },
            { sep: true },
            { head: t("bkOpen") },
            ...(lib.length ? lib.map(s => ({ label: `${s.parsed.meta.icon} ${s.parsed.meta.name}`, hint: s.file, onClick: () => openScript(s) })) : [{ label: t("bkOpenNone"), disabled: true }]),
            { sep: true },
            ...lessonMenu(lessons, lang),
          ]} />
          <button onClick={save} disabled={empty}>💾 {t("bkSave")}</button>
          <button className="primary" onClick={runNow} disabled={empty}>▶ {t("bkRun")}</button>
        </div>

        <div className={"bk-main" + (wide ? " wide" : "")}>
          <div className="bk-canvas">
            {lessons.on && <LessonCoach L={lessons} b={{ lang, runNow, save, empty }} />}
            {empty && lessons.on ? (
              <div className="bk-lesson-empty"><div className="inline"><button className="primary" onClick={() => setPicker({ parent: null, index: null })}>＋ {t("bkFirst")}</button><small className="muted">{t("bkSlash")}</small></div></div>
            ) : empty ? (
              <div className="bk-welcome">
                <h2>{t("bkWelcome")}</h2>
                <LessonList L={lessons} lang={lang} />
                <h3>{t("bkExamples")}</h3>
                <p className="muted">{t("bkExamplesSub")}</p>
                <div className="bk-recipes">
                  {EXAMPLES.map(r => (
                    <button key={r.id} className="bk-recipe" onClick={() => useProgram(r.build(defs, lang))}>
                      <span className="bk-ic big">{r.icon}</span>
                      <span className="bk-tx"><b>{L(r.name, lang)}</b><small>{L(r.desc, lang)}</small></span>
                    </button>
                  ))}
                </div>
                <p className="muted">{t("bkWelcomeSub")}</p>
                <div className="bk-recipes">
                  {RECIPES.map(r => (
                    <button key={r.id} className="bk-recipe" onClick={() => useProgram(r.build(defs, lang))}>
                      <span className="bk-ic big">{r.icon}</span>
                      <span className="bk-tx"><b>{L(r.name, lang)}</b><small>{L(r.desc, lang)}</small></span>
                    </button>
                  ))}
                </div>
                <Describe defs={defs} lang={lang} onUse={useProgram} />
                <div className="inline"><button onClick={() => setPicker({ parent: null, index: null })}>＋ {t("bkFirst")}</button><small className="muted">{t("bkSlash")}</small></div>
              </div>
            ) : (
              <div className={"bk-bar " + (status === "warn" ? "warn" : runState === "err" ? "bad" : "ok")}>
                {status === "warn" ? (
                  <>
                    <span className="bk-hint">⚠ <b>{t("bkHintFill")}</b> {gen.warnings[0].msg}{gen.warnings.length > 1 ? ` (+${gen.warnings.length - 1})` : ""}</span>
                    <button className="sm" onClick={() => jumpTo(gen.warnings[0].uid)}>{t("bkHintShow")}</button>
                  </>
                ) : runState === "err" ? (
                  <><span className="bk-hint">✗ <b>{t("bkHintFail")}</b></span><button className="sm" onClick={() => setTab("run")}>{t("bkHintWhy")}</button></>
                ) : runState === "ok" ? (
                  <span className="bk-hint">✓ <b>{t("bkHintDone")}</b> {steps && Object.keys(steps).length ? t("bkHintSteps") : ""}</span>
                ) : (
                  <><span className="bk-hint">✓ <b>{t("bkAllOk")}</b> {t("bkHintReady")}</span><button className="primary sm" onClick={runNow}>▶ {t("bkRun")}</button></>
                )}
                <span className="sp" />
                {flat.length > 4 && <button className="ghost sm" onClick={() => foldAll(folded.size < flat.length)}>{folded.size < flat.length ? "▸ " + t("bkFoldAll") : "▾ " + t("bkUnfoldAll")}</button>}
              </div>
            )}
            {!empty && <ChangeAi program={program} defs={defs} lang={lang} onUse={useProgram} toast={actions.toast} />}
            <BlockList list={program.blocks} parent={null} prefix="" />
          </div>

          <aside className="bk-side">
            <div className="bk-tabbar" role="tablist">
              {TABS.map(([id, ic, key]) => (
                <button key={id} role="tab" aria-selected={tab === id} className={"bk-tab" + (tab === id ? " on" : "")} onClick={() => setTab(id)}>
                  <span>{ic}</span> {t(key)}{id === "code" && status === "warn" ? " ⚠" : ""}
                </button>
              ))}
              <span className="sp" />
              <button className="ghost sm bk-widebtn" title={t(wide ? "bkPanelNarrow" : "bkPanelWide")} aria-label={t(wide ? "bkPanelNarrow" : "bkPanelWide")} aria-pressed={wide} onClick={() => setWide(!wide)}>{wide ? "⇥" : "⇤"}</button>
            </div>
            <div className="bk-tabbody">
              <div hidden={tab !== "run"}><BlocksRun onRunEnd={setRunState} debugCode={genDbg.code} stepCode={genStep?.code} stepList={stepList} onPause={setPaused} onSteps={setSteps} hasSteps={!!steps && Object.keys(steps).length > 0} code={gen.code} name={program.name} env={env} setEnv={setEnv} actions={actions} empty={empty} blocked={gen.warnings.length > 0} go={go} onOpenScripts={openInScripts} /></div>
              {tab === "data" && <DataPreview pv={pv} sample={sample} setSample={v => edit(p => ({ ...p, sample: v }))} hl={hl} target={activeB && activeDef ? activeDef : null} onFill={fill} />}
              {tab === "flow" && <FlowTab program={program} defs={defs} lang={lang} actions={actions} empty={empty} />}
              {tab === "code" && (
                <div className="bk-codebox">
                  {gen.warnings.length > 0 && <div className="bk-warns"><b>⚠ {t("bkWarn")}</b><ul>{gen.warnings.slice(0, 8).map((w, i) => <li key={i}>{w.msg}</li>)}</ul></div>}
                  <div className="inline">
                    <small className="muted">{empty ? "" : gen.inputs ? t("bkInputsN", { n: gen.inputs }) : t("bkNoInputs")}</small><span className="sp" />
                    <button className="ghost sm" title={t("bkCopy")} onClick={() => { navigator.clipboard?.writeText(gen.preview); actions.toast("✓ " + t("bkCopied")); }}>⧉ {t("bkCopy")}</button>
                    <button className="ghost sm" onClick={async () => { const p = await window.pm.call("save_text", { name: slug(program.name || "script"), ext: "py", content: gen.code }); if (p) actions.toast("✓ " + p); }}>⬇ .py</button>
                  </div>
                  <small className="muted">{t("bkCodeHint")}</small>
                  <pre className="sc-code bk-code">{fullCode ? gen.preview : gen.short}</pre>
                  <button className="ghost sm" onClick={() => setFullCode(!fullCode)}>{fullCode ? t("bkCodeShort") : t("bkCodeFull")}</button>
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
      <datalist id="bk-cols">{(pvData?.cols || []).map(c => <option key={c} value={c} />)}</datalist>
      {picker && <Picker custom={custom} lang={lang} onPick={d => addBlock(d, picker)} onClose={() => setPicker(null)}
        onNew={() => { setPicker(null); setEditor({ name: "", icon: "⭐", desc: "", params: [], code: "" }); }}
        onEdit={c => { setPicker(null); setEditor(c); }} onDelete={deleteCustom} />}
      {editor && <BlockEditor init={editor} lang={lang} onClose={() => setEditor(null)} onDelete={editor.id ? () => { deleteCustom(editor); setEditor(null); } : null}
        onSave={async c => { await saveBlock({ ...c, shared: editor.shared || undefined, _path: editor._path }); setEditor(null); }} />}
    </Ctx.Provider>
  );
}

// ------------------------------------------------------------------------------------------------ the program
function BlockList({ list, parent, prefix }) {
  const c = useContext(Ctx);
  const onOver = e => { if (drag) { e.preventDefault(); e.stopPropagation(); } };
  return (
    <div className="bk-list">
      {list.map((b, i) => (
        <React.Fragment key={b.uid}>
          {i > 0 && <Gap parent={parent} index={i} />}
          <BlockCard b={b} parent={parent} i={i} n={list.length} num={prefix ? `${prefix}.${i + 1}` : String(i + 1)} />
        </React.Fragment>
      ))}
      {(parent || list.length > 0) && <NextRow list={list} parent={parent} onOver={onOver} />}
    </div>
  );
}

// under the last block: what usually comes next (one click), or any other block
function NextRow({ list, parent, onOver }) {
  const c = useContext(Ctx);
  const parentType = parent ? findBlock(c.program.blocks, parent)?.type : null;
  const ids = nextBlocks(list[list.length - 1]?.type, parentType).filter(id => c.defs.has(id));
  return (
    <div className="bk-next" onDragOver={onOver} onDrop={e => { e.preventDefault(); e.stopPropagation(); c.drop(parent, null); }}>
      <span className="bk-next-l">{t(list.length ? "bkNext" : "bkStartWith")}</span>
      {ids.map(id => { const d = c.defs.get(id); return <button key={id} className="bk-next-b" title={L(d.desc, c.lang)} onClick={() => c.addType(id, { parent, index: null })}>{d.icon} {L(d.name, c.lang)}</button>; })}
      <button className="bk-next-b more" onClick={() => c.pick({ parent, index: null })}>＋ {t("bkOther")}</button>
    </div>
  );
}

// thin connector between two cards; hover shows ＋ (insert a block exactly here)
function Gap({ parent, index }) {
  const c = useContext(Ctx);
  return (
    <div className="bk-gap" onDragOver={e => { if (drag) { e.preventDefault(); e.stopPropagation(); } }} onDrop={e => { if (!drag) return; e.preventDefault(); e.stopPropagation(); c.drop(parent, index); }}>
      <button className="bk-gap-b" title={t("bkInsertHere")} onClick={() => c.pick({ parent, index })}>＋</button>
    </div>
  );
}

function BlockCard({ b, parent, i, n, num }) {
  const c = useContext(Ctx);
  const def = c.defs.get(b.type);
  const [what, setWhat] = useState(false);          // ❔ "What does it do?"
  const cat = catOf(def?.cat);
  const warns = c.warns[b.uid] || [];
  const scope = useMemo(() => scopeAt(c.program, c.defs, b.uid), [c.program, c.defs, b.uid]);
  const ov = c.over?.uid === b.uid ? c.over.pos : null;
  if (!def) return <div className="bk-card bad"><b>⚠ {b.type}</b><button className="ghost sm" onClick={() => c.del(b)}>🗑</button></div>;
  const closed = c.folded.has(b.uid);
  const onDragOver = e => {
    if (!drag || drag === b.uid) return;
    e.preventDefault(); e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    const pos = e.clientY < r.top + r.height / 2 ? "before" : "after";
    if (!c.over || c.over.uid !== b.uid || c.over.pos !== pos) c.setOver({ uid: b.uid, pos });
  };
  const onDrop = e => { if (!drag) return; e.preventDefault(); e.stopPropagation(); c.drop(parent, i + (ov === "after" ? 1 : 0)); };
  const outs = (def.params || []).filter(p => p.type === "out");
  const ins = (def.params || []).filter(p => p.type !== "out");
  const sum = summaryOf(def, b, c.lang);
  return (
    <section id={"bk-" + b.uid} className={"bk-card" + (warns.length ? " warn" : "") + (ov ? " over-" + ov : "") + (c.active === b.uid ? " active" : "") + (c.paused === b.uid ? " paused" : "") + (closed ? " closed" : "")} style={{ "--c": cat.color }} onDragOver={onDragOver} onDrop={onDrop}
      onFocusCapture={() => c.setActive(b.uid)} onMouseDownCapture={() => c.setActive(b.uid)}>
      <header className="bk-card-h">
        <span className="bk-grip" draggable="true" title={t("bkDrag")}
          onDragStart={e => { drag = b.uid; e.dataTransfer?.setData("text/plain", b.uid); if (e.dataTransfer) e.dataTransfer.effectAllowed = "move"; }}
          onDragEnd={() => { drag = null; c.setOver(null); }}>⠿</span>
        <span className="bk-num" title={t("bkStepNo", { n: num })}>{num}</span>
        <span className="bk-ic">{def.icon || "🧩"}</span>
        <button className="bk-ttl" title={L(def.desc, c.lang)} onClick={() => c.fold(b.uid, !closed)} aria-expanded={!closed}>
          <small className="bk-cat">{L(cat.name, c.lang)}</small>
          <b className="bk-nm">{L(def.name, c.lang)}</b>
          {sum && (closed || !ins.length) && <span className="bk-sum">{sum}</span>}
        </button>
        {warns.length > 0 && <span className="bk-wm" title={warns.join("\n")}>⚠</span>}
        <span className="sp" />
        <button className={"ghost sm bk-whatb" + (what ? " on" : "")} title={t("bkWhat")} aria-label={t("bkWhat")} aria-pressed={what} onClick={() => setWhat(w => !w)}>❔</button>
        <Menu className="ghost sm bk-more" label="⋯" title={t("bkMore")} align="right" items={() => [
          { label: "↑ " + t("bkUp"), onClick: () => c.step(b, -1), disabled: i === 0 },
          { label: "↓ " + t("bkDown"), onClick: () => c.step(b, 1), disabled: i === n - 1 },
          { label: "＋ " + t("bkAddBelow"), onClick: () => c.pick({ parent, index: i + 1 }) },
          { label: "⧉ " + t("bkDup"), onClick: () => c.dup(b) },
          b.type === "code" && { label: "⭐ " + t("bkToBlock"), onClick: () => c.toMyBlock(b) },
          { sep: true },
          { label: "🗑 " + t("bkDel"), danger: true, onClick: () => c.del(b) },
        ]} />
        {(ins.length > 0 || def.container) && <button className="ghost sm bk-chev" title={closed ? t("bkUnfold") : t("bkFold")} onClick={() => c.fold(b.uid, !closed)}>{closed ? "▸" : "▾"}</button>}
      </header>
      {what && <ExplainBlock def={def} b={b} lang={c.lang} />}
      {!closed && !what && (ins.length > 0 || def.container) && def.desc && <p className="bk-what">{L(def.desc, c.lang)}</p>}
      {!closed && ins.length > 0 && (
        <div className="bk-params">
          {ins.map(p => <ParamField key={p.k} p={p} b={b} def={def} scope={scope} />)}
        </div>
      )}
      {!closed && outs.length > 0 && (
        <div className="bk-outrow">{outs.map(p => <ParamField key={p.k} p={p} b={b} def={def} scope={scope} />)}</div>
      )}
      {!closed && c.steps?.[b.uid] && <StepResult st={c.steps[b.uid]} />}
      {!closed && def.container && (
        <div className="bk-kids" onDragOver={e => { if (drag && drag !== b.uid) { e.preventDefault(); e.stopPropagation(); } }} onDrop={e => { if (!drag) return; e.preventDefault(); e.stopPropagation(); c.drop(b.uid, null); }}>
          {!(b.children || []).length && <p className="muted bk-empty">{t("bkEmptyKids")}</p>}
          <BlockList list={b.children || []} parent={b.uid} prefix={num} />
        </div>
      )}
    </section>
  );
}

// "describe what you want": keywords → a chain of blocks (offline); ✨ with the optional local AI model
function Describe({ defs, lang, onUse }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState(undefined);
  const [ai, setAi] = useState(null);   // { busy } | { error } | { notes, by: "ai" }
  const aiReady = useAiReady();
  const go = () => { setAi(null); setRes(q.trim() ? suggest(q, defs, lang) : undefined); };
  const goAi = async () => {
    setAi({ busy: true }); setRes(undefined);
    try {
      const r = await aiBlocksFor(q.trim(), defs, lang);
      setRes(r); setAi(r ? { by: "ai", notes: r.notes } : { empty: true });
    } catch (e) { setAi({ error: String(e?.message || e) }); }
  };
  return (
    <div className="bk-describe">
      <b>✨ {t("bkDescribe")}</b>
      <div className="inline">
        <input className="grow" value={q} placeholder={t("bkDescribePh")} onChange={e => { setQ(e.target.value); setRes(undefined); setAi(null); }} onKeyDown={e => e.key === "Enter" && go()} />
        <button onClick={go} disabled={!q.trim() || !!ai?.busy}>{t("bkDescribeGo")}</button>
        {aiReady && <button onClick={goAi} disabled={!q.trim() || !!ai?.busy} title={t("bkAiHint")}>✨ {t("bkAiGo")}</button>}
      </div>
      {ai?.busy && <p className="muted">⏳ {t("bkAiBusy")}</p>}
      {ai?.error && <p className="warn-note">⚠ {t("aiErr", { msg: ai.error })}</p>}
      {ai?.empty && <p className="muted">{t("bkAiEmpty")}</p>}
      {res === null && !ai && <p className="muted">{t("bkDescribeNone")}</p>}
      {res && (
        <div className="bk-sug">
          <small className="muted">{t("bkDescribeSug")}</small>
          <div className="bk-sug-chips">
            {flatten(res.program.blocks).map((b, i) => { const d = defs.get(b.type); return <span key={b.uid} className="chip">{i + 1}. {d?.icon} {L(d?.name, lang)}</span>; })}
          </div>
          {ai?.by === "ai" && ai.notes?.length > 0 && <small className="muted">⚠ {t("bkAiNotes", { n: ai.notes.length })}</small>}
          <div className="inline"><button className="primary" onClick={() => onUse(res.program)}>{t("bkDescribeUse")}</button><small className="muted">{ai?.by === "ai" ? t("bkAiNote") : t("bkDescribeNote")}</small></div>
        </div>
      )}
    </div>
  );
}

// result of a block after a run: what the variables it creates contain (table → first rows, list → first items, number)
function StepResult({ st }) {
  return (
    <div className="bk-step">
      <div className="bk-step-h">🔍 {t("bkSteps")}{st.n > 1 && <small className="muted"> · {t("bkStepRuns", { n: st.n })}</small>}</div>
      {Object.entries(st.v || {}).map(([name, v]) => (
        <div key={name} className="bk-sv">
          <div className="bk-sv-h"><code>{name}</code>
            {v.k === "table" && <small className="muted">{t("bkStepRows", { n: v.n })} × {v.cols.length}</small>}
            {v.k === "list" && <small className="muted">{t("bkStepItems", { n: v.n })}</small>}
            {(v.k === "num" || v.k === "text") && <b className="bk-sv-v" title={String(v.v)}>{String(v.v)}</b>}
          </div>
          {v.k === "list" && v.head.length > 0 && <div className="bk-sv-chips">{v.head.map((x, i) => <span key={i} className="chip" title={String(x)}>{String(x)}</span>)}{v.n > v.head.length && <span className="muted">…</span>}</div>}
          {v.k === "table" && (
            <div className="bk-pv-wrap sm">
              <table className="bk-pv">
                <thead><tr>{v.cols.map(c => <th key={c} title={c}>{c}</th>)}</tr></thead>
                <tbody>{v.rows.map((r, i) => <tr key={i}>{r.map((x, j) => <td key={j} title={String(x ?? "")}>{x == null ? "" : String(x)}</td>)}</tr>)}</tbody>
              </table>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------------------------------- diagram tab + export
const svgUrl = svg => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
function svgToPng(f, scale = 2) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement("canvas");
      cv.width = f.width * scale; cv.height = f.height * scale;
      const g = cv.getContext("2d");
      g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height);
      g.scale(scale, scale); g.drawImage(img, 0, 0, f.width, f.height);
      cv.toBlob(b => (b ? res(b) : rej(new Error("png"))), "image/png");
    };
    img.onerror = () => rej(new Error("svg"));
    img.src = svgUrl(f.svg);
  });
}
const blobB64 = blob => new Promise(res => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.readAsDataURL(blob); });

function FlowTab({ program, defs, lang, actions, empty }) {
  const f = useMemo(() => flowSvg(program, defs, { lang }), [program, defs, lang]);
  const name = slug(program.name || "script") + "_schema";
  const toSvg = async () => { const p = await window.pm.call("save_text", { name, ext: "svg", content: f.svg }); if (p) actions.toast("✓ " + p); };
  const toPng = async () => {
    try { const p = await window.pm.call("save_b64", { name, ext: "png", b64: await blobB64(await svgToPng(f)) }); if (p) actions.toast("✓ " + p); }
    catch (e) { actions.toast("⚠ " + errText(e)); }
  };
  const copy = async () => {
    try { await navigator.clipboard.write([new ClipboardItem({ "image/png": await svgToPng(f) })]); actions.toast("✓ " + t("bkCopied")); }
    catch { actions.toast("⚠ " + t("bkFlowCopyErr")); }
  };
  return (
    <div className="bk-flowbox">
      <div className="bk-flow-bar">
        <button disabled={empty} onClick={toPng}>⬇ PNG</button>
        <button disabled={empty} onClick={toSvg}>⬇ SVG</button>
        <button className="ghost" disabled={empty} title={t("bkFlowCopy")} onClick={copy}>⧉ {t("bkFlowCopy")}</button>
      </div>
      <small className="muted">{t("bkFlowHint")}</small>
      <div className="bk-flow"><img alt={t("bkTabFlow")} src={svgUrl(f.svg)} width={f.width} height={f.height} /></div>
    </div>
  );
}

function ParamField({ p, b, def, scope }) {
  const c = useContext(Ctx);
  const val = b.vals?.[p.k] ?? p.def ?? "";
  const asked = !!b.ask?.[p.k];
  const set = v => c.setVal(b, def, p.k, v);
  const label = L(p.label, c.lang);
  let input;
  if (p.type === "var") {
    const kinds = p.kind || ["any"];
    const byName = new Map(scope.map(s => [s.name, s]));
    const all = [...byName.values()];
    const fits = s => kinds.includes("any") || s.kind === "any" || kinds.includes(s.kind);
    const vo = s => <option key={s.name} value={s.name}>{s.name} · {L(KINDS[s.kind] || KINDS.any, c.lang)}</option>;
    input = (
      <select value={val} className={val && !byName.has(ident(val)) ? "bad" : ""} onChange={e => set(e.target.value)}>
        <option value="">{t("bkPick")}</option>
        {val && !byName.has(ident(val)) && <option value={val}>⚠ {val} ({t("bkMissing")})</option>}
        {all.filter(fits).map(vo)}
        {all.some(s => !fits(s)) && <optgroup label={t("bkOtherKind")}>{all.filter(s => !fits(s)).map(vo)}</optgroup>}
      </select>
    );
  } else if (p.type === "out") input = <OutInput value={val} onCommit={v => c.rename(b, p.k, v)} />;
  else if (p.type === "choice") input = <select value={val} onChange={e => set(e.target.value)}>{(p.opts || []).map(o => <option key={o.v} value={o.v}>{L(o.l, c.lang)}</option>)}</select>;
  else if (p.type === "bool") input = <label className="check bk-chk"><input type="checkbox" checked={!!val} onChange={e => set(e.target.checked)} /> {t(val ? "bkYes" : "bkNo")}</label>;
  else if (p.type === "num") input = <input type="number" step="any" value={val} onChange={e => set(e.target.value === "" ? "" : Number(e.target.value))} />;
  else if (p.type === "folder" || p.type === "file") input = asked ? <span className="muted bk-asked">🎛 {t("bkAskedPath")}</span> : <PathField type={p.type} value={val} onChange={set} optional />;
  else if (p.type === "code") input = <textarea className="mono" rows={4} value={val} placeholder={p.ph || ""} spellCheck={false} onChange={e => set(e.target.value)} />;
  else input = <input className={p.type === "expr" ? "mono" : ""} value={val} placeholder={p.ph || ""} spellCheck={false} list={p.k === "col" && p.type === "text" && c.cols.length ? "bk-cols" : undefined} onChange={e => set(e.target.value)} />;
  const canAsk = ASKABLE.includes(p.type);
  return (
    <div className={"bk-p" + (p.type === "code" || p.type === "expr" ? " wide" : "") + (asked ? " asked" : "")}>
      <div className="bk-pl">
        <span>{p.type === "out" ? "→ " : ""}{label}</span>
        {p.type === "out" && <em>{t("bkNewVar")}</em>}
        {canAsk && <button className={"bk-ask" + (asked ? " on" : "")} title={asked ? t("bkAskOn") : t("bkAsk")} onClick={() => c.setAsk(b, p.k, !asked)}>🎛 {t(asked ? "bkAskedBtn" : "bkAskBtn")}</button>}
      </div>
      {input}
      {p.hint && <small className="muted">{L(p.hint, c.lang)}</small>}
    </div>
  );
}

// the name of a new variable: written on leaving the field (the later blocks follow the rename)
function OutInput({ value, onCommit }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const done = () => { const n = ident(v, value); setV(n); if (n !== value) onCommit(n); };
  return <input className="mono" value={v} spellCheck={false} onChange={e => setV(e.target.value)} onBlur={done} onKeyDown={e => e.key === "Enter" && e.currentTarget.blur()} />;
}

// ------------------------------------------------------------------------------------------- data preview
const colLetter = i => { let s = ""; for (let n = i; n >= 0; n = Math.floor(n / 26) - 1) s = String.fromCharCode(65 + (n % 26)) + s; return s; };
function DataPreview({ pv, sample, setSample, hl, target, onFill }) {
  const c = useContext(Ctx);
  const data = pv?.data;
  const matches = data && hl.rowTest ? data.rows.filter(hl.rowTest).length : null;
  return (
    <section className="bk-pvbox">
      <div className="bk-side-h"><b>📊 {t("bkPv")}</b><span className="sp" />{sample && <button className="ghost sm" title={t("delete")} onClick={() => setSample("")}>✕</button>}</div>
      {!sample && <small className="muted">{t("bkPvHint")}</small>}
      <div className="bk-pv-pick"><small className="muted">{t("bkPvSample")}</small><PathField type="file" value={sample} onChange={setSample} optional /></div>
      {pv?.busy && <small className="muted">⏳ {t("bkPvBusy")}</small>}
      {pv?.error && <p className="warn-note">⚠ {t("bkPvErr")}: {pv.error}</p>}
      {data && (
        <>
          <small className="muted">{isExcelPath(sample) ? "📗" : "📄"} {t("bkPvRows", { n: data.rows.length, total: data.total })}{matches != null ? " · " + t("bkPvMatch", { n: matches, m: data.rows.length }) : ""}</small>
          <small className={"bk-pv-target" + (target ? " on" : "")}>{target ? "👆 " + t("bkPvClick", { name: L(target.name, c.lang) }) : "ℹ " + t("bkPvPick")}</small>
          <div className="bk-pv-wrap">
            <table className="bk-pv">
              <thead>
                <tr><th className="n" />{data.cols.map((col, i) => <th key={i} className={hl.strong.has(col) ? "hl" : hl.soft.has(col) ? "soft" : ""} title={col} onClick={() => onFill(col)}><em>{colLetter(i)}</em>{col}</th>)}</tr>
              </thead>
              <tbody>
                {data.rows.map((r, ri) => (
                  <tr key={ri} className={hl.rowTest ? (hl.rowTest(r) ? "ok" : "no") : ""}>
                    <td className="n">{ri + 2}</td>
                    {r.map((v, ci) => <td key={ci} className={hl.strong.has(data.cols[ci]) ? "hl" : hl.soft.has(data.cols[ci]) ? "soft" : ""} title={String(v ?? "")} onClick={() => onFill(data.cols[ci], v)}>{v == null ? "" : String(v)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

// ------------------------------------------------------------------------------------------------------ picker
function Picker({ custom, lang, onPick, onClose, onNew, onEdit, onDelete }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("common");
  useEffect(() => { const k = e => e.key === "Escape" && onClose(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [onClose]);
  const all = [...BUILTIN, ...custom.map(customToDef)];
  const shown = all.filter(d => (q ? true : cat === "common" ? COMMON.includes(d.id) : !cat || d.cat === cat) && (!q || (L(d.name, lang) + " " + L(d.desc, lang)).toLowerCase().includes(q.toLowerCase())));
  const cats = CATS.filter(x => all.some(d => d.cat === x.id));
  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="modal bk-pick" onMouseDown={e => e.stopPropagation()}>
        <div className="inline">
          <h2 style={{ margin: 0 }}>🧩 {t("bkPickTitle")}</h2><span className="sp" />
          <button className="ghost" onClick={onClose}>✕</button>
        </div>
        <input autoFocus value={q} placeholder={t("bkSearch")} onChange={e => setQ(e.target.value)} />
        <div className="bk-tabs">
          <button className={"chip-btn" + (cat === "common" ? " on" : "")} onClick={() => setCat("common")}>⭐ {t("bkCommon")}</button>
          <button className={"chip-btn" + (!cat ? " on" : "")} onClick={() => setCat("")}>{t("bkAll")}</button>
          {cats.map(x => <button key={x.id} className={"chip-btn" + (cat === x.id ? " on" : "")} onClick={() => setCat(x.id)}>{x.icon} {L(x.name, lang)}</button>)}
        </div>
        <div className="bk-tiles">
          {shown.map(d => (
            <div key={d.id} className="bk-tile" style={{ "--c": catOf(d.cat).color }} role="button" tabIndex={0} onClick={() => onPick(d)} onKeyDown={e => e.key === "Enter" && onPick(d)}>
              <span className="bk-ic">{d.icon || "🧩"}</span>
              <span className="bk-tx"><b>{L(d.name, lang)}{custom.find(x => x.id === d.id)?.shared && <em className="bk-shared"> 🔗 {t("bkSharedTag")}</em>}</b><small>{L(d.desc, lang)}</small></span>
              {d.custom && <span className="bk-tile-act" onClick={e => e.stopPropagation()}>
                <button className="ghost sm" title={t("bkEditBlock")} onClick={() => onEdit(custom.find(x => x.id === d.id))}>✎</button>
                <button className="ghost sm danger" title={t("delete")} onClick={() => onDelete(custom.find(x => x.id === d.id))}>🗑</button>
              </span>}
            </div>
          ))}
          {(!cat || cat === "custom" || cat === "common") && !q && (
            <div className="bk-tile new" role="button" tabIndex={0} onClick={onNew} onKeyDown={e => e.key === "Enter" && onNew()}>
              <span className="bk-ic">＋</span><span className="bk-tx"><b>{t("bkNewCustom")}</b><small>{t("bkNewCustomD")}</small></span>
            </div>
          )}
          {!shown.length && <p className="muted">{t("bkNoMatch")}</p>}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------------- own block editor
const blankParam = (n, label = "") => ({ k: "p" + n, label, type: "text", def: "", kind: "any", optsText: "", ask: false });
const optsOf = txt => String(txt || "").split(",").map(s => s.trim()).filter(Boolean).map(s => { const i = s.indexOf(":"); return i < 0 ? { v: s, l: s } : { v: s.slice(0, i).trim(), l: s.slice(i + 1).trim() || s.slice(0, i).trim() }; });
const optsText = opts => (opts || []).map(o => (o.v === L(o.l, "sk") ? o.v : o.v + ":" + L(o.l, "sk"))).join(", ");

function BlockEditor({ init, lang, onSave, onClose, onDelete }) {
  const [d, setD] = useState(() => ({
    id: init.id, name: L(init.name, lang), icon: init.icon || "⭐", desc: L(init.desc, lang), code: init.code || "",
    importsText: (init.imports || []).join("\n"), needsText: (init.needs || []).join(", "),
    params: (init.params || []).map(p => ({ k: p.k, label: L(p.label, lang), type: p.type, def: p.def ?? "", kind: Array.isArray(p.kind) ? p.kind[0] || "any" : p.kind || "any", optsText: optsText(p.opts), ask: !!p.ask })),
  }));
  const codeRef = useRef(null);
  useEffect(() => { const k = e => e.key === "Escape" && onClose(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [onClose]);
  const set = o => setD(x => ({ ...x, ...o }));
  const setP = (i, o) => setD(x => ({ ...x, params: x.params.map((p, j) => (j === i ? { ...p, ...o } : p)) }));
  const addParam = () => setD(x => { let n = x.params.length + 1; while (x.params.some(p => p.k === "p" + n)) n++; return { ...x, params: [...x.params, blankParam(n)] }; });
  // the key of a parameter comes from its label when it is created (and then stays – the code refers to it)
  const labelP = (i, label) => setD(x => ({
    ...x, params: x.params.map((p, j) => {
      if (j !== i) return p;
      const auto = /^p\d+$/.test(p.k) && !p.keyFixed;
      let k = p.k;
      if (auto && ident(label, "") && !x.params.some((q, m) => m !== i && q.k === ident(label).toLowerCase())) k = ident(label).toLowerCase();
      return { ...p, label, k };
    }),
  }));
  const insert = k => {
    const el = codeRef.current, tx = "${" + k + "}";
    if (!el) return set({ code: d.code + tx });
    const [a, b] = [el.selectionStart ?? d.code.length, el.selectionEnd ?? d.code.length];
    set({ code: d.code.slice(0, a) + tx + d.code.slice(b) });
    setTimeout(() => { el.focus(); el.setSelectionRange(a + tx.length, a + tx.length); }, 0);
  };
  const build = () => ({
    id: d.id || "c_" + ident(d.name || "blok").toLowerCase() + "_" + Math.random().toString(36).slice(2, 6),
    name: d.name.trim(), icon: d.icon.trim() || "⭐", desc: d.desc.trim(), cat: "custom", code: d.code,
    imports: d.importsText.split("\n").map(s => s.trim()).filter(Boolean), needs: d.needsText.split(/[,\s]+/).filter(Boolean),
    params: d.params.map(p => {
      const o = { k: p.k, type: p.type, label: p.label.trim() || p.k };
      if (p.type === "num") o.def = p.def === "" ? "" : Number(p.def);
      else if (p.type === "bool") o.def = !!p.def;
      else if (p.type === "choice") { o.opts = optsOf(p.optsText); o.def = p.def || o.opts[0]?.v || ""; }
      else if (p.type === "var") o.kind = [p.kind || "any"];
      else if (p.type === "out") { o.kind = p.kind || "any"; o.def = p.def || p.k; }
      else o.def = p.def;
      if (ASKABLE.includes(p.type) && p.ask) o.ask = true;
      return o;
    }),
  });
  const def = useMemo(() => customToDef(build()), [d]); // eslint-disable-line
  const preview = useMemo(() => { try { const prog = insertBlock(emptyProgram(""), null, null, newBlock(def, [])); return generate(prog, defsMap([def]), { lang }).preview; } catch (e) { return String(e); } }, [def, lang]);
  const keys = new Set(d.params.map(p => p.k));
  const unknown = [...new Set([...d.code.matchAll(/\$\{(\w+)\}/g)].map(m => m[1]))].filter(k => !keys.has(k));
  const err = !d.name.trim() ? t("bkEdNeedName") : !d.code.trim() ? t("bkEdNeedCode") : "";
  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="modal bk-ed" onMouseDown={e => e.stopPropagation()}>
        <div className="inline"><h2 style={{ margin: 0 }}>⭐ {t("bkEdTitle")}</h2><span className="sp" /><button className="ghost" onClick={onClose}>✕</button></div>
        <div className="bk-ed-top">
          <label>{t("bkEdIcon")}<input value={d.icon} maxLength={4} onChange={e => set({ icon: e.target.value })} /></label>
          <label>{t("bkEdName")}<input autoFocus value={d.name} onChange={e => set({ name: e.target.value })} /></label>
        </div>
        <label>{t("bkEdDesc")}<input value={d.desc} onChange={e => set({ desc: e.target.value })} /></label>

        <h3>{t("bkEdParams")}</h3>
        {d.params.map((p, i) => (
          <div key={i} className="bk-ed-p">
            <input value={p.label} placeholder={t("bkEdLabel")} onChange={e => labelP(i, e.target.value)} />
            <select value={p.type} onChange={e => setP(i, { type: e.target.value })}>{PARAM_TYPES.map(x => <option key={x} value={x}>{t("bkType_" + x)}</option>)}</select>
            {(p.type === "var" || p.type === "out") && <select value={p.kind} title={t("bkEdKind")} onChange={e => setP(i, { kind: e.target.value })}>{Object.keys(KINDS).map(k => <option key={k} value={k}>{t("bkKind_" + k)}</option>)}</select>}
            {p.type === "choice" && <input value={p.optsText} placeholder={t("bkEdOpts")} onChange={e => setP(i, { optsText: e.target.value })} />}
            {["text", "num", "expr", "out", "choice"].includes(p.type) && <input value={p.def} placeholder={t("bkEdDef")} onChange={e => setP(i, { def: e.target.value })} />}
            {p.type === "bool" && <label className="check"><input type="checkbox" checked={!!p.def} onChange={e => setP(i, { def: e.target.checked })} /> {t("bkYes")}</label>}
            {ASKABLE.includes(p.type) && <label className="check" title={t("bkEdAsk")}><input type="checkbox" checked={p.ask} onChange={e => setP(i, { ask: e.target.checked })} /> 🎛</label>}
            <button className="ghost sm danger" onClick={() => setD(x => ({ ...x, params: x.params.filter((_, j) => j !== i) }))}>✕</button>
          </div>
        ))}
        <div><button className="ghost sm" onClick={addParam}>＋ {t("bkEdAddParam")}</button></div>

        <h3>{t("bkEdCode")}</h3>
        <small className="muted">{t("bkEdCodeHint")}</small>
        {d.params.length > 0 && <div className="bk-chips">{d.params.map(p => <button key={p.k} className="chip-btn" title={p.label} onClick={() => insert(p.k)}>{"${" + p.k + "}"}</button>)}</div>}
        <textarea ref={codeRef} className="mono" rows={7} spellCheck={false} value={d.code} placeholder={"${out} = ${value} * 2"} onChange={e => set({ code: e.target.value })} />
        {unknown.map(k => <p key={k} className="warn-note">⚠ {t("bkEdUnknown", { x: "${" + k + "}" })}</p>)}
        <div className="bk-ed-top">
          <label>{t("bkEdImports")}<textarea rows={2} className="mono" value={d.importsText} placeholder="import math" onChange={e => set({ importsText: e.target.value })} /></label>
          <label>{t("bkEdNeeds")}<input value={d.needsText} placeholder="numpy, pandas" onChange={e => set({ needsText: e.target.value })} /></label>
        </div>
        <h3>{t("bkEdPreview")}</h3>
        <pre className="sc-code bk-code">{preview}</pre>
        <div className="modal-foot">
          {onDelete && <button className="danger" onClick={onDelete}>🗑 {t("delete")}</button>}
          <span className="sp" />{err && <small className="warn-note">{err}</small>}
          <button onClick={onClose}>{t("cancel")}</button>
          <button className="primary" disabled={!!err} onClick={() => onSave(build())}>{t("bkEdSave")}</button>
        </div>
      </div>
    </div>
  );
}
