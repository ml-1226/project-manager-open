export const IN_ST = ["missing", "requested", "partial", "received", "na"];

export const inputStats = list => {
  const c = Object.fromEntries(IN_ST.map(s => [s, 0]));
  for (const i of list) c[IN_ST.includes(i.status) ? i.status : "missing"]++;
  const total = list.length - c.na;
  return { c, total, done: c.received, pct: total ? c.received / total : 0 };
};

// an input can have several files (older data: one "file" string)
export const filesOf = v => (Array.isArray(v.files) && v.files.length ? v.files : v.file ? [{ path: v.file }] : []);
export const baseName = p => String(p || "").split(/[\\/]/).pop();
export const extOf = p => (baseName(p).match(/\.([^.]+)$/)?.[1] || "").toLowerCase();
const ICONS = { pdf: "📕", doc: "📘", docx: "📘", xls: "📗", xlsx: "📗", xlsm: "📗", csv: "📗", pfd: "⚡", dz: "⚡", zip: "🗜", "7z": "🗜", rar: "🗜", dwg: "📐", dxf: "📐",
  png: "🖼", jpg: "🖼", jpeg: "🖼", ppt: "📙", pptx: "📙", txt: "📄", msg: "✉️", eml: "✉️", py: "🐍", m: "🧮", mat: "🧮" };
export const fileIcon = p => ICONS[extOf(p)] || "📄";
export const fmtSize = b => (b == null ? "" : b < 1024 ? b + " B" : b < 1048576 ? (b / 1024).toFixed(0) + " kB" : b < 1073741824 ? (b / 1048576).toFixed(1) + " MB" : (b / 1073741824).toFixed(2) + " GB");
