// Block builder – pure logic (no React): block definitions, program tree, Python generator.
//
// A program is a tree of blocks: { v: 1, name, desc, blocks: [{ uid, type, vals, ask, children? }], custom: { id: def } }.
// generate() turns it into a plain runnable .py: `# @pm` header, `@in` constants (parameters marked "ask at run" – they become
// the form of the Scripts page), helper functions, the code of the blocks, and one last line `# @blocks …` with the program
// itself, so the builder can open the script again. The file stays an ordinary script – it also runs without the app.
import { pyStr } from "./spec.js";

const b2 = (sk, en) => ({ sk, en });

// ---------------------------------------------------------------------------------------------------------------- kinds
// what a variable holds – the block parameters offer only the matching variables first
export const KINDS = {
  any: b2("hodnota", "value"), table: b2("tabuľka", "table"), list: b2("zoznam", "list"), number: b2("číslo", "number"),
  path: b2("cesta", "path"), files: b2("súbory", "files"), obj: b2("prvok PF", "PF object"), objs: b2("prvky PF", "PF objects"), pf: b2("PowerFactory", "PowerFactory"),
};

export const CATS = [
  { id: "files", icon: "📁", color: "#3b82f6", name: b2("Súbory", "Files") },
  { id: "data", icon: "🧮", color: "#8b5cf6", name: b2("Dáta", "Data") },
  { id: "chart", icon: "📈", color: "#f59e0b", name: b2("Grafy", "Charts") },
  { id: "flow", icon: "🔁", color: "#10b981", name: b2("Riadenie", "Flow") },
  { id: "pf", icon: "⚡", color: "#ef4444", name: b2("PowerFactory", "PowerFactory") },
  { id: "report", icon: "📄", color: "#0ea5e9", name: b2("Report", "Report") },
  { id: "other", icon: "🧰", color: "#64748b", name: b2("Ostatné", "Other") },
  { id: "custom", icon: "⭐", color: "#ec4899", name: b2("Moje bloky", "My blocks") },
];
export const catOf = id => CATS.find(c => c.id === id) || CATS[CATS.length - 1];

// parameter types: text num bool choice folder file (can be asked at run) · var out expr code (code only)
export const ASKABLE = ["text", "num", "bool", "choice", "folder", "file"];
export const PARAM_TYPES = ["text", "num", "bool", "choice", "folder", "file", "var", "out", "expr", "code"];

// ------------------------------------------------------------------------------------------------------------- helpers
// Python helper functions the blocks use; written once into the script (id → code, in this order)
const PRELUDE = [
  { id: "mpl", code: `import matplotlib\nmatplotlib.use("Agg")\nimport matplotlib.pyplot as plt`, needs: ["matplotlib"] },
  { id: "out", imports: ["import os"], code: `def _out(name):
    """Path in the output folder (a full path is left as it is)."""
    name = str(name)
    if os.path.isabs(name):
        return name
    base = OUT_DIR or os.getcwd()
    os.makedirs(base, exist_ok=True)
    return os.path.join(base, name)` },
  { id: "num", code: `def _num(x):
    """Text -> number (also with a decimal comma); anything else is left as it is."""
    if isinstance(x, (int, float)):
        return x
    s = str(x).strip().replace("\\u00a0", "").replace(" ", "")
    try:
        return float(s.replace(",", "."))
    except ValueError:
        return x` },
  { id: "readcsv", uses: ["num"], imports: ["import csv", "import io"], code: `def _read_csv(path, delimiter="auto"):
    """CSV -> list of rows (dict). Delimiter is detected; numbers are converted."""
    with open(path, newline="", encoding="utf-8-sig", errors="replace") as f:
        text = f.read()
    if delimiter == "auto":
        try:
            delimiter = csv.Sniffer().sniff(text[:4096], delimiters=";,\\t|").delimiter
        except csv.Error:
            delimiter = ";" if text.count(";") > text.count(",") else ","
    elif delimiter == "tab":
        delimiter = "\\t"
    rows = csv.DictReader(io.StringIO(text), delimiter=delimiter)
    return [{k: _num(v) for k, v in r.items() if k is not None} for r in rows]` },
  { id: "readxlsx", code: `def _read_xlsx(path, sheet=None):
    """Excel sheet -> list of rows (dict); the first row holds the column names."""
    from openpyxl import load_workbook
    wb = load_workbook(path, read_only=True, data_only=True)
    ws = wb[sheet] if sheet else wb.active
    it = ws.iter_rows(values_only=True)
    head = [str(h) if h is not None else "col%d" % i for i, h in enumerate(next(it, []))]
    return [dict(zip(head, r)) for r in it]`, needs: ["openpyxl"] },
  { id: "writecsv", imports: ["import csv"], code: `def _write_csv(path, table, delimiter=";"):
    cols = list(dict.fromkeys(k for r in table for k in r))
    with open(path, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=cols, delimiter="\\t" if delimiter == "tab" else delimiter)
        w.writeheader()
        w.writerows(table)` },
  { id: "writexlsx", code: `def _write_xlsx(path, table, sheet="Data"):
    from openpyxl import Workbook
    wb = Workbook()
    ws = wb.active
    ws.title = str(sheet)[:31]
    cols = list(dict.fromkeys(k for r in table for k in r))
    ws.append(cols)
    for r in table:
        ws.append([r.get(c) for c in cols])
    wb.save(path)`, needs: ["openpyxl"] },
  { id: "cmp", uses: ["num"], imports: ["import operator"], code: `_OPS = {"==": operator.eq, "!=": operator.ne, ">": operator.gt, "<": operator.lt, ">=": operator.ge, "<=": operator.le}


def _cmp(a, op, b):
    a, b = _num(a), _num(b)
    if op == "contains":
        return str(b).lower() in str(a).lower()
    try:
        return _OPS[op](a, b)
    except TypeError:
        return _OPS[op](str(a), str(b))` },
  { id: "stat", code: `def _stat(op, values):
    nums = [v for v in values if isinstance(v, (int, float))]
    if op == "count":
        return len(values)
    if not nums:
        return None
    return {"min": min, "max": max, "sum": sum, "mean": lambda x: sum(x) / len(x)}[op](nums)` },
  { id: "sample", imports: ["import math"], code: `def _sample(kind):
    """Made-up example data (no file needed) – swap this block for Read CSV / Read Excel to use your own."""
    rows = []
    if kind == "fault":  # voltage dip: 0.5 s fault at 0.2 p.u., then a recovery
        for i in range(60):
            u = 1.0 if i < 10 else 0.2 if i < 20 else min(1.0, 0.2 + 0.04 * (i - 19))
            rows.append({"t": round(i * 0.05, 2), "U": round(u, 3), "I": round(0.1 + (1 - u) * 1.8, 3)})
    elif kind == "profile":  # one day: consumption and PV generation in MW
        for h in range(24):
            load = 3.0 + 1.5 * math.sin((h - 14) * math.pi / 12)
            pv = max(0.0, 4.0 * math.sin((h - 6) * math.pi / 12)) if 6 <= h <= 18 else 0.0
            rows.append({"hodina": h, "P_load": round(load, 2), "P_pv": round(pv, 2)})
    else:  # buses: name, rated voltage, voltage in p.u. (as after a load flow)
        for i in range(12):
            rows.append({"Bus": "BUS-%02d" % (i + 1), "Un_kV": (110, 22, 0.69)[i % 3], "U_pu": round(0.95 + 0.013 * ((i * 7) % 10), 3)})
    return rows` },
  { id: "sortkey", uses: ["num"], code: `def _sortkey(v):
    v = _num(v)
    return (0, v, "") if isinstance(v, (int, float)) else (1, 0, str(v))` },
  { id: "pfattr", code: `def _pf_attr(obj, attr):
    try:
        return obj.GetAttribute(attr)
    except Exception:
        return None` },
  { id: "pmstep", imports: ["import json", "import atexit", "import sys"], code: String.raw`_PM_STEPS = {}
_PM_SENT = {}
_PM_PAUSE = False


def _pm_cell(x):
    if x is None or isinstance(x, (bool, int)):
        return x
    if isinstance(x, float):
        return x if x == x and abs(x) != float("inf") else str(x)
    return str(x)[:60]


def _pm_sum(v):
    try:
        if hasattr(v, "__fspath__"):
            return {"k": "text", "v": str(v)}
        if hasattr(v, "__fspath__"):
            return {"k": "text", "v": str(v)}
        if v is None or isinstance(v, (bool, str)):
            return {"k": "text", "v": repr(v) if not isinstance(v, str) else v[:200]}
        if isinstance(v, (int, float)):
            return {"k": "num", "v": _pm_cell(v)}
        if isinstance(v, (list, tuple)):
            if v and all(isinstance(r, dict) for r in v[:50]):
                cols = []
                for r in v[:200]:
                    for k in r:
                        if k not in cols:
                            cols.append(k)
                cols = cols[:30]
                return {"k": "table", "n": len(v), "cols": [str(c) for c in cols], "rows": [[_pm_cell(r.get(c)) for c in cols] for r in v[:8]]}
            return {"k": "list", "n": len(v), "head": [_pm_cell(x) for x in v[:12]]}
        return {"k": "text", "v": repr(v)[:200]}
    except Exception:
        return {"k": "text", "v": "?"}


def _pm_step(_u, **kw):
    n = _PM_STEPS.get(_u, (0,))[0] + 1
    _PM_STEPS[_u] = (n, {k: _pm_sum(v) for k, v in kw.items()})


def _pm_flush():
    for uid, (n, vs) in list(_PM_STEPS.items()):
        if _PM_SENT.get(uid) != n:
            _PM_SENT[uid] = n
            print("PMSTEP" + json.dumps({"u": uid, "n": n, "v": vs}, ensure_ascii=False, default=str), flush=True)


def _pm_pause(_u, **kw):
    """Step-by-step run: report the block, then wait for the app ("next" = one more block, anything else = run to the end)."""
    global _PM_PAUSE
    if kw:
        _pm_step(_u, **kw)
    if not _PM_PAUSE:
        return
    _pm_flush()
    print("PMPAUSE" + _u, flush=True)
    try:
        cmd = sys.stdin.readline().strip()
    except Exception:
        cmd = ""
    if cmd != "next":
        _PM_PAUSE = False


atexit.register(_pm_flush)` },
  { id: "report", uses: ["out"], imports: ["import zipfile", "import struct", "import base64", "import datetime", "import html as _html"], code: String.raw`_REP = []


def _rep_add(kind, *args):
    _REP.append((kind,) + args)


def _rep_cell(c):
    if c is None:
        return ""
    if isinstance(c, float):
        return "%.6g" % c
    return str(c)


def _rep_cols(rows):
    cols = []
    for r in rows:
        for c in r:
            if c not in cols:
                cols.append(c)
    return cols


def _rep_png_size(data):
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return struct.unpack(">II", data[16:24])
    return (800, 450)


def _rep_html(title):
    e = _html.escape
    out = ['<!doctype html><html><head><meta charset="utf-8"><title>%s</title><style>body{font-family:"Segoe UI",Arial,sans-serif;max-width:920px;margin:32px auto;padding:0 18px;color:#111;line-height:1.5}table{border-collapse:collapse;margin:8px 0 18px}td,th{border:1px solid #bbb;padding:4px 9px;font-size:13px;text-align:left}th{background:#eef0f8}img{max-width:100%%}figcaption{color:#555;font-size:12.5px}h1,h2{margin-top:1.4em}.d{color:#666}</style></head><body>' % e(title or "Report")]
    if title:
        out.append("<h1>%s</h1><p class='d'>%s</p>" % (e(title), datetime.date.today().isoformat()))
    for it in _REP:
        k = it[0]
        if k in ("h1", "h2"):
            out.append("<%s>%s</%s>" % (k, e(it[1]), k))
        elif k == "p":
            out.append("<p>%s</p>" % e(it[1]))
        elif k == "table":
            rows = list(it[2])[: int(it[3])]
            cols = _rep_cols(rows)
            if it[1]:
                out.append("<h3>%s</h3>" % e(it[1]))
            out.append("<table><tr>" + "".join("<th>%s</th>" % e(str(c)) for c in cols) + "</tr>")
            for r in rows:
                out.append("<tr>" + "".join("<td>%s</td>" % e(_rep_cell(r.get(c))) for c in cols) + "</tr>")
            out.append("</table>")
        elif k == "img":
            try:
                with open(it[1], "rb") as f:
                    data = f.read()
            except OSError:
                out.append("<p><i>(missing image: %s)</i></p>" % e(str(it[1])))
                continue
            mime = "image/jpeg" if str(it[1]).lower().endswith((".jpg", ".jpeg")) else "image/png"
            out.append('<figure><img src="data:%s;base64,%s"><figcaption>%s</figcaption></figure>' % (mime, base64.b64encode(data).decode(), e(it[2])))
    out.append("</body></html>")
    return "\n".join(out)


def _rep_docx(path, title):
    X = lambda s: str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"'
    body, rels, media = [], [], []

    def para(text, style=None, bold=False, italic=False):
        ppr = '<w:pPr><w:pStyle w:val="%s"/></w:pPr>' % style if style else ""
        rpr = "<w:rPr>%s%s</w:rPr>" % ("<w:b/>" if bold else "", "<w:i/>" if italic else "")
        return '<w:p>%s<w:r>%s<w:t xml:space="preserve">%s</w:t></w:r></w:p>' % (ppr, rpr, X(text))

    if title:
        body.append(para(title, "Title"))
        body.append(para(datetime.date.today().isoformat(), italic=True))
    for it in _REP:
        k = it[0]
        if k == "h1":
            body.append(para(it[1], "Heading1"))
        elif k == "h2":
            body.append(para(it[1], "Heading2"))
        elif k == "p":
            body.append(para(it[1]))
        elif k == "table":
            rows = list(it[2])[: int(it[3])]
            cols = _rep_cols(rows)
            if it[1]:
                body.append(para(it[1], "Heading3"))
            if not cols:
                continue
            t = ['<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="0" w:type="auto"/></w:tblPr>']
            t.append("<w:tr>" + "".join('<w:tc><w:p><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">%s</w:t></w:r></w:p></w:tc>' % X(c) for c in cols) + "</w:tr>")
            for r in rows:
                t.append("<w:tr>" + "".join('<w:tc><w:p><w:r><w:t xml:space="preserve">%s</w:t></w:r></w:p></w:tc>' % X(_rep_cell(r.get(c))) for c in cols) + "</w:tr>")
            t.append("</w:tbl>")
            body.append("".join(t))
            body.append("<w:p/>")
        elif k == "img":
            try:
                with open(it[1], "rb") as f:
                    data = f.read()
            except OSError:
                body.append(para("(missing image: %s)" % it[1], italic=True))
                continue
            n = len(media) + 1
            ext = "jpg" if str(it[1]).lower().endswith((".jpg", ".jpeg")) else "png"
            media.append(("media/image%d.%s" % (n, ext), data))
            rels.append('<Relationship Id="rIdI%d" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image%d.%s"/>' % (n, n, ext))
            w, h = _rep_png_size(data)
            cx = min(w * 9525, 6100000)
            cy = int(cx * h / max(w, 1))
            body.append('<w:p><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="%d" cy="%d"/><wp:docPr id="%d" name="Picture %d"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="%d" name="image%d.%s"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdI%d"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="%d" cy="%d"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>' % (cx, cy, n, n, n, n, ext, n, cx, cy))
            if it[2]:
                body.append(para(it[2], italic=True))
    doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document %s><w:body>%s<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>' % (NS, "".join(body))
    heading = lambda i, sz: '<w:style w:type="paragraph" w:styleId="Heading%d"><w:name w:val="heading %d"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="280" w:after="100"/><w:outlineLvl w:val="%d"/></w:pPr><w:rPr><w:b/><w:color w:val="1F3864"/><w:sz w:val="%d"/></w:rPr></w:style>' % (i, i, i - 1, sz)
    styles = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>'
              '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>'
              '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:rPr><w:b/><w:sz w:val="48"/><w:color w:val="1F3864"/></w:rPr></w:style>'
              + heading(1, 34) + heading(2, 28) + heading(3, 24) +
              '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>'
              '<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="999999"/><w:left w:val="single" w:sz="4" w:space="0" w:color="999999"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="999999"/><w:right w:val="single" w:sz="4" w:space="0" w:color="999999"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="999999"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="999999"/></w:tblBorders></w:tblPr></w:style></w:styles>')
    ctypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'
    root = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
    drels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>%s</Relationships>' % "".join(rels)
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", ctypes)
        z.writestr("_rels/.rels", root)
        z.writestr("word/document.xml", doc)
        z.writestr("word/styles.xml", styles)
        z.writestr("word/_rels/document.xml.rels", drels)
        for name, data in media:
            z.writestr("word/" + name, data)


def _rep_save(path, fmt, title):
    fmt = "html" if str(fmt).lower() == "html" else "docx"
    if not str(path).lower().endswith("." + fmt):
        path = str(path) + "." + fmt
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    if fmt == "html":
        with open(path, "w", encoding="utf-8") as f:
            f.write(_rep_html(title))
    else:
        _rep_docx(path, title)
    return path` },
];
const PRE = new Map(PRELUDE.map((p, i) => [p.id, { ...p, i }]));

