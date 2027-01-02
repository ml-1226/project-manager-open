# Modules on the SDK – adding a feature without compiling

A module is a **folder** with three files. Nothing is compiled, nothing changes in the core:

```
moj-modul/
  module.json   { "id": "moj-modul", "version": "1.0.0", "sdk": 1, "title": {"sk": "…", "en": "…"}, "desc": {"sk": "…", "en": "…"} }
  module.js     export default sdk => ({ id: "moj-modul", … manifest … })
  manual.md     chapter of the Documentation (+ manual.en.md in English)
```

## Where modules are loaded from (in this order)

| Place | When |
|---|---|
| `plugins/<id>/` in the repository | part of the program – bundled into the exe |
| `<program folder>\modules\<id>\` | modules shipped next to `Project Manager.exe` |
| `<data folder>\modules\<id>\` | your own modules – synced with OneDrive to every PC |

The same `id` with a **higher version** replaces the earlier one – fix a module without a new app release (copy the folder into `<data>\modules`). Settings → Modules: list, source, errors, **＋ New module** (skeleton), **↻ Reload modules**.

## module.js

Plain JavaScript (no JSX). HTML is written with `html` (the htm library – JSX without a compiler):

```js
export default sdk => {
  const { html, useState, api, t, ui, util, dialog } = sdk;

  function Page({ data, actions }) {
    const [n, setN] = useState(0);
    return html`<div className="page">
      <div className="page-head"><h1>🧩 ${t("mojModul")}</h1></div>
      <section className="panel">
        <p>${data.projects.length} projects</p>
        <button className="primary" onClick=${() => setN(n + 1)}>+1 (${n})</button>
        <${ui.Menu} label="Menu ▾" items=${() => [{ label: "A", onClick: () => {} }]} />
      </section>
    </div>`;
  }

  return {
    id: "moj-modul",
    collections: ["moj-zaznam"],            // data: data["moj-zaznam"], saving api.save("moj-zaznam", {...})
    i18n: { sk: { mojModul: "Môj modul" }, en: { mojModul: "My module" } },
    nav: { section: "tools", order: 99, icon: "🧩", label: "mojModul", view: Page },
    css: `.moj-x { color: var(--accent); }`, // own styles (variables: --accent --card --card-2 --border --muted --late --ok)
  };
};
```

htm rules: attributes `className`, `onClick=${fn}`, a component `<${Component} prop=${x} />`, style `style=${{ … }}`.

## Manifest (the same as built-in modules – `src/modules/README.md`)

`nav`, `projectTab`, `overview`, `projectHeader`, `projectCard`, `projectSummary` / `projectColumns` / `projectSorts` (Projects page), `projectExports` (items of the 📊 Status report menu), `textTools` (tools under the text of a note or an e-mail: `{ slot: "note" | "mail", view }`),
`today`, `settings`, `floating`, `sideFoot`, `overlays` (windows – `actions.open("name", props)`), `actions`, `services`,
`commands` (Ctrl+K: `a => [{ id, icon, label, keys, run }]`), `keys`, `events` (napr. `"global-shortcut"`), `search`,
`searchAsync`, `timeline` (an item with `move(date, actions)` can be dragged in the calendar and on the timeline), `timelineKinds`,
`morning` (morning summary), `morningAsync` (`async data => text|null` – a richer text for the morning notification, e.g. an AI summary), `remind`, `presetRows` (results of a saved calculation as rows), `init`, `onProjectDelete`, `projectDrop` (`(paths, project | null, actions) => true` when it took the files; dropped on a project or on nothing = `null`; `projectDropOrder` = who is asked first),
`requires`, `order`, `css`, `windows` (a tool in its own on-top window: `{ name: { title, view } }`, opened with
`api.call("tool_window", { name })`; a global shortcut named `tool-<name>` opens it without the app).

## SDK (`sdk.*`)

| | |
|---|---|
| `html`, `React`, `useState`, `useEffect`, `useMemo`, `useRef`, `useCallback`, `Suspense`, `lazy` | UI |
| `api.save / upsert / remove / where / readFile / writeFile / readDoc / writeDoc / call` | data (trash, Undo and history work by themselves) |
| `t(key, {premenne})`, `loc()` | translations SK/EN |
| `ui.Icon, Cog, Pen, Menu, Boxes, BoxesBar, ColorField, LinkChips, Backlinks, Presets, PdfView, usePref, ViewSort` | building blocks |
| `ui.Empty`, `ui.ErrorNote`, `errText(e)`, `explainError(e)` | empty state and error in words: `html`<${ui.Empty} title=${…} hint=${…} actions=${[{ label, onClick, primary }]} />``; an error → `actions.toast("⚠ " + errText(e))` (what happened + what to do) or `<${ui.ErrorNote} error=${e} onRetry=${…} />` |
| `dialog.ask(text)`, `dialog.askText(text, default)` | the app's dialogs |
| `services.healthOf, projectHours, fh, nextDue, mainFile, workDays, rangeDays, holidays, sendStatusMail, timerOf` | functions of other modules |
| `xlsx(name, sheets)` | Excel in the company colours |
| `saveText(name, ext, text)`, `saveBinary(name, ext, Uint8Array)`, `readBinary(path)` | files |
| `zip.zipSync / unzipSync / strToU8 / strFromU8` | zip (fflate) |
| `composeMail(actions, { to, subject, body })` | e-mail in Thunderbird (else the clipboard) |
| `suggest.rankByWords / combine / fitOptions` | proposals a person confirms (word match, rules + AI combined) |
| `pdfText(path, null, pages)` | text of the first pages of a PDF |
| `useRecord(rec, save)`, `useFileDrop(fn)`, `openPreset`, `brandOf`, `registry`, `util`, `expr` | more |

`actions` (in every component): `go(route)`, `open(overlay, props)`, `toast(text, {label, fn})`, `refresh()`,
`data()`, `route()`, `editTask(task)`, `logTime(entry)`, `startTimer()` …

## Testing

`npx vite build && npx vite preview` – the app runs in the browser with sample data (bundled modules from `plugins/`).
Natively: `PM_DATA_DIR=<folder>` + a `modules` folder in it.
