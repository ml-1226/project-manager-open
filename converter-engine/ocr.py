# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright 2026 Martin Lukacin. Imports PyMuPDF (AGPL-3.0) – see converter-engine/LICENSE-NOTE.md
"""
Document conversion with OCR: PDF or image -> Word (.docx), Excel (.xlsx) or
searchable PDF.

How it works (the same idea FineReader / Acrobat use):

  * Pages that already contain real text (PDFs exported from CAD, Word, Excel)
    are used as they are.
  * Scanned pages are *reconstructed*: the scan is straightened, read by the
    OCR engine built into Windows (Slovak, English, ... - the Windows OCR
    language packs), and image analysis (OpenCV) finds table lines, shaded
    areas and pictures. From that a clean page is drawn - real vector lines,
    real text in a matching size, colour and weight, and cropped pictures.
  * The resulting PDF goes through pdf2docx, which turns it into a Word file
    with real tables, pictures and formatting. Excel is made from that Word
    file's tables and paragraphs. A searchable PDF keeps the (straightened)
    scan and puts invisible, selectable text over it.
"""

from __future__ import annotations

import asyncio
import logging
import os
import re
import statistics
import tempfile
from dataclasses import dataclass

import cv2
import numpy as np
import pymupdf

OCR_DPI = 300
MIN_TEXT_CHARS = 20  # a page with less real text than this is treated as a scan

FONT_REGULAR = r"C:\Windows\Fonts\arial.ttf"
FONT_BOLD = r"C:\Windows\Fonts\arialbd.ttf"



# =================================================================== OCR engine


@dataclass
class Word:
    text: str
    x0: float
    y0: float
    x1: float
    y1: float
    line: int = 0

    @property
    def h(self):
        return self.y1 - self.y0


def available_languages() -> dict[str, str]:
    """Windows OCR languages installed on this PC: {tag: display name}."""
    try:
        from winrt.windows.media.ocr import OcrEngine

        return {l.language_tag: l.display_name for l in OcrEngine.available_recognizer_languages}
    except Exception:
        return {}


def max_ocr_dimension() -> int:
    try:
        from winrt.windows.media.ocr import OcrEngine

        return int(OcrEngine.max_image_dimension)
    except Exception:
        return 10000


async def _windows_ocr(png: bytes, lang: str):
    from winrt.windows.globalization import Language
    from winrt.windows.graphics.imaging import BitmapDecoder
    from winrt.windows.media.ocr import OcrEngine
    from winrt.windows.storage.streams import DataWriter, InMemoryRandomAccessStream

    stream = InMemoryRandomAccessStream()
    writer = DataWriter(stream)
    writer.write_bytes(png)
    await writer.store_async()
    writer.detach_stream()
    stream.seek(0)
    decoder = await BitmapDecoder.create_async(stream)
    bitmap = await decoder.get_software_bitmap_async()
    engine = OcrEngine.try_create_from_language(Language(lang))
    if engine is None:
        raise RuntimeError(f"Windows OCR language '{lang}' is not installed.")
    result = await engine.recognize_async(bitmap)
    words = []
    for li, line in enumerate(result.lines):
        for w in line.words:
            r = w.bounding_rect
            words.append(Word(w.text, r.x, r.y, r.x + r.width, r.y + r.height, li))
    angle = result.text_angle
    return words, float(angle) if angle is not None else 0.0


def run_ocr(img_rgb: np.ndarray, lang: str):
    ok, png = cv2.imencode(".png", cv2.cvtColor(img_rgb, cv2.COLOR_RGB2BGR))
    return asyncio.run(_windows_ocr(png.tobytes(), lang))


# =================================================================== scan analysis


def render(page: pymupdf.Page) -> tuple[np.ndarray, float]:
    """Page -> RGB image at OCR resolution (within the Windows OCR size limit)."""
    scale = OCR_DPI / 72
    longest = max(page.rect.width, page.rect.height) * scale
    limit = max_ocr_dimension()
    if longest > limit:
        scale *= limit / longest
    pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), alpha=False, colorspace=pymupdf.csRGB)
    img = np.frombuffer(pix.samples, np.uint8).reshape(pix.height, pix.width, 3).copy()
    return img, scale


def rotate(img: np.ndarray, angle: float) -> np.ndarray:
    h, w = img.shape[:2]
    m = cv2.getRotationMatrix2D((w / 2, h / 2), angle, 1.0)
    return cv2.warpAffine(img, m, (w, h), flags=cv2.INTER_CUBIC, borderValue=paper_color(img))


def paper_color(img: np.ndarray) -> tuple[int, int, int]:
    return tuple(int(c) for c in np.median(img.reshape(-1, 3)[::97], axis=0))