// ------------------------------------------------------------------------------------------------------ block library
const FILE_OUT = { k: "out", type: "out", kind: "files", def: "files", label: b2("Uložiť zoznam ako", "Save the list as") };
const TABLE_OUT = { k: "out", type: "out", kind: "table", def: "table", label: b2("Uložiť tabuľku ako", "Save the table as") };
const vTable = { k: "table", type: "var", kind: ["table"], label: b2("Tabuľka", "Table") };
const vList = { k: "list", type: "var", kind: ["list"], label: b2("Zoznam", "List") };
const vFile = { k: "file", type: "var", kind: ["path"], label: b2("Súbor", "File") };
const vApp = { k: "app", type: "var", kind: ["pf"], label: b2("PowerFactory", "PowerFactory") };
const delimChoice = (def = "auto") => ({ k: "delim", type: "choice", def, label: b2("Oddeľovač", "Delimiter"),
  opts: [{ v: "auto", l: b2("automaticky", "automatic") }, { v: ";", l: b2("; bodkočiarka", "; semicolon") }, { v: ",", l: b2(", čiarka", ", comma") }, { v: "tab", l: b2("tabulátor", "tab") }, { v: "|", l: "|" }] });

export const BUILTIN = [
  // ---- files
  { id: "sample", cat: "files", icon: "🧪", name: b2("Ukážkové dáta", "Example data"), desc: b2("Vymyslené dáta na vyskúšanie – nič nevyberáš. Na vlastné dáta ho nahraď blokom Načítať CSV / Excel", "Made-up data to try things out – nothing to pick. Swap it for Read CSV / Read Excel to use your own data"),
    prelude: ["sample"],
    params: [{ k: "kind", type: "choice", def: "fault", label: b2("Aké dáta", "Which data"), opts: [
      { v: "fault", l: b2("Pokles napätia (t, U, I)", "Voltage dip (t, U, I)") }, { v: "profile", l: b2("Denný profil spotreby a FV (hodina, P_load, P_pv)", "Daily load and PV profile (hodina, P_load, P_pv)") }, { v: "buses", l: b2("Napätia uzlov (Bus, Un_kV, U_pu)", "Bus voltages (Bus, Un_kV, U_pu)") }] }, { ...TABLE_OUT, def: "table" }],
    gen: (v, r, c) => `${v.out} = _sample(${v.kind})\nprint(${JSON.stringify(c.m("Ukážkových riadkov:", "Example rows:"))}, len(${v.out}))` },
  { id: "folder", cat: "files", icon: "📁", name: b2("Priečinok", "Folder"), desc: b2("Priečinok, s ktorým sa pracuje (vyberie sa pri spustení)", "The folder to work with (chosen when the script runs)"),
    imports: ["from pathlib import Path"],
    params: [{ k: "path", type: "folder", ask: true, label: b2("Priečinok", "Folder") }, { k: "out", type: "out", kind: "path", def: "folder", label: b2("Uložiť ako", "Save as") }],
    gen: v => `${v.out} = Path(${v.path})` },
  { id: "file", cat: "files", icon: "📄", name: b2("Súbor", "File"), desc: b2("Jeden súbor (vyberie sa pri spustení)", "A single file (chosen when the script runs)"),
    imports: ["from pathlib import Path"],
    params: [{ k: "path", type: "file", ask: true, label: b2("Súbor", "File") }, { k: "out", type: "out", kind: "path", def: "file", label: b2("Uložiť ako", "Save as") }],
    gen: v => `${v.out} = Path(${v.path})` },
  { id: "find", cat: "files", icon: "🔎", name: b2("Nájsť súbory", "Find files"), desc: b2("Zoznam súborov v priečinku podľa vzoru (napr. *.csv)", "List the files in a folder by pattern (e.g. *.csv)"),
    imports: ["from pathlib import Path"],
    params: [{ k: "folder", type: "var", kind: ["path"], label: b2("V priečinku", "In folder") }, { k: "pattern", type: "text", def: "*.csv", label: b2("Vzor názvu", "Name pattern") },
      { k: "rec", type: "bool", def: true, label: b2("Aj v podpriečinkoch", "Include subfolders") }, FILE_OUT],
    gen: (v, r, c) => `${v.out} = sorted(Path(${v.folder}).${r.rec ? "rglob" : "glob"}(${v.pattern}))\nprint(${JSON.stringify(c.m("Nájdených súborov:", "Files found:"))}, len(${v.out}))` },
  { id: "readcsv", cat: "files", icon: "📊", name: b2("Načítať CSV", "Read CSV"), desc: b2("CSV súbor → tabuľka (rozpozná ; , aj desatinnú čiarku)", "CSV file → table (detects ; , and decimal comma)"),
    prelude: ["readcsv"],
    params: [vFile, delimChoice(), { ...TABLE_OUT, def: "table" }],
    gen: (v, r, c) => `${v.out} = _read_csv(${v.file}, ${v.delim})\nprint(${JSON.stringify(c.m("Načítaných riadkov:", "Rows read:"))}, len(${v.out}))` },
  { id: "readxlsx", cat: "files", icon: "📗", name: b2("Načítať Excel", "Read Excel"), desc: b2("List z .xlsx → tabuľka (prvý riadok = názvy stĺpcov)", ".xlsx sheet → table (first row = column names)"),
    prelude: ["readxlsx"],
    params: [vFile, { k: "sheet", type: "text", def: "", label: b2("List (prázdne = prvý)", "Sheet (empty = first)") }, TABLE_OUT],
    gen: v => `${v.out} = _read_xlsx(${v.file}, ${v.sheet} or None)` },
  { id: "writecsv", cat: "files", icon: "💾", name: b2("Uložiť do CSV", "Save to CSV"), desc: b2("Tabuľka → CSV súbor vo výstupnom priečinku", "Table → CSV file in the output folder"),
    prelude: ["out", "writecsv"], writes: true,
    params: [vTable, { k: "name", type: "text", def: "vysledok.csv", label: b2("Názov súboru", "File name") }, delimChoice(";")].map(p => (p.k === "delim" ? { ...p, opts: p.opts.filter(o => o.v !== "auto") } : p)),
    gen: (v, r, c) => `_write_csv(_out(${v.name}), ${v.table}, ${v.delim})\nprint(${JSON.stringify(c.m("Uložené:", "Saved:"))}, _out(${v.name}))` },
  { id: "writexlsx", cat: "files", icon: "📥", name: b2("Uložiť do Excelu", "Save to Excel"), desc: b2("Tabuľka → .xlsx vo výstupnom priečinku", "Table → .xlsx in the output folder"),
    prelude: ["out", "writexlsx"], writes: true,
    params: [vTable, { k: "name", type: "text", def: "vysledok.xlsx", label: b2("Názov súboru", "File name") }],
    gen: (v, r, c) => `_write_xlsx(_out(${v.name}), ${v.table})\nprint(${JSON.stringify(c.m("Uložené:", "Saved:"))}, _out(${v.name}))` },
  // ---- data
  { id: "filter", cat: "data", icon: "🔍", name: b2("Filtrovať riadky", "Filter rows"), desc: b2("Ponechá riadky, ktoré spĺňajú podmienku", "Keeps the rows that match the condition"),
    prelude: ["cmp"],
    params: [vTable, { k: "col", type: "text", def: "", label: b2("Stĺpec", "Column") },
      { k: "op", type: "choice", def: "==", label: b2("Podmienka", "Condition"), opts: [{ v: "==", l: b2("= rovná sa", "= equals") }, { v: "!=", l: b2("≠ nerovná sa", "≠ differs") }, { v: ">", l: b2("> väčšie", "> greater") }, { v: "<", l: b2("< menšie", "< less") }, { v: ">=", l: "≥" }, { v: "<=", l: "≤" }, { v: "contains", l: b2("obsahuje text", "contains text") }] },
      { k: "val", type: "text", def: "", label: b2("Hodnota", "Value") }, { ...TABLE_OUT, def: "filtered" }],
    gen: v => `${v.out} = [r for r in ${v.table} if _cmp(r.get(${v.col}), ${v.op}, ${v.val})]` },
  { id: "column", cat: "data", icon: "↕️", name: b2("Vybrať stĺpec", "Pick a column"), desc: b2("Vezme jeden stĺpec tabuľky ako zoznam hodnôt – na graf alebo výpočet", "Takes one column of a table as a list of values – for a chart or a calculation"),
    params: [vTable, { k: "col", type: "text", def: "", label: b2("Stĺpec", "Column") }, { k: "out", type: "out", kind: "list", def: "values", label: b2("Uložiť zoznam ako", "Save the list as") }],
    gen: v => `${v.out} = [r.get(${v.col}) for r in ${v.table}]` },
  { id: "sort", cat: "data", icon: "🔢", name: b2("Zoradiť tabuľku", "Sort a table"), desc: b2("Zoradí riadky tabuľky podľa stĺpca", "Sorts the table rows by a column"),
    prelude: ["sortkey"],
    params: [vTable, { k: "col", type: "text", def: "", label: b2("Stĺpec", "Column") }, { k: "desc", type: "bool", def: false, label: b2("Zostupne", "Descending") }, { ...TABLE_OUT, def: "sorted_table" }],
    gen: v => `${v.out} = sorted(${v.table}, key=lambda r: _sortkey(r.get(${v.col})), reverse=${v.desc})` },
  { id: "addcol", cat: "data", icon: "➕", name: b2("Nový stĺpec zo vzorca", "New column from a formula"), desc: b2("Nový stĺpec zo vzorca, riadok sa volá row – napr. row[\"U\"] / 33", "A new column from a formula, the row is called row – e.g. row[\"U\"] / 33"),
    params: [vTable, { k: "name", type: "text", def: "vysledok", label: b2("Názov nového stĺpca", "New column name") },
      { k: "expr", type: "expr", def: 'row["U"] / 33', ph: 'row["U"] / 33', label: b2("Vzorec", "Formula"), hint: b2("row[\"stĺpec\"] = hodnota v riadku; číselné hodnoty už sú čísla", "row[\"column\"] = the value in the row; numbers are already numbers") }, { ...TABLE_OUT, def: "table2" }],
    gen: v => `${v.out} = [dict(row, **{${v.name}: ${v.expr}}) for row in ${v.table}]` },
  { id: "stat", cat: "data", icon: "∑", name: b2("Maximum, priemer, súčet…", "Maximum, average, sum…"), desc: b2("Z hodnôt vypočíta minimum, maximum, priemer, súčet alebo počet", "Calculates the minimum, maximum, average, sum or count of the values"),
    prelude: ["stat"],
    params: [vList, { k: "op", type: "choice", def: "max", label: b2("Čo vypočítať", "What to compute"), opts: [{ v: "min", l: b2("minimum", "minimum") }, { v: "max", l: b2("maximum", "maximum") }, { v: "mean", l: b2("priemer", "mean") }, { v: "sum", l: b2("súčet", "sum") }, { v: "count", l: b2("počet", "count") }] },
      { k: "out", type: "out", kind: "number", def: "result", label: b2("Uložiť výsledok ako", "Save the result as") }],
    gen: v => `${v.out} = _stat(${v.op}, ${v.list})` },
  { id: "calc", cat: "data", icon: "🧮", name: b2("Vzorec", "Formula"), desc: b2("Spočíta nové číslo z premenných, napr. u_max * 1.1", "Calculates a new number from variables, e.g. u_max * 1.1"),
    params: [{ k: "expr", type: "expr", def: "", ph: "u_max * 1.1", label: b2("Vzorec", "Formula") }, { k: "out", type: "out", kind: "number", def: "value", label: b2("Uložiť výsledok ako", "Save the result as") }],
    gen: v => `${v.out} = ${v.expr}` },
  { id: "newtable", cat: "data", icon: "🆕", name: b2("Nová prázdna tabuľka", "New empty table"), desc: b2("Na začiatok, keď budeš do jednej tabuľky pridávať riadky z viacerých súborov", "To start with when you add rows from several files into one table"),
    params: [{ k: "out", type: "out", kind: "table", def: "all_rows", label: b2("Uložiť tabuľku ako", "Save the table as") }],
    gen: v => `${v.out} = []` },
  { id: "extend", cat: "data", watch: ["target"], icon: "🧲", name: b2("Pridať riadky do tabuľky", "Add rows to a table"), desc: b2("Spojí tabuľky – napr. všetky CSV z priečinka do jednej (voliteľne so stĺpcom s názvom súboru)", "Joins tables – e.g. all CSVs of a folder into one (optionally with a column holding the file name)"),
    params: [{ k: "target", type: "var", kind: ["table"], label: b2("Do tabuľky", "Into table") }, { k: "rows", type: "var", kind: ["table"], label: b2("Pridať riadky z", "Add rows from") },
      { k: "src", type: "var", kind: ["path"], opt: true, label: b2("Názov súboru zapísať z (voliteľné)", "Write the file name from (optional)") }, { k: "srccol", type: "text", def: "zdroj", label: b2("Názov stĺpca so súborom", "Name of the file column") }],
    gen: (v, r) => (r.src ? `${v.target}.extend(dict(row, **{${v.srccol}: ${v.src}.name}) for row in ${v.rows})` : `${v.target}.extend(${v.rows})`) },
  // ---- charts
  { id: "plot", cat: "chart", icon: "📈", name: b2("Graf", "Chart"), desc: b2("Čiarový, bodový alebo stĺpcový graf do PNG", "Line, scatter or bar chart saved as PNG"),
    prelude: ["mpl", "out"], writes: true, plots: true,
    params: [{ k: "x", type: "var", kind: ["list"], label: b2("Os X (zoznam)", "X axis (list)") }, { k: "y", type: "var", kind: ["list"], label: b2("Os Y (zoznam)", "Y axis (list)") },
      { k: "kind", type: "choice", def: "line", label: b2("Typ", "Type"), opts: [{ v: "line", l: b2("čiarový", "line") }, { v: "scatter", l: b2("bodový", "scatter") }, { v: "bar", l: b2("stĺpcový", "bar") }] },
      { k: "title", type: "text", def: "", label: b2("Nadpis", "Title") }, { k: "xl", type: "text", def: "", label: b2("Popis osi X", "X label") }, { k: "yl", type: "text", def: "", label: b2("Popis osi Y", "Y label") },
      { k: "name", type: "text", def: "graf.png", label: b2("Názov súboru", "File name") }],
    gen: (v, r, c) => `fig, ax = plt.subplots(figsize=(9, 5))
ax.${r.kind === "scatter" ? "scatter" : r.kind === "bar" ? "bar" : "plot"}(${v.x}, ${v.y})
ax.set_title(${v.title})
ax.set_xlabel(${v.xl})
ax.set_ylabel(${v.yl})
ax.grid(True, alpha=0.3)
fig.tight_layout()
fig.savefig(_out(${v.name}), dpi=150)
plt.close(fig)
print(${JSON.stringify(c.m("Graf uložený:", "Chart saved:"))}, _out(${v.name}))` },
  // ---- flow
  { id: "each", cat: "flow", icon: "🔁", name: b2("Opakovať pre každý…", "Repeat for each…"), desc: b2("Zopakuje bloky vnútri pre každý súbor, riadok alebo prvok zoznamu", "Repeats the blocks inside for every file, row or list item"),
    container: true,
    params: [{ k: "list", type: "var", kind: ["files", "table", "list", "objs"], label: b2("Zoznam", "List") }, { k: "item", type: "out", kind: "any", def: "file", scoped: true, label: b2("Jeden prvok sa volá", "One item is called") }],
    onChange: (vals, k, scope) => {
      if (k !== "list") return null;
      const kind = (scope.find(s => s.name === vals.list) || {}).kind;
      const def = { files: "file", table: "row", objs: "obj" }[kind] || "item";
      return ["item", "file", "row", "obj"].includes(vals.item) ? { item: def } : null;
    },
    scope: (vals, cur) => {
      const kind = (cur.find(s => s.name === vals.list) || {}).kind;
      return [{ name: ident(vals.item || "item"), kind: { files: "path", table: "any", objs: "obj" }[kind] || "any" }];
    },
    gen: v => `for ${v.item} in ${v.list}:` },
  { id: "if", cat: "flow", icon: "❓", name: b2("Len ak platí podmienka", "Only if a condition holds"), desc: b2("Bloky vnútri sa vykonajú, len ak je podmienka pravdivá", "The blocks inside run only if the condition is true"),
    container: true,
    params: [{ k: "cond", type: "expr", def: "", ph: "u_max > 1.1", label: b2("Podmienka", "Condition") }],
    gen: v => `if ${v.cond}:` },
  // ---- PowerFactory
  { id: "pfconnect", cat: "pf", icon: "🔌", name: b2("PowerFactory: pripojiť", "PowerFactory: connect"), desc: b2("Pripojí sa na PowerFactory a skontroluje aktívny projekt (skript sa spúšťa v PF)", "Connects to PowerFactory and checks the active project (the script runs inside PF)"),
    runtime: "pf", imports: ["import powerfactory"],
    params: [{ k: "out", type: "out", kind: "pf", def: "app", label: b2("Uložiť ako", "Save as") }],
    gen: (v, r, c) => `${v.out} = powerfactory.GetApplication()
if ${v.out}.GetActiveProject() is None:
    raise SystemExit(${JSON.stringify(c.m("V PowerFactory nie je aktívny projekt", "No active project in PowerFactory"))})
${v.out}.PrintPlain(${JSON.stringify(c.m("Projekt: ", "Project: "))} + ${v.out}.GetActiveProject().loc_name)` },
  { id: "pfobjs", cat: "pf", icon: "🧩", name: b2("PowerFactory: nájsť prvky", "PowerFactory: find objects"), desc: b2("Všetky prvky triedy (ElmTerm, ElmLne, ElmTr2, ElmSym …) v aktívnej sieti", "All objects of a class (ElmTerm, ElmLne, ElmTr2, ElmSym …) in the active grid"),
    runtime: "pf",
    params: [vApp, { k: "cls", type: "text", def: "ElmTerm", label: b2("Trieda prvku", "Object class") }, { k: "out", type: "out", kind: "objs", def: "objs", label: b2("Uložiť zoznam ako", "Save the list as") }],
    gen: (v, r, c) => `${v.out} = list(${v.app}.GetCalcRelevantObjects("*." + ${v.cls}))\nprint(${JSON.stringify(c.m("Nájdených prvkov:", "Objects found:"))}, len(${v.out}))` },
  { id: "pfldf", cat: "pf", icon: "▶️", name: b2("PowerFactory: toky výkonov", "PowerFactory: load flow"), desc: b2("Spustí výpočet tokov výkonov (ComLdf) štúdie", "Runs the load flow command (ComLdf) of the study case"),
    runtime: "pf",
    params: [vApp],
    gen: (v, r, c) => `_ldf = ${v.app}.GetFromStudyCase("ComLdf")
if _ldf.Execute():
    raise SystemExit(${JSON.stringify(c.m("Výpočet tokov výkonov zlyhal", "The load flow failed"))})` },
  { id: "pfattr", cat: "pf", icon: "🏷", name: b2("PowerFactory: načítať hodnoty", "PowerFactory: read values"), desc: b2("Tabuľka s názvom prvku a vybranými veličinami (napr. m:u, m:phiu, c:loading)", "A table with the object name and the chosen quantities (e.g. m:u, m:phiu, c:loading)"),
    runtime: "pf", prelude: ["pfattr"],
    params: [{ k: "objs", type: "var", kind: ["objs"], label: b2("Prvky", "Objects") }, { k: "attrs", type: "text", def: "m:u", label: b2("Veličiny (čiarkou)", "Quantities (comma separated)") }, TABLE_OUT],
    gen: v => `${v.out} = [dict({"name": o.loc_name}, **{a.strip(): _pf_attr(o, a.strip()) for a in ${v.attrs}.split(",")}) for o in ${v.objs}]` },
  // ---- other
  // ---- report (Word / HTML): collects headings, values, tables and charts, "Save report" writes the file
  { id: "rtext", cat: "report", icon: "🔤", name: b2("Do reportu: text", "Report: text"), desc: b2("Nadpis alebo odsek textu do reportu", "A heading or a paragraph of text for the report"), prelude: ["report"],
    params: [{ k: "style", type: "choice", def: "h1", label: b2("Druh", "Kind"), opts: [{ v: "h1", l: b2("nadpis 1", "heading 1") }, { v: "h2", l: b2("nadpis 2", "heading 2") }, { v: "p", l: b2("odsek", "paragraph") }] },
      { k: "text", type: "text", def: "", label: b2("Text", "Text") }],
    gen: v => `_rep_add(${v.style}, ${v.text})` },
  { id: "rval", cat: "report", icon: "🔢", name: b2("Do reportu: hodnota", "Report: value"), desc: b2("Riadok „názov: hodnota“ z premennej", "A line “label: value” from a variable"), prelude: ["report"],
    params: [{ k: "label", type: "text", def: "", label: b2("Názov", "Label") }, { k: "value", type: "var", kind: ["any", "number"], label: b2("Hodnota", "Value") }],
    gen: v => `_rep_add("p", ${v.label} + ": " + str(${v.value}))` },
  { id: "rtable", cat: "report", icon: "🗂", name: b2("Do reportu: tabuľka", "Report: table"), desc: b2("Tabuľka (prvých N riadkov) do reportu", "A table (first N rows) for the report"), prelude: ["report"],
    params: [{ k: "table", type: "var", kind: ["table"], label: b2("Tabuľka", "Table") }, { k: "title", type: "text", def: "", label: b2("Nadpis tabuľky", "Table title") }, { k: "max", type: "num", def: 30, label: b2("Najviac riadkov", "Max rows") }],
    gen: v => `_rep_add("table", ${v.title}, ${v.table}, ${v.max})` },
  { id: "rimg", cat: "report", icon: "🖼", name: b2("Do reportu: obrázok", "Report: image"), desc: b2("Graf (PNG) z výstupného priečinka do reportu", "A chart (PNG) of the output folder for the report"), prelude: ["report", "out"],
    params: [{ k: "name", type: "text", def: "graf.png", label: b2("Súbor obrázka", "Image file"), hint: b2("rovnaký názov ako v bloku Graf", "the same name as in the Chart block") }, { k: "cap", type: "text", def: "", label: b2("Popisok", "Caption") }],
    gen: v => `_rep_add("img", _out(${v.name}), ${v.cap})` },
  { id: "rsave", cat: "report", icon: "📄", name: b2("Uložiť report", "Save the report"), desc: b2("Zapíše report do Wordu (.docx) alebo HTML", "Writes the report to Word (.docx) or HTML"), prelude: ["report", "out"], writes: true,
    params: [{ k: "name", type: "text", def: "report", label: b2("Názov súboru", "File name") }, { k: "fmt", type: "choice", def: "docx", label: b2("Formát", "Format"), opts: [{ v: "docx", l: b2("Word (.docx)", "Word (.docx)") }, { v: "html", l: b2("HTML (otvorí sa v prehliadači, dá sa vytlačiť do PDF)", "HTML (opens in a browser, prints to PDF)") }] },
      { k: "title", type: "text", def: "", label: b2("Titulok reportu", "Report title") }],
    gen: (v, r, c) => `_rep_path = _rep_save(_out(${v.name}), ${v.fmt}, ${v.title})\nprint(${JSON.stringify(c.m("Report uložený:", "Report saved:"))}, _rep_path)` },
  { id: "print", cat: "other", icon: "💬", name: b2("Zobraziť výsledok", "Show a result"), desc: b2("Napíše text alebo hodnotu do výstupu – uvidíš ju po spustení", "Writes a text or a value to the output – you see it after the run"),
    params: [{ k: "text", type: "text", def: "", label: b2("Text", "Text") }, { k: "value", type: "var", kind: ["any"], opt: true, label: b2("Hodnota (voliteľné)", "Value (optional)") }],
    gen: (v, r) => (r.value && r.text ? `print(${v.text}, ${v.value})` : r.value ? `print(${v.value})` : `print(${v.text})`) },
  { id: "code", cat: "other", icon: "🐍", name: b2("Vlastný Python kód", "Own Python code"), desc: b2("Ľubovoľný Python – pre všetko, na čo blok neexistuje", "Any Python – for everything no block exists for"),
    params: [{ k: "code", type: "code", def: "", ph: "x = 1 + 1\nprint(x)", label: b2("Kód", "Code") }, { k: "decl", type: "text", def: "", declares: true, label: b2("Premenné, ktoré kód vytvára (čiarkou)", "Variables the code creates (comma separated)"), hint: b2("aby ich ďalšie bloky mohli vybrať z ponuky", "so the next blocks can pick them from the list") }],
    gen: v => v.code },
  { id: "note", cat: "other", icon: "📝", name: b2("Poznámka", "Note"), desc: b2("Komentár v kóde – nič nerobí", "A comment in the code – does nothing"),
    params: [{ k: "text", type: "code", def: "", label: b2("Poznámka", "Note") }],
    gen: (v, r) => String(r.text || "").split("\n").map(l => "# " + l).join("\n") },
];

