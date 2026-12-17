import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { t, getLang } from "../../core/i18n.js";
import { api } from "../../core/api.js";
import ColorPicker from "./ColorPicker.jsx";
import { Pen } from "../../core/ui.jsx";
import { ask } from "../../core/dialog.jsx";

const readBoard = async id => {
  try {
    return JSON.parse((await api.readFile("boards", id, "excalidraw")) || "null");
  } catch (e) {
    return null;
  }
};
// meta → boards.json, scene → boards/<id>.excalidraw (standard Excalidraw file, opens on excalidraw.com too)
const saveBoard = async (meta, scene) => {
  const m = await api.save("boards", meta);
  if (scene) {
    const doc = { type: "excalidraw", version: 2, source: "project-manager-desktop", elements: scene.elements || [],
      appState: { viewBackgroundColor: scene.appState?.viewBackgroundColor || "#ffffff", gridSize: scene.appState?.gridSize ?? null }, files: scene.files || {} };
    await api.writeFile("boards", m.id, "excalidraw", JSON.stringify(doc));
  }
  return m;
};
const deleteBoard = async id => {
  await api.remove("boards", id);
  await api.removeFile("boards", id, "excalidraw");
};

const Excalidraw = lazy(async () => {
  await import("@excalidraw/excalidraw/index.css");
  const m = await import("@excalidraw/excalidraw");
  return { default: m.Excalidraw };
});

// "keep the selected tool active after drawing" (Excalidraw tool lock, toolbar padlock / key Q) – on by default, remembered
let toolLock = null;

function Canvas({ boardId, meta, actions, settings, onApi }) {
  if (toolLock === null) toolLock = settings?.boardToolLock !== false;
  const xapi = useRef(null);
  const [initial, setInitial] = useState(undefined);
  const timer = useRef(null);
  const last = useRef("");
  useEffect(() => {
    let live = true;
    setInitial(undefined);
    readBoard(boardId).then(doc => {
      if (!live) return;
      const appState = { ...(doc?.appState || {}), collaborators: new Map(), activeTool: { type: "selection", locked: toolLock, lastActiveTool: null, customType: null } };
      setInitial(doc ? { elements: doc.elements || [], appState, files: doc.files || {}, scrollToContent: true } : { elements: [], appState });
    });
    return () => {
      live = false;
      clearTimeout(timer.current);
    };
  }, [boardId]);
  const dark = document.documentElement.dataset.theme === "dark";
  if (initial === undefined) return <div className="board-loading"><img src="./cat.svg" alt="" /></div>;
  return (
    <Suspense fallback={<div className="board-loading"><img src="./cat.svg" alt="" /></div>}>
      <Excalidraw
        key={boardId}
        initialData={initial}
        excalidrawAPI={a => {
          xapi.current = a;
          onApi && onApi(a);
          if (a) setTimeout(() => a.setActiveTool({ type: "selection", locked: toolLock }), 0);
        }}
        theme={dark ? "dark" : "light"}
        langCode={getLang() === "sk" ? "sk-SK" : "en"}
        UIOptions={{ canvasActions: { loadScene: false, saveToActiveFile: false, export: { saveFileToDisk: true }, toggleTheme: false } }}
        onChange={(elements, appState, files) => {
          const lk = !!appState.activeTool?.locked;
          if (lk !== toolLock) {
            toolLock = lk;
            window.pm.saveSettings({ boardToolLock: lk });
          }
          // save only real changes (selection/scroll changes are ignored), debounced
          const sig = elements.reduce((a, e) => a + e.version + e.id.length, 0) + ":" + elements.length + ":" + Object.keys(files || {}).length;
          if (sig === last.current) return;
          const first = last.current === "";
          last.current = sig;
          if (first) return;
          clearTimeout(timer.current);
          timer.current = setTimeout(() => {
            saveBoard({ ...meta, id: boardId }, { elements: elements.filter(e => !e.isDeleted), appState: { viewBackgroundColor: appState.viewBackgroundColor, gridSize: appState.gridSize }, files });
          }, 1200);
        }}
      />
    </Suspense>
  );
}

