"""Tiny pixel 'rig': draw named parts as masks, shade per part, outline. Shared by heroine and dog."""
import math, os
from PIL import Image, ImageDraw
SRC = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'make_art.py')).read()
_g = {}
exec(SRC[:SRC.index('panels = []')].replace('os.makedirs(OUT, exist_ok=True)', ''), _g)
PAL = _g['PALETTES']['A']; hx = _g['hx']

class Rig:
    def __init__(self, w, h):
        self.W, self.H = w, h; self.parts = {}; self.order = []; self.details = []
    def part(self, name, roles, fn, rim=True):
        m = Image.new('L', (self.W, self.H), 0); fn(ImageDraw.Draw(m))
        self.parts[name] = (m, roles, rim); self.order.append(name)
    def put(self, x, y, role):
        self.details.append((int(round(x)), int(round(y)), role))
    def render(self, top_rim=('hair', 'roll', 'pack', 'scarf', 'face', 'body', 'head')):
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
    out = []
    for f in frames:
        c = Image.new('RGBA', (f.width + 8, f.height + 4), bg); c.alpha_composite(f, (4, 2))
        out.append(c.resize((c.width * scale, c.height * scale), Image.NEAREST).convert('RGB'))
    out[0].save(path, save_all=True, append_images=out[1:], duration=ms, loop=0)
