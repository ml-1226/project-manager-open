# Moduly – ako pridať novú funkciu

Každá funkcia aplikácie je samostatný modul v `src/modules/<id>/`. Jadro (`src/core/`) nevie nič o úlohách, poznámkach ani vstupoch,
iba vykreslí to, čo moduly deklarujú. **Nová funkcia = nový priečinok `src/modules/<id>/` s `index.js`** – program ho nájde
sám (`import.meta.glob`), netreba nič meniť v jadre ani v iných moduloch.

Moduly sa dajú vypnúť v **Nastavenia → Moduly** (`settings.modulesOff`). Vypnutý modul zmizne zo všetkého (menu, projekt,
Dnes, Nastavenia, hľadanie…), jeho dáta zostanú. Po zmene sa okno obnoví (spustia sa / zastavia `init` háčiky).
Rust (`src-tauri/`) netreba meniť – dáta sa ukladajú cez všeobecné úložisko.

## Úložisko (`core/api.js`)

| Volanie | Čo robí | Súbor na disku |
|---|---|---|
| `api.save(col, item)` | vloží / zlúči záznam (bez `id` → nové id) | `<col>.json` |
| `api.upsert(col, items)` | viac záznamov naraz | `<col>.json` |
| `api.remove(col, id \| ids)` | zmaže záznamy | `<col>.json` |
| `api.where(col, field, value, set?)` | zmaže (bez `set`) alebo upraví všetky záznamy s `field === value` | `<col>.json` |
| `api.readFile / writeFile / removeFile(col, id, ext)` | súbor k záznamu (`md`, `txt`, `json`, `excalidraw`, `csv`) | `<col>/<id>.<ext>` |
| `api.searchFiles(col, ext, q)` | fulltext v súboroch | |
| `api.readDoc / writeDoc(name, value)` | samostatný JSON dokument | `<name>.json` |
| `api.call(cmd, args)` | špeciálny Rust príkaz modulu (napr. `export_inputs`) | |

Názvy kolekcií: malé písmená, číslice, `-`.

## Manifest modulu (`index.js`) – všetko je voliteľné