// Boards of a project (or all boards) – Excalidraw whiteboards saved as .excalidraw files
export function BoardsPane({ data, actions, projectId, initial }) {
  const boards = useMemo(() => data.boards.filter(b => projectId === undefined || (b.projectId || "") === projectId).sort((a, b) => (a.created || 0) - (b.created || 0)), [data.boards, projectId]);
  const [sel, setSel] = useState(initial || boards[0]?.id || "");
  const [renaming, setRenaming] = useState("");
  const [picker, setPicker] = useState(false);
  const [swatches, setSw] = useState(data.settings.boardColors || ["#1e1e1e", "#e03131", "#2f9e44", "#1971c2", "#f08c00", "#5b5fc7"]);
  const apiRef = useRef(null);
  const setSwatches = list => {
    setSw(list);
    window.pm.saveSettings({ boardColors: list });
  };
  const cur = data.boards.find(b => b.id === sel);
  const create = async () => {
    const m = await saveBoard({ projectId: projectId || "", title: `${t("boardN")} ${boards.length + 1}` }, { elements: [] });
    await actions.refresh();
    setSel(m.id);
  };
  const pname = id => data.projects.find(p => p.id === id)?.name || "";
  return (
    <div className="boards">
      <div className="board-tabs">
        {boards.map(b => renaming === b.id ? (
          <input key={b.id} autoFocus defaultValue={b.title} onBlur={async e => { await saveBoard({ ...b, title: e.target.value || b.title }); setRenaming(""); actions.refresh(); }}
            onKeyDown={e => e.key === "Enter" && e.target.blur()} />
        ) : (
          <button key={b.id} className={b.id === sel ? "on" : ""} onClick={() => setSel(b.id)} onDoubleClick={() => setRenaming(b.id)} title={t("rename") + " (2×)"}>
            🎨 {b.title}{projectId === undefined && b.projectId ? <small> · {pname(b.projectId)}</small> : null}
          </button>
        ))}
        <button className="add" onClick={create}>+ {t("newBoard")}</button>
        <span className="sp" />
        {cur && <button className={"cp-btn" + (picker ? " on" : "")} onClick={() => setPicker(p => !p)}>🎨 {t("cpColors")}</button>}
        {cur && <button className="ghost" title={t("rename")} onClick={() => setRenaming(cur.id)}><Pen /> <span className="hide-sm">{t("rename")}</span></button>}
        {cur && <button className="ghost danger" onClick={async () => { if (await ask(t("deleteConfirm"))) { await deleteBoard(cur.id); await actions.refresh(); setSel(""); } }}>🗑</button>}
      </div>
      <div className="board-wrap">
        {cur && picker && <ColorPicker getApi={() => apiRef.current} swatches={swatches} setSwatches={setSwatches} close={() => setPicker(false)} />}
        {cur ? <Canvas boardId={cur.id} meta={cur} actions={actions} settings={data.settings} onApi={a => (apiRef.current = a)} /> : (
          <div className="empty-big"><img src="./cat.svg" alt="" /><p>{t("boardHint")}</p><button className="primary" onClick={create}>+ {t("newBoard")}</button></div>
        )}
      </div>
    </div>
  );
}

export function BoardsView({ data, actions, route }) {
  const initial = route?.boardId;
  return (
    <div className="page page-full">
      <div className="page-head"><h1>{t("boards")}</h1></div>
      {/* general boards only – project boards live in their project */}
      <BoardsPane data={data} actions={actions} projectId="" initial={initial} />
    </div>
  );
}

// project tab
export default function ProjectBoards({ data, actions, project, route }) {
  return <BoardsPane data={data} actions={actions} projectId={project.id} initial={route.boardId} />;
}
