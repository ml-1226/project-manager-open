// SVG text → PNG (Blob) through a canvas; the chart is white, so the picture can go straight into Word / PowerPoint / e-mail.
export async function svgToPng(svgText, w, h, k = 2) {
  const img = new Image();
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgText);
  await img.decode();
  const cv = document.createElement("canvas");
  cv.width = Math.round(w * k); cv.height = Math.round(h * k);
  const g = cv.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height);
  g.scale(k, k);
  g.drawImage(img, 0, 0, w, h);
  return new Promise((res, rej) => cv.toBlob(b => (b ? res(b) : rej(new Error("png"))), "image/png"));
}
export const blobB64 = blob => new Promise(res => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.readAsDataURL(blob); });
