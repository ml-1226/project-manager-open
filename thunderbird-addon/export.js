"use strict";
// Project Manager – export a mail to PDF / PNG. Vibecoded by Martin Lukacin

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const fmt = params.get("fmt") === "png" ? "png" : "pdf";
const ids = (params.get("ids") || "").split(",").map(Number).filter(Number.isFinite);

const PAGE_W_CSS = 800;        // rendered width of the mail
const MAX_CANVAS = 30000;      // stay below the browser's canvas size limit
const A4 = { w: 210, h: 297, margin: 10 };

const T = {
  sk: { render: "Vykresľujem", saving: "Ukladám", done: "Uložené ✓", failed: "Export zlyhal", open: "Otvoriť súbor",
        show: "Zobraziť v priečinku", close: "Zavrieť", from: "Od", to: "Komu", cc: "Kópia", date: "Dátum",
        att: "Prílohy", project: "Projekt", of: "z", saved: "Uložený mail" },
  en: { render: "Rendering", saving: "Saving", done: "Saved ✓", failed: "Export failed", open: "Open file",
        show: "Show in folder", close: "Close", from: "From", to: "To", cc: "Cc", date: "Date",
        att: "Attachments", project: "Project", of: "of", saved: "Mail exported" },
};
let t = T.sk;

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function state(text, cls = "") {
  $("state").textContent = text;
  $("state").className = cls;
}