// one-line description of a block (collapsed card, flowchart): the values that matter, in words
const SUM = {
  filter: v => `${v.col || "?"} ${v.op === "contains" ? "∋" : v.op} ${v.val ?? ""}`,
  find: v => v.pattern, each: v => `${v.item} ∈ ${v.list}`, if: v => v.cond, calc: v => v.expr, stat: v => `${v.op}(${v.list})`,
  plot: v => `${v.y || "?"} / ${v.x || "?"}`, sort: v => `${v.col || "?"} ${v.desc ? "↓" : "↑"}`, addcol: v => `${v.name} = ${v.expr}`, column: v => v.col, readcsv: v => v.file,
  readxlsx: v => v.file, writecsv: v => v.name, writexlsx: v => v.name, pfobjs: v => v.cls, pfattr: v => v.attrs, extend: v => `${v.rows} → ${v.target}`,
  rtext: v => v.text, rval: v => `${v.label}: ${v.value}`, rtable: v => v.title || v.table, rimg: v => v.name, rsave: v => `${v.name}.${v.fmt}`,
  print: v => v.text || v.value, note: v => v.text, code: v => String(v.code || "").split("\n")[0],
};
export function summaryOf(def, b, lang = "sk") {
  if (!def) return "";
  const vals = { ...b.vals };
  let s = "";
  if (SUM[def.id]) s = String(SUM[def.id](vals) ?? "");
  else {
    const parts = [];
    for (const p of def.params || []) {
      if (p.type === "out" || p.type === "code") continue;
      const raw = vals[p.k] ?? p.def ?? "";
      let x = "";
      if (ASKABLE.includes(p.type) && b.ask?.[p.k]) x = "🎛 " + lbl(p.label, lang);
      else if (p.type === "bool") x = raw ? lbl(p.label, lang) : "";
      else if (p.type === "choice") x = lbl((p.opts || []).find(o => o.v === raw)?.l ?? raw, lang);
      else x = String(raw ?? "").replace(/\s+/g, " ").trim();
      if (x) parts.push(x);
      if (parts.length >= 3) break;
    }
    s = parts.join(" · ");
  }
  s = s.replace(/\s+/g, " ").trim();
  return s.length > 60 ? s.slice(0, 59) + "…" : s;
}
/** names of the variables a block creates */
export const outsOf = (def, b) => declsOf(def, b).map(d => d.name);

// ------------------------------------------------------------------------------------------------------- small utils
const KEYWORDS = new Set("False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield print".split(" "));
/** a valid Python variable name from anything the user types */
export function ident(s, fallback = "x") {
  let n = String(s ?? "").trim().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
  if (!n) return fallback;
  if (/^\d/.test(n)) n = "v_" + n;
  return KEYWORDS.has(n) ? n + "_" : n;
}
const uid = () => Math.random().toString(36).slice(2, 9);
const pyText = s => JSON.stringify(String(s ?? ""));
const lbl = (o, lang) => (typeof o === "string" ? o : o ? o[lang] ?? o.sk ?? "" : "");
export const L = lbl;

/** a custom block (user defined) → the same shape as a built-in one */
export function customToDef(c) {
  return {
    ...c, custom: true, cat: "custom", imports: c.imports || [], needs: c.needs || [],
    params: c.params || [],
    gen: v => fillTemplate(c.code || "", v),
  };
}
/** ${key} → value; a multi-line value keeps the indentation of its line */
export function fillTemplate(tpl, v) {
  return String(tpl).split("\n").map(line => {
    const ind = line.match(/^\s*/)[0];
    return line.replace(/\$\{(\w+)\}/g, (all, k) => (k in v ? String(v[k]).split("\n").map((l, i) => (i ? ind + l : l)).join("\n") : all));
  }).join("\n");
}

