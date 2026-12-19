# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright 2026 Martin Lukacin. Imports PyMuPDF (AGPL-3.0) – see converter-engine/LICENSE-NOTE.md
"""
Project Manager – Converter engine (headless). Same tools as CAD Converter v6, driven by the
Project Manager app over a JSON protocol; no window of its own.

    pm-converter-engine.exe --info                 -> one JSON line: version, tools, OCR languages, Word
    pm-converter-engine.exe --job JOB.json         -> JSON lines on stdout (progress / done / error / end)
    pm-converter-engine.exe --scan JOB.json        -> JSON lines "scan" (page kinds + text of the title block), then "end"

Job file:
    {"tool": "extract" | "word2pdf" | "pdf2word" | "ocr",
     "files": [{"in": "C:/a.pdf", "out": "C:/a_EXTRACTED.svg"}, ...],
     "options": {...},                     # see TOOLS below
     "cancel": "C:/.../job.cancel"}        # the app creates this file to stop after the current page
    ("extract" only) a file may carry "outs": {"1": "C:/a/E-102.svg", ...} = output path of each page (page number from 1)

Reliability:
  * every file is converted on its own – one bad file never stops the batch
  * results are written to a temporary name and renamed at the end (no half-written outputs,
    an existing file is only replaced when the conversion succeeded)
  * Word runs in its own private instance (DispatchEx) and is always closed again
  * encrypted / damaged PDFs and locked output files give a clear message instead of a stack trace
  * stdout is UTF-8 JSON, one object per line, flushed immediately
"""
from __future__ import annotations

import json
import os
import re
import sys
import tempfile
import time
import traceback

ENGINE_VERSION = "1.1.0"
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # ocr.py next to this file (also in -I mode)

# --------------------------------------------------------------------------- protocol
_out = open(sys.stdout.fileno(), "w", encoding="utf-8", buffering=1, closefd=False)


def emit(kind, **data):
    data["t"] = kind
    _out.write(json.dumps(data, ensure_ascii=False) + "\n")
    _out.flush()


class Cancelled(Exception):
    pass


class UserError(Exception):
    """An error with a message meant for the user (no stack trace)."""


# --------------------------------------------------------------------------- helpers
def tmp_target(final: str) -> str:
    """Temporary file next to the final one (same disk -> atomic rename), same extension."""
    d, name = os.path.split(final)
    base, ext = os.path.splitext(name)
    return os.path.join(d or ".", f".~{base}.{os.getpid()}.{int(time.time() * 1000) % 100000}{ext}")


def commit(tmp: str, final: str) -> None:
    for attempt in range(5):
        try:
            os.replace(tmp, final)
            return
        except PermissionError:
            if attempt == 4:
                try:
                    os.remove(tmp)
                except OSError:
                    pass
                raise UserError(f"The output file is open in another program – close it and try again:\n{final}") from None
            time.sleep(0.4)


def discard(path: str) -> None:
    try:
        if path and os.path.exists(path):
            os.remove(path)
    except OSError:
        pass


def open_pdf(path: str):
    import pymupdf

    if not os.path.isfile(path):
        raise UserError(f"File not found: {path}")
    try:
        doc = pymupdf.open(path)
    except Exception as e:
        raise UserError(f"Cannot open the file (damaged or not a PDF/image): {e}") from None
    if doc.needs_pass:
        doc.close()
        raise UserError("The PDF is password-protected. Remove the password first (e.g. print to PDF).")
    if doc.page_count == 0:
        doc.close()
        raise UserError("The document has no pages.")
    return doc


# --------------------------------------------------------------------------- tool: extract drawing
SAFE_STROKE = ' stroke-linejoin="round" stroke-linecap="round" stroke-miterlimit="1" '


def clean_svg(svg: str, min_width: float) -> str:
    """Rounded joins, minimum line width and a white background (as in CAD Converter)."""
    svg = re.sub(r'stroke-linejoin="[^"]+"', "", svg)
    svg = re.sub(r'stroke-linecap="[^"]+"', "", svg)
    svg = re.sub(r'stroke-miterlimit="[^"]+"', "", svg)
    svg = re.sub(r"(<path|<line|<polyline|<rect|<polygon)", r"\1" + SAFE_STROKE, svg)
    svg = re.sub(r"(<svg[^>]*>)", r'\1\n<rect width="100%" height="100%" fill="white"/>', svg, count=1)
    if min_width > 0:
        svg = re.sub(
            r'stroke-width="([0-9.eE+-]+)"',
            lambda m: f'stroke-width="{min_width:g}"' if float(m.group(1)) < min_width else m.group(0),
            svg,
        )
    return svg


