// Plain-language explanation of the common Python errors in the log of a script run (pure; texts are i18n keys scHint_<id>).
// explainLog(log) → [{ id, params, line, fix? }] – fix: { pip } = one click installs the missing package.

// import name → package on PyPI (when they differ)
export const PIP = { cv2: "opencv-python-headless", PIL: "pillow", docx: "python-docx", yaml: "pyyaml", sklearn: "scikit-learn", fitz: "pymupdf", dateutil: "python-dateutil", bs4: "beautifulsoup4", serial: "pyserial", Crypto: "pycryptodome" };

const RULES = [
  { id: "pfmod", re: /No module named '?powerfactory/i, params: () => ({}) },
  { id: "module", re: /No module named '([\w.]+)'/, params: m => { const top = m[1].split(".")[0]; return { mod: top, pip: PIP[top] || top }; }, fix: p => ({ pip: p.pip }) },
  { id: "import", re: /ImportError: cannot import name '([^']+)'/, params: m => ({ name: m[1] }) },
  { id: "nofile", re: /FileNotFoundError:.*?['"](.+?)['"]\s*$/, params: m => ({ path: m[1].replace(/\\\\/g, "\\") }) },
  { id: "nofile", re: /FileNotFoundError/, params: () => ({ path: "" }) },
  { id: "perm", re: /PermissionError:.*?['"](.+?)['"]\s*$/, params: m => ({ path: m[1].replace(/\\\\/g, "\\") }) },
  { id: "perm", re: /PermissionError/, params: () => ({ path: "" }) },
  { id: "syntax", re: /(Syntax|Indentation|Tab)Error: (.*)$/, params: m => ({ msg: m[2] }) },
  { id: "key", re: /KeyError: (.+)$/, params: m => ({ key: m[1].replace(/^['"]|['"]$/g, "") }) },
  { id: "name", re: /NameError: name '([^']+)' is not defined/, params: m => ({ name: m[1] }) },
  { id: "float", re: /ValueError: could not convert string to float: (.+)$/, params: m => ({ val: m[1] }) },
  { id: "zero", re: /ZeroDivisionError/, params: () => ({}) },
  { id: "index", re: /IndexError: (.+)$/, params: m => ({ msg: m[1] }) },
  { id: "encoding", re: /UnicodeDecodeError/, params: () => ({}) },
  { id: "type", re: /TypeError: (.+)$/, params: m => ({ msg: m[1] }) },
  { id: "empty", re: /ValueError: (min|max)\(\) arg is an empty sequence|ValueError: zero-size array/, params: () => ({}) },
  { id: "start", re: /Python could not be started/, params: () => ({}) },
  { id: "exit", re: /^SystemExit: (.+)$/, params: m => ({ msg: m[1] }) },
];

export function explainLog(log) {
  const lines = (log || []).map(l => String(l.line ?? "")).filter(Boolean);
  // the error is the last line that looks like "SomeError: …" (the traceback ends with it)
  let at = -1;
  for (let i = lines.length - 1; i >= 0; i--) if (/^\s*[A-Za-z_.]*(Error|Exception|Exit)\b/.test(lines[i]) || /^Python could not be started/.test(lines[i])) { at = i; break; }
  if (at < 0) return [];
  const text = lines[at].trim();
  let line = null;
  for (let i = at; i >= 0; i--) { const m = lines[i].match(/File ".*", line (\d+)/); if (m) { line = +m[1]; break; } }
  for (const r of RULES) {
    const m = text.match(r.re);
    if (m) { const params = r.params(m); return [{ id: r.id, params, line, ...(r.fix ? { fix: r.fix(params) } : {}) }]; }
  }
  return [{ id: "other", params: { msg: text }, line }];
}
