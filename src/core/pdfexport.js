// The browser side of sheetpdf.js: company colours, the Windows font and the logo → PDF bytes.
import { sheetPdf } from "./sheetpdf.js";
import { brandSpec } from "./brand.js";

const bytes = async url => new Uint8Array(await (await fetch(url)).arrayBuffer());
const readFont = async name => bytes("data:font/ttf;base64," + (await window.pm.call("fs_read_b64", { path: "%WINDIR%\\Fonts\\" + name })).b64);
let fonts = null;
const loadFonts = () => (fonts ||= (async () => {
  try { return { regular: await readFont("GOTHIC.TTF"), bold: await readFont("GOTHICB.TTF") }; } // Century Gothic, as in the Excel form
  catch { return { regular: await readFont("arial.ttf"), bold: await readFont("arialbd.ttf") }; }
})().catch(e => { fonts = null; throw e; }));

// JPEG on white (the logo sits in a white cell)
const jpegOf = src => new Promise((ok, fail) => {
  const img = new Image();
  img.onload = async () => {
    const c = document.createElement("canvas");
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0);
    ok({ jpeg: await bytes(c.toDataURL("image/jpeg", 0.92)), width: c.width, height: c.height });
  };
  img.onerror = fail;
  img.src = src;
});

/** one sheet or all sheets of a workbook (each starts on a new page) */
export async function toPdf(sheet, settings, { footer = "" } = {}) {
  const branded = brandSpec({ sheets: [sheet].flat() }, settings).sheets;
  const src = branded.find(s => s.images?.length)?.images[0].data;
  const [f, logo] = await Promise.all([loadFonts(), src ? jpegOf(src).catch(() => null) : null]);
  return sheetPdf(branded, { ...f, logo, footer });
}
