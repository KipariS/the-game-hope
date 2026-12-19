"""The rooms of the house, painted natively at 2 px per world unit (interior@2x.png).

Called by bake_house.py with the house geometry. Everything is laid out in world units (Нора is 64 units tall,
about 1.65 m, so 1 unit ≈ 2.6 cm) and drawn on a canvas twice as dense, so edges, grain and patterns have
half-unit detail. Scale (Ваня, 2026-12-17): window sills at her hip, beds knee-high, tables at her waist,
pictures at her eye level, wardrobes a head taller than her.

Look: soft, lived-in pastel rooms. Every surface gets a ramp (lighter top, darker bottom, a lit lip, a shaded
underside, a coloured outline instead of black), wood has grain, fabric has weave or pattern, furniture throws
a soft shadow on the wall behind it, the wall darkens into the corners and glows warm around the windows.
"""
import math
import random

import numpy as np
from PIL import Image, ImageDraw

S = 2   # pixels per world unit

ROLE = {}


def setup(roles):
    ROLE.update(roles)


def col(c, a=255):
    if isinstance(c, tuple):
        return c[:3] + (a,)
    if not c.startswith('#'):
        c = ROLE[c]
    c = c.lstrip('#')
    return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4)) + (a,)


WARM = np.array([255, 236, 196], np.float32)
COOL = np.array([52, 34, 66], np.float32)


def tone(c, k):
    """k > 0: lighter and warmer (towards lamp light); k < 0: darker and cooler (towards a plum shadow)."""
    c = np.array(col(c)[:3], np.float32)
    out = c + (WARM - c) * k if k > 0 else c + (COOL - c) * (-k)
    return tuple(int(v) for v in np.clip(out, 0, 255)) + (255,)


