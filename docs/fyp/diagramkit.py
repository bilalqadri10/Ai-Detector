"""Minimal diagram toolkit (Pillow only) for the FYP SRS/SDS figures.

Graphviz is not installed on this machine and matplotlib is not needed, so
figures are drawn directly: a box/arrow scene graph with word-wrapped labels
and 2x supersampling for clean edges when Word scales the PNG down.
"""
from __future__ import annotations

import math
from PIL import Image, ImageDraw, ImageFont

S = 2  # supersample factor
FONT = "C:/Windows/Fonts/arial.ttf"
FONT_B = "C:/Windows/Fonts/arialbd.ttf"
FONT_M = "C:/Windows/Fonts/consola.ttf"

INK = (23, 32, 48)
MUTED = (100, 112, 132)
LINE = (120, 132, 150)
WHITE = (255, 255, 255)

PALETTE = {
    "client":  ((226, 237, 255), (120, 160, 225)),
    "api":     ((226, 245, 235), (96, 175, 135)),
    "ml":      ((240, 232, 255), (155, 130, 215)),
    "data":    ((255, 240, 225), (225, 160, 90)),
    "ext":     ((239, 242, 247), (160, 172, 190)),
    "accent":  ((255, 232, 232), (220, 120, 120)),
    "plain":   ((255, 255, 255), (150, 160, 178)),
}


def _f(size, bold=False, mono=False):
    return ImageFont.truetype(FONT_M if mono else (FONT_B if bold else FONT), int(size * S))