/** Map id → def: built-in + the user's custom blocks + the copies stored in the program (for a script from somebody else) */
export function defsMap(custom = [], program = null) {
  const m = new Map(BUILTIN.map(d => [d.id, d]));
  for (const [id, c] of Object.entries(program?.custom || {})) m.set(id, customToDef(c));
  for (const c of custom) m.set(c.id, customToDef(c));
  return m;
}

// ------------------------------------------------------------------------------------------------------ program tree
export const emptyProgram = (name = "") => ({ v: 1, name, desc: "", blocks: [], custom: {} });

/** variables a block declares for the blocks AFTER it */
export function declsOf(def, b) {
  if (!def) return [];
  const out = [];
  for (const p of def.params || []) {
    const val = b.vals?.[p.k] ?? p.def ?? "";
    if (p.type === "out" && !p.scoped) out.push({ name: ident(val, p.def || "x"), kind: p.kind || "any", uid: b.uid, label: lbl(def.name, "sk") });
    if (p.declares) for (const n of String(val).split(",").map(s => s.trim()).filter(Boolean)) out.push({ name: ident(n), kind: "any", uid: b.uid, label: lbl(def.name, "sk") });
  }
  return out;
}
/** variables a container declares for its children */
function scopedOf(def, b, cur) {
  if (!def?.container) return [];
  if (!def.scope) return [];
  const vals = Object.fromEntries((def.params || []).map(p => [p.k, ident(b.vals?.[p.k] ?? p.def ?? "", "")]));
  return def.scope(vals, cur).map(s => ({ ...s, uid: b.uid, label: lbl(def.name, "sk") }));
}

/** variables visible at the start of the block `target` (null = at the end of the program) */
export function scopeAt(program, defs, target) {
  const walk = (list, scope, top) => {
    let cur = scope;
    for (const b of list) {
      if (b.uid === target) return cur;
      const def = defs.get(b.type);
      if (b.children) {
        const r = walk(b.children, [...cur, ...scopedOf(def, b, cur)], false);
        if (r) return r;
      }
      cur = [...cur, ...declsOf(def, b)];
    }
    return top && target == null ? cur : null;
  };
  return walk(program.blocks, [], true) || [];
}
/** scope at the end of a list of children (to insert a new block there) */
export function scopeEnd(program, defs, parentUid) {
  if (!parentUid) return scopeAt(program, defs, null);
  const p = findBlock(program.blocks, parentUid);
  if (!p) return [];
  const inner = scopeAt(program, defs, parentUid);
  const def = defs.get(p.type);
  let cur = [...inner, ...scopedOf(def, p, inner)];
  for (const b of p.children || []) cur = [...cur, ...declsOf(defs.get(b.type), b)];
  return cur;
}

/** rename a variable created by block `uid` (its `out` parameter `key`) and follow it in the later blocks that use it */
export function renameVar(program, defs, uid, key, to) {
  const b0 = findBlock(program.blocks, uid);
  const from = b0 ? ident(b0.vals[key], "") : "";
  to = ident(to, from || "x");
  const apply = (list, scope) => {
    let cur = scope;
    return list.map(b => {
      const def = defs.get(b.type);
      let nb = b;
      if (b.uid === uid) nb = { ...b, vals: { ...b.vals, [key]: to } };
      else if (def && from && from !== to && cur.some(s => s.name === from && s.uid === uid)) {
        const vals = { ...b.vals };
        let changed = false;
        for (const p of def.params || []) {
          if (p.type === "var" && ident(vals[p.k], "") === from) { vals[p.k] = to; changed = true; }
          else if (p.type === "expr" && typeof vals[p.k] === "string") { const n = vals[p.k].replace(new RegExp(`\\b${from}\\b`, "g"), to); if (n !== vals[p.k]) { vals[p.k] = n; changed = true; } }
        }
        if (changed) nb = { ...b, vals };
      }
      if (nb.children) nb = { ...nb, children: apply(nb.children, [...cur, ...scopedOf(def, b, cur)]) };
      cur = [...cur, ...declsOf(def, b)];
      return nb;
    });
  };
  return { ...program, blocks: apply(program.blocks, []) };
}

export function findBlock(list, id) {
  for (const b of list) {
    if (b.uid === id) return b;
    const r = b.children && findBlock(b.children, id);
    if (r) return r;
  }
  return null;
}
const mapTree = (list, fn) => list.map(b => fn({ ...b, children: b.children ? mapTree(b.children, fn) : b.children }));
export const updateBlock = (program, id, patch) => ({ ...program, blocks: mapTree(program.blocks, b => (b.uid === id ? { ...b, ...(typeof patch === "function" ? patch(b) : patch) } : b)) });
export function removeBlock(program, id) {
  const cut = list => list.filter(b => b.uid !== id).map(b => (b.children ? { ...b, children: cut(b.children) } : b));
  return { ...program, blocks: cut(program.blocks) };
}
/** insert into the root (parent = null) or into the children of a container, at an index (default: end) */
export function insertBlock(program, parent, index, block) {
  const put = list => { const i = index == null ? list.length : Math.max(0, Math.min(index, list.length)); return [...list.slice(0, i), block, ...list.slice(i)]; };
  if (!parent) return { ...program, blocks: put(program.blocks) };
  return { ...program, blocks: mapTree(program.blocks, b => (b.uid === parent ? { ...b, children: put(b.children || []) } : b)) };
}
export const isInside = (block, id) => !!block.children?.some(c => c.uid === id || isInside(c, id));
/** move a block (with its children) to parent/index; a block cannot go into itself */
export function moveBlock(program, id, parent, index) {
  const b = findBlock(program.blocks, id);
  if (!b || b.uid === parent || (parent && isInside(b, parent))) return program;
  // the index refers to the list before the removal – shift it when the block leaves an earlier place of the same list
  const where = locate(program.blocks, id);
  let i = index;
  if (i != null && where && (where.parent || null) === (parent || null) && where.index < i) i--;
  return insertBlock(removeBlock(program, id), parent, i, b);
}
export function locate(list, id, parent = null) {
  for (let i = 0; i < list.length; i++) {
    if (list[i].uid === id) return { parent, index: i, list };
    const r = list[i].children && locate(list[i].children, id, list[i].uid);
    if (r) return r;
  }
  return null;
}
export const cloneBlock = b => ({ ...b, uid: uid(), vals: { ...b.vals }, ask: { ...b.ask }, children: b.children ? b.children.map(cloneBlock) : b.children });

/** a fresh block with defaults: out names unique, var parameters = the latest variable of a matching kind */
export function newBlock(def, scope = []) {
  const taken = new Set(scope.map(s => s.name));
  const vals = {}, ask = {};
  for (const p of def.params || []) {
    let v = p.def ?? (p.type === "bool" ? false : "");
    if (p.type === "out") {
      let n = ident(v || "x"), i = 2;
      while (taken.has(n)) n = ident(v || "x") + "_" + i++;
      v = n;
    } else if (p.type === "var") {
      const kinds = p.kind || ["any"];
      const hit = [...scope].reverse().find(s => kinds.includes("any") || s.kind === "any" || kinds.includes(s.kind));
      v = hit ? hit.name : "";
    }
    vals[p.k] = v;
    if (p.ask) ask[p.k] = true;
  }
  if (def.onChange) for (const p of def.params || []) Object.assign(vals, def.onChange(vals, p.k, scope) || {});
  const b = { uid: uid(), type: def.id, vals, ask };
  if (def.container) b.children = [];
  return b;
}

// ------------------------------------------------------------------------------------------------------ generator
const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0"); };
function b64(s) { const bytes = new TextEncoder().encode(s); let bin = ""; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(bin); }
function unb64(s) { const bin = atob(s); return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))); }
const MARK = /^# @blocks v1 ([0-9a-f]{8}) (\S+)\s*$/;

const askType = p => ({ text: "str", num: p.int ? "int" : "float", bool: "bool", choice: "choice", folder: "folder", file: "file" }[p.type]);

/** the value of a block parameter as Python source */
const literal = (p, raw) => {
  switch (p.type) {
    case "text": case "choice": return pyText(raw);
    case "folder": case "file": return pyStr(String(raw ?? "").replace(/[\\/]+$/, ""));
    case "num": { const n = Number(raw); return raw === "" || raw == null || Number.isNaN(n) ? (p.def != null && p.def !== "" ? String(Number(p.def)) : "0") : String(n); }
    case "bool": return raw ? "True" : "False";
    case "var": case "out": return raw ? ident(raw) : "None";
    case "expr": return String(raw ?? "").trim() || "None";
    default: return String(raw ?? "");
  }
};

