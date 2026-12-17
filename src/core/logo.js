// Choose a picture as a logo: kept small (max 600 px wide) as a data URL, with its size for Excel.
const load = src => new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = src; });

export async function pickLogo() {
  const [path] = (await window.pm.call("pick_files", { def: null })) || [];
  if (!path) return null;
  const img = await load(await window.pm.call("image_data_url", { path }));
  const w0 = img.naturalWidth || 600, h0 = img.naturalHeight || 300;
  const k = Math.min(1, 600 / w0, 300 / h0);
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w0 * k));
  c.height = Math.max(1, Math.round(h0 * k));
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return { logo: c.toDataURL("image/png"), logoW: c.width, logoH: c.height };
}