def page_list(spec: str, count: int) -> list[int]:
    """'' -> all pages; '1-3, 5' -> [0, 1, 2, 4]"""
    spec = (spec or "").strip()
    if not spec:
        return list(range(count))
    pages = []
    for part in spec.split(","):
        part = part.strip()
        if not part:
            continue
        m = re.fullmatch(r"(\d+)\s*-\s*(\d+)", part)
        if m:
            a, b = int(m.group(1)), int(m.group(2))
            pages.extend(range(min(a, b) - 1, max(a, b)))
        elif part.isdigit():
            pages.append(int(part) - 1)
        else:
            raise UserError(f"Invalid page range: '{part}' (use e.g. 1-3, 5)")
    pages = [p for p in dict.fromkeys(pages) if 0 <= p < count]
    if not pages:
        raise UserError(f"No pages in range '{spec}' (the document has {count}).")
    return pages


def run_extract(fin, fout, o, progress, check, outs=None):
    import pymupdf
    from PIL import Image

    ext = os.path.splitext(fout)[1].lower()
    dpi = int(o.get("dpi", 300))
    quality = int(o.get("quality", 95))
    written = []
    with open_pdf(fin) as doc:
        pages = page_list(o.get("pages", ""), doc.page_count)
        multi = len(pages) > 1 or doc.page_count > 1
        base = os.path.splitext(fout)[0]
        for n, i in enumerate(pages):
            check()
            target = f"{base}_page{i + 1}{ext}" if multi else fout
            custom = (outs or {}).get(str(i + 1))
            if custom and os.path.splitext(custom)[1].lower() == ext:  # a name chosen in the app (from the title block)
                target = custom
                os.makedirs(os.path.dirname(os.path.abspath(target)), exist_ok=True)
            progress(f"Page {i + 1}/{doc.page_count}", (n + 0.5) / len(pages))
            page = doc[i]
            tmp = tmp_target(target)
            try:
                if ext == ".svg":
                    svg = page.get_svg_image(matrix=pymupdf.Matrix(1, 1), text_as_path=bool(o.get("textAsPath", True)))
                    with open(tmp, "w", encoding="utf-8") as f:
                        f.write(clean_svg(svg, float(o.get("minStroke", 0.5))))
                else:
                    scale = dpi / 72.0
                    # very large sheets (A0 at 600 dpi) are limited to ~400 Mpx to stay within memory
                    px = page.rect.width * scale * page.rect.height * scale
                    if px > 4e8:
                        scale *= (4e8 / px) ** 0.5
                        progress(f"   page {i + 1} is very large – rendered at {int(scale * 72)} dpi", None)
                    pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), alpha=False)
                    img = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
                    img.info["dpi"] = (int(scale * 72), int(scale * 72))
                    if ext in (".jpg", ".jpeg"):
                        img.save(tmp, "JPEG", quality=quality, subsampling=0 if o.get("highChroma", True) else -1,
                                 optimize=True, dpi=img.info["dpi"])
                    else:
                        img.save(tmp, "PNG", optimize=True, compress_level=6, dpi=img.info["dpi"])
                commit(tmp, target)
            finally:
                discard(tmp)
            written.append(target)
    return {"outputs": written}


# --------------------------------------------------------------------------- tools: MS Word
WD_EXPORT_FORMAT_PDF = 17
WD_FORMAT_DOCX = 16
WD_DO_NOT_SAVE = 0
WD_ALERTS_NONE = 0
WORD_PAGE_SIZE_ERROR = -2146823167


