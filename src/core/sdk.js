// SDK for modules – everything a module needs, in one object. A module is plain JavaScript (no build step):
//   export default sdk => ({ id: "contacts", nav: { …, view: Page }, … })     – the same manifest as built-in modules
//   const { html, React, api, t, ui } = sdk;  html`<div className="x">${t("key")}</div>`   (htm = JSX without a compiler)
// Bumping SDK_VERSION = something was removed / changed; modules ask for `sdk: 1` in module.json and get a warning
// when the app is older. New things are only ever added, so old modules keep working.
import React from "react";
import htm from "htm";
import { api } from "./api.js";
import { undoable, pushUndo, undoToast } from "./undo.js";
import { t, loc, getLang, addStrings } from "./i18n.js";
import { useEsc } from "./useEsc.js";
import * as keys from "./keys.js";
import { registry } from "./registry.js";
import * as util from "./util.js";
import { Icon, Cog, Pen, Empty, ErrorNote, Loading, Masonry, usePref, ViewSort, cmpText, ListText, ListView } from "./ui.jsx";
import Boxes, { BoxesBar } from "./Boxes.jsx";
import Menu from "./Menu.jsx";
import ColorField from "./ColorField.jsx";
import { LinkChips, Backlinks, openLink, LINK_TYPES } from "./Links.jsx";
import Presets, { openPreset } from "./Presets.jsx";
import { RefLinesEditor, refLinesSvg, refValues, newRefLine } from "./RefLines.jsx";
import { ask, askText } from "./dialog.jsx";
import { useFileDrop } from "./drop.js";
import { composeMail } from "./mail.js";
import { useRecord } from "./useRecord.js";
import { brandOf } from "./brand.js";
import { pickLogo } from "./logo.js";
import { toPdf } from "./pdfexport.js";
import { exportSheets } from "./exporter.jsx";
import { toB64 } from "./util.js";
import SheetView from "./SheetView.jsx";
import * as expr from "./expr.js";
import { queryWords, score as textScore, norm as textNorm, stem as textStem } from "./smartsearch.js";
import { rankByWords, combine as sugCombine, fitOptions } from "./suggest.js";
import { explainError, errText } from "./errors.js";
import { zipSync, unzipSync, strToU8, strFromU8 } from "fflate";

const fromB64 = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));

export const SDK_VERSION = 1;
const html = htm.bind(React.createElement);
const PdfView = React.lazy(() => import("./PdfView.jsx"));
const PdfPages = React.lazy(() => import("./PdfView.jsx").then(m => ({ default: m.PdfPages })));

export const sdk = Object.freeze({
  version: SDK_VERSION,
  React, html, h: React.createElement, ...pickHooks(React),
  api, t, loc, getLang, addStrings, registry, util, expr, explainError, errText,
  /** Esc closes only the top layer: useEsc(close, enabled = true) – use it in every dialog / panel instead of an own keydown listener */
  useEsc,
  /** keyboard helpers: keys.isTyping(e), keys.matches(e, "Ctrl+Shift+K"), keys.fmtCombo(spec) */
  keys: { isTyping: keys.isTyping, matches: keys.matches, fmtCombo: keys.fmtCombo },
  ui: { Icon, Cog, Pen, Empty, ErrorNote, Loading, Masonry, usePref, ViewSort, cmpText, ListText, ListView, Boxes, BoxesBar, Menu, ColorField, LinkChips, Backlinks, Presets, RefLinesEditor, PdfView, PdfPages, SheetView },
  links: { openLink, LINK_TYPES },
  charts: { refLinesSvg, refValues, newRefLine },
  dialog: { ask, askText },
  /** Ctrl+Z for your own deletes / moves: undoable(label, async () => { …api.save / api.upsert / api.writeDoc… }, { ctx: actions, msg }) puts every record the function changed back; pushUndo({ label, fn }) for anything else */
  undo: { undoable, pushUndo, undoToast },
  /** text matching of the Ctrl+K search (Slovak stems + SK/EN synonyms): words = text.queryWords(q); text.score({ title, snippet }, words) → 0 … 1+ */
  text: { queryWords, score: textScore, norm: textNorm, stem: textStem },
  /** rule-based suggestions a person confirms: rankByWords(text, [{ id, text }]) → [{ id, score }], combine(rule, ai) → { id, conf, src }, fitOptions(options, rankIds, max) */
  suggest: { rankByWords, combine: sugCombine, fitOptions },
  /** text of the first pages of a PDF (with a text layer): pdfText(path, null, maxPages) → string */
  pdfText: (path, onPage, maxPages) => import("./PdfView.jsx").then(m => m.pdfText(path, onPage, maxPages)),
  /** functions other modules offer: healthOf, projectHours, nextDue, mainFile, workDays … */
  get services() { return registry.services; },
  useFileDrop, composeMail, useRecord, openPreset, brandOf, pickLogo,
  /** Excel export in the company colours: sheets = [{ name, cols: [widths], cells: [{ r, c, v, fmt }] }]. opts = { format: "pdf" | "xlsx", title } –
   *  the export window (preview, Excel, PDF, 🖨 Print); a sheet can have repeatRows: n | [from, to) and landscape: true | false for the PDF */
  xlsx: (name, sheets, opts) => exportSheets(name, { sheets }, opts),
  /** the same sheet description as a PDF (Uint8Array) in the company colours */
  sheetPdf: toPdf,
  /** text file via the app's save dialog (csv, md, ics, svg …) */
  saveText: (name, ext, content) => api.call("save_text", { name, ext, content }),
  /** binary file via the save dialog (docx, zip, pdf, png) from a Uint8Array */
  saveBinary: (name, ext, u8) => api.call("save_b64", { name, ext, b64: toB64(u8) }),
  /** any file as a Uint8Array ({ path, name, bytes }) */
  readBinary: async path => { const r = await api.call("fs_read_b64", { path }); return { path: r.path, name: r.name, bytes: fromB64(r.b64) }; },
  /** zip / unzip (fflate): zip({ "a.txt": strToU8("…") }) → Uint8Array */
  zip: { zipSync, unzipSync, strToU8, strFromU8 },
});

function pickHooks(R) {
  const names = ["useState", "useEffect", "useMemo", "useRef", "useCallback", "useLayoutEffect", "useSyncExternalStore", "Suspense", "lazy", "Fragment", "forwardRef", "memo"];
  return Object.fromEntries(names.map(n => [n, R[n]]));
}