/** the Python of ONE block (a container without its inner blocks) – what "What does it do?" shows; parameters asked at run show as their NAME */
export function blockCode(def, b, lang = "sk") {
  if (!def?.gen) return "";
  const ctx = { lang, m: (sk, en) => (lang === "sk" ? sk : en) };
  const v = {}, r = {};
  for (const p of def.params || []) {
    const raw = b.vals?.[p.k] ?? p.def ?? (p.type === "bool" ? false : "");
    r[p.k] = p.type === "out" || p.type === "var" ? ident(raw, "") : raw;
    v[p.k] = ASKABLE.includes(p.type) && b.ask?.[p.k] ? ident(p.k, "x").toUpperCase() : literal(p, raw);
  }
  try { return String(def.gen(v, r, ctx)).trim(); } catch { return ""; }
}

/** Python source of the program + warnings. o.lang = "sk" | "en", o.custom = the user's custom blocks */
export function generate(program, defs, o = {}) {
  const lang = o.lang === "en" ? "en" : "sk";
  const ctx = { lang, m: (sk, en) => (lang === "sk" ? sk : en) };
  const imports = [], needs = [], pre = new Set(), consts = [], warns = [], used = new Set(["OUT_DIR"]);
  let runtime = "python", writes = false, plots = false;
  const stepUids = [];
  const add = (arr, x) => { if (x && !arr.includes(x)) arr.push(x); };

  const constName = (b, def, p) => {
    const outP = def.params.find(q => q.type === "out" && !q.scoped);
    const base = (ident((outP && b.vals[outP.k]) || def.id) + "_" + p.k).toUpperCase();
    let n = base, i = 2;
    while (used.has(n)) n = base + "_" + i++;
    used.add(n);
    return n;
  };
  const inputLine = (name, p, raw, def) => {
    const opts = [];
    if (p.type === "choice") opts.push("options=" + (p.opts || []).map(x => `${pyText(x.v)}:${lbl(x.l, lang).replace(/[,;|"]/g, " ")}`).join(","));
    const label = lbl(p.label, lang).replace(/\|/g, "/");
    const line = `${name} = ${literal(p, raw)}`;
    return line.padEnd(38) + `  # @in ${askType(p)} | ${label} | group=${lbl(def.name, lang).replace(/[;|]/g, " ")}${opts.length ? "; " + opts.join("; ") : ""}`;
  };

  const body = (list, scope, depth) => {
    const out = [];
    const pad = "    ".repeat(depth);
    for (const b of list) {
      const def = defs.get(b.type);
      if (!def) { out.push(pad + `# ? ${b.type}`); warns.push({ uid: b.uid, msg: ctx.m("Neznámy blok", "Unknown block") + ": " + b.type }); continue; }
      const v = {}, r = {};
      for (const p of def.params || []) {
        const raw = b.vals?.[p.k] ?? p.def ?? (p.type === "bool" ? false : "");
        r[p.k] = p.type === "out" || p.type === "var" ? ident(raw, "") : raw;
        if (ASKABLE.includes(p.type) && b.ask?.[p.k]) {
          const name = constName(b, def, p);
          consts.push(inputLine(name, p, raw, def));
          v[p.k] = name;
        } else v[p.k] = literal(p, raw);
        if (p.type === "var" && !p.opt) {
          if (!raw) warns.push({ uid: b.uid, msg: ctx.m("Vyber premennú", "Pick a variable") + ": " + lbl(p.label, lang) });
          else if (!scope.some(s => s.name === ident(raw))) warns.push({ uid: b.uid, msg: ctx.m(`Premenná „${raw}“ ešte neexistuje – vytvorí ju až blok nižšie`, `The variable "${raw}" does not exist yet – a block further down creates it`) });
        }
        if (p.type === "var" && p.opt && raw && !scope.some(s => s.name === ident(raw))) warns.push({ uid: b.uid, msg: ctx.m(`Premenná „${raw}“ ešte neexistuje`, `The variable "${raw}" does not exist yet`) });
        if ((p.type === "expr" || p.type === "code") && !String(raw ?? "").trim() && !p.opt && def.id !== "note" && def.id !== "code") warns.push({ uid: b.uid, msg: ctx.m("Doplň: ", "Fill in: ") + lbl(p.label, lang) });
      }
      for (const i of def.imports || []) add(imports, i);
      for (const n of def.needs || []) add(needs, n);
      const useP = id => { const e = PRE.get(id); if (!e || pre.has(id)) return; (e.uses || []).forEach(useP); pre.add(id); };
      (def.prelude || []).forEach(useP);
      if (def.runtime === "pf") runtime = "pf";
      if (def.writes) writes = true;
      if (def.plots) plots = true;
      if (def.custom && def.writes === undefined && /\b_out\(/.test(def.code || "")) { writes = true; useP("out"); }
      let code;
      try { code = String(def.gen(v, r, ctx)); } catch (e) { code = "# ?"; warns.push({ uid: b.uid, msg: String(e) }); }
      if (!def.container && depth >= 0 && code.trim() && def.id !== "note") out.push(pad + "# " + lbl(def.name, lang));
      for (const ln of code.split("\n")) out.push(ln ? pad + ln : "");
      // "step by step" run: the value of every variable the block creates is reported (see _pm_step in the prelude);
      // with o.step the run also stops after every top-level block (_pm_pause) and waits for the app
      const dbgHere = o.debug && code.trim() && def.id !== "note";
      const stepNames = () => [...new Set([...declsOf(def, b).map(d => d.name), ...(def.watch || []).map(k => ident(b.vals?.[k] ?? "", ""))].filter(Boolean))];
      const pauseHere = dbgHere && o.step && depth === 0;
      if (def.container) {
        const inner = body(b.children || [], [...scope, ...scopedOf(def, b, scope)], depth + 1);
        out.push(...(inner.length ? inner : [pad + "    pass"]));
      }
      if (pauseHere) {
        const names = stepNames();
        useP("pmstep"); stepUids.push(b.uid);
        out.push(`_pm_pause(${JSON.stringify(b.uid)}${names.map(n => `, ${n}=${n}`).join("")})`);
      } else if (dbgHere && !def.container) {
        const names = stepNames();
        if (names.length) { useP("pmstep"); out.push(pad + `_pm_step(${JSON.stringify(b.uid)}, ${names.map(n => `${n}=${n}`).join(", ")})`); }
      }
      scope = [...scope, ...declsOf(def, b)];
    }
    return out;
  };
  const lines = body(program.blocks || [], [], 0);

  const name = (program.name || "").trim() || ctx.m("Skript z blokov", "Script from blocks");
  const parts = [];
  for (const id of pre) { const e = PRE.get(id); (e.imports || []).forEach(i => add(imports, i)); (e.needs || []).forEach(n => add(needs, n)); }
  const head = [`# @pm name: ${name}`, "# @pm icon: 🧩"];
  if (program.desc) head.push(`# @pm desc: ${String(program.desc).replace(/\n/g, " ")}`);
  head.push(`# @pm runtime: ${runtime}`);
  if (needs.length) head.push(`# @pm needs: ${needs.join(", ")}`);
  if (writes) head.push("# @pm output: OUT_DIR");
  if (plots) head.push("# @pm plots: *.png");
  parts.push(head.join("\n"));
  if (imports.length) parts.push([...imports.filter(i => /^import /.test(i)), ...imports.filter(i => !/^import /.test(i))].join("\n"));
  const inputs = [...(writes ? [`OUT_DIR = r""`.padEnd(38) + `  # @in folder | ${ctx.m("Výstupný priečinok", "Output folder")} | group=${ctx.m("Výstup", "Output")}`] : []), ...consts];
  if (inputs.length) parts.push(inputs.join("\n"));
  const helpers = [...pre].map(id => PRE.get(id)).sort((a, c) => a.i - c.i).map(e => (o.step && e.id === "pmstep" ? e.code.replace("_PM_PAUSE = False", "_PM_PAUSE = True") : e.code));
  if (helpers.length) parts.push(helpers.join("\n\n\n") + "\n");
  const bodyText = lines.length ? lines.join("\n") : `# ${ctx.m("Zatiaľ žiadne bloky", "No blocks yet")}\npass`;
  parts.push(bodyText);
  const code = parts.join("\n\n").replace(/\n{4,}/g, "\n\n\n").trimEnd();
  // short view for the builder: without the imports and helper functions
  const shortParts = [head.join("\n"), ...(inputs.length ? [inputs.join("\n")] : []), ...(helpers.length ? [`# ${ctx.m(`(${helpers.length} pomocných funkcií a importy – v celom kóde)`, `(${helpers.length} helper functions and imports – in the full code)`)}`] : []), bodyText];
  const short = shortParts.join("\n\n").trimEnd();

  // the program itself (with copies of the custom blocks it uses, so the script opens anywhere)
  const custom = {};
  const usedIds = new Set();
  const collect = list => list.forEach(b => { usedIds.add(b.type); if (b.children) collect(b.children); });
  collect(program.blocks || []);
  for (const id of usedIds) { const d = defs.get(id); if (d?.custom) { const { gen, ...plain } = d; custom[id] = plain; } }
  const store = { v: 1, name: program.name || "", desc: program.desc || "", blocks: program.blocks || [], custom };
  const full = code + "\n\n# @blocks v1 " + fnv(code) + " " + b64(JSON.stringify(store));
  return { code: full, preview: code, short, warnings: warns, inputs: inputs.length, runtime, stepUids };
}

/** the program stored in a script by generate() – { program, edited } or null (edited = the code was changed by hand) */
export function readProgram(src) {
  const lines = String(src || "").replace(/\r\n/g, "\n").split("\n");
  let i = lines.length - 1;
  while (i >= 0 && !lines[i].trim()) i--;
  const m = i >= 0 && lines[i].match(MARK);
  if (!m) return null;
  try {
    const program = JSON.parse(unb64(m[2]));
    if (!program || !Array.isArray(program.blocks)) return null;
    const rest = lines.slice(0, i).join("\n").trimEnd();
    return { program: { custom: {}, ...program }, edited: fnv(rest) !== m[1] };
  } catch { return null; }
}
export const isBlockScript = src => /^# @blocks v1 [0-9a-f]{8} \S+\s*$/m.test(String(src || ""));

/** build a program from steps: [type, vals, container?]  (container = index of an earlier step: the block goes inside it) */
function makeProgram(defs, name, desc, steps) {
  let p = { ...emptyProgram(name), desc };
  const made = [];
  for (const [type, vals = {}, inside] of steps) {
    const parent = inside == null ? null : made[inside].uid;
    const b = newBlock(defs.get(type), scopeEnd(p, defs, parent));
    b.vals = { ...b.vals, ...vals };
    p = insertBlock(p, parent, null, b);
    made.push(b);
  }
  return p;
}

/** ready-made starting points shown on the empty builder */
export const RECIPES = [
  { id: "maxcsv", icon: "🔝", name: b2("Maximum zo všetkých CSV", "Maximum of every CSV"), desc: b2("Prejde všetky CSV v priečinku a vypíše najvyššiu hodnotu stĺpca", "Goes through every CSV of a folder and prints the highest value of a column"),
    build: (d, l) => makeProgram(d, l === "sk" ? "Maximum zo všetkých CSV" : "Maximum of every CSV", "", [["folder"], ["find", { pattern: "*.csv" }], ["each"], ["readcsv", {}, 2], ["column", { col: "U" }, 2], ["stat", { op: "max", out: "u_max" }, 2], ["print", { text: "max U:", value: "u_max" }, 2]]) },
  { id: "filtercsv", icon: "🔍", name: b2("Vyfiltrovať CSV do nového súboru", "Filter a CSV into a new file"), desc: b2("Načíta CSV, ponechá riadky podľa podmienky a uloží ich", "Reads a CSV, keeps the rows that match and saves them"),
    build: (d, l) => makeProgram(d, l === "sk" ? "Filter CSV" : "Filter CSV", "", [["file"], ["readcsv"], ["filter", { op: ">" }], ["writecsv", { name: "filtrovane.csv" }]]) },
  { id: "plotcsv", icon: "📈", name: b2("Graf z CSV", "Chart from a CSV"), desc: b2("Dva stĺpce z CSV → čiarový graf (PNG)", "Two columns of a CSV → line chart (PNG)"),
    build: (d, l) => makeProgram(d, l === "sk" ? "Graf z CSV" : "Chart from CSV", "", [["file"], ["readcsv"], ["column", { out: "x_values" }], ["column", { out: "y_values" }], ["plot", { x: "x_values", y: "y_values" }]]) },
  { id: "csvreport", icon: "📄", name: b2("Report z CSV (Word)", "Report from a CSV (Word)"), desc: b2("Maximum, graf a tabuľka z CSV zapísané do Wordu", "Maximum, chart and table of a CSV written to Word"),
    build: (d, l) => makeProgram(d, l === "sk" ? "Report z CSV" : "Report from CSV", "", [["file"], ["readcsv"], ["column", { out: "x_values" }], ["column", { out: "y_values" }], ["stat", { list: "y_values", op: "max", out: "y_max" }], ["plot", { x: "x_values", y: "y_values", name: "graf.png" }],
      ["rtext", { style: "h1", text: l === "sk" ? "Vyhodnotenie" : "Evaluation" }], ["rval", { label: l === "sk" ? "Maximum" : "Maximum", value: "y_max" }], ["rimg", { name: "graf.png", cap: l === "sk" ? "Priebeh" : "Course" }], ["rtable", { table: "table", title: l === "sk" ? "Namerané hodnoty" : "Measured values" }], ["rsave", { name: "report", fmt: "docx", title: l === "sk" ? "Report z CSV" : "Report from CSV" }]]) },
  { id: "mergecsv", icon: "🧲", name: b2("Spojiť všetky CSV z priečinka", "Merge every CSV of a folder"), desc: b2("Všetky CSV do jednej tabuľky so stĺpcom s názvom súboru", "All CSVs into one table with a column holding the file name"),
    build: (d, l) => makeProgram(d, l === "sk" ? "Spojenie CSV" : "Merge CSVs", "", [["folder"], ["find", { pattern: "*.csv" }], ["newtable"], ["each", { list: "files", item: "file" }], ["readcsv", {}, 3], ["extend", { target: "all_rows", rows: "table", src: "file" }, 3], ["writecsv", { name: "spojene.csv", table: "all_rows" }]]) },
  { id: "xlsx2csv", icon: "📗", name: b2("Excel → CSV", "Excel → CSV"), desc: b2("Prevedie list z Excelu na CSV", "Converts an Excel sheet to CSV"),
    build: (d, l) => makeProgram(d, l === "sk" ? "Excel na CSV" : "Excel to CSV", "", [["file"], ["readxlsx"], ["writecsv", { name: "z_excelu.csv" }]]) },
  { id: "pfvolt", icon: "⚡", name: b2("PowerFactory: napätia uzlov do CSV", "PowerFactory: bus voltages to CSV"), desc: b2("Toky výkonov a napätia všetkých uzlov do CSV (beží v PF, netestované)", "Load flow and the voltages of all buses to CSV (runs in PF, untested)"),
    build: (d, l) => makeProgram(d, l === "sk" ? "Napätia uzlov" : "Bus voltages", "", [["pfconnect"], ["pfobjs", { cls: "ElmTerm" }], ["pfldf"], ["pfattr", { attrs: "m:u" }], ["writecsv", { name: "napatia.csv" }]]) },
];
/** examples with data: no input to pick – press ▶ and look, then change a value or swap the "Example data" block for your own file */
const EX = (l, sk, en) => (l === "sk" ? sk : en);
export const EXAMPLES = [
  { id: "ex_dip", icon: "📉", name: b2("Príklad: pokles napätia", "Example: voltage dip"), desc: b2("Minimum napätia, kontrola limitu a graf – bez vstupov", "Minimum voltage, a limit check and a chart – no inputs"),
    build: (d, l) => makeProgram(d, EX(l, "Príklad – pokles napätia", "Example – voltage dip"), EX(l, "Ukážkové dáta poklesu napätia: nájde minimum, skontroluje limit a nakreslí graf. Zmeň limit v bloku „Len ak“ a spusti znova.", "Example voltage-dip data: finds the minimum, checks a limit and draws a chart. Change the limit in the “Only if” block and run again."), [
      ["sample", { kind: "fault" }], ["column", { col: "t", out: "t_values" }], ["column", { col: "U", out: "u_values" }],
      ["stat", { list: "u_values", op: "min", out: "u_min" }], ["print", { text: EX(l, "Minimálne napätie (p.u.):", "Minimum voltage (p.u.):"), value: "u_min" }],
      ["if", { cond: "u_min < 0.3" }], ["print", { text: EX(l, "POZOR: napätie kleslo pod 0,3 p.u.", "WARNING: the voltage fell below 0.3 p.u."), value: "" }, 5],
      ["plot", { x: "t_values", y: "u_values", title: EX(l, "Pokles napätia", "Voltage dip"), xl: "t [s]", yl: "U [p.u.]", name: "pokles_napatia.png" }]]) },
  { id: "ex_profile", icon: "☀️", name: b2("Príklad: denný profil FV a spotreby", "Example: daily PV and load profile"), desc: b2("Nový stĺpec zo vzorca, maximum a minimum bilancie, graf a CSV", "A new column from a formula, max and min of the balance, a chart and a CSV"),
    build: (d, l) => makeProgram(d, EX(l, "Príklad – denný profil", "Example – daily profile"), EX(l, "Spotreba a výroba FV za 24 hodín: vypočíta bilanciu (spotreba − FV), jej maximum a minimum, nakreslí graf a uloží CSV.", "Consumption and PV output over 24 hours: calculates the balance (load − PV), its maximum and minimum, draws a chart and saves a CSV."), [
      ["sample", { kind: "profile" }], ["addcol", { name: "P_net", expr: 'row["P_load"] - row["P_pv"]', out: "balance" }],
      ["column", { table: "balance", col: "hodina", out: "hours" }], ["column", { table: "balance", col: "P_net", out: "p_net" }],
      ["stat", { list: "p_net", op: "max", out: "p_net_max" }], ["stat", { list: "p_net", op: "min", out: "p_net_min" }],
      ["print", { text: EX(l, "Najväčší odber z siete [MW]:", "Highest import from the grid [MW]:"), value: "p_net_max" }],
      ["print", { text: EX(l, "Najväčší tok do siete [MW] (záporné = export):", "Highest export to the grid [MW] (negative = export):"), value: "p_net_min" }],
      ["plot", { x: "hours", y: "p_net", kind: "bar", title: EX(l, "Bilancia odberu za deň", "Daily net load"), xl: EX(l, "hodina", "hour"), yl: "P [MW]", name: "bilancia.png" }],
      ["writecsv", { table: "balance", name: "bilancia.csv" }]]) },
  { id: "ex_buses", icon: "🔌", name: b2("Príklad: napätia uzlov mimo pásma", "Example: bus voltages out of band"), desc: b2("Tabuľka ako po výpočte tokov výkonov – vyfiltruje uzly nad 1,05 p.u. a zoradí ich", "A table like after a load flow – keeps buses above 1.05 p.u. and sorts them"),
    build: (d, l) => makeProgram(d, EX(l, "Príklad – napätia uzlov", "Example – bus voltages"), EX(l, "Tabuľka napätí uzlov (tvar ako výstup z PowerFactory): nájde uzly nad 1,05 p.u., zoradí ich a uloží do CSV. Rovnaký postup použiješ na výsledky z PF.", "A table of bus voltages (shaped like PowerFactory output): finds buses above 1.05 p.u., sorts them and saves a CSV. The same steps work on real PF results."), [
      ["sample", { kind: "buses" }], ["filter", { col: "U_pu", op: ">", val: "1.05", out: "high" }],
      ["sort", { table: "high", col: "U_pu", desc: true, out: "high_sorted" }],
      ["column", { table: "high_sorted", col: "Bus", out: "bus_names" }], ["stat", { list: "bus_names", op: "count", out: "n_high" }],
      ["print", { text: EX(l, "Uzlov nad 1,05 p.u.:", "Buses above 1.05 p.u.:"), value: "n_high" }],
      ["writecsv", { table: "high_sorted", name: "uzly_nad_limit.csv" }]]) },
  { id: "ex_report", icon: "📄", name: b2("Príklad: report do Wordu", "Example: a Word report"), desc: b2("Pokles napätia → graf, hodnota a tabuľka zapísané do Wordu", "Voltage dip → a chart, a value and a table written to Word"),
    build: (d, l) => makeProgram(d, EX(l, "Príklad – report", "Example – report"), EX(l, "Z ukážkových dát poklesu napätia urobí Word report s hodnotou, grafom a tabuľkou.", "Makes a Word report with a value, a chart and a table from the example voltage-dip data."), [
      ["sample", { kind: "fault" }], ["column", { col: "t", out: "t_values" }], ["column", { col: "U", out: "u_values" }],
      ["stat", { list: "u_values", op: "min", out: "u_min" }], ["plot", { x: "t_values", y: "u_values", title: EX(l, "Pokles napätia", "Voltage dip"), xl: "t [s]", yl: "U [p.u.]", name: "graf.png" }],
      ["rtext", { style: "h1", text: EX(l, "Vyhodnotenie poklesu napätia", "Voltage dip evaluation") }], ["rval", { label: EX(l, "Minimálne napätie [p.u.]", "Minimum voltage [p.u.]"), value: "u_min" }],
      ["rimg", { name: "graf.png", cap: EX(l, "Priebeh napätia", "Voltage course") }], ["rtable", { table: "table", title: EX(l, "Namerané hodnoty", "Measured values") }],
      ["rsave", { name: "report", fmt: "docx", title: EX(l, "Pokles napätia", "Voltage dip") }]]) },
];
export const exampleProgram = (defs, lang = "sk") => RECIPES[0].build(defs, lang);

/** undo / redo: a snapshot is kept at most every `gap` ms for the same tag (typing in one field = one step) */
export function pushHistory(h, program, tag = "", now = Date.now(), gap = 800) {
  if (h.last && h.last.tag === tag && now - h.last.at < gap) return { ...h, last: { tag, at: now }, future: [] };
  return { past: [...h.past, program].slice(-100), future: [], last: { tag, at: now } };
}
export const undoHistory = (h, current) => (h.past.length ? { h: { past: h.past.slice(0, -1), future: [current, ...h.future], last: null }, program: h.past[h.past.length - 1] } : null);
export const redoHistory = (h, current) => (h.future.length ? { h: { past: [...h.past, current], future: h.future.slice(1), last: null }, program: h.future[0] } : null);
export const emptyHistory = () => ({ past: [], future: [], last: null });

// ------------------------------------------------------------------------------------------------- data preview
// The builder shows a sample file (CSV / Excel) as a table; the columns and rows a block refers to are highlighted,
// a click on a column / cell fills the field of the block being edited. The file is read by the SAME Python helpers
// the generated script uses (decimal comma, delimiter detection), so the preview shows what the script will see.
const helpersFor = ids => {
  const set = new Set();
  const use = id => { const e = PRE.get(id); if (!e || set.has(id)) return; (e.uses || []).forEach(use); set.add(id); };
  ids.forEach(use);
  const list = [...set].map(id => PRE.get(id)).sort((a, b) => a.i - b.i);
  return { imports: [...new Set(list.flatMap(e => e.imports || []))], code: list.map(e => e.code).join("\n\n\n") };
};
export const PREVIEW_MARK = "PMJSON";
export const PREVIEW_ROWS = 200;
export const isExcelPath = p => /\.(xlsx|xlsm)$/i.test(String(p || ""));

/** Python that prints PMJSON{total, cols, rows} for the first rows of a CSV / Excel file */
export function previewCode({ path, sheet = "", delim = "auto" }) {
  const h = helpersFor(["readcsv", "readxlsx"]);
  return `import json
${h.imports.join("\n")}

${h.code}


def _cell(v):
    if isinstance(v, float) and v != v:
        return None
    return v if v is None or isinstance(v, (int, float, bool)) else str(v)[:80]


_path = ${pyStr(path)}
if _path.lower().endswith((".xlsx", ".xlsm")):
    _rows = _read_xlsx(_path, ${pyText(sheet)} or None)
else:
    _rows = _read_csv(_path, ${pyText(delim || "auto")})
_cols = list(dict.fromkeys(k for r in _rows for k in r))
print("${PREVIEW_MARK}" + json.dumps({"total": len(_rows), "cols": [str(c) for c in _cols], "rows": [[_cell(r.get(c)) for c in _cols] for r in _rows[:${PREVIEW_ROWS}]]}, ensure_ascii=False))
`;
}
export const parsePreview = lines => {
  for (const l of lines) {
    const i = String(l).indexOf(PREVIEW_MARK);
    if (i >= 0) { try { return JSON.parse(String(l).slice(i + PREVIEW_MARK.length)); } catch { return null; } }
  }
  return null;
};

const numOf = x => {
  if (typeof x === "number") return x;
  const s = String(x ?? "").trim().replace(/[  ]/g, "").replace(",", ".");
  return s !== "" && Number.isFinite(Number(s)) ? Number(s) : x;
};
/** the same comparison as the generated _cmp() */
export function cmpJs(a, op, b) {
  a = numOf(a); b = numOf(b);
  if (op === "contains") return String(a).toLowerCase().includes(String(b).toLowerCase());
  const both = typeof a === "number" && typeof b === "number";
  if (!both) { a = String(a); b = String(b); }
  return { "==": a === b, "!=": a !== b, ">": a > b, "<": a < b, ">=": a >= b, "<=": a <= b }[op] ?? false;
}
/** column names a block refers to (parameter "col" and row["x"] in formulas) */
export function blockColumns(def, b) {
  const out = [];
  for (const p of def?.params || []) {
    const v = b.vals?.[p.k];
    if (p.k === "col" && p.type === "text" && v) out.push(String(v));
    if (p.type === "expr" && typeof v === "string") for (const m of v.matchAll(/row\[\s*(["'])(.*?)\1\s*\]/g)) out.push(m[2]);
  }
  return [...new Set(out)];
}


// ------------------------------------------------------------------------------------------ "describe what you want"
// Offline (no AI, no network): keywords of the description → a chain of existing blocks. Returns { program, intents } or null.
const norm = x => String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const INTENTS = [
  ["pf", /powerfactory|digsilent|\bpf\b|load ?flow|toky vykon|napatia uzlov|bus voltage/],
  ["merge", /spoj|zluc|zlep|dokopy|zjedn|merge|combine|concat|append|consolidat/],
  ["folder", /priecin|folder|directory|vsetky (subor|csv|excel)|vsetkych (subor|csv)|kazd[yeu]|all (the )?(files|csv)|every|davk|batch/],
  ["excel", /excel|xlsx|xls\b/],
  ["csv", /csv/],
  ["filter", /filtr|iba riadky|len riadky|only rows|where|podmienk|vacsie ako|mensie ako|greater|less than/],
  ["sort", /zorad|usporiad|sort|order by/],
  ["max", /maxim|najvyss|najvacs|highest|largest|\bmax\b/],
  ["min", /minim|najnizs|najmensi|lowest|smallest|\bmin\b/],
  ["mean", /priemer|average|mean/],
  ["sum", /suct|\bsum\b|total/],
  ["count", /pocet|kolko|count|how many/],
  ["plot", /graf|chart|plot|diagram|krivk|priebeh|trend/],
  ["report", /report|word|docx|dokument|sprava|html|pdf/],
  ["write", /uloz|exportuj|export|zapis|save|write|do csv|do excelu|vystup/],
];
export function suggest(text, defs, lang = "sk") {
  const q = norm(text);
  if (q.trim().length < 3) return null;
  const has = new Set(INTENTS.filter(([, re]) => re.test(q)).map(([id]) => id));
  if (!has.size) return null;
  const m = (sk, en) => (lang === "sk" ? sk : en);
  const steps = [];
  const stat = ["max", "min", "mean", "sum", "count"].find(x => has.has(x));
  const excel = has.has("excel") && !has.has("csv");
  const read = excel ? "readxlsx" : "readcsv";
  const ext = excel ? "*.xlsx" : "*.csv";
  let name = m("Môj skript", "My script");
  if (has.has("pf")) return { program: RECIPES.find(r => r.id === "pfvolt").build(defs, lang), intents: [...has] };
  if (has.has("excel") && has.has("csv") && !has.has("merge") && !has.has("folder") && /prever|konver|convert|na csv|to csv/.test(q)) return { program: RECIPES.find(r => r.id === "xlsx2csv").build(defs, lang), intents: [...has] };
  const many = has.has("merge") || has.has("folder");
  let table = "table";
  if (many) {
    steps.push(["folder"], ["find", { pattern: ext }]);
    if (has.has("merge")) {
      const e = steps.length + 1;
      steps.push(["newtable"], ["each", { list: "files", item: "file" }], [read, {}, e], ["extend", { target: "all_rows", rows: "table", src: "file" }, e]);
      table = "all_rows";
      name = m("Spojenie súborov", "Merge files");
    } else {
      const e = steps.length;
      steps.push(["each", { list: "files", item: "file" }], [read, {}, e]);
      if (has.has("filter")) steps.push(["filter", {}, e]);
      if (stat) steps.push(["column", { out: "values" }, e], ["stat", { op: stat, out: "result" }, e], ["print", { text: stat + ":", value: "result" }, e]);
      name = m("Spracovanie súborov", "Process files");
    }
  } else steps.push(["file"], [read]);
  if (!many || has.has("merge")) {
    if (has.has("filter")) steps.push(["filter", { table }]);
    if (has.has("sort")) steps.push(["sort", { table: has.has("filter") ? "filtered" : table }]);
    if (stat) steps.push(["column", { out: "values" }], ["stat", { op: stat, out: "result" }], ["print", { text: stat + ":", value: "result" }]);
    if (has.has("plot")) steps.push(["column", { out: "x_values" }], ["column", { out: "y_values" }], ["plot", { x: "x_values", y: "y_values", name: "graf.png" }]);
    if (has.has("report")) {
      steps.push(["rtext", { style: "h1", text: name }]);
      if (stat) steps.push(["rval", { label: stat, value: "result" }]);
      if (has.has("plot")) steps.push(["rimg", { name: "graf.png", cap: "" }]);
      steps.push(["rtable", { table: has.has("filter") && !has.has("sort") ? "filtered" : has.has("sort") ? "sorted" : table, title: "" }], ["rsave", { name: "report", fmt: "docx", title: name }]);
    } else if (has.has("write") || (!stat && !has.has("plot") && (has.has("filter") || has.has("sort") || has.has("merge")))) steps.push([has.has("excel") && /excel/.test(q.split(/do |to |into /).slice(1).join(" ")) ? "writexlsx" : "writecsv", {}]);
  }
  if (!steps.length) return null;
  const clean = steps.filter(([t]) => defs.has(t));
  return { program: makeProgram(defs, name, "", clean), intents: [...has] };
}


// ------------------------------------------------------------------------------------------ guidance for beginners
/** what usually comes after a block (shown as one-click chips under the last block) */
const NEXT = {
  folder: ["find"], file: ["readcsv", "readxlsx"], find: ["each"], newtable: ["each"],
  readcsv: ["filter", "column", "sort", "writecsv"], readxlsx: ["filter", "column", "sort", "writecsv"],
  filter: ["sort", "column", "writecsv", "plot"], sort: ["column", "writecsv"], addcol: ["column", "writecsv"],
  column: ["stat", "plot", "column"], stat: ["print"], calc: ["print"], extend: ["writecsv"], plot: ["print"],
  writecsv: ["print"], writexlsx: ["print"], print: ["writecsv"], pfconnect: ["pfobjs"], pfobjs: ["pfldf", "pfattr"], pfldf: ["pfattr"], pfattr: ["writecsv"],
  rtext: ["rtable", "rimg"], rval: ["rimg", "rtable"], rimg: ["rtable", "rsave"], rtable: ["rsave"],
};
export const nextBlocks = (lastType, parentType) => (lastType ? NEXT[lastType] || ["print", "writecsv"] : parentType === "each" ? ["readcsv", "readxlsx"] : parentType ? ["print"] : ["folder", "file"]);
/** the blocks of the picker's first tab */
export const COMMON = ["folder", "file", "find", "readcsv", "readxlsx", "filter", "column", "stat", "plot", "writecsv", "print", "each"];