class WordSession:
    """A private Word instance for the whole batch; always quit, even after an error."""

    def __init__(self, visible: bool):
        self.visible = visible
        self.word = None

    def __enter__(self):
        try:
            import pythoncom
            import win32com.client
        except ImportError:
            raise UserError("Microsoft Word automation is not available (pywin32 missing).") from None
        pythoncom.CoInitialize()
        try:
            self.word = win32com.client.DispatchEx("Word.Application")
        except Exception:
            pythoncom.CoUninitialize()
            raise UserError("Microsoft Word could not be started. Is Word installed and activated?") from None
        try:
            self.word.Visible = self.visible
            self.word.DisplayAlerts = WD_ALERTS_NONE
            self.word.Options.ConfirmConversions = False
        except Exception:
            pass
        return self.word

    def __exit__(self, *exc):
        import pythoncom

        try:
            if self.word is not None:
                for d in list(self.word.Documents):
                    try:
                        d.Close(WD_DO_NOT_SAVE)
                    except Exception:
                        pass
                self.word.Quit(WD_DO_NOT_SAVE)
        except Exception:
            pass
        self.word = None
        pythoncom.CoUninitialize()
        return False


def run_word2pdf(word, fin, fout, o, progress, check):
    if not os.path.isfile(fin):
        raise UserError(f"File not found: {fin}")
    progress("Opening in Word", 0.2)
    doc = word.Documents.Open(os.path.abspath(fin), ReadOnly=True, AddToRecentFiles=False, Visible=False)
    tmp = tmp_target(fout)
    try:
        check()
        progress("Exporting PDF" + (" (PDF/A)" if o.get("pdfa") else ""), 0.6)
        doc.ExportAsFixedFormat(
            OutputFileName=os.path.abspath(tmp),
            ExportFormat=WD_EXPORT_FORMAT_PDF,
            OptimizeFor=0,
            Item=0,
            CreateBookmarks=1 if o.get("bookmarks", True) else 0,
            DocStructureTags=True,
            BitmapMissingFonts=True,
            UseISO19005_1=bool(o.get("pdfa")),
        )
    finally:
        doc.Close(WD_DO_NOT_SAVE)
    commit(tmp, fout)
    return {"outputs": [fout]}


def run_pdf2word_ms(word, fin, fout, o, progress, check):
    progress("Opening PDF in Word", 0.2)
    try:
        doc = word.Documents.Open(FileName=os.path.abspath(fin), ConfirmConversions=False, ReadOnly=True,
                                  AddToRecentFiles=False, Format=0, Visible=False)
    except Exception as e:
        if "maximal page size" in str(e) or str(WORD_PAGE_SIZE_ERROR) in str(e):
            raise UserError("The PDF pages are larger than Word can convert (A0/A1 drawings). "
                            "Use the built-in engine or Extract drawing instead.") from None
        raise
    tmp = tmp_target(fout)
    try:
        check()
        progress("Saving DOCX", 0.7)
        doc.SaveAs2(FileName=os.path.abspath(tmp), FileFormat=WD_FORMAT_DOCX)
    finally:
        doc.Close(WD_DO_NOT_SAVE)
    commit(tmp, fout)
    return {"outputs": [fout]}


# --------------------------------------------------------------------------- tools: built-in engine (ocr.py)
def run_ocr(fin, fout, o, progress, check, fmt=None):
    import ocr

    fmt = fmt or os.path.splitext(fout)[1].lstrip(".").lower()
    if fmt not in ("docx", "xlsx", "pdf"):
        raise UserError(f"Unsupported output format: .{fmt}")
    open_pdf(fin).close()  # clear message for encrypted / damaged files
    lang = o.get("lang") or ""
    langs = ocr.available_languages()
    if not lang or lang not in langs:
        lang = next((t for t in langs if t.lower().startswith(lang[:2].lower())), None) if lang else None
        lang = lang or next((t for t in langs if t.lower().startswith("sk")), None) or next(iter(langs), None)
    if not lang and (o.get("force") or o.get("ocrPages") or fmt != "docx"):
        raise UserError("No Windows OCR language is installed.\n"
                        "Add one in Windows Settings → Time & language → Language & region.")
    # pages to convert ("1-3, 7") and pages that must be read with OCR even if they contain text
    sel_tmp = None
    force = bool(o.get("force"))
    pages_spec, ocr_spec = (o.get("pages") or "").strip(), (o.get("ocrPages") or "").strip()
    if (pages_spec or ocr_spec) and os.path.splitext(fin)[1].lower() == ".pdf":
        import pymupdf

        with open_pdf(fin) as doc:
            keep = page_list(pages_spec, doc.page_count)
            if ocr_spec and not force:
                wanted = set(page_list(ocr_spec, doc.page_count))
                force = frozenset(k for k, p in enumerate(keep) if p in wanted)
                if not force:
                    raise UserError("None of the OCR pages is among the pages to convert.")
            if len(keep) < doc.page_count:
                progress(f"Pages {pages_spec} ({len(keep)} of {doc.page_count})", 0.02)
                doc.select(keep)
                sel_tmp = os.path.join(tempfile.gettempdir(), f"pm-ocr-{os.getpid()}-{int(time.time() * 1000)}.pdf")
                doc.save(sel_tmp, garbage=3, deflate=True)
                fin = sel_tmp
    tmp = tmp_target(fout)

    def prog(msg):
        check()
        m = re.match(r"Page (\d+)/(\d+)", msg)
        progress(msg.strip(), (int(m.group(1)) - 0.5) / int(m.group(2)) * 0.85 if m else None)

    try:
        stats = ocr.convert(fin, tmp, fmt, lang or "en-US", force, prog)
        commit(tmp, fout)
    finally:
        discard(tmp)
        discard(sel_tmp)
    return {"outputs": [fout], "stats": stats}