class Room:
    """Drawing helpers on the shared canvas; coordinates in world units, local to the house."""

    def __init__(self, w, h, is_window, seed=11):
        self.w, self.h = w, h
        self.img = Image.new('RGBA', (w * S, h * S), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.img)
        self.is_window = is_window
        self.rnd = random.Random(seed)
        self.hole = np.zeros((h * S, w * S), bool)
        ys, xs = np.mgrid[0:h, 0:w]
        win = np.vectorize(is_window)(xs, ys)
        self.hole = np.repeat(np.repeat(win, S, 0), S, 1)

    # ---- primitives -------------------------------------------------------------------------------------------
    def rect(self, x0, y0, x1, y1, c):
        """Fills [x0, x1) × [y0, y1) in units (half units allowed)."""
        if x1 <= x0 or y1 <= y0:
            return
        self.d.rectangle((round(x0 * S), round(y0 * S), round(x1 * S) - 1, round(y1 * S) - 1), fill=col(c))

    def px(self, x, y, c):
        """One canvas pixel at (x, y) units (x, y may be half units)."""
        X, Y = round(x * S), round(y * S)
        if 0 <= X < self.w * S and 0 <= Y < self.h * S:
            self.img.putpixel((X, Y), col(c))

    def line(self, pts, c, width=1):
        """Polyline; width in canvas pixels."""
        self.d.line([(round(x * S), round(y * S)) for x, y in pts], fill=col(c), width=width)

    def poly(self, pts, c, outline=None):
        self.d.polygon([(round(x * S), round(y * S)) for x, y in pts], fill=col(c), outline=col(outline) if outline else None)

    def ellipse(self, x0, y0, x1, y1, c, outline=None):
        self.d.ellipse((round(x0 * S), round(y0 * S), round(x1 * S) - 1, round(y1 * S) - 1), fill=col(c),
                       outline=col(outline) if outline else None)

    def block(self, x0, y0, x1, y1, c, outline=True, lip=True, grad=0.10):
        """A solid thing: vertical ramp, lit top lip and left edge, shaded right edge and underside, tinted outline."""
        c = col(c)
        h = y1 - y0
        steps = max(1, int(h * S))
        for i in range(steps):
            t = i / max(1, steps - 1)
            k = grad * (0.6 - 1.6 * t) if grad else 0
            self.d.line((round(x0 * S), round(y0 * S) + i, round(x1 * S) - 1, round(y0 * S) + i), fill=tone(c, k))
        if lip and x1 - x0 >= 2 and h >= 2:
            self.rect(x0, y0, x1, y0 + 0.5, tone(c, 0.35))
            self.rect(x0, y0, x0 + 0.5, y1, tone(c, 0.18))
            self.rect(x1 - 0.5, y0, x1, y1, tone(c, -0.22))
            self.rect(x0, y1 - 0.5, x1, y1, tone(c, -0.32))
        if outline:
            o = tone(c, -0.72)
            self.d.rectangle((round(x0 * S) - 1, round(y0 * S) - 1, round(x1 * S), round(y1 * S)), outline=o)

    def wood(self, x0, y0, x1, y1, c, vertical=False, outline=True, grad=0.08):
        """A wooden part with grain along it (and a knot now and then)."""
        self.block(x0, y0, x1, y1, c, outline=outline, grad=grad)
        g = tone(c, -0.16)
        g2 = tone(c, 0.12)
        r = self.rnd
        if not vertical:
            for _ in range(max(1, int((y1 - y0) * 0.6))):
                y = r.uniform(y0 + 1, y1 - 1)
                xa = r.uniform(x0 + 1, x1 - 4)
                xb = min(x1 - 1, xa + r.uniform(6, 30))
                pts = [(x, y + 0.5 * math.sin(x * 0.3 + y)) for x in np.arange(xa, xb, 1.5)]
                if len(pts) > 1:
                    self.line(pts, g if r.random() < 0.7 else g2)
        else:
            for _ in range(max(1, int((x1 - x0) * 0.6))):
                x = r.uniform(x0 + 1, x1 - 1)
                ya = r.uniform(y0 + 1, y1 - 4)
                yb = min(y1 - 1, ya + r.uniform(6, 30))
                pts = [(x + 0.5 * math.sin(y * 0.3 + x), y) for y in np.arange(ya, yb, 1.5)]
                if len(pts) > 1:
                    self.line(pts, g if r.random() < 0.7 else g2)
        if (x1 - x0) * (y1 - y0) > 300 and r.random() < 0.5:
            kx, ky = r.uniform(x0 + 3, x1 - 3), r.uniform(y0 + 2, y1 - 2)
            self.ellipse(kx - 1, ky - 0.5, kx + 1, ky + 0.5, tone(c, -0.35))

    def fabric(self, x0, y0, x1, y1, c, pattern=None, c2=None, outline=True):
        """Cloth: a soft ramp, a faint weave and an optional pattern (checks, stripes, dots, stars)."""
        self.block(x0, y0, x1, y1, c, outline=outline, grad=0.12)
        a = np.asarray(self.img).copy()
        H, W = a.shape[:2]
        X0, Y0 = max(0, round(x0 * S)), max(0, round(y0 * S))
        X1, Y1 = min(W, round(x1 * S)), min(H, round(y1 * S))
        if X1 - X0 < 3 or Y1 - Y0 < 3:
            return
        sub = a[Y0:Y1, X0:X1, :3].astype(np.float32)
        yy, xx = np.mgrid[0:Y1 - Y0, 0:X1 - X0]
        weave = ((xx + yy) % 2 == 0) * 0.04
        sub *= (1 - weave)[..., None]
        if pattern and c2:
            c2v = np.array(col(c2)[:3], np.float32)
            if pattern == 'check':
                m = ((xx // 6 + yy // 6) % 2 == 0)
            elif pattern == 'stripes':
                m = (xx % 8 < 3)
            elif pattern == 'hstripes':
                m = (yy % 8 < 3)
            elif pattern == 'dots':
                m = (xx % 7 == 3) & (yy % 7 == 3)
            elif pattern == 'stars':
                m = ((xx * 7 + yy * 13) % 61 == 0) | (((xx - 1) * 7 + yy * 13) % 61 == 0) | ((xx * 7 + (yy - 1) * 13) % 61 == 0)
            else:
                m = np.zeros_like(xx, bool)
            m[0, :] = m[-1, :] = False
            m[:, 0] = m[:, -1] = False
            sub = np.where(m[..., None], sub * 0.35 + c2v * 0.65, sub)
        a[Y0:Y1, X0:X1, :3] = np.clip(sub, 0, 255).astype(np.uint8)
        self.img.paste(Image.fromarray(a, 'RGBA'))

    # ---- light ------------------------------------------------------------------------------------------------
    def shade(self, x0, y0, x1, y1, k, soft=3):
        """Darkens what is already painted in the box (a cast shadow), edges fading over `soft` units."""
        a = np.asarray(self.img).astype(np.float32)
        H, W = a.shape[:2]
        X0, Y0, X1, Y1 = (max(0, round(v * S)) for v in (x0 - soft, y0 - soft, x1 + soft, y1 + soft))
        X1, Y1 = min(W, X1), min(H, Y1)
        if X1 <= X0 or Y1 <= Y0:
            return
        yy, xx = np.mgrid[Y0:Y1, X0:X1] / S
        dx = np.maximum(np.maximum(x0 - xx, xx - x1), 0)
        dy = np.maximum(np.maximum(y0 - yy, yy - y1), 0)
        f = np.clip(1 - np.hypot(dx, dy) / max(soft, 0.01), 0, 1) * k
        reg = a[Y0:Y1, X0:X1, :3]
        a[Y0:Y1, X0:X1, :3] = reg + (COOL - reg) * f[..., None]
        self.img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA')
        self.d = ImageDraw.Draw(self.img)

    def glow(self, cx, cy, rx, ry, color, k):
        """Adds warm light around a point (window, lamp), falling off as an ellipse."""
        a = np.asarray(self.img).astype(np.float32)
        H, W = a.shape[:2]
        X0, Y0 = max(0, round((cx - rx) * S)), max(0, round((cy - ry) * S))
        X1, Y1 = min(W, round((cx + rx) * S)), min(H, round((cy + ry) * S))
        yy, xx = np.mgrid[Y0:Y1, X0:X1] / S
        f = np.clip(1 - np.hypot((xx - cx) / rx, (yy - cy) / ry), 0, 1) ** 1.6 * k
        reg = a[Y0:Y1, X0:X1, :3]
        cv = np.array(col(color)[:3], np.float32)
        opaque = a[Y0:Y1, X0:X1, 3:4] > 0
        a[Y0:Y1, X0:X1, :3] = np.where(opaque, reg + (cv - reg) * f[..., None], reg)
        self.img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA')
        self.d = ImageDraw.Draw(self.img)

    def cut_windows(self):
        """Window openings stay transparent (the sky shows through), whatever was painted over them."""
        a = np.asarray(self.img).copy()
        a[self.hole] = 0
        self.img = Image.fromarray(a, 'RGBA')
        self.d = ImageDraw.Draw(self.img)


# ======================================================================================================== rooms
WALL = {   # base, pattern colour, dado/panel colour
    'living': ('#c99c99', '#b4807f', '#9a6f6c'),     # dusty rose with damask stripes
    'hall': ('#a2b199', '#8b9d84', '#7d8f76'),       # sage, a little diamond trellis, panelled dado
    'landing': ('#a8b5a0', '#8fa088', '#7d8f76'),
    'kitchen': ('#d8c592', '#c2ad78', '#e9ddb7'),    # butter, tiled backsplash
    'kids': ('#a3b8cb', '#8aa1b6', '#e9dcb2'),       # powder blue with little stars and clouds
    'bedroom': ('#b29db8', '#98829f', '#cbb9cf'),    # lavender with sprigs
}
CURTAIN = {'living': ('#b98b8a', 'stripes', '#a37473'), 'kitchen': ('#efe3c0', 'check', '#c8645f'),
           'kids': ('#8fa9c8', 'stars', '#f0e2b0'), 'bedroom': ('#c4a2bc', 'dots', '#e8d6e0')}


def wallpaper(R, name, x0, y0, w, h):
    before = R.img.copy()
    _wallpaper(R, name, x0, y0, w, h)
    box = (round(x0 * S), round(y0 * S), round((x0 + w) * S), round((y0 + h) * S))
    before.paste(R.img.crop(box), box[:2])
    R.img = before
    R.d = ImageDraw.Draw(R.img)


def _wallpaper(R, name, x0, y0, w, h):
    base, pat, dado = WALL[name]
    R.rect(x0, y0, x0 + w, y0 + h, base)
    rnd = R.rnd
    if name == 'living':                               # damask stripes: a pale band with little medallions
        for sx in np.arange(x0 + 6, x0 + w, 18):
            R.rect(sx, y0, sx + 1, y0 + h, pat)
            R.rect(sx + 6, y0, sx + 6.5, y0 + h, tone(base, 0.12))
            for sy in np.arange(y0 + 10, y0 + h, 16):
                R.poly([(sx + 9, sy), (sx + 11, sy + 3), (sx + 9, sy + 6), (sx + 7, sy + 3)], tone(base, -0.1))
    elif name in ('hall', 'landing'):                 # trellis of thin diagonals
        for k in np.arange(-h, w, 14):
            R.line([(x0 + k, y0), (x0 + k + h, y0 + h)], tone(base, -0.06))
            R.line([(x0 + k + h, y0), (x0 + k, y0 + h)], tone(base, -0.06))
        for k in np.arange(0, w, 14):
            for j in np.arange(0, h, 14):
                R.px(x0 + k, y0 + j, tone(base, 0.25))
    elif name == 'kids':                               # stars and tiny clouds
        for _ in range(int(w * h / 140)):
            x, y = rnd.uniform(x0 + 2, x0 + w - 2), rnd.uniform(y0 + 2, y0 + h - 2)
            if rnd.random() < 0.8:
                c = '#efe2b6'
                R.px(x, y, c); R.px(x + 0.5, y, c); R.px(x - 0.5, y, c); R.px(x, y + 0.5, c); R.px(x, y - 0.5, c)
            else:
                R.ellipse(x, y, x + 6, y + 2.5, tone(base, 0.35)); R.ellipse(x + 2, y - 1.5, x + 5, y + 1.5, tone(base, 0.35))
    elif name == 'bedroom':                            # sprigs: a stem and two leaves
        for sx in np.arange(x0 + 5, x0 + w, 13):
            for sy in np.arange(y0 + 6 + (int(sx) % 2) * 6, y0 + h, 13):
                R.line([(sx, sy), (sx + 1, sy + 4)], tone(pat, -0.1))
                R.px(sx - 0.5, sy + 1, '#8f9a7c'); R.px(sx + 1.5, sy + 2, '#8f9a7c'); R.px(sx, sy - 0.5, '#d8b8c4')
    elif name == 'kitchen':
        for _ in range(int(w * h / 90)):
            R.px(rnd.uniform(x0, x0 + w), rnd.uniform(y0, y0 + h), tone(base, rnd.choice((-0.07, 0.08))))
    # wear: a faint water stain from the ceiling
    sx = rnd.uniform(x0 + 20, x0 + w - 40)
    R.shade(sx, y0 + 5, sx + 6, y0 + 9 + rnd.uniform(4, 10), 0.07, soft=7)


def skirting(R, x0, x1, fl, c='#8a5f3c'):
    R.wood(x0, fl - 6, x1, fl, c, outline=False)
    R.rect(x0, fl - 6.5, x1, fl - 6, tone(c, -0.5))
    R.rect(x0, fl - 6, x1, fl - 5.5, tone(c, 0.35))


def cornice(R, x0, x1, y0):
    R.rect(x0, y0, x1, y0 + 4, '#efe4c8')
    R.rect(x0, y0 + 1, x1, y0 + 1.5, '#fff6dc')
    R.rect(x0, y0 + 3, x1, y0 + 4, '#c8b898')
    R.rect(x0, y0 + 4, x1, y0 + 4.5, '#8c7c6a')
    for x in np.arange(x0 + 2, x1, 4):
        R.rect(x, y0 + 2, x + 1.5, y0 + 3, '#d8caa8')


def dado(R, x0, x1, fl, top, c):
    """Wooden panelling up to `top` units above the floor (hall, landing)."""
    y = fl - top
    R.block(x0, y, x1, fl - 6, c, outline=False, grad=0.06)
    R.rect(x0, y - 2, x1, y, tone(c, 0.15)); R.rect(x0, y - 2, x1, y - 1.5, tone(c, 0.4)); R.rect(x0, y, x1, y + 0.5, tone(c, -0.45))
    for px_ in np.arange(x0 + 4, x1 - 14, 22):
        R.rect(px_, y + 4, px_ + 18, fl - 10, tone(c, -0.08))
        R.rect(px_, y + 4, px_ + 18, y + 4.5, tone(c, -0.35)); R.rect(px_, y + 4, px_ + 0.5, fl - 10, tone(c, -0.3))
        R.rect(px_, fl - 10.5, px_ + 18, fl - 10, tone(c, 0.3)); R.rect(px_ + 17.5, y + 4, px_ + 18, fl - 10, tone(c, 0.2))


def floor_boards(R, x0, x1, fl, skip=()):
    """The floor seen edge-on: a waxed board top over the slab."""
    for x in np.arange(x0, x1, 0.5):
        if any(a <= x < b for a, b in skip):
            continue
        R.rect(x, fl, x + 0.5, fl + 0.5, '#e0aa6a')
        R.rect(x, fl + 0.5, x + 0.5, fl + 3, '#b27b40')
        R.rect(x, fl + 3, x + 0.5, fl + 4, '#7a4e29')
        R.rect(x, fl + 4, x + 0.5, fl + 5, '#4a2a26')
    for x in np.arange(x0 + 7, x1, 23):
        if not any(a <= x < b for a, b in skip):
            R.rect(x, fl + 0.5, x + 0.5, fl + 4, '#5e3a26')


def window(R, name, wx0, wy0, wx1, wy1):
    """Frame, sill, curtains on a rod, and a warm sunset glow on the wall around the opening (inclusive box)."""
    x0, y0, x1, y1 = wx0, wy0, wx1 + 1, wy1 + 1
    R.glow((x0 + x1) / 2, (y0 + y1) / 2 + 6, (x1 - x0) * 0.95, (y1 - y0) * 1.4, '#f6b070', 0.28)
    fr = '#efe6d2'
    R.block(x0 - 4, y0 - 4, x1 + 4, y0, fr)
    R.block(x0 - 4, y0 - 4, x0, y1, fr)
    R.block(x1, y0 - 4, x1 + 4, y1, fr)
    R.rect(x0, (y0 + y1) / 2 - 1, x1, (y0 + y1) / 2 + 0.5, fr); R.rect(x0, (y0 + y1) / 2 + 0.5, x1, (y0 + y1) / 2 + 1, '#b9ad96')
    R.rect((x0 + x1) / 2 - 1, y0, (x0 + x1) / 2 + 1, y1, fr); R.rect((x0 + x1) / 2 + 0.5, y0, (x0 + x1) / 2 + 1, y1, '#b9ad96')
    R.wood(x0 - 9, y1, x1 + 9, y1 + 4, '#d9cbb0', outline=True)     # sill
    R.shade(x0 - 9, y1 + 4, x1 + 9, y1 + 7, 0.22, soft=2)
    base, pat, c2 = CURTAIN.get(name, ('#b6c3ab', None, None))
    rod_y = y0 - 9
    for side in (0, 1):
        cx0, cx1 = (x0 - 16, x0 + 7) if side == 0 else (x1 - 7, x1 + 16)
        cb = y1 + 10
        R.fabric(cx0, rod_y + 1, cx1, cb, base, pat, c2)
        for k in np.arange(cx0 + 3, cx1 - 1, 4):                     # folds
            R.rect(k, rod_y + 2, k + 0.5, cb - 1, tone(base, -0.22))
            R.rect(k + 1, rod_y + 2, k + 1.5, cb - 1, tone(base, 0.18))
        ty = (rod_y + cb) / 2 + 6                                    # tie-back
        R.rect(cx0, ty, cx1, ty + 2, tone(base, -0.3))
        R.shade(cx1 if side == 0 else cx0 - 3, rod_y + 2, (cx1 + 3) if side == 0 else cx0, cb, 0.18, soft=2)
    R.rect(x0 - 20, rod_y - 1, x1 + 20, rod_y + 0.5, '#8a7a6a'); R.rect(x0 - 20, rod_y - 1, x1 + 20, rod_y - 0.5, '#c8b8a0')
    R.ellipse(x0 - 22, rod_y - 2, x0 - 18, rod_y + 1.5, '#8a7a6a'); R.ellipse(x1 + 18, rod_y - 2, x1 + 22, rod_y + 1.5, '#8a7a6a')


def frame_pic(R, x, y, w, h, frame, art):
    """A framed picture hanging on a nail: frame, mount, a tiny painting, a cord and a shadow on the wall."""
    R.shade(x + 1, y + 1, x + w + 2, y + h + 2, 0.25, soft=2)
    R.line([(x + w / 2 - 4, y), (x + w / 2, y - 4), (x + w / 2 + 4, y)], '#5a4a40')
    R.block(x, y, x + w, y + h, frame)
    R.rect(x + 2, y + 2, x + w - 2, y + h - 2, '#efe6d2')
    art(x + 3, y + 3, x + w - 3, y + h - 3)


def landscape(R):
    def f(x0, y0, x1, y1):
        R.rect(x0, y0, x1, y1, '#e7c38a')
        R.rect(x0, (y0 + y1) / 2, x1, y1, '#7f9a6c')
        R.poly([(x0, (y0 + y1) / 2 + 1), ((x0 + x1) / 2, y0 + 2), (x1, (y0 + y1) / 2 + 1)], '#8d86a3')
        R.ellipse(x1 - 5, y0 + 1, x1 - 2, y0 + 4, '#fff0c0')
    return f


def portrait(R, hair='#6e3a26'):
    def f(x0, y0, x1, y1):
        R.rect(x0, y0, x1, y1, '#c9b79a')
        cx = (x0 + x1) / 2
        R.ellipse(cx - 3, y0 + 2, cx + 3, y0 + 9, '#e0b090')
        R.ellipse(cx - 3.5, y0 + 1, cx + 3.5, y0 + 5, hair)
        R.poly([(cx - 6, y1), (cx - 4, y0 + 10), (cx + 4, y0 + 10), (cx + 6, y1)], '#5b6f8c')
    return f


def flowers(R):
    def f(x0, y0, x1, y1):
        R.rect(x0, y0, x1, y1, '#e9e0c8')
        cx = (x0 + x1) / 2
        R.rect(cx - 0.5, y0 + 5, cx + 0.5, y1, '#6f8a5a')
        for dx, dy, c in ((-2, 3, '#c8645f'), (2, 2, '#e8a0a8'), (0, 1, '#f0c060')):
            R.ellipse(cx + dx - 1.5, y0 + dy - 1.5, cx + dx + 1.5, y0 + dy + 1.5, c)
    return f


def paint(ctx):
    """ctx: w, h, T, rooms {name: (x, y, w, h)}, is_window(x, y), windows [(x0, y0, x1, y1)], ladders
    [(x, y0, y1)], door_x, inspect {name: (x, y)}, hatch (x, y), shelf (x0, x1, y) or None, roles {role: #hex},
    partitions [(x, doorway_top, floor)]."""
    setup(ctx['roles'])
    R = Room(ctx['w'], ctx['h'], ctx['is_window'])
    rooms, insp = ctx['rooms'], ctx['inspect']
    T = ctx['T']

    # walls, cornices, panelling, skirting, floors
    for name, (x0, y0, w, h) in rooms.items():
        fl = y0 + h
        wallpaper(R, name, x0, y0, w, h)
        if name in ('hall', 'landing'):
            dado(R, x0, x0 + w, fl, 34, '#8a6a52')
        if name == 'kitchen':                                         # backsplash tiles behind the counter
            pass
        cornice(R, x0, x0 + w, y0)
        skirting(R, x0, x0 + w, fl)
    # partitions: the cut wall between rooms (a plaster section) and door frames
    for (px, top, fl) in ctx['partitions']:
        R.rect(px, top - 160 + 96, px + T, top, '#d8c8a8')
        R.rect(px + 4, top - 160 + 96, px + T - 4, top, '#e4d6b8')
        R.rect(px + 4, top - 160 + 96, px + 4.5, top, '#f4ead0'); R.rect(px + T - 4.5, top - 160 + 96, px + T - 4, top, '#a8987c')
        for k in range(4):
            R.rect(px + 6 + k * 6, top - 160 + 100, px + 7 + k * 6, top - 2, tone('#e4d6b8', -0.06))
        left = next((n for n, (rx, ry, rw, rh) in ctx['rooms'].items() if rx + rw == px and ry < fl <= ry + rh), 'hall')
        R.block(px, top, px + T, fl, tone(WALL[left][0], -0.28), outline=False, lip=False, grad=0.12)
        R.shade(px, top, px + T, top + 8, 0.3, soft=4)
        R.wood(px, top - 5, px + T, top, '#9a6a44')                              # lintel
        R.wood(px, top, px + 4, fl, '#9a6a44', vertical=True)                     # jambs
        R.wood(px + T - 4, top, px + T, fl, '#9a6a44', vertical=True)

    # window openings: cut now, so frames, curtains and anything in front of them are drawn over the hole
    R.cut_windows()
    # windows (frame, sill, curtains, glow)
    room_of = lambda x, y: next((n for n, (rx, ry, rw, rh) in rooms.items() if rx <= x < rx + rw and ry <= y < ry + rh), None)
    for (x0, y0, x1, y1) in ctx['windows']:
        window(R, room_of(x0, y0) or 'hall', x0, y0, x1, y1)

    paint_living(R, ctx)
    paint_hall(R, ctx)
    paint_kitchen(R, ctx)
    paint_kids(R, ctx)
    paint_landing(R, ctx)
    paint_bedroom(R, ctx)

    # ladder through the floor (same rails as outside, finer)
    for (lx, ly0, ly1) in ctx['ladders']:
        ladder(R, lx, ly0, ly1)
    # floors last, so furniture legs stand on them; the ladder hole stays open
    for name, (x0, y0, w, h) in rooms.items():
        skip = [(lx - 1, lx + T + 1) for (lx, ly0, ly1) in ctx['ladders'] if ly0 <= y0 + h <= ly1]
        floor_boards(R, x0 - 2, x0 + w + 2, y0 + h, skip)
    # the outer walls, cut open like a dolls' house: peach render outside, a brick core, plaster inside
    # (Ваня: not bare brick columns down the sides)
    for side in (0, 1):
        wx0 = 0 if side == 0 else ctx['w'] - T
        top, bot = T, ctx['h']
        skin = (wx0, wx0 + 3.5) if side == 0 else (wx0 + T - 3.5, wx0 + T)
        inner = (wx0 + T - 3, wx0 + T) if side == 0 else (wx0, wx0 + 3)
        core = (skin[1], inner[0]) if side == 0 else (inner[1], skin[0])
        R.rect(core[0], top, core[1], bot, '#7a3a2c')
        for i, y in enumerate(np.arange(top, bot, 4.5)):
            off = (i % 2) * 5
            for x in np.arange(core[0] - off, core[1], 10):
                xa, xb = max(core[0], x), min(core[1], x + 9.5)
                if xb - xa > 1:
                    c = R.rnd.choice(('#9a4632', '#8c3e2c', '#a64e36', '#93432f'))
                    R.rect(xa, y, xb, y + 4, c)
                    R.rect(xa, y, xb, y + 0.5, tone(c, 0.25))
        R.shade(core[0], top, core[1], bot, 0.18, soft=0.5)
        R.block(skin[0], top, skin[1], bot, '#c9a48a', outline=False, grad=0)
        R.rect(skin[0], top, skin[0] + 0.5, bot, '#e2c2a6') if side == 0 else R.rect(skin[1] - 0.5, top, skin[1], bot, '#8f6f5e')
        R.block(inner[0], top, inner[1], bot, '#e8dcc0', outline=False, grad=0)
        R.rect(inner[0], top, inner[1], top + 0.5, '#24161a')
        for edge in (skin[0], skin[1], inner[0], inner[1]):
            R.rect(edge - 0.5, top, edge + 0.5, bot, tone("#7a3a2c", -0.5))
    # corners: the wall darkens towards the ceiling, the floor and the side walls
    for name, (x0, y0, w, h) in rooms.items():
        R.shade(x0, y0 + 4, x0 + w, y0 + 10, 0.10, soft=8)
        R.shade(x0, y0 + h - 10, x0 + w, y0 + h - 6, 0.08, soft=8)
        R.shade(x0 - 4, y0, x0 + 2, y0 + h, 0.16, soft=10)
        R.shade(x0 + w - 2, y0, x0 + w + 4, y0 + h, 0.16, soft=10)
    return R.img


def ladder(R, lx, y0, y1):
    """The hall ladder up to the landing: two rails and rungs every 14 units (same rhythm as bake_level.py)."""
    xa, xb = lx + 5, lx + 32 - 8
    for rx in (xa, xb):
        R.wood(rx - 1, y0 - 6, rx + 3, y1, '#b27b40', vertical=True)
    for y in np.arange(y0 + 6, y1, 14):
        R.wood(xa + 3, y, xb - 1, y + 3, '#c08a4c')
        R.shade(xa + 3, y + 3, xb - 1, y + 4, 0.25, soft=1)


# ---------------------------------------------------------------------------------------------------- the rooms
def paint_living(R, ctx):
    x0, y0, w, h = ctx['rooms']['living']
    fl = y0 + h
    fx = ctx['inspect']['fireplace'][0]
    # fireplace: brick body, stone hearth, mantel with photos and a candle; the fire sprite sits in the firebox
    bx0, bx1 = fx - 30, fx + 30
    R.shade(bx0 + 2, fl - 64, bx1 + 4, fl, 0.25, soft=3)
    R.block(bx0, fl - 60, bx1, fl, '#a9472f', grad=0.06)
    for i, y in enumerate(np.arange(fl - 59, fl - 1, 4)):
        R.rect(bx0 + 0.5, y, bx1 - 0.5, y + 0.5, '#5e2a22')
        for x in np.arange(bx0 + (4 if i % 2 else 0), bx1, 8):
            R.rect(x, y, x + 0.5, y + 4, '#5e2a22')
            R.rect(x + 0.5, y + 0.5, x + 7, y + 1, '#c45a3a')
            if R.rnd.random() < 0.2:
                R.rect(x + 1, y + 1, x + 7, y + 4, tone('#a9472f', R.rnd.choice((-0.12, 0.1))))
    R.block(fx - 21, fl - 48, fx + 21, fl - 2, '#24161a', outline=False, lip=False, grad=0)
    R.ellipse(fx - 21, fl - 56, fx + 21, fl - 40, '#24161a')
    for t in np.linspace(math.pi, 2 * math.pi, 40):                     # brick arch
        R.px(fx + 22 * math.cos(t), fl - 48 + 9 * math.sin(t), '#d0603e')
    R.block(fx - 22, fl - 47, fx - 20, fl - 2, '#7a2e22'); R.block(fx + 20, fl - 47, fx + 22, fl - 2, '#7a2e22')
    for i in range(36):                                                  # cold ash and two charred logs
        R.px(fx - 18 + i, fl - 2.5 - (0.5 if i % 5 == 0 else 0), '#8a8278' if i % 3 else '#6e5850')
    R.line([(fx - 13, fl - 5), (fx + 11, fl - 8)], '#3a2420', width=6)
    R.line([(fx - 10, fl - 8), (fx + 13, fl - 4)], '#4a2e26', width=5)
    R.block(bx0 - 4, fl - 3, bx1 + 4, fl, '#8a8278')                     # stone hearth
    R.wood(bx0 - 6, fl - 65, bx1 + 6, fl - 60, '#7a4e29')                # mantel
    R.shade(bx0 - 6, fl - 60, bx1 + 6, fl - 58, 0.3, soft=1.5)
    for i, (pw, ph_, art) in enumerate(((9, 11, portrait(R)), (12, 9, landscape(R)), (8, 10, portrait(R, '#a9472f')))):
        px_ = bx0 + 3 + i * 15
        frame_pic(R, px_, fl - 65 - ph_, pw, ph_, '#c8a060', art)
    R.block(bx1 - 4, fl - 73, bx1 - 1, fl - 65, '#f2e8d0')               # candle stub
    R.rect(bx1 - 2.5, fl - 75, bx1 - 2, fl - 73, '#3a2a2a')
    # a big mirror above the mantel (gilded), reflecting the sunset faintly
    R.shade(fx - 15, fl - 106, fx + 17, fl - 72, 0.2, soft=2)
    R.block(fx - 16, fl - 108, fx + 16, fl - 74, '#c8a060')
    R.block(fx - 13, fl - 105, fx + 13, fl - 77, '#7d8f9a', outline=False, grad=0.2)
    R.line([(fx - 8, fl - 103), (fx - 12, fl - 92)], '#c9d6dc', width=2); R.line([(fx + 6, fl - 103), (fx - 2, fl - 80)], '#a6b6c0')
    # rug, armchair (back to the window, facing the fire), side table with a lamp, a plant
    R.fabric(x0 + 80, fl - 2, x0 + 250, fl + 0.5, '#8f5a62', 'hstripes', '#c9a07a', outline=False)
    ax = x0 + 230
    R.shade(ax + 2, fl - 40, ax + 40, fl, 0.22, soft=3)
    R.fabric(ax + 22, fl - 42, ax + 36, fl - 8, '#6c8678', 'stripes', '#7f9a8c')     # back
    R.fabric(ax + 2, fl - 20, ax + 34, fl - 8, '#7f9a8c', 'stripes', '#8fa99a')      # seat cushion
    R.fabric(ax - 2, fl - 24, ax + 8, fl - 8, '#6c8678')                              # arm
    R.ellipse(ax - 3, fl - 27, ax + 9, fl - 21, '#7f9a8c', '#3f5048')
    R.fabric(ax + 20, fl - 44, ax + 34, fl - 24, '#d9c7a0', 'check', '#8a5a5f')      # plaid over the back
    R.poly([(ax + 20, fl - 24), (ax + 34, fl - 24), (ax + 30, fl - 16), (ax + 22, fl - 18)], '#d9c7a0')
    for lx_ in (ax + 2, ax + 31):
        R.wood(lx_, fl - 8, lx_ + 2.5, fl, '#4a2a26', vertical=True)
    tx = x0 + w - 21
    R.shade(tx, fl - 48, tx + 18, fl, 0.2, soft=3)
    R.wood(tx, fl - 24, tx + 16, fl - 21, '#7a4e29')
    R.wood(tx + 6.5, fl - 21, tx + 9.5, fl, '#7a4e29', vertical=True)
    R.rect(tx + 3, fl - 1, tx + 13, fl, '#4a2a26')
    R.rect(tx + 7.5, fl - 34, tx + 8.5, fl - 24, '#a19a88')
    R.poly([(tx + 2, fl - 34), (tx + 14, fl - 34), (tx + 12, fl - 44), (tx + 4, fl - 44)], '#ead2a8', '#8a6a52')
    R.rect(tx + 3, fl - 35, tx + 13, fl - 34, '#c8a878')
    R.block(tx + 4, fl - 26.5, tx + 9, fl - 24, '#5b6f8c')                # a book on the table


def paint_hall(R, ctx):
    x0, y0, w, h = ctx['rooms']['hall']
    fl = y0 + h
    dx = ctx['door_x']
    # front door on the back wall: panelled, faded teal, a fanlight with the sunset, a brass knob
    R.shade(dx - 22, fl - 90, dx + 24, fl, 0.25, soft=3)
    R.wood(dx - 22, fl - 90, dx + 22, fl, '#e8dcc0', vertical=True)                 # architrave
    R.block(dx - 18, fl - 86, dx + 18, fl, '#5f8f88')
    R.block(dx - 18, fl - 86, dx + 18, fl - 74, '#f6c66b', grad=0.3)                 # fanlight
    for k in (-9, 0, 9):
        R.line([(dx, fl - 74), (dx + k * 1.6, fl - 86)], '#e8dcc0', width=2)
    R.rect(dx - 18, fl - 74, dx + 18, fl - 72, '#e8dcc0')
    for (py0, py1) in ((fl - 68, fl - 40), (fl - 36, fl - 6)):
        for (qx0, qx1) in ((dx - 14, dx - 2), (dx + 2, dx + 14)):
            R.block(qx0, py0, qx1, py1, '#55807a', grad=0.08)
            R.rect(qx0 + 1, py0 + 1, qx1 - 1, py0 + 1.5, '#7aa8a0')
    R.ellipse(dx + 12, fl - 40, dx + 16, fl - 36, '#d9a25e', '#6e4a26')
    R.fabric(dx - 16, fl - 2, dx + 16, fl + 0.5, '#7a4e29', 'stripes', '#b27b40', outline=False)   # doormat
    # coat hooks right of the ladder: a coat and a child's scarf, boots under them
    cx = x0 + 52
    R.wood(cx - 12, fl - 74, cx + 22, fl - 71, '#7a4e29')
    for k in (-6, 6, 16):
        R.rect(cx + k, fl - 71, cx + k + 1, fl - 68, '#a19a88')
    R.shade(cx - 9, fl - 70, cx + 7, fl - 24, 0.22, soft=2)
    R.poly([(cx - 9, fl - 70), (cx + 3, fl - 70), (cx + 8, fl - 26), (cx - 13, fl - 26)], '#6e5850', '#3a2a2a')
    R.line([(cx - 3, fl - 66), (cx - 3, fl - 30)], '#4f3f3a', width=2)
    for k in range(4):
        R.ellipse(cx - 1, fl - 62 + k * 9, cx + 1, fl - 60 + k * 9, '#a19a88')
    R.fabric(cx + 14, fl - 70, cx + 19, fl - 40, '#d0a0a8', 'hstripes', '#f0e0e4')
    R.block(cx - 8, fl - 12, cx - 1, fl, '#4a2a26'); R.block(cx - 1, fl - 6, cx + 4, fl, '#4a2a26')
    R.block(cx + 4, fl - 10, cx + 10, fl, '#7a4e29'); R.block(cx + 10, fl - 5, cx + 15, fl, '#7a4e29')
    # a small mirror and a key rack (empty: the key is out in the pipe)
    frame_pic(R, x0 + 100, fl - 70, 14, 20, '#c8a060', lambda a, b, c, d: (R.rect(a, b, c, d, '#8fa2ac'), R.line([(a + 2, b + 2), (a + 5, d - 3)], '#c9d6dc')))
    # the key rack hangs between the coats and the mirror, clear of the door frame
    R.wood(x0 + 79, fl - 58, x0 + 95, fl - 55, '#7a4e29')
    for k in range(3):
        R.rect(x0 + 82 + k * 5, fl - 55, x0 + 83 + k * 5, fl - 52, '#a19a88')
    # height marks on the kitchen door post (inspect 'marks')
    # height marks: pencil lines on the left jamb of the kitchen doorway, the last one at Нора's own height
    mx = x0 + w + 2
    for i, hh in enumerate((40, 47, 54, 60, 64)):
        R.rect(mx - 2, fl - hh, mx + 2, fl - hh + 0.5, '#3a2a2a')
        R.px(mx + 1.5, fl - hh - 1.5, '#3a2a2a')


def paint_kitchen(R, ctx):
    x0, y0, w, h = ctx['rooms']['kitchen']
    fl = y0 + h
    (wx0, wy0, wx1, wy1) = next(((a, b, c, d) for a, b, c, d in ctx['windows'] if x0 <= a < x0 + w and y0 <= b < y0 + h), (x0 + 96, fl - 96, x0 + 191, fl - 33))
    # backsplash tiles along the counter, under the window and beside it
    cx0, cx1 = wx0 - 14, x0 + w
    for ty in np.arange(fl - 58, fl - 34, 5):
        for tx in np.arange(cx0, cx1, 5):
            if wx0 - 1 <= tx + 2.5 <= wx1 + 1 and wy0 <= ty <= wy1 + 1:
                continue
            R.block(tx, ty, tx + 5, ty + 5, '#eae0c2' if (int(tx / 5) + int(ty / 5)) % 2 else '#dcd0ae', outline=False, grad=0.04)
            R.rect(tx, ty, tx + 5, ty + 0.5, '#bfb08a'); R.rect(tx, ty, tx + 0.5, ty + 5, '#bfb08a')
    # counter with cupboards, a sink under the window, a stove at the end
    R.shade(cx0, fl - 36, cx1, fl, 0.2, soft=3)
    for k, xx in enumerate(np.arange(cx0, cx1 - 34, 22)):
        R.block(xx, fl - 33, xx + 22, fl - 2, '#c9d1c0')
        R.rect(xx + 2, fl - 31, xx + 20, fl - 4, tone('#c9d1c0', -0.08))
        R.rect(xx + 2, fl - 31, xx + 20, fl - 30.5, tone('#c9d1c0', 0.3))
        R.block(xx + 9, fl - 22, xx + 13, fl - 20.5, '#a19a88')
    sx1 = cx1 - 34
    R.block(sx1, fl - 33, cx1, fl - 2, '#e9e4d8')                                    # stove
    R.block(sx1 + 4, fl - 26, cx1 - 4, fl - 8, '#3a2a2a')
    R.rect(sx1 + 6, fl - 24, cx1 - 6, fl - 23, '#6e5850')
    for k in range(4):
        R.ellipse(sx1 + 4 + k * 7, fl - 31, sx1 + 8 + k * 7, fl - 28, '#a19a88', '#4a3a36')
    R.block(sx1 + 6, fl - 42, sx1 + 18, fl - 35, '#5b6f8c')                         # a kettle
    R.rect(sx1 + 9, fl - 44, sx1 + 15, fl - 42, '#5b6f8c'); R.line([(sx1 + 18, fl - 40), (sx1 + 22, fl - 43)], '#5b6f8c', width=2)
    R.block(cx0 - 2, fl - 36, cx1, fl - 33, '#e9dcb8')                               # worktop
    R.rect(cx0 - 2, fl - 36, cx1, fl - 35.5, '#fff3d6')
    sk = (wx0 + wx1) / 2
    R.block(sk - 14, fl - 37, sk + 14, fl - 35, '#a19a88')                           # sink
    R.line([(sk + 6, fl - 37), (sk + 6, fl - 46), (sk, fl - 46)], '#a19a88', width=3)
    R.block(cx0 + 4, fl - 44, cx0 + 10, fl - 36, '#c8645f'); R.rect(cx0 + 4, fl - 46, cx0 + 10, fl - 44, '#e8d9b0')   # a jar of utensils
    # a wall shelf on two brackets (the platform she can jump on), with jars and tins on it
    sh = ctx['shelf']
    if sh:
        s0, s1, sy = sh
        R.shade(s0, sy, s1, sy + 12, 0.22, soft=2)
        R.wood(s0 - 2, sy, s1 + 2, sy + 4, '#9a6a44')
        for bx in (s0 + 6, s1 - 9):
            R.poly([(bx, sy + 4), (bx + 3, sy + 4), (bx + 3, sy + 14)], '#6e4a2e')
        jars = (('#d0603e', 9, 12), ('#e8d9b0', 8, 15), ('#8a8f52', 9, 11), ('#b27b40', 7, 13), ('#5b6f8c', 9, 10), ('#c9a07a', 8, 14))
        x = s0 + 1
        for c, jw, jh in jars:
            if x + jw > s1:
                break
            R.shade(x + 1, sy - jh, x + jw + 1.5, sy, 0.18, soft=1.5)
            R.block(x, sy - jh, x + jw, sy, '#d8e0d8', grad=0.15)                      # glass
            R.block(x + 1, sy - jh + 3, x + jw - 1, sy - 1, c, outline=False, grad=0.1)  # contents
            R.block(x - 0.5, sy - jh - 2, x + jw + 0.5, sy - jh, '#a19a88')              # lid
            R.rect(x + 1.5, sy - jh + 1, x + 2, sy - 2, '#ffffff')                       # glint
            x += jw + 2
    # table with a cloth and two chairs on the left, the dog's bowl on the floor
    tx0 = x0 + 6
    R.shade(tx0, fl - 32, tx0 + 52, fl, 0.18, soft=3)
    for lx_ in (tx0 + 4, tx0 + 44):
        R.wood(lx_, fl - 28, lx_ + 3, fl, '#7a4e29', vertical=True)
    R.wood(tx0, fl - 30, tx0 + 51, fl - 27, '#9a6a44')
    R.fabric(tx0 - 1, fl - 31, tx0 + 52, fl - 24, '#efe3c0', 'check', '#c8645f')
    R.block(tx0 + 32, fl - 37, tx0 + 39, fl - 31, '#e8d9b0'); R.line([(tx0 + 39, fl - 36), (tx0 + 41, fl - 34), (tx0 + 39, fl - 33)], '#e8d9b0', width=2)
    R.block(tx0 + 10, fl - 33, tx0 + 22, fl - 31, '#a19a88')                         # a plate
    for side, cx in ((-1, tx0 - 8), (1, tx0 + 54)):
        back = cx if side < 0 else cx + 10
        R.wood(back, fl - 38, back + 2.5, fl, '#9a6a44', vertical=True)
        R.wood(cx, fl - 18, cx + 12.5, fl - 16, '#9a6a44')
        R.wood(cx + (10 if side < 0 else 0), fl - 16, cx + (12.5 if side < 0 else 2.5), fl, '#9a6a44', vertical=True)
    bx = ctx['inspect']['bowl'][0]
    R.poly([(bx - 8, fl - 5), (bx + 8, fl - 5), (bx + 6, fl), (bx - 6, fl)], '#b04040', '#4a1a1a')
    R.rect(bx - 7, fl - 5, bx + 7, fl - 4.5, '#e07070')
    R.rect(bx - 3, fl - 3, bx + 3, fl - 2.5, '#f0d0a0')                              # a faded paw print
    # a calendar left on an old month, and a clock that stopped
    frame_pic(R, wx0 - 34, fl - 78, 14, 18, '#e8dcc0', lambda a, b, c, d: (R.rect(a, b, c, b + 4, '#c8645f'), [R.rect(a + 1 + i % 4 * 2.5, b + 6 + i // 4 * 2.5, a + 2.5 + i % 4 * 2.5, b + 7 + i // 4 * 2.5, '#8a7a6a') for i in range(16)]))
    R.ellipse(x0 + 30, fl - 88, x0 + 44, fl - 74, '#efe6d2', '#6e5850')
    R.line([(x0 + 37, fl - 81), (x0 + 37, fl - 86)], '#24161a', width=2); R.line([(x0 + 37, fl - 81), (x0 + 41, fl - 79)], '#24161a', width=2)


def paint_kids(R, ctx):
    x0, y0, w, h = ctx['rooms']['kids']
    fl = y0 + h
    # a low bed against the left wall: knee-high, a starry blanket, a teddy-shaped pillow; the drawing peeks out
    b0, b1 = x0 + 2, x0 + 74
    R.shade(b0, fl - 34, b1 + 3, fl, 0.22, soft=3)
    R.wood(b0, fl - 34, b0 + 5, fl, '#c08a5a', vertical=True)                      # headboard
    R.ellipse(b0 - 1, fl - 38, b0 + 6, fl - 31, '#c08a5a', '#5e3a26')
    R.wood(b1 - 4, fl - 24, b1, fl, '#c08a5a', vertical=True)                      # footboard
    R.wood(b0 + 5, fl - 12, b1 - 4, fl - 8, '#a0704a')                              # frame
    R.block(b0 + 5, fl - 19, b1 - 4, fl - 12, '#f0e6d8')                            # mattress
    R.fabric(b0 + 6, fl - 22, b0 + 20, fl - 16, '#fff6e8')                          # pillow
    R.fabric(b0 + 20, fl - 21, b1 - 4, fl - 6, '#8fa9c8', 'stars', '#f0e2b0')       # blanket, hanging over the side
    R.rect(b0 + 20, fl - 21, b1 - 4, fl - 20.5, '#b8cce0')
    R.shade(b0 + 5, fl - 8, b1 - 4, fl, 0.45, soft=1)                                # dark under the bed
    dx = ctx['inspect'].get('drawing', (b0 + 14, fl))[0]
    R.poly([(dx - 6, fl - 0.5), (dx + 6, fl - 0.5), (dx + 8, fl - 3), (dx - 4, fl - 3.5)], '#f0ead8', '#8a7a6a')   # the drawing
    R.line([(dx - 2, fl - 1.5), (dx + 3, fl - 2.5)], '#d0603e')
    # a toy chest with a teddy, blocks on the floor, a rocking horse
    tx = x0 + w - 60
    R.shade(tx, fl - 22, tx + 32, fl, 0.2, soft=3)
    R.wood(tx, fl - 20, tx + 30, fl, '#c08870')
    R.wood(tx - 1, fl - 22, tx + 31, fl - 19, '#a8705a')
    R.rect(tx + 13, fl - 15, tx + 17, fl - 12, '#a19a88')
    R.ellipse(tx + 8, fl - 34, tx + 22, fl - 21, '#b27b40', '#5e3a26')             # teddy
    R.ellipse(tx + 10, fl - 44, tx + 20, fl - 33, '#b27b40', '#5e3a26')
    R.ellipse(tx + 9, fl - 46, tx + 13, fl - 42, '#8d6644', '#5e3a26'); R.ellipse(tx + 17, fl - 46, tx + 21, fl - 42, '#8d6644', '#5e3a26')
    R.ellipse(tx + 13, fl - 39, tx + 17, fl - 36, '#d9a25e')
    R.px(tx + 13, fl - 40.5, '#24161a'); R.px(tx + 17, fl - 40.5, '#24161a')
    R.fabric(tx + 10, fl - 33, tx + 20, fl - 31, '#d0603e', outline=False)          # bow
    for i, (bx, c) in enumerate(((tx - 16, '#d0603e'), (tx - 10, '#f6c66b'), (tx - 13, '#5b8f5b'))):
        y = fl - 5 - (5 if i == 2 else 0)
        R.block(bx, y, bx + 5, y + 5, c)
        R.rect(bx + 1.5, y + 1.5, bx + 3.5, y + 3.5, tone(c, 0.35))
    hx = x0 + w - 18                                                                # rocking horse
    R.poly([(hx - 10, fl - 1), (hx + 10, fl - 1), (hx + 8, fl - 3), (hx - 8, fl - 3)], '#a8705a', '#5e3a26')
    R.line([(hx - 6, fl - 3), (hx - 4, fl - 12)], '#a8705a', width=2); R.line([(hx + 6, fl - 3), (hx + 4, fl - 12)], '#a8705a', width=2)
    R.block(hx - 7, fl - 18, hx + 6, fl - 11, '#e8dcc8')
    R.block(hx + 3, fl - 26, hx + 9, fl - 16, '#e8dcc8')
    R.rect(hx + 2, fl - 26, hx + 4, fl - 16, '#c8645f')
    R.px(hx + 7, fl - 23, '#24161a')
    # children's drawings pinned at her eye level, right of the window (clear of the curtains)
    (wx0, wy0, wx1, wy1) = next(((a, b, c, d) for a, b, c, d in ctx['windows'] if x0 <= a < x0 + w and y0 <= b < y0 + h))
    gx = wx1 + 22
    for i, (c1, c2) in enumerate((('#d0603e', '#5b8f5b'), ('#f6c66b', '#5b6f8c'), ('#8ea8c8', '#c06070'))):
        px_, py_ = gx + i * 20, fl - 74 + (i % 2) * 6
        if px_ + 16 > x0 + w - 4:
            break
        R.shade(px_ + 1, py_ + 1, px_ + 17, py_ + 14, 0.15, soft=1.5)
        R.block(px_, py_, px_ + 16, py_ + 13, '#f4eedc', grad=0.03)
        R.line([(px_ + 2, py_ + 10), (px_ + 7, py_ + 4), (px_ + 12, py_ + 9)], c1, width=2)   # a house / mountain
        R.ellipse(px_ + 10, py_ + 2, px_ + 14, py_ + 6, c2)                               # a sun
        R.line([(px_ + 3, py_ + 11), (px_ + 3, py_ + 8)], '#5e3a26'); R.ellipse(px_ + 2, py_ + 6, px_ + 4.5, py_ + 8.5, '#e8a080')
        R.ellipse(px_ + 7, py_ - 1, px_ + 9, py_ + 1, '#c8645f')                          # pin
    # a garland of paper flags over the bed
    pts = [(x0 + 4 + i, y0 + 22 + 6 * math.sin(i / 70 * math.pi)) for i in range(0, 72, 2)]
    R.line(pts, '#8a7a6a')
    for i, (fx_, fy_) in enumerate(pts[2::5]):
        R.poly([(fx_ - 2.5, fy_), (fx_ + 2.5, fy_), (fx_, fy_ + 5)], ('#d0603e', '#f6c66b', '#8ea8c8', '#5b8f5b')[i % 4])
    # a little shelf with books and a night-light above the bed
    R.wood(x0 + 10, fl - 60, x0 + 46, fl - 57, '#c08a5a')
    for k, c in enumerate(('#c8645f', '#5b6f8c', '#f6c66b', '#5b8f5b', '#e8d9b0')):
        R.block(x0 + 12 + k * 4, fl - 70 + (k % 2), x0 + 15 + k * 4, fl - 60, c)
    R.ellipse(x0 + 34, fl - 68, x0 + 42, fl - 60, '#f6d8a0', '#8a6a52')


def paint_landing(R, ctx):
    x0, y0, w, h = ctx['rooms']['landing']
    fl = y0 + h
    # a hanging lamp, a runner rug, a chest of drawers with a vase under a round mirror, family photos,
    # a laundry basket, a radiator
    cx = x0 + w / 2 + 10
    R.line([(cx, y0 + 4), (cx, y0 + 40)], '#3a2a2a')
    R.poly([(cx - 9, y0 + 50), (cx + 9, y0 + 50), (cx + 5, y0 + 40), (cx - 5, y0 + 40)], '#e8c8a0', '#6e5040')
    R.ellipse(cx - 3, y0 + 49, cx + 3, y0 + 53, '#fff2c8')
    R.fabric(x0 + 40, fl - 2, x0 + w - 4, fl + 0.5, '#8f5a62', 'stripes', '#d9c7a0', outline=False)
    dx0 = x0 + 64
    R.shade(dx0, fl - 32, dx0 + 44, fl, 0.22, soft=3)
    R.wood(dx0, fl - 30, dx0 + 42, fl - 2, '#8a6044')
    for k in range(3):
        y = fl - 28 + k * 9
        R.block(dx0 + 2, y, dx0 + 40, y + 8, tone('#8a6044', 0.08))
        R.ellipse(dx0 + 19, y + 3, dx0 + 23, y + 5.5, '#d9a25e', '#5e3a26')
    for lx_ in (dx0 + 1, dx0 + 39):
        R.rect(lx_, fl - 2, lx_ + 2, fl, '#4a2a26')
    R.block(dx0 + 4, fl - 42, dx0 + 12, fl - 30, '#5b6f8c', grad=0.2)                # vase with dry stems
    for k in (-3, 0, 3):
        R.line([(dx0 + 8, fl - 42), (dx0 + 8 + k * 1.5, fl - 54)], '#8a7a52')
        R.px(dx0 + 8 + k * 1.5, fl - 54.5, '#c8a060')
    R.block(dx0 + 28, fl - 33, dx0 + 38, fl - 30, '#c8645f'); R.block(dx0 + 29, fl - 36, dx0 + 37, fl - 33, '#e8d9b0')   # books
    R.shade(dx0 + 9, fl - 76, dx0 + 35, fl - 46, 0.2, soft=2)                        # round mirror
    R.ellipse(dx0 + 8, fl - 78, dx0 + 34, fl - 48, '#c8a060', '#5e3a26')
    R.ellipse(dx0 + 11, fl - 75, dx0 + 31, fl - 51, '#8fa2ac')
    R.line([(dx0 + 15, fl - 70), (dx0 + 19, fl - 60)], '#c9d6dc', width=2)
    for i, (px_, py_, pw, ph_, art) in enumerate(((dx0 + 52, fl - 74, 14, 18, portrait(R)), (dx0 + 70, fl - 70, 18, 14, landscape(R)),
                                                  (dx0 + 92, fl - 76, 12, 16, portrait(R, '#a9472f')))):
        if px_ + pw < x0 + w - 4:
            frame_pic(R, px_, py_, pw, ph_, ('#c8a060', '#5e3a26', '#efe6d2')[i % 3], art)
    rx = x0 + w - 34                                                                  # radiator
    R.shade(rx, fl - 24, rx + 26, fl - 4, 0.2, soft=2)
    for k in range(6):
        R.block(rx + k * 4.5, fl - 24, rx + k * 4.5 + 4, fl - 6, '#d8d2c4', grad=0.2)
    R.rect(rx, fl - 8, rx + 27, fl - 7, '#a19a88')
    bk = dx0 + 50                                                                     # laundry basket
    R.shade(bk, fl - 16, bk + 18, fl, 0.2, soft=2)
    R.fabric(bk, fl - 14, bk + 16, fl, '#c8a878', 'hstripes', '#a8885a')
    R.fabric(bk + 2, fl - 18, bk + 12, fl - 13, '#e8e0f0', outline=False)
    R.fabric(bk + 8, fl - 17, bk + 15, fl - 12, '#8ea8c8', outline=False)


def paint_bedroom(R, ctx):
    x0, y0, w, h = ctx['rooms']['bedroom']
    fl = y0 + h
    # wardrobe (a head taller than her) with a suitcase on top and a mirror door
    wx = x0 + 6
    R.shade(wx, fl - 80, wx + 42, fl, 0.25, soft=3)
    R.wood(wx, fl - 78, wx + 40, fl - 2, '#8a6a58', vertical=True)
    R.wood(wx - 1, fl - 80, wx + 41, fl - 77, '#6e5040')
    R.block(wx + 2, fl - 74, wx + 19, fl - 6, tone('#8a6a58', 0.06))
    R.block(wx + 21, fl - 74, wx + 38, fl - 6, '#8fa2ac', grad=0.2)
    R.line([(wx + 24, fl - 70), (wx + 30, fl - 56)], '#c9d6dc', width=2)
    R.rect(wx + 17, fl - 44, wx + 18, fl - 38, '#d9a25e'); R.rect(wx + 22, fl - 44, wx + 23, fl - 38, '#d9a25e')
    for lx_ in (wx + 1, wx + 37):
        R.rect(lx_, fl - 2, lx_ + 2, fl, '#4a2a26')
    R.block(wx + 6, fl - 90, wx + 30, fl - 80, '#a07860')
    R.rect(wx + 6, fl - 86, wx + 30, fl - 85, '#6e4a36'); R.rect(wx + 16, fl - 92, wx + 21, fl - 90, '#4a2a26')
    # nightstand with the family photo (inspect 'photo') and a little lamp
    ph = ctx['inspect']['photo'][0]
    R.shade(ph - 11, fl - 22, ph + 12, fl, 0.22, soft=2)
    R.wood(ph - 11, fl - 20, ph + 11, fl - 2, '#8a6a58')
    R.block(ph - 9, fl - 18, ph + 9, fl - 11, tone('#8a6a58', 0.08)); R.ellipse(ph - 1, fl - 16, ph + 2, fl - 13.5, '#d9a25e')
    R.wood(ph - 12, fl - 22, ph + 12, fl - 20, '#6e5040')
    for lx_ in (ph - 10, ph + 8):
        R.rect(lx_, fl - 2, lx_ + 2, fl, '#4a2a26')
    R.shade(ph - 7, fl - 37, ph + 6, fl - 22, 0.2, soft=1.5)
    R.block(ph - 8, fl - 38, ph + 5, fl - 22, '#c8a060')
    R.rect(ph - 6, fl - 36, ph + 3, fl - 24, '#c9b9a0')
    for k, (hx, hc) in enumerate(((-4, '#6e3a26'), (-1, '#a9472f'), (1.5, '#6e3a26'))):   # three faces
        R.ellipse(ph + hx - 1.2, fl - 33, ph + hx + 1.2, fl - 30.5, '#e0b090')
        R.rect(ph + hx - 1.2, fl - 33.5, ph + hx + 1.2, fl - 32.5, hc)
    R.ellipse(ph - 1, fl - 27, ph + 3, fl - 25, '#8d6644')                            # and the dog
    R.line([(ph - 6, fl - 36), (ph + 3, fl - 24)], '#e8e4dc')                       # the crack in the glass
    R.rect(ph + 7, fl - 32, ph + 8, fl - 22, '#a19a88')
    R.poly([(ph + 4, fl - 32), (ph + 11, fl - 32), (ph + 10, fl - 38), (ph + 5, fl - 38)], '#ead2a8', '#8a6a52')
    # the double bed under the window, headboard against the right wall
    b0, b1 = ph + 16, x0 + w - 2
    R.shade(b0, fl - 36, b1, fl, 0.22, soft=3)
    R.wood(b1 - 6, fl - 36, b1, fl, '#8a6a58', vertical=True)
    R.ellipse(b1 - 7, fl - 40, b1 + 1, fl - 32, '#8a6a58', '#4a2a26')
    R.wood(b0, fl - 14, b1 - 6, fl - 9, '#8a6a58')
    for lx_ in (b0 + 1,):
        R.wood(lx_, fl - 9, lx_ + 3, fl, '#6e5040', vertical=True)
    R.block(b0, fl - 20, b1 - 6, fl - 14, '#f2eadc')
    R.fabric(b1 - 22, fl - 26, b1 - 7, fl - 19, '#f6efe4')
    R.fabric(b1 - 24, fl - 23, b1 - 11, fl - 17, '#ede2d0')
    R.fabric(b0 - 2, fl - 22, b1 - 24, fl - 8, '#c4a2bc', 'check', '#dcc4d2')        # quilt over the side
    R.rect(b0 - 2, fl - 22, b1 - 24, fl - 21.5, '#e0c8d8')
    R.shade(b0, fl - 9, b1 - 6, fl, 0.4, soft=1)
    # slippers, and a picture of the sea at her eye level
    R.block(b0 + 4, fl - 3, b0 + 11, fl, '#c8645f'); R.block(b0 + 12, fl - 3, b0 + 19, fl, '#c8645f')
    frame_pic(R, wx + 48, fl - 76, 20, 15, '#efe6d2', lambda a, b, c, d: (R.rect(a, b, c, d, '#f0c890'), R.rect(a, (b + d) / 2, c, d, '#6f8fa8'), R.ellipse(c - 5, b + 1, c - 2, b + 4, '#fff0c0')))