function buildDoc(d) {
  const row = (k, v) => (v ? `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>` : "");
  const date = new Date(d.date).toLocaleString(d.lang === "en" ? "en-GB" : "sk-SK", { dateStyle: "full", timeStyle: "short" });
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<style>
  html, body { margin: 0; background: #fff; color: #111; }
  body { width: ${PAGE_W_CSS}px; font: 14px/1.45 system-ui, "Segoe UI", Arial, sans-serif; }
  .pm-head { padding: 18px 22px 12px; border-bottom: 2px solid #5b5fc7; background: #f7f7fb; }
  .pm-head h1 { font-size: 19px; margin: 0 0 10px; line-height: 1.3; }
  .pm-head table { border-collapse: collapse; font-size: 13px; }
  .pm-head th { text-align: left; color: #666; font-weight: 600; padding: 2px 14px 2px 0; vertical-align: top; white-space: nowrap; }
  .pm-head td { padding: 2px 0; word-break: break-word; }
  .pm-body { padding: 18px 22px 26px; overflow-wrap: anywhere; }
  .pm-body img { max-width: 100%; height: auto; }
  .pm-body table { max-width: 100%; }
  .pm-body pre { white-space: pre-wrap; }
</style>${d.styles || ""}</head><body>
<div class="pm-head"><h1>${esc(d.subject)}</h1><table>
${row(t.from, d.from)}${row(t.to, d.to)}${row(t.cc, d.cc)}${row(t.date, date)}${row(t.project, d.project)}${row(t.att, d.attachments.join(", "))}
</table></div>
<div class="pm-body">${d.bodyHtml}</div></body></html>`;
}

function loadFrame(html) {
  return new Promise(resolve => {
    const f = $("frame");
    f.onload = async () => {
      const doc = f.contentDocument;
      await Promise.all([...doc.images].map(img => (img.complete ? null : new Promise(r => { img.onload = img.onerror = r; }))));
      await doc.fonts?.ready;
      f.style.height = doc.documentElement.scrollHeight + "px";
      resolve(doc);
    };
    f.srcdoc = html;
  });
}

async function renderRegion(doc, y, height, scale) {
  return html2canvas(doc.body, {
    scale, x: 0, y, width: PAGE_W_CSS, height, windowWidth: PAGE_W_CSS, windowHeight: height,
    backgroundColor: "#ffffff", useCORS: true, logging: false, scrollX: 0, scrollY: 0,
  });
}

// Prefer page breaks at gaps between lines: look for an all-white pixel row near the bottom.
function findBreak(canvas, maxY, minY) {
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  for (let y = Math.floor(maxY); y > minY; y--) {
    const data = ctx.getImageData(0, y, w, 1).data;
    let white = true;
    for (let i = 0; i < data.length; i += 16) {
      if (data[i] < 245 || data[i + 1] < 245 || data[i + 2] < 245) { white = false; break; }
    }
    if (white) return y;
  }
  return Math.floor(maxY);
}

async function toPdf(doc) {
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const contentW = A4.w - 2 * A4.margin;
  const contentH = A4.h - 2 * A4.margin;
  const pxPerMm = PAGE_W_CSS / contentW;
  const pageCss = contentH * pxPerMm;
  const total = doc.body.scrollHeight;
  const scale = 2;
  const chunkCss = Math.min(Math.floor(MAX_CANVAS / scale) - 50, Math.ceil(pageCss * 6));
  let page = 0;
  let y = 0;
  while (y < total - 1) {
    const h = Math.min(chunkCss, total - y);
    const chunk = await renderRegion(doc, y, h, scale);
    let used = 0;
    while (used < h - 1) {
      const remainingCss = h - used;
      let sliceCss = Math.min(pageCss, remainingCss);
      const isLastOfChunk = sliceCss >= remainingCss;
      if (!isLastOfChunk) {
        const br = findBreak(chunk, (used + sliceCss) * scale, (used + sliceCss * 0.8) * scale);
        sliceCss = br / scale - used;
      } else if (y + h < total - 1) {
        break; // finish this partial slice with the next chunk
      }
      const c = document.createElement("canvas");
      c.width = chunk.width;
      c.height = Math.max(1, Math.round(sliceCss * scale));
      c.getContext("2d").drawImage(chunk, 0, Math.round(used * scale), c.width, c.height, 0, 0, c.width, c.height);
      if (page++) pdf.addPage();
      pdf.addImage(c.toDataURL("image/jpeg", 0.92), "JPEG", A4.margin, A4.margin, contentW, sliceCss / pxPerMm);
      used += sliceCss;
      $("prog").value = Math.min(0.95, (y + used) / total);
    }
    y += used;
  }
  return [pdf.output("blob")];
}

async function toPng(doc) {
  const total = doc.body.scrollHeight;
  let scale = 2;
  if (total * scale > MAX_CANVAS) scale = Math.max(1, MAX_CANVAS / total);
  const partCss = Math.floor(MAX_CANVAS / scale) - 10;
  const blobs = [];
  for (let y = 0; y < total; y += partCss) {
    const c = await renderRegion(doc, y, Math.min(partCss, total - y), scale);
    blobs.push(await new Promise(r => c.toBlob(r, "image/png")));
    $("prog").value = Math.min(0.95, (y + partCss) / total);
  }
  return blobs;
}

let lastDownload = null;

async function exportOne(id, index) {
  const d = await messenger.runtime.sendMessage({ cmd: "exportData", id });
  t = T[d.lang] || T.sk;
  $("open").textContent = t.open;
  $("show").textContent = t.show;
  $("close").textContent = t.close;
  const prefix = ids.length > 1 ? `(${index + 1} ${t.of} ${ids.length}) ` : "";
  $("title").textContent = `${prefix}${d.subject}`;
  document.title = `Project Manager – ${d.subject}`;
  state(`${t.render}…`);
  $("prog").value = 0.05;
  const doc = await loadFrame(buildDoc(d));
  const blobs = fmt === "pdf" ? await toPdf(doc) : await toPng(doc);
  state(`${t.saving}…`);
  for (let i = 0; i < blobs.length; i++) {
    const suffix = blobs.length > 1 ? `_part${i + 1}` : "";
    const filename = `${d.dir}/${d.base}${suffix}.${fmt}`;
    const url = URL.createObjectURL(blobs[i]);
    lastDownload = await messenger.runtime.sendMessage({ cmd: "saveExport", url, filename, saveAs: d.saveAs, title: t.saved });
  }
  $("prog").value = 1;
  return d;
}

async function run() {
  const { theme = "auto" } = await messenger.storage.local.get({ theme: "auto" });
  document.documentElement.dataset.theme = theme;
  $("close").onclick = () => window.close();
  $("open").onclick = () => messenger.runtime.sendMessage({ cmd: "openDownload", id: lastDownload });
  $("show").onclick = () => messenger.runtime.sendMessage({ cmd: "showDownload", id: lastDownload });
  let last = null;
  try {
    for (let i = 0; i < ids.length; i++) last = await exportOne(ids[i], i);
    state(t.done, "ok");
    $("open").hidden = $("show").hidden = lastDownload == null;
    if (last?.close && !last.saveAs) setTimeout(() => window.close(), 4000);
  } catch (e) {
    console.error(e);
    state(`${t.failed}: ${e.message || e}`, "err");
  }
}

run();