# --------------------------------------------------------------------------- job runner
def run_job(job: dict) -> int:
    tool = job.get("tool")
    files = job.get("files") or []
    o = job.get("options") or {}
    cancel = job.get("cancel") or ""
    ok = failed = 0

    def check():
        if cancel and os.path.exists(cancel):
            raise Cancelled()

    word_ctx = None
    if tool == "word2pdf" or (tool == "pdf2word" and o.get("engine") == "word"):
        emit("progress", file=0, msg="Starting Microsoft Word…", p=0)
        try:
            word_ctx = WordSession(bool(o.get("wordVisible")))
            word = word_ctx.__enter__()
        except UserError as e:
            for i, _ in enumerate(files):
                emit("error", file=i, msg=str(e))
            emit("end", ok=0, failed=len(files))
            return 1
    try:
        for i, f in enumerate(files):
            fin, fout = f.get("in", ""), f.get("out", "")
            t0 = time.time()

            def progress(msg, p=None, _i=i):
                emit("progress", file=_i, msg=msg, p=p)

            try:
                check()
                os.makedirs(os.path.dirname(os.path.abspath(fout)), exist_ok=True)
                emit("start", file=i, name=os.path.basename(fin))
                if tool == "extract":
                    r = run_extract(fin, fout, o, progress, check, f.get("outs"))
                elif tool == "word2pdf":
                    r = run_word2pdf(word, fin, fout, o, progress, check)
                elif tool == "pdf2word":
                    r = (run_pdf2word_ms(word, fin, fout, o, progress, check) if o.get("engine") == "word"
                         else run_ocr(fin, fout, o, progress, check, "docx"))
                elif tool == "ocr":
                    r = run_ocr(fin, fout, o, progress, check)
                else:
                    raise UserError(f"Unknown tool '{tool}'")
                ok += 1
                emit("done", file=i, seconds=round(time.time() - t0, 1), **r)
            except Cancelled:
                emit("cancelled", file=i)
                for j in range(i + 1, len(files)):
                    emit("cancelled", file=j)
                failed += len(files) - i
                break
            except UserError as e:
                failed += 1
                emit("error", file=i, msg=str(e))
            except MemoryError:
                failed += 1
                emit("error", file=i, msg="Not enough memory – try a lower DPI or fewer pages.")
            except Exception as e:
                failed += 1
                emit("error", file=i, msg=f"{type(e).__name__}: {e}", trace=traceback.format_exc(limit=6))
    finally:
        if word_ctx is not None:
            word_ctx.__exit__(None, None, None)
    emit("end", ok=ok, failed=failed)
    return 0 if failed == 0 else 1


# --------------------------------------------------------------------------- scan: what is in the file (for the app's suggestions)
SCAN_MAX_PAGES = 60          # pages that are inspected in detail (the page count is always the real one)
SCAN_MIN_TEXT = 20           # fewer characters of real text = a scanned page (same limit as ocr.MIN_TEXT_CHARS)
SCAN_A3_LONG = 1191 * 1.05   # pt; larger sheets are drawings (same rule as ocr.is_drawing)
SCAN_TB_CHARS = 700
SCAN_HEAD_CHARS = 500
IMAGE_EXTS = (".png", ".jpg", ".jpeg", ".tif", ".tiff", ".bmp")