```js
export default {
  id: "contacts", order: 70,
  pkg: "basic",                       // balík v Nastavenia → Moduly (nový balík: i18n kľúč modPkg_<pkg>)
  title: { sk: "Kontakty", en: "Contacts" }, desc: { sk: "…", en: "…" },
  core: false,                        // true = súčasť základu, nedá sa vypnúť
  requires: ["media"],                // bez týchto modulov sa nezapne
  init: ctx => () => {},              // štart v hlavnom okne (napr. presmerovanie dialógov), vráti upratanie
  collections: ["contacts"],          // načíta sa do data.contacts
  docs: ["contact-groups"],           // načíta sa do data.docs["contact-groups"]
  i18n: { sk: {...}, en: {...} },
  nav: { hub: "docs", order: 73, icon: "…", label: "contacts", view: Comp, badge: data => n, full: false },
                                      // hub: plan | hours | notes | docs = karta v spoločnej položke menu; bez hub = vlastná položka
                                      // section: "tools" = skryté, kým si ich používateľ nepridá (settings.navTools), desc: i18n
                                      // kľúč popisu do okna „Pridať nástroj“; "help" = dole pri Nastaveniach
  toolSource: { label: "scripts", list: async data => [{ id, name, icon, desc, route }] },
                                      // vlastné položky modulu, ktoré sa dajú pridať do menu ako nástroj
  projectTab: { order: 60, label: (data, project) => "…", view: Comp, full: false, more: false },  // more: true = karta sa schová pod „Viac ›“
  overview: [{ order, view }],        // panely v Prehľade projektu  – props {data, actions, project, patch, route}
  projectHeader: [{ order, view }],   // tlačidlá v hlavičke projektu
  textTools: [{ order, slot: "note" | "mail", view }],   // pod textom poznámky / e-mailu (view dostane { kind, id, title, text, projectId, data, actions }) – preklad, zhrnutie
  taskFields: [{ order, view({ f, set, data, actions, panel }) }], // blok pod poľami úlohy (okno aj panel); f = upravovaná úloha, set(kľúč, hodnota)
  gates: [{ order, run: ({ kind, project, milestone, data }) => [{ level: "warn" | "info", text, tab }] }],  // kontrola pred uzavretím projektu (kind "project-done") / odovzdaním míľnika ("milestone"); jadro ukáže zoznam, používateľ sa rozhodne (core/gates.js)
  projectCard: [{ order, view }],     // časť karty projektu v zozname
  today: [{ order, view }],           // widget na obrazovke Dnes
  settings: [{ order, view }],        // panel v Nastaveniach
  overlays: { name: Comp },           // okná; otvoria sa cez actions.open("name", props)
  actions: ctx => ({ ... }),          // nové akcie pre ostatné moduly (napr. editTask)
  keys: [{ key: "t", ctrl: true, shift: true, label: "i18nKey", run: actions => … }],  // nástroj = Ctrl+Shift+písmeno; label → zoznam skratiek (?)
  hotkeys: [{ keys: "Alt+← / Alt+→", label: "i18nKey", group: "i18nKey" }],        // klávesy len na tvojej stránke (iba dokumentácia do prehľadu ?)
  events: { "quick-add": actions => … },   // udalosti z Rustu
  search: (data, q) => [{ key, icon, title, projectId, route }],
  searchAsync: async (data, q) => [...],
  timelineKinds: { k: { sym: "●", label: "…", order } },
  timeline: data => [{ k, date | at, title, projectId, label?, route | run(actions) }],
  morning: data => ["text do ranného prehľadu"],
  morningAsync: async data => "text do ranného oznámenia (napr. AI súhrn) alebo null",
  remind: (data, now) => [{ key, title, body }],
  onProjectDelete: (projectId, ctx) => Promise,
  sideFoot: [{ order, view }],        // ľavý panel dole (stav Thunderbirdu, tlačidlo aktualizácie)
  manual: [{ order, id, title, md }], // kapitola Dokumentácie – typicky import MANUAL from "./manual.md?raw"
};
```

## Stavebné bloky (`src/core/`) – používaj ich, nepíš nové

| Komponent | Na čo |
|---|---|
| `Boxes` + `BoxesBar` | boxy stránky: Zoznam / Mriežka, poradie ťahaním, šírka 1–3, zámok; `<Boxes id="…" defaults={{ chart: 2 }}>` (deti s `key`) |
| `Workspace` | voľné okná (presun, zmena veľkosti, zámok) – Skripty |
| `Menu` | rozbaľovacie menu `items=[{ label, hint, onClick, danger, disabled } \| { sep } \| { head }]` |
| `Presets` | uložené sady vstupov nástroja (`kind`, kolekcia `presets`) |
| `ColorField` | výber farby (palety + HEX / RGB) |
| `Markdown` | čítanie Markdownu (dokumentácia) |
| `expr.js` | bezpečné vzorce `parse / evaluate / toExcel` (stĺpce Diagramov, Excel vzorce) |
| `useRecord` | lokálna úprava záznamu s ukladaním na pozadí |
| `usePref` | malé UI nastavenia v localStorage |

Excel: `window.pm.call("xlsx_save", { name, spec: { sheets: [{ name, cols, cells: [{ r, c, v | f, fmt }], charts, autofilter, freeze }] } })`.

Ťažké komponenty načítavaj cez `React.lazy`, aby sa aplikácia spúšťala rýchlo.

## Responzívnosť

- Okno má minimum 800 × 560 px. Pod 1100 px šírky sa bočný panel zbalí na ikony (aj ručne cez Ctrl+B).
- Rozloženia reagujú na šírku obsahu (`@container main`), nie na šírku okna.
- Mriežky používajú `minmax(min(100%, X), 1fr)` – prvok nie je užší ako X, ani širší ako dostupné miesto.
