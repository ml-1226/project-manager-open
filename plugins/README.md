# Moduly na SDK – ako pridať funkciu bez kompilácie

Modul je **priečinok** s tromi súbormi. Netreba nič kompilovať ani meniť v jadre:

```
moj-modul/
  module.json   { "id": "moj-modul", "version": "1.0.0", "sdk": 1, "title": {"sk": "…", "en": "…"}, "desc": {"sk": "…", "en": "…"} }
  module.js     export default sdk => ({ id: "moj-modul", … manifest … })
  manual.md     kapitola do Dokumentácie (po slovensky)
```

## Odkiaľ sa moduly načítajú (v tomto poradí)

| Miesto | Kedy |
|---|---|
| `plugins/<id>/` v repozitári | súčasť programu – zabalené do exe pri builde |
| `<priečinok programu>\modules\<id>\` | moduly dodané vedľa `Project Manager.exe` |
| `<priečinok dát>\modules\<id>\` | vlastné moduly – synchronizujú sa cez OneDrive na každé PC |

Rovnaké `id` s **vyššou verziou** nahradí skoršie – oprava modulu bez nového vydania appky (skopíruj priečinok do
`<dáta>\modules`). V Nastaveniach → Moduly: zoznam, zdroj, chyby, **＋ Nový modul** (kostra), **↻ Znovu načítať**.

## module.js

Obyčajný JavaScript (žiadne JSX). HTML sa píše cez `html` (knižnica htm – JSX bez kompilátora):

```js
export default sdk => {
  const { html, useState, api, t, ui, util, dialog } = sdk;

  function Page({ data, actions }) {
    const [n, setN] = useState(0);
    return html`<div className="page">
      <div className="page-head"><h1>🧩 ${t("mojModul")}</h1></div>
      <section className="panel">
        <p>${data.projects.length} projektov</p>
        <button className="primary" onClick=${() => setN(n + 1)}>+1 (${n})</button>
        <${ui.Menu} label="Menu ▾" items=${() => [{ label: "A", onClick: () => {} }]} />
      </section>
    </div>`;
  }

  return {
    id: "moj-modul",
    collections: ["moj-zaznam"],            // dáta: data["moj-zaznam"], ukladanie api.save("moj-zaznam", {...})
    i18n: { sk: { mojModul: "Môj modul" }, en: { mojModul: "My module" } },
    nav: { section: "tools", order: 99, icon: "🧩", label: "mojModul", view: Page },
    css: `.moj-x { color: var(--accent); }`, // vlastné štýly (premenné: --accent --card --card-2 --border --muted --late --ok)
  };
};
```

Pravidlá htm: atribúty `className`, `onClick=${fn}`, komponent `<${Komponent} prop=${x} />`, štýl `style=${{ … }}`.

> Esc v oknách: `const { useEsc } = sdk; useEsc(close)` – zatvorí len vrchné okno (nepíš vlastný keydown na Escape). Skratky a konvencie: `src/core/keys.js`.

## Manifest (rovnaký ako vstavané moduly – `src/modules/README.md`)

`nav`, `projectTab`, `overview`, `projectHeader`, `taskFields` (blok v okne a paneli úlohy), `projectCard`, `projectSummary` / `projectColumns` / `projectSorts` (stránka Projekty), `projectExports` (položky menu 📊 Stav projektu), `textTools` (nástroje pod textom poznámky alebo e-mailu: `{ slot: "note" | "mail", view }`),
`today`, `settings`, `floating`, `sideFoot`, `overlays` (okná – `actions.open("meno", props)`), `actions`, `services`,
`commands` (Ctrl+K: `a => [{ id, icon, label, keys, run }]`), `keys` (nástroj = `Ctrl+Shift+písmeno`, s `label` sa ukáže v prehľade `?`), `hotkeys` (klávesy len na tvojej stránke – len dokumentácia do prehľadu), `events` (napr. `"global-shortcut"`), `search`,
`searchAsync`, `timeline` (položka s `move(date, actions)` sa dá ťahať v kalendári aj na časovej osi), `timelineKinds`,
`morning` (ranný súhrn), `morningAsync` (`async data => text|null` – bohatší text do rannej notifikácie, napr. AI súhrn), `remind`, `presetRows` (výsledky uloženého výpočtu ako riadky), `init`, `onProjectDelete`,
`projectDrop` (`(paths, projekt | null, actions) => true`, keď súbory prevzal; pustené na projekt alebo mimo – `null`; `projectDropOrder` = kto sa pýta prvý), `requires`, `order`, `css`, `windows` (nástroj vo vlastnom okne navrchu: `{ meno: { title, view } }`, otvorí sa cez
`firstRun` (názov okna z `overlays`: sprievodca prvým spustením namiesto úvodnej prehliadky – viď `plugins/welcome`), `whatsNew` (novinky po aktualizácii: `[{ id, since, icon, title, text, try }]` – viď `plugins/whatsnew/manual.md`), `morning` (ranný súhrn), `morningAsync` (`async data => text|null` – bohatší text do rannej notifikácie, napr. AI súhrn), `remind`, `presetRows` (výsledky uloženého výpočtu ako riadky), `init`, `onProjectDelete`,
`requires`, `order`, `css`, `windows` (nástroj vo vlastnom okne navrchu: `{ meno: { title, view } }`, otvorí sa cez
`api.call("tool_window", { name })`; globálna skratka s menom `tool-<meno>` ho otvorí aj bez appky).

## SDK (`sdk.*`)

| | |
|---|---|
| `html`, `React`, `useState`, `useEffect`, `useMemo`, `useRef`, `useCallback`, `Suspense`, `lazy` | UI |
| `api.save / upsert / remove / where / readFile / writeFile / readDoc / writeDoc / call` | dáta (kôš, Späť a história fungujú samy) |
| `t(key, {premenne})`, `loc()` | preklady SK/EN |
| `ui.Icon, Cog, Pen, Menu, Boxes, BoxesBar, ColorField, LinkChips, Backlinks, Presets, PdfView, usePref, ViewSort` | stavebné bloky |
| `ui.Empty`, `ui.ErrorNote`, `errText(e)`, `explainError(e)` | prázdny stav a chyba slovami: `html`<${ui.Empty} title=${…} hint=${…} actions=${[{ label, onClick, primary }]} />``; chyba → `actions.toast("⚠ " + errText(e))` (čo sa stalo + čo spraviť) alebo `<${ui.ErrorNote} error=${e} onRetry=${…} />` |
| `dialog.ask(text)`, `dialog.askText(text, predvolené)` | vlastné dialógy |
| `undo.undoable(názov, async () => { …api.save / upsert / writeDoc… }, { ctx: actions, msg })` | zmazanie / presun vrátiš cez Ctrl+Z: všetko, čo funkcia zapíše cez `api`, sa vráti späť (s `ctx` aj hláška s tlačidlom Späť); `undo.pushUndo({ label, fn })` pre čokoľvek iné |
| `services.healthOf, projectHours, fh, nextDue, mainFile, workDays, rangeDays, holidays, sendStatusMail, timerOf` | funkcie iných modulov |
| `text.queryWords(q)`, `text.score({ title, snippet }, words)`, `text.norm`, `text.stem` | slovenské tvary + SK/EN synonymá z vyhľadávania Ctrl+K (poradie nájdených záznamov) |
| `xlsx(meno, hárky, { format, title })` | exportné okno: náhľad, Excel, PDF a **🖨 Tlačiť** (PDF na A4 s okrajmi, päta s číslom strany). `format: "pdf"` ho otvorí rovno na PDF, `title` ide do päty. Hárok môže mať `repeatRows: n` alebo `[od, do)` (hlavička tabuľky sa opakuje na každej strane) a `landscape: true/false` |
| `saveText(meno, prípona, text)`, `saveBinary(meno, prípona, Uint8Array)`, `readBinary(cesta)` | súbory |
| `zip.zipSync / unzipSync / strToU8 / strFromU8` | zip (fflate) |
| `composeMail(actions, { to, subject, body })` | e-mail v Thunderbirde (inak schránka) |
| `suggest.rankByWords / combine / fitOptions` | návrhy, ktoré človek potvrdí (zhoda slov, spojenie pravidiel a AI) |
| `pdfText(cesta, null, strany)` | text prvých strán PDF |
| `useRecord(rec, save)`, `useFileDrop(fn)`, `openPreset`, `brandOf`, `registry`, `util`, `expr` | ďalšie |

`actions` (v každom komponente): `go(route)`, `open(overlay, props)`, `toast(text, {label, fn})`, `refresh()`,
`data()`, `route()`, `editTask(task)`, `logTime(entry)`, `startTimer()` …

## Testovanie

`npx vite build && npx vite preview` – v prehliadači beží appka s ukážkovými dátami (vstavané moduly z `plugins/`).
Natívne: `PM_DATA_DIR=<priečinok>` + priečinok `modules` v ňom.