def whiten(img: np.ndarray) -> np.ndarray:
    """Normalise grey/yellowish paper to white (levels stretch)."""
    paper = np.array(paper_color(img), np.float32)
    out = img.astype(np.float32) * (255.0 / np.maximum(paper, 1))
    return np.clip(out, 0, 255).astype(np.uint8)


def ink_mask(gray: np.ndarray) -> np.ndarray:
    """Dark content (text, lines, drawing) as a binary mask."""
    return cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY_INV, 35, 15)


def find_lines(ink: np.ndarray) -> list[tuple[int, int, int, int, int]]:
    """Long horizontal/vertical rules -> [(x0, y0, x1, y1, thickness)] in pixels."""
    h, w = ink.shape
    out = []
    for horiz in (True, False):
        k = max(w // 25, 30) if horiz else max(h // 40, 30)
        kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (k, 1) if horiz else (1, k))
        m = cv2.morphologyEx(ink, cv2.MORPH_OPEN, kernel)
        m = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3)))
        for c in cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)[0]:
            x, y, bw, bh = cv2.boundingRect(c)
            if horiz and bh < 15:
                out.append((x, y + bh // 2, x + bw, y + bh // 2, max(bh - 2, 1)))
            elif not horiz and bw < 15:
                out.append((x + bw // 2, y, x + bw // 2, y + bh, max(bw - 2, 1)))
    return out


def snap_lines(lines):
    """Make table rules meet exactly (pdf2docx needs closed cells)."""
    hs = [l for l in lines if l[1] == l[3]]
    vs = [l for l in lines if l[0] == l[2]]
    tol = 12
    snapped = []
    for x0, y, x1, _, t in hs:
        for vx, vy0, _, vy1, _ in vs:
            if vy0 - tol <= y <= vy1 + tol:
                if abs(vx - x0) <= tol:
                    x0 = vx
                if abs(vx - x1) <= tol:
                    x1 = vx
        snapped.append((x0, y, x1, y, t))
    for x, y0, _, y1, t in vs:
        for hx0, hy, hx1, _, _ in hs:
            if hx0 - tol <= x <= hx1 + tol:
                if abs(hy - y0) <= tol:
                    y0 = hy
                if abs(hy - y1) <= tol:
                    y1 = hy
        snapped.append((x, y0, x, y1, t))
    return snapped


def find_fills(img: np.ndarray, ink: np.ndarray, words) -> list[tuple[tuple[int, int, int, int], tuple[int, int, int]]]:
    """Light shaded rectangles (e.g. table header background) -> [(rect, rgb)]."""
    light = img.min(axis=2)
    # tinted but light: not paper, not ink. Glyph edges are excluded via a dilated ink mask.
    near_ink = cv2.dilate(ink, np.ones((7, 7), np.uint8))
    tint = ((light < 237) & (light > 140) & (near_ink == 0)).astype(np.uint8) * 255
    tint = cv2.morphologyEx(tint, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (11, 11)))
    tint = cv2.morphologyEx(tint, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (41, 41)))
    fills = []
    for c in cv2.findContours(tint, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)[0]:
        x, y, w, h = cv2.boundingRect(c)
        if w * h < 8000 or min(w, h) < 20 or cv2.contourArea(c) < 0.8 * w * h:
            continue
        sample = img[y : y + h, x : x + w][(tint[y : y + h, x : x + w] > 0) & (near_ink[y : y + h, x : x + w] == 0)]
        if sample.size == 0:
            continue
        color = tuple(int(v) for v in np.median(sample, axis=0))
        fills.append(((x, y, x + w, y + h), color))
    return fills


def line_color(img, line):
    x0, y0, x1, y1, t = line
    pad = max(t // 2, 1)
    seg = img[max(y0 - pad, 0) : y1 + pad + 1, max(x0 - pad, 0) : x1 + pad + 1].reshape(-1, 3)
    dark = seg[seg.min(axis=1) < 160]
    if len(dark) == 0:
        return (0, 0, 0)
    col = np.median(dark, axis=0)
    if col.max() - col.min() < 40:  # neutral -> black
        return (0, 0, 0)
    return tuple(int(v) for v in col)


def inside(px, py, rect, pad=0):
    x0, y0, x1, y1 = rect
    return x0 - pad <= px <= x1 + pad and y0 - pad <= py <= y1 + pad


def stroke_width(binary: np.ndarray) -> float:
    """Average stroke thickness of glyphs in a binary patch (area / half perimeter)."""
    area = float((binary > 0).sum())
    if area == 0:
        return 0.0
    cnts = cv2.findContours(binary, cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)[0]
    perim = sum(cv2.arcLength(c, True) for c in cnts)
    return 2 * area / perim if perim else 0.0


SAME_SHAPE = set("sšcčvwxzž")  # letters whose upper/lower case differ only in size


def fix_case(words, ink):
    """Windows OCR sometimes returns 's' for 'S', 'č' for 'Č' etc. Compare the first
    letter's height with the word's x-height and fix it when it is clearly a capital."""
    for w in words:
        t = w.text
        core = t.rstrip(".,:;!?")
        if len(core) < 3 or not core.isalpha() or not t[0].islower() or t[0] not in SAME_SHAPE:
            continue
        x0, y0, x1, y1 = int(w.x0), int(w.y0), int(w.x1) + 1, int(w.y1) + 1
        patch = ink[y0:y1, x0:x1]
        if patch.size == 0:
            continue
        cols = patch.shape[1]
        cw = max(int(cols / len(t) * 0.8), 2)
        first = patch[:, :cw]
        rows_first = np.where(first.any(axis=1))[0]
        if len(rows_first) == 0:
            continue
        base = rows_first[-1]
        tops = [np.argmax(patch[:, c] > 0) for c in range(cw, cols) if patch[:, c].any()]
        if not tops:
            continue
        x_top = np.percentile(tops, 75)  # most columns are x-height letters
        xh = base - x_top
        h1 = base - rows_first[0]
        accented = t[0] in "ščž"
        if xh > 3 and h1 > xh * (1.55 if accented else 1.22):
            w.text = t[0].upper() + t[1:]


def find_pictures(img, ink, words, lines, fills):
    """Areas of ink that are neither text nor rules nor fills -> picture rectangles."""
    h, w = ink.shape
    rest = ink.copy()
    pad = 4
    for wd in words:
        rest[max(int(wd.y0) - pad, 0) : int(wd.y1) + pad, max(int(wd.x0) - pad, 0) : int(wd.x1) + pad] = 0
    for x0, y0, x1, y1, t in lines:
        rest[max(y0 - t - 3, 0) : y1 + t + 3, max(x0 - 3, 0) : x1 + 3] = 0
    # colourful areas count as picture content too (logos, photos)
    sat = cv2.cvtColor(img, cv2.COLOR_RGB2HSV)[:, :, 1]
    colorful = ((sat > 60) & (img.min(axis=2) < 230)).astype(np.uint8) * 255
    for (x0, y0, x1, y1), _ in fills:
        colorful[y0:y1, x0:x1] = 0
    rest = cv2.bitwise_or(rest, colorful)
    for wd in words:  # text stays text, even if coloured
        rest[int(wd.y0) : int(wd.y1), int(wd.x0) : int(wd.x1)] = 0
    rest = cv2.morphologyEx(rest, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    rest = cv2.dilate(rest, cv2.getStructuringElement(cv2.MORPH_RECT, (25, 25)))
    pics = []
    min_side = max(w, h) // 40
    for c in cv2.findContours(rest, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)[0]:
        x, y, bw, bh = cv2.boundingRect(c)
        if bw >= min_side and bh >= min_side and bw * bh > (w * h) / 600:
            pics.append((x + 8, y + 8, x + bw - 8, y + bh - 8))
    return pics


def ink_color(img_rgb, ink, box):
    x0, y0, x1, y1 = (int(v) for v in box)
    m = ink[y0 : y1 + 1, x0 : x1 + 1] > 0
    if not m.any():
        return (0, 0, 0)
    px = img_rgb[y0 : y1 + 1, x0 : x1 + 1][m]
    core = px[px.min(axis=1) <= np.percentile(px.min(axis=1), 40)]  # darkest part of the strokes
    col = np.median(core, axis=0)
    if col.max() - col.min() < 40 and col.mean() < 110:  # greyish-dark -> black
        return (0, 0, 0)
    return tuple(int(v) for v in col)


@dataclass
class Run:
    """A piece of one text line between wide gaps (a table cell, a column)."""
    text: str
    x0: float
    y0: float
    x1: float
    y1: float
    h: float
    size: float = 10.0  # font size in pixels, from the text width
    bold: bool = False
    color: tuple = (0, 0, 0)
    reliable: bool = True


REGULAR_STEM = 0.085  # Arial regular stem width as a fraction of the font size


def build_runs(words, img_rgb, ink_text, fonts) -> list[Run]:
    runs = []
    for idx in text_runs(words):
        ws = [words[i] for i in idx]
        text = " ".join(w.text for w in ws)
        r = Run(text, min(w.x0 for w in ws), min(w.y0 for w in ws), max(w.x1 for w in ws),
                max(w.y1 for w in ws), statistics.median(w.h for w in ws))
        r.size = (r.x1 - r.x0) / max(fonts.reg.text_length(text, fontsize=1), 0.01)
        r.color = ink_color(img_rgb, ink_text, (r.x0, r.y0, r.x1, r.y1))
        runs.append(r)

    # Bold: measured stroke width vs. what regular text of that size would have.
    # Scans blur strokes by a roughly constant amount, estimated from the page itself.
    sw = [stroke_width(ink_text[int(r.y0) : int(r.y1) + 1, int(r.x0) : int(r.x1) + 1]) for r in runs]
    ref = [s - REGULAR_STEM * r.size for s, r in zip(sw, runs) if len(r.text) >= 4 and s > 0]
    blur = statistics.median(ref) if ref else 0.0
    for s, r in zip(sw, runs):
        expected = REGULAR_STEM * r.size + blur
        chars = r.text.replace(" ", "")
        reliable = len(chars) >= 3 and not (chars.isdigit() and len(chars) < 4)  # short numbers are noisy
        r.bold = reliable and expected > 0 and s > expected * 1.06
        r.reliable = reliable
    # short runs (e.g. "MJ" in a table header) follow the other cells of their row
    for r in runs:
        if r.reliable:
            continue
        row = [o for o in runs if o is not r and o.reliable and o.y0 < r.y1 and o.y1 > r.y0]
        if row:
            r.bold = sum(o.bold for o in row) > len(row) / 2
    return runs


def rescue_missed_text(clean, ink, words, lines, lang):
    """Second OCR pass on text-like ink that the first pass skipped (short words in
    table cells, text on shaded backgrounds). Each spot is cropped, enlarged and read alone."""
    if not words:
        return words
    med_h = statistics.median(w.h for w in words)
    rest = ink.copy()
    for w in words:
        rest[max(int(w.y0) - 3, 0) : int(w.y1) + 4, max(int(w.x0) - 3, 0) : int(w.x1) + 4] = 0
    for x0, y0, x1, y1, t in lines:
        rest[max(y0 - t - 2, 0) : y1 + t + 3, max(x0 - 2, 0) : x1 + 3] = 0
    rest = cv2.morphologyEx(rest, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
    blobs = cv2.dilate(rest, cv2.getStructuringElement(cv2.MORPH_RECT, (int(med_h * 0.6) | 1, 3)))
    found = []
    next_line = max(w.line for w in words) + 1
    for c in cv2.findContours(blobs, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)[0]:
        x, y, bw, bh = cv2.boundingRect(c)
        if not (med_h * 0.4 <= bh <= med_h * 2.5) or bw < med_h * 0.4 or bw > med_h * 40:
            continue
        got, ox, oy, f = read_snippet(clean, (x, y, x + bw, y + bh), int(med_h), lang)
        for g in got:
            found.append(Word(g.text, ox + g.x0 / f, oy + g.y0 / f, ox + g.x1 / f, oy + g.y1 / f, next_line + g.line))
        next_line += 1 + max((g.line for g in got), default=0)
    return words + found


def read_snippet(clean, box, pad, lang):
    """OCR a small area on its own. Windows OCR tends to ignore a lone short word,
    so if a plain read finds nothing, the snippet is also tried repeated side by
    side, which it does read; only the words of the first copy are kept."""
    x0, y0, x1, y1 = box
    cx0, cy0 = max(x0 - pad, 0), max(y0 - pad, 0)
    crop = clean[cy0 : y1 + pad, cx0 : x1 + pad].copy()
    crop[cv2.cvtColor(crop, cv2.COLOR_RGB2GRAY) > 170] = 255  # drop cell shading
    border = 40
    for f, reps in ((1, 1), (1, 2), (2, 1), (1, 3)):
        big = crop if f == 1 else cv2.resize(crop, None, fx=f, fy=f, interpolation=cv2.INTER_CUBIC)
        big = cv2.copyMakeBorder(big, border, border, border, border, cv2.BORDER_CONSTANT, value=(255, 255, 255))
        gap = np.full((big.shape[0], 30, 3), 255, np.uint8)
        strip = np.hstack(sum([[big, gap] for _ in range(reps)], [])[:-1])
        try:
            got, _ = run_ocr(strip, lang)
        except Exception:
            return [], 0, 0, 1
        got = [g for g in got if g.x1 <= big.shape[1] and any(ch.isalnum() for ch in g.text)]
        if got:
            return got, cx0 - border / f, cy0 - border / f, f
    return [], 0, 0, 1


# =================================================================== reconstruction


def text_runs(words):
    """OCR lines split at wide gaps (table cells/columns) -> list of word groups."""
    by_line: dict[int, list[Word]] = {}
    for i, w in enumerate(words):
        by_line.setdefault(w.line, []).append(i)
    runs = []
    for idx in by_line.values():
        idx.sort(key=lambda i: words[i].x0)
        hs = statistics.median(words[i].h for i in idx)
        cur = [idx[0]]
        for a, b in zip(idx, idx[1:]):
            if words[b].x0 - words[a].x1 > hs * 1.2:
                runs.append(cur)
                cur = [b]
            else:
                cur.append(b)
        runs.append(cur)
    return runs


class Fonts:
    def __init__(self):
        have = os.path.exists(FONT_REGULAR) and os.path.exists(FONT_BOLD)
        self.reg = pymupdf.Font(fontfile=FONT_REGULAR) if have else pymupdf.Font("helv")
        self.bold = pymupdf.Font(fontfile=FONT_BOLD) if have else pymupdf.Font("hebo")
        self.files = (FONT_REGULAR, FONT_BOLD) if have else (None, None)

    def install(self, page):
        if self.files[0]:
            page.insert_font(fontname="F0", fontfile=self.files[0])
            page.insert_font(fontname="F1", fontfile=self.files[1])
            return "F0", "F1"
        return "helv", "hebo"


def analyse_scan(page: pymupdf.Page, lang: str, progress):
    """Straighten + OCR + layout analysis. Returns everything in pixel units."""
    img, scale = render(page)
    _, angle = run_ocr(img, lang)
    if abs(angle) > 0.15:
        progress(f"   straightening {angle:+.1f}°")
        img = rotate(img, angle)
    clean = whiten(img)
    words, _ = run_ocr(clean, lang)  # white paper reads better (shaded cells, grey scans)
    gray = cv2.cvtColor(clean, cv2.COLOR_RGB2GRAY)
    ink = ink_mask(gray)
    lines = snap_lines(find_lines(ink))
    words = rescue_missed_text(clean, ink, words, lines, lang)
    fix_case(words, ink)
    fills = find_fills(clean, ink, words)
    pics = find_pictures(clean, ink, words, lines, fills)
    # rules that are really edges of a picture (logo boxes etc.) belong to the picture
    lines = [l for l in lines if not any(inside((l[0] + l[2]) / 2, (l[1] + l[3]) / 2, p, 6) for p in pics)]
    line_colors = [line_color(clean, l) for l in lines]
    ink_text = ink.copy()  # ink without table rules, for measuring text strokes
    for x0, y0, x1, y1, t in lines:
        ink_text[max(y0 - t - 2, 0) : y1 + t + 3, max(x0 - 2, 0) : x1 + 3] = 0
    runs = build_runs(words, clean, ink_text, Fonts())
    return dict(
        img=img, clean=clean, scale=scale, words=words, runs=runs,
        lines=lines, line_colors=line_colors, fills=fills, pics=pics,
    )


def draw_reconstruction(out: pymupdf.Document, src: pymupdf.Page, a: dict, fonts: Fonts):
    """A clean, digital version of a scanned page."""
    s = a["scale"]
    page = out.new_page(width=src.rect.width, height=src.rect.height)
    f_reg, f_bold = fonts.install(page)

    for (x0, y0, x1, y1), rgb in a["fills"]:
        page.draw_rect(pymupdf.Rect(x0 / s, y0 / s, x1 / s, y1 / s), color=None, fill=[c / 255 for c in rgb])
    for x0, y0, x1, y1 in a["pics"]:
        crop = a["clean"][y0:y1, x0:x1]
        ok, png = cv2.imencode(".png", cv2.cvtColor(crop, cv2.COLOR_RGB2BGR))
        page.insert_image(pymupdf.Rect(x0 / s, y0 / s, x1 / s, y1 / s), stream=png.tobytes())
    for (x0, y0, x1, y1, t), rgb in zip(a["lines"], a["line_colors"]):
        page.draw_line((x0 / s, y0 / s), (x1 / s, y1 / s), width=max(t / s, 0.5), color=[c / 255 for c in rgb])

    for r in a["runs"]:
        font = fonts.bold if r.bold else fonts.reg
        x0, x1, top, hpt = r.x0 / s, r.x1 / s, r.y0 / s, r.h / s
        size_w = (x1 - x0) / max(font.text_length(r.text, fontsize=1), 0.01)
        size_h = hpt * 1.35
        size = size_w if 0.6 * size_h <= size_w <= 1.4 * size_h else size_h
        size = round(max(min(size, 72), 4) * 2) / 2
        page.insert_text(
            (x0, top + size * 0.80),
            r.text,
            fontname=f_bold if r.bold else f_reg,
            fontsize=size,
            color=[c / 255 for c in r.color],
        )


def draw_searchable(out: pymupdf.Document, src: pymupdf.Page, a: dict, fonts: Fonts):
    """Straightened scan as the page image + invisible selectable text on top."""
    s = a["scale"]
    page = out.new_page(width=src.rect.width, height=src.rect.height)
    ok, jpg = cv2.imencode(".jpg", cv2.cvtColor(a["img"], cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 85])
    page.insert_image(page.rect, stream=jpg.tobytes())
    f_reg, _ = fonts.install(page)
    for w in a["words"]:
        width = (w.x1 - w.x0) / s
        size = max(width / max(fonts.reg.text_length(w.text, fontsize=1), 0.01), 2)
        page.insert_text((w.x0 / s, w.y1 / s - (w.h / s) * 0.2), w.text, fontname=f_reg, fontsize=size, render_mode=3)


# =================================================================== public API


def is_scanned(page: pymupdf.Page) -> bool:
    return len(page.get_text().strip()) < MIN_TEXT_CHARS


A3_LONG_SIDE = 1191  # pt


def is_drawing(page: pymupdf.Page) -> bool:
    """Technical drawings (large formats, or lots of vector geometry with little
    text) cannot be expressed as Word paragraphs and tables without falling apart."""
    if max(page.rect.width, page.rect.height) > A3_LONG_SIDE * 1.05:
        return True
    try:
        n_paths = len(page.get_cdrawings())
    except Exception:
        n_paths = 0
    return n_paths > 400 and len(page.get_text().strip()) < 2500


def draw_as_picture(out: pymupdf.Document, src: pymupdf.Page, dpi=200):
    """Page kept 1:1 as a high-resolution picture (used for drawings in Word output)."""
    longest = max(src.rect.width, src.rect.height) / 72 * dpi
    if longest > 9000:  # keep huge A0 sheets at a sane size
        dpi = dpi * 9000 / longest
    pix = src.get_pixmap(dpi=dpi, alpha=False)
    page = out.new_page(width=src.rect.width, height=src.rect.height)
    page.insert_image(page.rect, stream=pix.tobytes("png"))


def build_pdf(in_path, lang, force_ocr, searchable, progress):
    """Digital pages copied, scanned pages reconstructed (or made searchable)."""
    fonts = Fonts()
    stats = {"pages": 0, "ocr_pages": 0}
    out = pymupdf.open()
    with pymupdf.open(in_path) as src:
        if not src.is_pdf:  # image input -> one-page PDF
            src = pymupdf.open("pdf", src.convert_to_pdf())
        for i, page in enumerate(src):
            stats["pages"] += 1
            if not searchable and is_drawing(page):
                progress(f"Page {i + 1}/{src.page_count}: drawing, kept 1:1 as a picture")
                draw_as_picture(out, page)
                stats["drawing_pages"] = stats.get("drawing_pages", 0) + 1
                continue
            # force_ocr: True = every page, or a set of page indexes (0-based) to read with OCR
            forced = force_ocr is True or (isinstance(force_ocr, (set, frozenset)) and i in force_ocr)
            if not forced and not is_scanned(page):
                progress(f"Page {i + 1}/{src.page_count}: digital text, kept as is")
                out.insert_pdf(src, from_page=i, to_page=i)
                continue
            progress(f"Page {i + 1}/{src.page_count}: OCR + layout analysis...")
            a = analyse_scan(page, lang, progress)
            stats["ocr_pages"] += 1
            (draw_searchable if searchable else draw_reconstruction)(out, page, a, fonts)
    return out, stats


WORD_MAX_PAGE = 22 * 72  # Word's largest page side: 22 inches (A1/A0 drawings are bigger)


def fit_word_page_limit(doc: pymupdf.Document, progress) -> pymupdf.Document:
    """Scale pages larger than Word allows down to fit, keeping proportions."""
    if all(max(p.rect.width, p.rect.height) <= WORD_MAX_PAGE for p in doc):
        return doc
    out = pymupdf.open()
    for i, p in enumerate(doc):
        k = min(1.0, WORD_MAX_PAGE / max(p.rect.width, p.rect.height))
        if k < 1:
            progress(f"   page {i + 1} is larger than Word allows, scaled to {k:.0%}")
        np_ = out.new_page(width=p.rect.width * k, height=p.rect.height * k)
        np_.show_pdf_page(np_.rect, doc, i)
    doc.close()
    return out


def pdf_to_docx(pdf_path, docx_path):
    from pdf2docx import Converter

    logging.disable(logging.INFO)  # pdf2docx prints progress through logging
    cv = Converter(pdf_path)
    try:
        cv.convert(docx_path, multi_processing=False)
    finally:
        cv.close()
        logging.disable(logging.NOTSET)
    sanitize_docx(docx_path)
    restore_rules(pdf_path, docx_path)


def sanitize_docx(docx_path):
    """Fix two pdf2docx outputs that make Word refuse to print/export the file:
    fractional numbers where Word wants integers (e.g. tblInd 14013.999), and
    tables indented so far that they end beyond the page edge."""
    from docx import Document
    from docx.oxml.ns import qn

    d = Document(docx_path)
    w_ns = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
    for part in [d.part] + [r.target_part for r in d.part.rels.values() if hasattr(r.target_part, "element")]:
        for el in part.element.iter():
            for k, v in el.attrib.items():
                if k.startswith(w_ns) and re.fullmatch(r"-?\d+\.\d+", v):
                    el.set(k, str(round(float(v))))

    body = d.element.body
    children = list(body.iterchildren())
    sect_at = [(i, e.find(".//" + qn("w:sectPr"))) for i, e in enumerate(children)
               if e.tag == qn("w:p") and e.find(".//" + qn("w:sectPr")) is not None]
    final = body.find(qn("w:sectPr"))

    def content_width(sect):
        sz, mar = sect.find(qn("w:pgSz")), sect.find(qn("w:pgMar"))
        w = int(sz.get(qn("w:w")))
        return w - int(mar.get(qn("w:left"), 0)) - int(mar.get(qn("w:right"), 0))

    for i, el in enumerate(children):
        if el.tag != qn("w:tbl"):
            continue
        sect = next((s for j, s in sect_at if j >= i), final)
        ind = el.find(f"{qn('w:tblPr')}/{qn('w:tblInd')}")
        if sect is None or ind is None:
            continue
        width = sum(int(g.get(qn("w:w"), 0)) for g in el.iter(qn("w:gridCol")))
        avail = content_width(sect)
        cur = int(ind.get(qn("w:w"), 0))
        if cur + width > avail:
            ind.set(qn("w:w"), str(max(0, avail - width)))
    d.save(docx_path)


def _norm(t: str) -> str:
    return re.sub(r"\s+", " ", t).strip()


def standalone_rules(pdf_path):
    """Horizontal rules outside tables, with the text line right above each:
    [(text_above, width_pt, rgb)]. pdf2docx drops these lines."""
    found = []
    with pymupdf.open(pdf_path) as doc:
        for page in doc:
            try:
                tables = [pymupdf.Rect(t.bbox) for t in page.find_tables().tables]
            except Exception:
                tables = []
            lines = []
            for b in page.get_text("dict")["blocks"]:
                for l in b.get("lines", []):
                    txt = "".join(s["text"] for s in l["spans"])
                    if txt.strip():
                        lines.append((pymupdf.Rect(l["bbox"]), txt))
            for dr in page.get_drawings():
                r = dr["rect"]
                if r.height > 4 or r.width < page.rect.width * 0.2:
                    continue
                if any(t.intersects(r + (-3, -3, 3, 3)) for t in tables):
                    continue
                color = dr.get("color") or dr.get("fill") or (0, 0, 0)
                width = dr.get("width") or max(r.height, 0.75)
                above = [(r.y0 - lr.y1, txt) for lr, txt in lines
                         if lr.y1 <= r.y0 + 2 and r.y0 - lr.y1 < 40 and lr.x1 > r.x0 and lr.x0 < r.x1]
                if above:
                    found.append((_norm(min(above)[1]), width, tuple(int(c * 255) for c in color[:3]), r.x0, r.x1))
    return found


def restore_rules(pdf_path, docx_path):
    """Put dropped horizontal rules back: a tiny empty paragraph right after the text
    above the rule, with a bottom border spanning the rule's original width."""
    rules = standalone_rules(pdf_path)
    if not rules:
        return
    from docx import Document
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn

    def el(tag, **attrs):
        e = OxmlElement(tag)
        for k, v in attrs.items():
            e.set(qn(f"w:{k}"), str(v))
        return e

    def columns(sect_pr):
        cols = sect_pr.find(qn("w:cols")) if sect_pr is not None else None
        return int(cols.get(qn("w:num")) or 1) if cols is not None else 1

    def insertion_point(p_el):
        """pdf2docx lays side-by-side content (text + logo) out as multi-column
        sections. A full-width rule must go after such a region, not inside it."""
        body = list(d.element.body.iterchildren())
        ends = [(i, e.find(".//" + qn("w:sectPr"))) for i, e in enumerate(body)
                if e.tag == qn("w:p") and e.find(".//" + qn("w:sectPr")) is not None]
        start = body.index(p_el)
        after = [(i, s) for i, s in ends if i >= start]
        if not after or columns(after[0][1]) == 1:
            return p_el
        for k, (i, s) in enumerate(after):
            nxt = after[k + 1][1] if k + 1 < len(after) else d.element.body.find(qn("w:sectPr"))
            if columns(nxt) == 1:
                return body[i]
        return p_el

    d = Document(docx_path)
    sec = d.sections[0]
    left_m, right_edge = sec.left_margin.pt, sec.page_width.pt - sec.right_margin.pt
    paras = list(d.paragraphs)
    for text, width, rgb, x0, x1 in rules:
        target = next((p for p in paras if text and text in _norm(p.text)), None)
        if target is None:
            continue
        anchor = insertion_point(target._p)
        p = el("w:p")
        ppr = el("w:pPr")
        ppr.append(el("w:spacing", before=0, after=0, line=40, lineRule="exact"))
        ppr.append(el("w:ind", left=round((x0 - left_m) * 20), right=round((right_edge - x1) * 20)))  # twips
        bdr = el("w:pBdr")
        bdr.append(el("w:bottom", val="single", sz=max(2, min(96, round(width * 8))), space=0,
                      color="%02X%02X%02X" % rgb))
        ppr.append(bdr)
        p.append(ppr)
        anchor.addnext(p)
    d.save(docx_path)


def convert(in_path, out_path, fmt, lang, force_ocr, progress) -> dict:
    """fmt: 'docx', 'xlsx' or 'pdf' (searchable PDF). Returns page statistics."""
    doc, stats = build_pdf(in_path, lang, force_ocr, fmt == "pdf", progress)
    if fmt == "pdf":
        progress("Saving searchable PDF...")
        doc.save(out_path, garbage=3, deflate=True)
        doc.close()
        return stats

    with tempfile.TemporaryDirectory() as tmp:
        mid_pdf = os.path.join(tmp, "layout.pdf")
        doc = fit_word_page_limit(doc, progress)
        doc.save(mid_pdf, garbage=3, deflate=True)
        doc.close()
        progress("Rebuilding layout in Word format (tables, pictures, styles)...")
        if fmt == "docx":
            pdf_to_docx(mid_pdf, out_path)
        else:
            mid_docx = os.path.join(tmp, "layout.docx")
            pdf_to_docx(mid_pdf, mid_docx)
            progress("Writing Excel...")
            docx_to_xlsx(mid_docx, out_path)
    return stats


# =================================================================== Excel


NUMBER = re.compile(r"^-?(\d{1,3}([ \u00a0.]\d{3})+|\d+)([.,]\d+)?$")


def to_value(text: str):
    """'1 234,56' -> 1234.56; anything that is not clearly a number stays text."""
    t = text.strip().replace("€", "").replace("%", "").strip()
    if not t or not NUMBER.match(t):
        return text
    t = t.replace(" ", "").replace("\u00a0", "")
    if "," in t:  # 1.234,56 -> comma is the decimal separator
        t = t.replace(".", "").replace(",", ".")
    elif t.count(".") > 1 or re.fullmatch(r"-?\d{1,3}\.\d{3}", t):  # 1.234.567 / 1.234 -> thousands
        t = t.replace(".", "")
    try:
        f = float(t)
    except ValueError:
        return text
    return int(f) if f.is_integer() and "." not in t else f


def docx_to_xlsx(docx_path, xlsx_path):
    """Word body in reading order: text lines -> column A, tables -> real cell grid
    (bold, borders, shading kept)."""
    from docx import Document
    from docx.oxml.ns import qn
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
    from openpyxl.utils import get_column_letter

    d = Document(docx_path)
    wb = Workbook()
    ws = wb.active
    ws.title = "Page 1"
    thin = Side(style="thin", color="808080")
    row = 1
    widths: dict[int, int] = {}

    def put(r, c, text, bold=False, fill=None, border=False):
        cell = ws.cell(row=r, column=c, value=to_value(text) if text else None)
        if bold:
            cell.font = Font(bold=True)
        if fill:
            cell.fill = PatternFill("solid", fgColor=fill)
        if border:
            cell.border = Border(left=thin, right=thin, top=thin, bottom=thin)
        cell.alignment = Alignment(vertical="top", wrap_text="\n" in (text or ""))
        widths[c] = max(widths.get(c, 0), max((len(x) for x in (text or "").split("\n")), default=0))

    from docx.table import Table
    from docx.text.paragraph import Paragraph

    for el in d.element.body.iterchildren():
        if el.tag == qn("w:p"):
            p = Paragraph(el, d)
            # split into visual lines, each remembering whether all its text is bold
            lines = [["", True]]
            for r in p.runs:
                for k, part in enumerate(r.text.split("\n")):
                    if k:
                        lines.append(["", True])
                    if part.strip():
                        lines[-1][0] += part
                        lines[-1][1] &= bool(r.bold)
                    else:
                        lines[-1][0] += part
            for text, bold in lines:
                if text.strip():
                    put(row, 1, text.strip(), bold=bold)
                    row += 1
        elif el.tag == qn("w:tbl"):
            t = Table(el, d)
            row += 1 if row > 1 else 0
            for ri, r in enumerate(t.rows):
                seen = set()
                for ci, cell in enumerate(r.cells):
                    if id(cell._tc) in seen:  # merged cell repeated by python-docx
                        continue
                    seen.add(id(cell._tc))
                    shd = cell._tc.xpath("./w:tcPr/w:shd/@w:fill")
                    fill = shd[0] if shd and shd[0] not in ("auto", "FFFFFF") else None
                    bold = any(run.bold for par in cell.paragraphs for run in par.runs if run.text.strip())
                    put(row, ci + 1, cell.text.strip(), bold=bold, fill=fill, border=True)
                row += 1
            row += 1
        elif el.tag == qn("w:sectPr"):
            continue
    for c, wdt in widths.items():
        ws.column_dimensions[get_column_letter(c)].width = min(max(wdt + 2, 8), 60)
    wb.save(xlsx_path)
