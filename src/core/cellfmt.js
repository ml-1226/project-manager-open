// How Excel shows a cell of a sheet description (dates, decimals, per cent) – for the preview and the PDF.
export function cellText(c) {
  const v = c.v, num = c.fmt?.num;
  if (typeof v !== "number") return String(v ?? "");
  if (num && /[dy]/i.test(num)) {
    const d = new Date(Date.UTC(1899, 11, 30) + v * 864e5);
    const day = d.getUTCDate(), month = d.getUTCMonth() + 1, year = String(d.getUTCFullYear());
    const part = { d: day, dd: String(day).padStart(2, "0"), m: month, mm: String(month).padStart(2, "0"), yy: year.slice(2), yyyy: year };
    return num.replace(/\\/g, "").replace(/yyyy|yy|dd|d|mm|m/gi, k => part[k.toLowerCase()]);
  }
  const dec = num?.match(/0(?:\.(0+))?/);
  if (!dec) return String(+v.toPrecision(12));
  const pct = num.includes("%");
  return (pct ? v * 100 : v).toFixed(dec[1]?.length || 0) + (pct ? "%" : "");
}

/** column widths of a sheet, also for columns used by cells but not listed */
export function colsOf(sheet) {
  const n = Math.max(sheet.cols?.length || 0, ...(sheet.cells || []).map(c => c.c + 1), ...(sheet.merges || []).map(m => m.c2 + 1));
  return Array.from({ length: n }, (_, i) => sheet.cols?.[i] ?? 8.43);
}