def _lines(words):
    """words (x0, y0, x1, y1, text, ...) -> text lines in reading order"""
    rows = []
    for w in sorted(words, key=lambda w: ((w[1] + w[3]) / 2, w[0])):
        h = max(w[3] - w[1], 1)
        if rows and abs((w[1] + w[3]) / 2 - rows[-1][0]) < h * 0.6:
            rows[-1][1].append(w)
        else:
            rows.append([(w[1] + w[3]) / 2, [w]])
    return "\n".join(" ".join(x[4] for x in sorted(r[1], key=lambda x: x[0])) for r in rows)


def scan_page(page, n: int) -> dict:
    import pymupdf

    w, h = page.rect.width, page.rect.height
    text = page.get_text().strip()
    kind = "scan" if len(text) < SCAN_MIN_TEXT else "text"
    if kind == "text" and max(w, h) > SCAN_A3_LONG:
        kind = "drawing"
    elif kind == "text" and len(text) < 2500:
        try:
            if len(page.get_cdrawings()) > 400:
                kind = "drawing"
        except Exception:
            pass
    item = {"p": n, "kind": kind, "w": round(w), "h": round(h), "chars": len(text), "tb": "", "head": ""}
    if kind != "scan":
        # title block of a drawing = bottom-right corner of the sheet, as it is displayed (page rotation applied)
        m = page.rotation_matrix
        words = []
        for x in page.get_text("words"):
            r = pymupdf.Rect(*x[:4]) * m
            words.append((r.x0, r.y0, r.x1, r.y1, x[4]))
        tb = [x for x in words if (x[0] + x[2]) / 2 > w * 0.55 and (x[1] + x[3]) / 2 > h * 0.72]
        item["tb"] = _lines(tb)[:SCAN_TB_CHARS]
        item["head"] = _lines([x for x in words if (x[1] + x[3]) / 2 < h * 0.3])[:SCAN_HEAD_CHARS]
    return item


def scan_file(path: str) -> dict:
    ext = os.path.splitext(path)[1].lower()
    if ext in IMAGE_EXTS:
        if not os.path.isfile(path):
            raise UserError(f"File not found: {path}")
        return {"pages": 1, "items": [{"p": 1, "kind": "scan", "w": 0, "h": 0, "chars": 0, "tb": "", "head": ""}], "sample": ""}
    with open_pdf(path) as doc:
        items = [scan_page(doc[i], i + 1) for i in range(min(doc.page_count, SCAN_MAX_PAGES))]
        # text for the language guess: the first digital pages
        sample = " ".join(doc[it["p"] - 1].get_text()[:1500] for it in items if it["kind"] != "scan")[:3000]
        return {"pages": doc.page_count, "items": items, "sample": " ".join(sample.split())}


def run_scan(job: dict) -> int:
    for i, f in enumerate(job.get("files") or []):
        try:
            emit("scan", file=i, **scan_file(f.get("in", "")))
        except UserError as e:
            emit("scan", file=i, error=str(e))
        except Exception as e:
            emit("scan", file=i, error=f"{type(e).__name__}: {e}")
    emit("end", ok=0, failed=0)
    return 0


def info() -> dict:
    langs = {}
    try:
        import ocr

        langs = ocr.available_languages()
    except Exception:
        pass
    has_word = False
    try:
        import winreg

        winreg.CloseKey(winreg.OpenKey(winreg.HKEY_CLASSES_ROOT, r"Word.Application"))
        has_word = True
    except Exception:
        pass
    return {"engine": "pm-converter", "version": ENGINE_VERSION, "tools": ["extract", "word2pdf", "pdf2word", "ocr"],
            "langs": langs, "word": has_word, "features": ["scan", "outs"]}


def main(argv) -> int:
    if "--info" in argv:
        emit("info", **info())
        return 0
    if "--job" in argv:
        path = argv[argv.index("--job") + 1]
        with open(path, encoding="utf-8") as f:
            job = json.load(f)
        return run_job(job)
    if "--scan" in argv:
        with open(argv[argv.index("--scan") + 1], encoding="utf-8") as f:
            return run_scan(json.load(f))
    emit("error", file=-1, msg="usage: --info | --job JOB.json | --scan JOB.json")
    return 2


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv[1:]))
    except Exception as e:  # last resort: never die silently
        emit("error", file=-1, msg=f"{type(e).__name__}: {e}", trace=traceback.format_exc(limit=6))
        emit("end", ok=0, failed=1)
        sys.exit(3)