class Canvas:
    def __init__(self, w, h, bg=WHITE):
        self.w, self.h = w, h
        self.img = Image.new("RGB", (w * S, h * S), bg)
        self.d = ImageDraw.Draw(self.img)

    # ---------- primitives -------------------------------------------------
    def box(self, x, y, w, h, label, kind="plain", sub=None, fs=11, radius=7, bold=True, dashed=False):
        fill, edge = PALETTE[kind]
        xy = [x * S, y * S, (x + w) * S, (y + h) * S]
        self.d.rounded_rectangle(xy, radius=radius * S, fill=fill, outline=edge, width=max(1, int(1.6 * S)))
        if dashed:  # overlay a dashed inner edge to mark "planned / FYP-II"
            self.d.rounded_rectangle([xy[0] + 3 * S, xy[1] + 3 * S, xy[2] - 3 * S, xy[3] - 3 * S],
                                     radius=radius * S, outline=WHITE, width=max(1, int(1 * S)))
        lines = _wrap(self.d, label, (w - 10), _f(fs, bold))
        sublines = _wrap(self.d, sub, (w - 10), _f(fs - 1.5)) if sub else []
        total = len(lines) * (fs + 2.5) + (len(sublines) * (fs + 0.5) + 3 if sublines else 0)
        cy = y + h / 2 - total / 2
        for ln in lines:
            self._center(ln, x + w / 2, cy, _f(fs, bold), INK)
            cy += fs + 2.5
        if sublines:
            cy += 3
            for ln in sublines:
                self._center(ln, x + w / 2, cy, _f(fs - 1.5), MUTED)
                cy += fs + 0.5

    def actor(self, x, y, label, fs=10.5):
        """UML stick figure, centred horizontally on x; y is the top of the head."""
        r = 8
        cx = x * S
        self.d.ellipse([cx - r * S, y * S, cx + r * S, (y + 2 * r) * S], outline=INK, width=int(1.6 * S))
        top = (y + 2 * r) * S
        self.d.line([cx, top, cx, top + 22 * S], fill=INK, width=int(1.6 * S))
        self.d.line([cx - 14 * S, top + 7 * S, cx + 14 * S, top + 7 * S], fill=INK, width=int(1.6 * S))
        self.d.line([cx, top + 22 * S, cx - 12 * S, top + 40 * S], fill=INK, width=int(1.6 * S))
        self.d.line([cx, top + 22 * S, cx + 12 * S, top + 40 * S], fill=INK, width=int(1.6 * S))
        cy = y + 2 * r + 46
        for ln in _wrap(self.d, label, 110, _f(fs, True)):
            self._center(ln, x, cy, _f(fs, True), INK)
            cy += fs + 2

    def ellipse(self, x, y, w, h, label, kind="api", fs=10):
        fill, edge = PALETTE[kind]
        self.d.ellipse([x * S, y * S, (x + w) * S, (y + h) * S], fill=fill, outline=edge, width=int(1.5 * S))
        lines = _wrap(self.d, label, w - 16, _f(fs, False))
        cy = y + h / 2 - len(lines) * (fs + 2) / 2
        for ln in lines:
            self._center(ln, x + w / 2, cy, _f(fs), INK)
            cy += fs + 2

    def cyl(self, x, y, w, h, label, kind="data", fs=10.5, sub=None):
        """Data store / database cylinder."""
        fill, edge = PALETTE[kind]
        e = h * 0.17
        self.d.ellipse([x * S, y * S, (x + w) * S, (y + 2 * e) * S], fill=fill, outline=edge, width=int(1.5 * S))
        self.d.rectangle([x * S, (y + e) * S, (x + w) * S, (y + h - e) * S], fill=fill)
        self.d.line([x * S, (y + e) * S, x * S, (y + h - e) * S], fill=edge, width=int(1.5 * S))
        self.d.line([(x + w) * S, (y + e) * S, (x + w) * S, (y + h - e) * S], fill=edge, width=int(1.5 * S))
        self.d.ellipse([x * S, (y + h - 2 * e) * S, (x + w) * S, (y + h) * S], fill=fill, outline=edge, width=int(1.5 * S))
        lines = _wrap(self.d, label, w - 12, _f(fs, True))
        sublines = _wrap(self.d, sub, w - 12, _f(fs - 1.5)) if sub else []
        cy = y + h / 2 - (len(lines) * (fs + 2) + len(sublines) * fs) / 2 + 2
        for ln in lines:
            self._center(ln, x + w / 2, cy, _f(fs, True), INK)
            cy += fs + 2
        for ln in sublines:
            self._center(ln, x + w / 2, cy, _f(fs - 1.5), MUTED)
            cy += fs

    def arrow(self, p0, p1, label=None, fs=9, dashed=False, both=False, color=None, lw=1.6, off=0):
        col = color or LINE
        x0, y0 = p0[0] * S, p0[1] * S
        x1, y1 = p1[0] * S, p1[1] * S
        if dashed:
            self._dashed(x0, y0, x1, y1, col, lw)
        else:
            self.d.line([x0, y0, x1, y1], fill=col, width=int(lw * S))
        self._head(x0, y0, x1, y1, col)
        if both:
            self._head(x1, y1, x0, y0, col)
        if label:
            mx, my = (x0 + x1) / 2 / S, (y0 + y1) / 2 / S
            self._tag(label, mx, my + off, fs)

    def elbow(self, p0, p1, label=None, fs=9, vfirst=False, dashed=False, color=None, off=0):
        """Right-angled connector; vfirst goes vertical then horizontal."""
        col = color or LINE
        mid = (p0[0], p1[1]) if vfirst else (p1[0], p0[1])
        for a, b in ((p0, mid), (mid, p1)):
            if dashed:
                self._dashed(a[0] * S, a[1] * S, b[0] * S, b[1] * S, col, 1.6)
            else:
                self.d.line([a[0] * S, a[1] * S, b[0] * S, b[1] * S], fill=col, width=int(1.6 * S))
        self._head(mid[0] * S, mid[1] * S, p1[0] * S, p1[1] * S, col)
        if label:
            self._tag(label, (mid[0] + p1[0]) / 2, (mid[1] + p1[1]) / 2 + off, fs)

    def poly(self, pts, label=None, fs=9, dashed=False, color=None, label_at=0, off=0):
        """Multi-segment connector through explicit waypoints; head on the last segment."""
        col = color or LINE
        for a, b in zip(pts, pts[1:]):
            if dashed:
                self._dashed(a[0] * S, a[1] * S, b[0] * S, b[1] * S, col, 1.6)
            else:
                self.d.line([a[0] * S, a[1] * S, b[0] * S, b[1] * S], fill=col, width=int(1.6 * S))
        self._head(pts[-2][0] * S, pts[-2][1] * S, pts[-1][0] * S, pts[-1][1] * S, col)
        if label:
            a, b = pts[label_at], pts[label_at + 1]
            self._tag(label, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + off, fs)

    def text(self, x, y, s, fs=10, bold=False, color=None, mono=False, anchor="la"):
        self.d.text((x * S, y * S), s, font=_f(fs, bold, mono), fill=color or INK, anchor=anchor)

    def center(self, x, y, s, fs=10, bold=False, color=None):
        self._center(s, x, y, _f(fs, bold), color or INK)

    def title(self, s, fs=13):
        self._center(s, self.w / 2, 10, _f(fs, True), INK)

    def frame(self, x, y, w, h, label, fs=10, color=None):
        """Dashed grouping boundary with a corner label."""
        col = color or (175, 185, 200)
        self._dashed_rect(x, y, w, h, col)
        self.d.text(((x + 8) * S, (y + 6) * S), label, font=_f(fs, True), fill=col)

    def lane(self, x, y, w, h, label, kind="ext", fs=10.5):
        fill, edge = PALETTE[kind]
        self.d.rectangle([x * S, y * S, (x + w) * S, (y + h) * S], fill=fill, outline=edge, width=int(1.4 * S))
        self.d.text(((x + 10) * S, (y + h / 2) * S), label, font=_f(fs, True), fill=INK, anchor="lm")

    def note(self, x, y, w, h, s, fs=9):
        self.d.rectangle([x * S, y * S, (x + w) * S, (y + h) * S], fill=(255, 252, 232),
                         outline=(214, 196, 130), width=int(1.3 * S))
        cy = y + 6
        for ln in _wrap(self.d, s, w - 12, _f(fs)):
            self.d.text(((x + 7) * S, cy * S), ln, font=_f(fs), fill=(90, 78, 40))
            cy += fs + 2.5

    # ---------- internals --------------------------------------------------
    def _center(self, s, cx, y, font, col):
        self.d.text((cx * S, y * S), s, font=font, fill=col, anchor="ma")

    def _tag(self, label, cx, cy, fs):
        font = _f(fs)
        b = self.d.textbbox((0, 0), label, font=font)
        w, h = b[2] - b[0], b[3] - b[1]
        pad = 3 * S
        self.d.rectangle([cx * S - w / 2 - pad, cy * S - h / 2 - pad - 1 * S,
                          cx * S + w / 2 + pad, cy * S + h / 2 + pad + 1 * S], fill=WHITE)
        self.d.text((cx * S, cy * S), label, font=font, fill=MUTED, anchor="mm")

    def _head(self, x0, y0, x1, y1, col, size=8):
        ang = math.atan2(y1 - y0, x1 - x0)
        a = size * S
        for d in (0.42, -0.42):
            self.d.line([x1, y1, x1 - a * math.cos(ang - d), y1 - a * math.sin(ang - d)],
                        fill=col, width=int(1.6 * S))

    def _dashed(self, x0, y0, x1, y1, col, lw, dash=7, gap=5):
        total = math.hypot(x1 - x0, y1 - y0)
        if total == 0:
            return
        ux, uy = (x1 - x0) / total, (y1 - y0) / total
        pos = 0.0
        while pos < total:
            seg = min(dash * S, total - pos)
            self.d.line([x0 + ux * pos, y0 + uy * pos, x0 + ux * (pos + seg), y0 + uy * (pos + seg)],
                        fill=col, width=int(lw * S))
            pos += seg + gap * S

    def _dashed_rect(self, x, y, w, h, col):
        for a, b in (((x, y), (x + w, y)), ((x + w, y), (x + w, y + h)),
                     ((x + w, y + h), (x, y + h)), ((x, y + h), (x, y))):
            self._dashed(a[0] * S, a[1] * S, b[0] * S, b[1] * S, col, 1.2, dash=6, gap=4)

    def save(self, path):
        self.img.resize((self.w, self.h), Image.LANCZOS).save(path, "PNG")
        return path


def _wrap(d, text, maxw, font):
    if not text:
        return []
    words, lines, cur = str(text).split(), [], ""
    for w in words:
        t = f"{cur} {w}".strip()
        if d.textbbox((0, 0), t, font=font)[2] <= maxw * S or not cur:
            cur = t
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines
