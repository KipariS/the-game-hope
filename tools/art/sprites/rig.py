"""Tiny pixel 'rig': draw named parts as masks, shade per part, outline. Shared by heroine and dog.

Poses are written in 1x coordinates (heroine 48x64). With HD=2 in the environment every part is drawn at
2x density (96x128) and shaded by volume: a normal is guessed from each part's silhouette and lit by the
sunset (5 hue-shifted tones per colour, warm rim on the sun side, softer selective outline). HD files are
saved with `@2x` in their name, so the game shows them at the same size with twice the detail.
"""
import math, os
from PIL import Image, ImageDraw
SRC = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'make_art.py')).read()
_g = {}
exec(SRC[:SRC.index('panels = []')].replace('os.makedirs(OUT, exist_ok=True)', ''), _g)
PAL = _g['PALETTES']['A']; hx = _g['hx']

HD = int(os.environ.get('HD', '1'))
# NOPACK=1: draw the heroine without her backpack (the game shows the "_nopack" sheets until she puts one on).
NOPACK = os.environ.get('NOPACK') == '1'
PACK_PARTS = ('pack', 'flap', 'strap')


def hd_name(name):
    """`heroine_walk_48x64_12f.png` -> `heroine_walk_48x64_12f@2x.png` when drawing at 2x (`_nopack` without the backpack)."""
    if NOPACK:
        name = name.replace('.png', '_nopack.png')
    return name if HD == 1 else name.replace('.png', f'@{HD}x.png')


class _Scaled:
    """ImageDraw in 1x coordinates on an HD canvas."""
    def __init__(self, d, s):
        self.d, self.s = d, s
    def _p(self, v):
        if v and isinstance(v[0], (list, tuple)):
            return [(x * self.s, y * self.s) for x, y in v]
        return [c * self.s for c in v]
    def _box(self, b):
        b = self._p(b); return (b[0], b[1], b[2] + self.s - 1, b[3] + self.s - 1)
    def line(self, pts, fill, width=1):
        self.d.line(self._p(pts), fill, max(1, int(round(width * self.s))))
        for x, y in self._p(pts):   # round joints, like a thick brush
            r = width * self.s / 2 - .5
            self.d.ellipse((x - r, y - r, x + r, y + r), fill)
    def ellipse(self, b, fill): self.d.ellipse(self._p(b), fill)
    def polygon(self, p, fill): self.d.polygon(self._p(p), fill)
    def rectangle(self, b, fill): self.d.rectangle(self._box(b), fill)
    def rounded_rectangle(self, b, r, fill): self.d.rounded_rectangle(self._box(b), r * self.s, fill)
    def chord(self, b, a0, a1, fill): self.d.chord(self._p(b), a0, a1, fill)


class Rig:
    def __init__(self, w, h):
        self.S = HD
        self.W, self.H = w * HD, h * HD; self.parts = {}; self.order = []; self.details = []
    def part(self, name, roles, fn, rim=True):
        m = Image.new('L', (self.W, self.H), 0); d = ImageDraw.Draw(m)
        fn(d if self.S == 1 else _Scaled(d, self.S))
        if NOPACK and name.startswith(PACK_PARTS):
            # not drawn; its shape is kept to drop the details painted on it (buckles, seams)
            self.packmask = m if not hasattr(self, 'packmask') else Image.fromarray(
                __import__('numpy').maximum(__import__('numpy').asarray(self.packmask), __import__('numpy').asarray(m)))
            return
        self.parts[name] = (m, roles, rim); self.order.append(name)
    def put(self, x, y, role):
        self.details.append((x, y, role))
    def render(self, top_rim=('hair', 'roll', 'pack', 'scarf', 'face', 'body', 'head')):
        if NOPACK and hasattr(self, 'packmask'):
            pm = self.packmask
            def on_pack(x, y):
                X, Y = int(round(x * self.S)), int(round(y * self.S))
                return 0 <= X < self.W and 0 <= Y < self.H and pm.getpixel((X, Y)) > 0
            self.details = [d for d in self.details if not on_pack(d[0], d[1]) and not d[2].startswith('pack')]
        if self.S > 1:
            from rig_hd import render_hd
            return render_hd(self)
        self.details = [(int(round(x)), int(round(y)), r) for x, y, r in self.details]
        W, H = self.W, self.H
        ids = [[None] * W for _ in range(H)]
        for n in self.order:
            m = self.parts[n][0].load()
            for y in range(H):
                for x in range(W):
                    if m[x, y] > 127: ids[y][x] = n
        get = lambda x, y: ids[y][x] if 0 <= x < W and 0 <= y < H else None
        rank = {n: i for i, n in enumerate(self.order)}
        img = Image.new('RGBA', (W, H), (0, 0, 0, 0)); px = img.load()
        for y in range(H):
            for x in range(W):
                n = ids[y][x]
                if not n: continue
                base, sh, hi = self.parts[n][1]; rim = self.parts[n][2]; role = base
                nbs = [get(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))]
                if any(m is not None and m != n and rank[m] > rank[n] for m in nbs) and rim != 'flat':
                    role = sh
                elif rim and (get(x - 1, y) is None or (get(x, y - 1) is None and n in top_rim)):
                    role = hi
                elif get(x + 1, y) is None or get(x, y + 1) is None or get(x + 1, y + 1) is None:
                    role = sh
                px[x, y] = hx(PAL[role]) + (255,)
        for x, y, role in self.details:
            if 0 <= x < W and 0 <= y < H and px[x, y][3]:
                px[x, y] = hx(PAL[role]) + (255,)
        alpha = [[px[x, y][3] > 0 for x in range(W)] for y in range(H)]
        o = hx(PAL['outline']) + (255,)
        for y in range(H):
            for x in range(W):
                if not alpha[y][x] and any(0 <= x + dx < W and 0 <= y + dy < H and alpha[y + dy][x + dx]
                                           for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    px[x, y] = o
        return img

def ik(hip, foot, l1, l2, forward=1):
    """two-bone IK, knee bends toward +x*forward. returns knee point"""
    hx_, hy = hip; fx, fy = foot
    dx, dy = fx - hx_, fy - hy; d = max(1e-3, min(math.hypot(dx, dy), l1 + l2 - .01))
    a = math.acos(max(-1, min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))))
    base = math.atan2(dy, dx)
    k1 = (hx_ + l1 * math.cos(base + a), hy + l1 * math.sin(base + a))
    k2 = (hx_ + l1 * math.cos(base - a), hy + l1 * math.sin(base - a))
    return k1 if (k1[0] - k2[0]) * forward > 0 else k2

def strip(frames):
    w, h = frames[0].size; s = Image.new('RGBA', (w * len(frames), h), (0, 0, 0, 0))
    for i, f in enumerate(frames): s.paste(f, (i * w, 0))
    return s

def gif(frames, path, scale, bg, ms):
    scale = max(1, scale // HD)
    out = []
    for f in frames:
        c = Image.new('RGBA', (f.width + 8, f.height + 4), bg); c.alpha_composite(f, (4, 2))
        out.append(c.resize((c.width * scale, c.height * scale), Image.NEAREST).convert('RGB'))
    out[0].save(path, save_all=True, append_images=out[1:], duration=ms, loop=0)
