"""Item icons painted natively at 32×32 (the "@2x" size), with volume: every shape is shaded from the top-left
lamp in a few hard steps (pixel-art banding, no blur), then the whole icon gets the dark house outline.

Used by make_items.py (which writes the sheet and item-icons.json). Run make_items.py, not this file.
Ваня (2026-12-19): «изолента может быть более круглая... гвозди и всякие предметы мелкие — перерисуй».
"""
import math

import numpy as np
from PIL import Image, ImageDraw

from palette import PAL

N = 32          # icon size in pixels
SS = 4          # supersampling for shape coverage
LIGHT = np.array([-0.6, -0.8])     # light comes from the top-left
STEPS = (-0.55, -0.3, -0.08, 0.16, 0.4)

WARM = np.array([255, 226, 160], np.float32)
COOL = np.array([36, 22, 40], np.float32)
OUTLINE = (36, 22, 26, 255)

C = dict(PAL)
C.update(
    blue='#4f6f9c', tape='#3f66a8', paper='#e8d9b0', white='#ece6d6', green='#3f6e6a', pcb='#2f6a55',
    red='#c8503a', gold='#d9a25e', glass='#f3d79a', copper='#d07a3e', steel='#b4b0a4', olive='#5d6a45',
    cardboard='#c49a62', label='#d8c49a', black='#3a2a2a', wire='#d0603e',
)


def rgb(c):
    c = C.get(c, c)
    c = c.lstrip('#')
    return np.array([int(c[i:i + 2], 16) for i in (0, 2, 4)], np.float32)


def tone(c, k):
    c = rgb(c)
    out = c + (WARM - c) * k if k > 0 else c + (COOL - c) * (-k)
    return tuple(int(v) for v in np.clip(out, 0, 255)) + (255,)


def quant(k):
    return min(STEPS, key=lambda s: abs(s - k))


# --- shading functions: (x, y) pixel centre -> k in about [-0.6, 0.45]
def flat(k=0.0):
    return lambda x, y: k


def vgrad(y0, y1, k0=0.25, k1=-0.35):
    return lambda x, y: k0 + (k1 - k0) * min(1, max(0, (y - y0) / max(1e-3, y1 - y0)))


def sph(cx, cy, r, amb=-0.05, gain=0.5):
    def f(x, y):
        dx, dy = (x - cx) / r, (y - cy) / r
        dz = math.sqrt(max(0.0, 1 - dx * dx - dy * dy))
        n = np.array([dx, dy])
        return amb + gain * (-(n @ LIGHT) * 0.8 + dz * 0.25 - 0.1)
    return f


def cyl(p0, p1, w, amb=-0.05, gain=0.55):
    """Shading across a rod from p0 to p1 of width w: lit on the side facing the light."""
    ax = np.array(p1, float) - np.array(p0, float)
    ax /= np.linalg.norm(ax) + 1e-9
    nrm = np.array([-ax[1], ax[0]])
    if nrm @ LIGHT > 0:
        nrm = -nrm          # nrm points away from the light
    def f(x, y):
        d = (np.array([x, y]) - np.array(p0)) @ nrm / (w / 2)
        return amb - gain * d * 0.7
    return f


class Icon:
    def __init__(self, w=N, h=N):
        self.w, self.h = w, h
        self.img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        self.px = self.img.load()

    def _mask(self, draw_fn):
        m = Image.new('L', (self.w * SS, self.h * SS), 0)
        draw_fn(ImageDraw.Draw(m), SS)
        m = np.asarray(m.resize((self.w, self.h), Image.BOX), np.float32) / 255
        return m >= 0.5

    def fill(self, mask, c, kfn):
        for y, x in zip(*np.nonzero(mask)):
            self.px[int(x), int(y)] = tone(c, quant(kfn(x + 0.5, y + 0.5)))

    def poly(self, pts, c, kfn=flat()):
        self.fill(self._mask(lambda d, s: d.polygon([(x * s, y * s) for x, y in pts], fill=255)), c, kfn)

    def rect(self, x0, y0, x1, y1, c, kfn=flat()):
        self.poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], c, kfn)

    def ellipse(self, cx, cy, rx, ry, c, kfn=None):
        kfn = kfn or sph(cx, cy, max(rx, ry))
        self.fill(self._mask(lambda d, s: d.ellipse([(cx - rx) * s, (cy - ry) * s, (cx + rx) * s, (cy + ry) * s], fill=255)), c, kfn)

    def ring(self, cx, cy, r0, r1, c, kfn):
        outer = self._mask(lambda d, s: d.ellipse([(cx - r1) * s, (cy - r1) * s, (cx + r1) * s, (cy + r1) * s], fill=255))
        inner = self._mask(lambda d, s: d.ellipse([(cx - r0) * s, (cy - r0) * s, (cx + r0) * s, (cy + r0) * s], fill=255))
        self.fill(outer & ~inner, c, kfn)

    def rod(self, p0, p1, w, c, kfn=None):
        kfn = kfn or cyl(p0, p1, w)
        self.fill(self._mask(lambda d, s: (d.line([(p0[0] * s, p0[1] * s), (p1[0] * s, p1[1] * s)], fill=255, width=int(w * s)),
                                         d.ellipse([(p0[0] - w / 2) * s, (p0[1] - w / 2) * s, (p0[0] + w / 2) * s, (p0[1] + w / 2) * s], fill=255),
                                         d.ellipse([(p1[0] - w / 2) * s, (p1[1] - w / 2) * s, (p1[0] + w / 2) * s, (p1[1] + w / 2) * s], fill=255))),
                  c, kfn)

    def dot(self, x, y, c, k=0.0):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.px[int(x), int(y)] = tone(c, k) if isinstance(c, str) else c

    def hline(self, x0, x1, y, c, k=0.0):
        for x in range(int(x0), int(x1) + 1):
            self.dot(x, y, c, k)

    def clear(self, x, y):
        self.px[int(x), int(y)] = (0, 0, 0, 0)

    def done(self):
        """Outer outline, then a soft drop of shadow inside the outline at the bottom-right."""
        a = np.asarray(self.img)[:, :, 3] > 0
        out = self.img.copy()
        p = out.load()
        for y in range(self.h):
            for x in range(self.w):
                if a[y, x]:
                    continue
                if any(0 <= x + dx < self.w and 0 <= y + dy < self.h and a[y + dy, x + dx] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    p[x, y] = OUTLINE
        return out


# ------------------------------------------------------------------ the icons
def scrap_pipe():
    I = Icon()
    a, b = (8, 25), (25, 7)
    I.rod(a, b, 6, 'metal')
    I.ellipse(25.2, 6.8, 3.2, 3.2, 'metal', flat(0.25))          # open end: rim
    I.ellipse(25.4, 6.6, 1.7, 1.7, 'black', flat(-0.2))           # bore
    for (x, y) in ((12, 20), (13, 21), (17, 15), (18, 16), (16, 18), (21, 11)):
        I.dot(x, y, 'rust', 0.0)
    I.dot(12, 21, 'rust', -0.3); I.dot(18, 15, 'rust', 0.15)
    I.rod((9, 22.5), (11, 20.5), 1.3, 'metal', flat(-0.3))       # thread grooves at the far end
    return I.done()


def scrap_plank():
    I = Icon()
    pts = [(3, 15), (26, 9), (29, 14), (6, 21)]
    I.poly(pts, 'wood', vgrad(9, 21, 0.2, -0.25))
    I.poly([(6, 21), (29, 14), (29, 17), (6, 24)], 'wood', flat(-0.4))   # thickness edge
    I.poly([(3, 15), (6, 21), (6, 24), (3, 18)], 'wood', flat(-0.15))     # end grain
    for t in (0.3, 0.55, 0.78):                                            # grain
        y0 = 15 + (21 - 15) * t - 0.5
        for i in range(0, 22, 1):
            x = 4 + i + (2 if t > 0.5 else 0)
            y = y0 - i * 6 / 23 + math.sin(i * 0.7 + t * 9) * 0.4
            if (i + int(t * 10)) % 5 != 0:
                I.dot(x, y, 'wood', -0.3)
    I.dot(4, 19, 'wood', -0.45); I.dot(4, 20, 'wood', -0.45)
    I.dot(20, 13, 'black'); I.dot(21, 13, 'metal', 0.2)                    # a nail hole and a bent nail
    return I.done()


def scrap_cloth():
    I = Icon()
    I.poly([(4, 20), (10, 12), (22, 10), (28, 16), (26, 25), (8, 26)], 'white', vgrad(10, 26, 0.15, -0.3))
    I.poly([(10, 12), (22, 10), (20, 16), (9, 17)], 'white', flat(0.3))        # fold on top
    I.poly([(9, 17), (20, 16), (21, 18), (8, 19)], 'white', flat(-0.35))        # fold shadow
    for y, k in ((21, 0.0), (23, -0.2)):                                       # red stripes of the old towel
        I.hline(6, 26, y, 'red', k)
    I.hline(11, 20, 13, 'red', 0.15)
    for (x, y) in ((14, 24), (19, 22), (24, 20)):
        I.dot(x, y, 'white', -0.45)
    I.clear(27, 23); I.clear(5, 21); I.dot(7, 26, 'white', -0.3); I.dot(26, 25, 'white', -0.4)
    return I.done()


def scrap_nails():
    I = Icon()
    def nail(p0, p1, bent=None):
        if bent:
            I.rod(p0, bent, 2.3, 'steel')
            I.rod(bent, p1, 2.3, 'steel')
        else:
            I.rod(p0, p1, 2.3, 'steel')
        dx, dy = p0[0] - (bent or p1)[0], p0[1] - (bent or p1)[1]
        L = math.hypot(dx, dy)
        nx, ny = -dy / L, dx / L
        I.rod((p0[0] + nx * 3, p0[1] + ny * 3), (p0[0] - nx * 3, p0[1] - ny * 3), 2.6, 'steel', sph(p0[0], p0[1], 3, amb=0.05))   # head
        I.dot(p1[0], p1[1], 'steel', -0.3)
    nail((5, 9), (9, 28))
    nail((15.5, 4), (16.5, 26))
    nail((26, 8), (23, 27), bent=(27.5, 17))
    return I.done()


def scrap_tape():
    I = Icon()
    cx, cy = 15.5, 15
    # the side of the roll (its thickness), seen a little from above-left
    I.ring(cx + 1.2, cy + 1.2, 4.6, 11.6, 'tape', flat(-0.45))
    I.ring(cx, cy, 4.6, 11.6, 'tape', sph(cx, cy, 11.6, amb=0.0, gain=0.45))
    I.ring(cx, cy, 3.2, 5.0, 'cardboard', sph(cx, cy, 5, amb=-0.1, gain=0.6))   # cardboard core
    # the layers: a faint spiral line and a bright sheen arc
    for a in np.linspace(0, 2 * math.pi, 60):
        r = 8.3
        I.dot(cx + math.cos(a) * r - 0.5, cy + math.sin(a) * r - 0.5, 'tape', -0.3 if math.sin(a - 0.7) > -0.2 else -0.5)
    for a in np.linspace(3.5, 4.6, 10):
        I.dot(cx + math.cos(a) * 10 - 0.5, cy + math.sin(a) * 10 - 0.5, 'tape', 0.42)
    # the loose end, hanging down to the right
    I.poly([(23.5, 22.5), (26.5, 19.5), (29, 26), (26, 28)], 'tape', vgrad(19, 28, 0.1, -0.35))
    I.dot(27, 28, 'tape', -0.4)
    return I.done()


def part_wires():
    I = Icon()
    for i, (r, k) in enumerate(((10, 0.0), (8, -0.1), (6, 0.05))):
        I.ring(15, 16, r - 1.5, r, 'wire', sph(15, 16, 10, amb=k, gain=0.5))
    I.ring(15, 16, 3.5, 4.5, 'wire', flat(-0.35))
    I.rod((22, 22), (28, 27), 1.6, 'wire')                                       # tail
    I.rod((28, 27), (30, 27), 1.2, 'copper', flat(0.3))                            # bare copper end
    I.rod((7, 10), (3, 6), 1.6, 'wire'); I.rod((3, 6), (2, 4), 1.2, 'copper', flat(0.3))
    return I.done()


def part_board():
    I = Icon()
    I.rect(3, 7, 29, 26, 'pcb', vgrad(7, 26, 0.12, -0.25))
    I.rect(3, 25, 29, 27, 'pcb', flat(-0.45))
    for x in range(5, 28, 2):                                                    # gold edge pins
        I.dot(x, 26, 'gold', 0.1)
    I.rect(16, 10, 25, 17, 'black', vgrad(10, 17, 0.2, -0.2))                     # big chip
    for x in range(17, 25, 2):
        I.dot(x, 9, 'steel', 0.1); I.dot(x, 17, 'steel', -0.1)
    I.dot(17, 11, 'black', 0.45)
    I.rect(6, 18, 11, 22, 'black', flat(0.0))                                     # small chip
    I.ellipse(8.5, 12, 2.2, 2.2, 'steel')                                          # capacitor
    I.dot(8, 11, 'steel', 0.45)
    for pts in (((11, 12), (15, 12)), ((13, 20), (24, 20)), ((24, 20), (24, 23)), ((5, 9), (14, 9)), ((14, 9), (14, 12))):
        (x0, y0), (x1, y1) = pts
        for t in np.linspace(0, 1, 12):
            I.dot(round(x0 + (x1 - x0) * t), round(y0 + (y1 - y0) * t), 'pcb', 0.35)
    I.dot(26, 23, 'black'); I.dot(5, 24, 'black')                                  # burnt spots
    return I.done()


def part_battery():
    I = Icon()
    I.rect(10, 8, 22, 27, 'red', cyl((16, 8), (16, 27), 12, amb=0.0, gain=0.6))
    I.rect(10, 20, 22, 27, 'black', cyl((16, 20), (16, 27), 12, amb=0.0, gain=0.6))
    I.rect(10, 7, 22, 9, 'steel', cyl((16, 7), (16, 9), 12, gain=0.6))
    I.rect(13.5, 4, 18.5, 7, 'steel', cyl((16, 4), (16, 7), 5, gain=0.6))
    I.hline(10, 21, 19, 'gold', 0.1)
    I.rect(10, 26, 22, 28, 'steel', cyl((16, 26), (16, 28), 12, gain=0.6))
    I.dot(15, 12, 'white', 0.2); I.dot(16, 12, 'white', 0.2); I.dot(15, 13, 'white', 0.2)   # a "+" mark
    I.dot(14, 13, 'white', 0.2); I.dot(15, 14, 'white', 0.2)
    return I.done()


def part_tube():
    I = Icon()
    I.rect(10, 22, 22, 27, 'black', cyl((16, 22), (16, 27), 12, amb=0.05, gain=0.6))    # bakelite base
    for x in (12, 15, 18, 21):
        I.rod((x, 27), (x, 29.5), 1.2, 'steel', flat(0.1))
    I.ellipse(16, 13, 7, 10, 'glass', sph(16, 13, 9, amb=-0.15, gain=0.5))
    I.ellipse(16, 14, 3.8, 6, 'glass', flat(-0.4))                                     # the inner plates
    I.rect(14, 10, 18, 18, 'steel', flat(-0.2))
    for y in (12, 14, 16):
        I.hline(15, 17, y, 'gold', 0.4)                                                   # glowing filament
    I.dot(12, 7, 'white', 0.45); I.dot(12, 8, 'white', 0.45); I.dot(11, 10, 'white', 0.3)  # glass glint
    I.dot(16, 2.5, 'glass', -0.3)                                                          # the seal tip
    return I.done()


def valuable_medkit():
    I = Icon()
    I.rod((12, 9), (20, 9), 2.6, 'black', flat(-0.1))                                  # handle
    I.rect(4, 10, 28, 27, 'white', vgrad(10, 27, 0.2, -0.3))
    I.rect(4, 25, 28, 28, 'white', flat(-0.45))
    I.rect(4, 15, 28, 16, 'white', flat(-0.3))                                         # lid seam
    I.rect(13.5, 17, 18.5, 26, 'red', flat(0.05)); I.rect(11, 19.5, 21, 23.5, 'red', flat(0.05))
    I.hline(14, 18, 17, 'red', 0.35); I.hline(11, 13, 19, 'red', 0.35)
    I.rect(5, 11, 7, 14, 'steel', flat(0.2)); I.rect(25, 11, 27, 14, 'steel', flat(0.0))   # latches
    I.dot(24, 24, 'white', -0.5); I.dot(6, 22, 'white', -0.5)                           # scuffs
    return I.done()


def valuable_bandage():
    I = Icon()
    # a roll lying on its side: the round end faces us with the spiral, the body goes back to the right
    I.rect(13, 8, 26, 24, 'white', cyl((19, 8), (19, 24), 16, amb=0.0, gain=0.45))
    I.ellipse(26, 16, 3, 8, 'white', flat(-0.3))
    I.ellipse(13, 16, 6.5, 8, 'white', sph(13, 16, 8, amb=0.05, gain=0.35))
    for a in np.linspace(0, 4 * math.pi, 70):                                          # spiral of the layers
        r = 1.2 + a * 0.43
        I.dot(13 + math.cos(a) * r * 0.8 - 0.5, 16 + math.sin(a) * r - 0.5, 'white', -0.3)
    I.ellipse(13, 16, 1.2, 1.4, 'white', flat(-0.55))
    I.poly([(22, 23), (26, 22), (28, 28), (24, 29)], 'white', vgrad(22, 29, 0.05, -0.3))  # the loose end
    for x in range(15, 25, 3):
        I.dot(x, 10, 'white', -0.15)
    return I.done()


def valuable_can():
    I = Icon()
    I.rect(8, 9, 24, 26, 'steel', cyl((16, 9), (16, 26), 16, amb=0.0, gain=0.6))
    I.rect(8, 12, 24, 23, 'label', cyl((16, 12), (16, 23), 16, amb=0.0, gain=0.55))
    I.rect(8, 15, 24, 20, 'red', cyl((16, 15), (16, 20), 16, amb=0.0, gain=0.55))
    I.ellipse(16, 17.5, 3, 2, 'label', flat(0.2))                                       # a cow's head, roughly
    I.dot(14, 16, 'label', 0.2); I.dot(18, 16, 'label', 0.2)
    I.ellipse(16, 9, 8, 2.6, 'steel', flat(0.3))                                         # lid
    I.ellipse(16, 9, 6, 1.7, 'steel', flat(0.05))
    I.ellipse(16, 26, 8, 2, 'steel', flat(-0.4))
    I.hline(8, 23, 24, 'steel', -0.25); I.hline(8, 23, 11, 'steel', -0.2)
    I.dot(22, 13, 'rust'); I.dot(21, 24, 'rust', -0.2)
    return I.done()


def valuable_matches():
    I = Icon()
    # the box half open: the tray slid out to the right with the matches in it
    I.rect(4, 13, 21, 25, 'gold', vgrad(13, 25, 0.15, -0.3))
    I.rect(4, 23, 21, 26, 'gold', flat(-0.45))
    I.rect(5, 15, 20, 22, 'red', flat(0.0))
    I.rect(7, 16, 18, 21, 'label', flat(0.15)); I.ellipse(12.5, 18.5, 2.5, 2, 'red', flat(0.1))
    I.rect(4, 20.5, 21, 21.5, 'black', flat(0.0))                                         # striker
    I.rect(21, 15, 29, 26, 'cardboard', vgrad(15, 26, 0.1, -0.35))                         # tray
    I.rect(22, 16, 28, 18, 'cardboard', flat(-0.5))
    for i, x in enumerate((22.5, 24.5, 26.5)):
        I.rod((x, 17), (x - 1 + i, 9 + i), 1.2, 'wood', flat(0.25))
        I.ellipse(x - 1 + i, 8.5 + i, 1.4, 1.6, 'red', sph(x - 1 + i, 8.5 + i, 1.6))
    return I.done()


def basement_key():
    I = Icon()
    I.ring(9, 11, 3, 6, 'gold', sph(9, 11, 6, amb=0.0, gain=0.6))
    I.rect(13, 13.5, 20, 17.5, 'tape', cyl((13, 15.5), (20, 15.5), 4))                     # blue tape round the stem
    I.hline(15, 15, 14, 'tape', 0.4); I.dot(17, 17, 'tape', -0.45)
    I.rod((19, 15.5), (28, 15.5), 2.6, 'gold')
    I.rect(23, 16.5, 25, 21, 'gold', flat(-0.05)); I.rect(26, 16.5, 28, 20, 'gold', flat(-0.15))  # teeth
    I.dot(24, 18, 'gold', -0.4)
    I.dot(6, 8, 'white', 0.45)
    return I.done()


def shovel():
    I = Icon()
    I.rod((24, 5), (13, 18), 2.8, 'wood')                                               # handle
    I.rod((22.5, 4), (27, 7.5), 2.2, 'wood', flat(0.1))                                   # D grip crossbar
    I.rod((12, 17), (16, 21), 2.2, 'steel', flat(-0.1))                                   # collar
    I.poly([(8, 18), (14, 23), (9, 29), (4, 28), (3, 23)], 'steel', sph(7, 23, 7, amb=0.05, gain=0.5))
    I.rod((10, 21), (5, 26), 1, 'steel', flat(0.35))                                      # sheen
    I.dot(4, 28, 'rust'); I.dot(9, 28, 'rust', -0.2); I.dot(5, 27, 'floor', -0.2)          # a bit of earth
    return I.done()


def backpack():
    I = Icon()
    I.rod((11, 7), (21, 7), 2.4, 'pack_s', flat(-0.1))                                    # top handle
    I.poly([(6, 10), (26, 10), (28, 27), (4, 27)], 'pack', vgrad(10, 27, 0.15, -0.3))
    I.poly([(6, 10), (26, 10), (26, 16), (6, 16)], 'pack', flat(0.25))                    # flap
    I.hline(6, 26, 16, 'pack', -0.45)
    I.rect(9, 19, 23, 25, 'pack', flat(-0.15))                                            # front pocket
    I.hline(9, 23, 19, 'pack', 0.3)
    I.rect(14.5, 14, 17.5, 18, 'steel', flat(0.2))                                        # buckle
    I.rect(4, 26, 28, 28, 'pack', flat(-0.5))
    return I.done()


def knife():
    I = Icon()
    # a kitchen knife pointing up-right: wooden handle with brass rivets, a long steel blade
    I.poly([(12, 19), (27, 4), (29, 5), (16, 22)], 'steel', flat(0.05))
    I.poly([(12, 19), (27, 4), (26, 7), (14, 20.5)], 'steel', flat(0.38))                # bevel catches light
    I.dot(28, 4, 'steel', 0.45)
    I.rod((5, 26), (12, 19.5), 3.6, 'wood_s')
    I.rod((11.5, 18), (15, 21.5), 1.6, 'steel', flat(-0.15))                               # bolster
    I.dot(7, 24, 'gold', 0.3); I.dot(9.5, 21.5, 'gold', 0.3)
    I.dot(20, 13, 'rust', -0.1)
    return I.done()


def backpack_kids():
    """Nora's school backpack from the kids room: faded red, a blue flap with a yellow star, a reflector strip."""
    I = Icon()
    I.rod((12, 6.5), (20, 6.5), 2.2, 'blue', flat(-0.15))                                   # top loop
    I.poly([(7, 9), (25, 9), (27, 13), (27, 27), (5, 27), (5, 13)], 'red', vgrad(9, 27, 0.2, -0.35))
    I.rect(4, 14, 6, 25, 'red', flat(-0.45)); I.rect(26, 14, 28, 25, 'red', flat(-0.4))    # side pockets
    I.poly([(7, 9), (25, 9), (26.5, 12), (25, 19), (7, 19), (5.5, 12)], 'blue', vgrad(9, 19, 0.3, -0.15))  # flap
    I.hline(8, 24, 19, 'blue', -0.5)
    cx, cy = 16, 13.5                                                                       # the star on the flap
    pts = [(cx + (3.6 if k % 2 == 0 else 1.5) * math.sin(k * math.pi / 5), cy - (3.6 if k % 2 == 0 else 1.5) * math.cos(k * math.pi / 5)) for k in range(10)]
    I.poly(pts, 'gold', flat(0.3))
    I.rect(7, 22, 25, 23.6, 'white', flat(0.1))                                             # reflector strip
    I.hline(7, 25, 24, 'red', -0.5)
    I.rect(14.5, 18, 17.5, 21, 'steel', flat(0.2))                                          # buckle
    I.rect(5, 26, 27, 28, 'red', flat(-0.55))
    I.dot(9, 10, 'white', 0.45)
    return I.done()


def shoulder_bag():
    """A canvas bag on a long strap, worn across the shoulder: a flap with a brass clasp."""
    I = Icon()
    pts = [(16 - 11 * math.cos(math.pi * k / 10), 16 - 12 * math.sin(math.pi * k / 10)) for k in range(11)]
    for p0, p1 in zip(pts, pts[1:]):                                                          # the strap: a long arch
        I.rod(p0, p1, 1.8, 'pack_s', flat(0.05))
    I.poly([(4, 15), (28, 15), (27, 27), (5, 27)], 'pack', vgrad(15, 27, 0.1, -0.35))
    I.poly([(4, 15), (28, 15), (27, 21), (16, 23), (5, 21)], 'pack', vgrad(15, 23, 0.35, 0.0))  # flap
    I.hline(5, 27, 15, 'pack', 0.45)
    I.rect(14.5, 21, 17.5, 24, 'gold', flat(0.15))                                            # clasp
    I.dot(15, 21, 'gold', 0.45)
    I.rect(5, 26, 27, 28, 'pack', flat(-0.55))
    return I.done()


PAINTERS = {
    'scrap_pipe': scrap_pipe, 'scrap_plank': scrap_plank, 'scrap_cloth': scrap_cloth, 'scrap_nails': scrap_nails,
    'scrap_tape': scrap_tape, 'part_wires': part_wires, 'part_board': part_board, 'part_battery': part_battery,
    'part_tube': part_tube, 'valuable_medkit': valuable_medkit, 'valuable_bandage': valuable_bandage,
    'valuable_can': valuable_can, 'valuable_matches': valuable_matches, 'basement_key': basement_key,
    'shovel': shovel, 'backpack': backpack, 'knife': knife, 'backpack_kids': backpack_kids,
    'shoulder_bag': shoulder_bag,
}


if __name__ == '__main__':
    imgs = [f() for f in PAINTERS.values()]
    prev = Image.new('RGBA', (len(imgs) * 36 * 4, 36 * 4), (54, 32, 31, 255))
    for i, im in enumerate(imgs):
        prev.alpha_composite(im.resize((128, 128), Image.NEAREST), (i * 144 + 8, 8))
    prev.save('/tmp/icons2x_preview.png')


# ------------------------------------------------------------------ the firewood box by the fireplace
def _log(I, x0, x1, cy, r, bark, birch=False, end_left=True):
    """A log lying across: bark body from x0 to x1, the sawn end (rings) facing us on one side."""
    I.rect(x0, cy - r, x1, cy + r, bark, cyl((x0, cy), (x1, cy), 2 * r, amb=-0.05, gain=0.5))
    if birch:
        rnd = np.random.default_rng(int(x0 * 7 + cy))
        for _ in range(int((x1 - x0) / 4)):
            x = rnd.uniform(x0 + 2, x1 - 3)
            y = cy + rnd.uniform(-r + 1, r - 1)
            I.hline(x, x + rnd.integers(1, 4), y, 'black', -0.1)
    else:
        for x in range(int(x0) + 3, int(x1) - 1, 5):
            I.dot(x, cy - r + 2, bark, -0.35); I.dot(x + 2, cy + 1, bark, -0.35)
    ex = x0 if end_left else x1
    I.ellipse(ex, cy, r * 0.62, r, 'wood_h', sph(ex, cy, r, amb=0.1, gain=0.25))
    for k in (0.62, 0.3):
        for a in np.linspace(0, 2 * math.pi, 28):
            I.dot(ex + math.cos(a) * r * 0.62 * k - 0.5, cy + math.sin(a) * r * k - 0.5, 'wood', -0.05)
    I.dot(ex - 0.5, cy - 0.5, 'wood', -0.35)
    I.dot(ex + r * 0.3, cy - r * 0.2, 'wood', -0.4)           # a crack from the core


def woodbox(opened):
    """96×120, bottom row = the floor: a family log box of planks with iron corners, birch and pine logs in it."""
    W, H = 96, 120
    I = Icon(W, H)
    top, bot = 78, H - 1
    if not opened:
        # a stack of sawn logs, their cut ends towards us, a birch log lying across the top, kindling at the side
        _log(I, 22, 70, 46, 6, 'white', birch=True, end_left=False)
        rows = ((60, (16, 30, 44, 58, 72), 7.2), (71, (10, 24, 38, 52, 66, 80), 7.2))
        rnd = np.random.default_rng(5)
        for cy, xs, r in rows:
            for cx in xs:
                rr = r + rnd.uniform(-1, 0.6)
                cyy = cy + rnd.uniform(-1, 1)
                bark = 'white' if rnd.random() < 0.3 else 'wood_s'
                I.ellipse(cx, cyy, rr, rr, bark, sph(cx, cyy, rr, amb=-0.1, gain=0.4))
                I.ellipse(cx, cyy, rr - 1.6, rr - 1.6, 'wood_h', sph(cx, cyy, rr, amb=0.12, gain=0.3))
                for k in (0.62, 0.32):
                    for a in np.linspace(0, 2 * math.pi, 32):
                        I.dot(cx + math.cos(a) * (rr - 1.6) * k - 0.5, cyy + math.sin(a) * (rr - 1.6) * k - 0.5, 'wood', -0.08)
                ang = rnd.uniform(0, 2 * math.pi)
                for t in np.linspace(0, rr - 2, 6):                                   # a drying crack from the core
                    I.dot(cx + math.cos(ang) * t - 0.5, cyy + math.sin(ang) * t - 0.5, 'wood', -0.4)
        I.rod((84, 76), (90, 40), 2.4, 'wood_h')
        I.rod((88, 76), (93, 48), 2.0, 'wood')
    else:
        I.rect(10, top - 5, 86, top, 'bg_s', flat(-0.3))                                  # the dark inside, nearly empty
        for cx in (22, 36):
            I.ellipse(cx, top - 3, 6, 6, 'wood_s', sph(cx, top - 3, 6, amb=-0.1, gain=0.4))
            I.ellipse(cx, top - 3, 4.4, 4.4, 'wood_h', sph(cx, top - 3, 6, amb=0.12, gain=0.3))
            I.dot(cx - 0.5, top - 3.5, 'wood', -0.3)
    # the box: three planks between two corner posts
    I.rect(6, top, 90, bot, 'wood', flat(0.0))
    for i in range(3):
        y0 = top + 2 + i * 13
        I.rect(10, y0, 86, y0 + 11, 'wood', vgrad(y0, y0 + 13, 0.18, -0.22))
        I.hline(10, 86, y0 + 12, 'wood_d', 0.0)
        rnd = np.random.default_rng(i + 3)
        for g in range(3):                                                               # grain
            gy = y0 + 3 + g * 3
            for x in range(12, 85):
                if math.sin(x * 0.11 + g * 2 + i) > 0.55 or rnd.random() < 0.05:
                    I.dot(x, gy + round(math.sin(x * 0.07 + g + i * 3)), 'wood', -0.25)
        I.ellipse(20 + 10 * i, y0 + 6, 1.8, 1.2, 'wood_d', flat(-0.1))                    # a knot
        for x in (13, 83):
            I.dot(x, y0 + 3, 'metal', -0.35); I.dot(x, y0 + 8, 'metal', -0.35)           # nail heads
    I.rect(6, top - 2, 90, top + 2, 'wood', flat(0.35))                                   # top rim board
    I.hline(6, 90, top + 2, 'wood', -0.45)
    for x0 in (4, 84):                                                                    # corner posts
        I.rect(x0, top - 3, x0 + 8, bot, 'wood_s', cyl((x0 + 4, top), (x0 + 4, bot), 8, amb=0.0, gain=0.45))
    for x0, x1 in ((3, 15), (81, 93)):                                                    # iron corners, top and bottom
        for y0 in (top - 3, bot - 10):
            I.rect(x0, y0, x1, y0 + 9, 'metal_s', vgrad(y0, y0 + 9, 0.2, -0.25))
            I.dot((x0 + x1) // 2, y0 + 3, 'steel', 0.4); I.dot((x0 + x1) // 2, y0 + 7, 'steel', 0.1)
            I.dot(x0 + 1, y0 + 8, 'rust', -0.1)
    # a rope handle through two holes in the middle plank
    I.ellipse(40, top + 19, 1.5, 1.5, 'black', flat(0.0)); I.ellipse(56, top + 19, 1.5, 1.5, 'black', flat(0.0))
    for t in np.linspace(0, 1, 30):
        x = 40 + 16 * t
        y = top + 19 + math.sin(t * math.pi) * 6
        I.dot(x, y, 'cardboard', 0.15 if int(t * 30) % 3 else -0.25)
        I.dot(x, y + 1, 'cardboard', -0.3)
    # a child's chalk sun on the lowest plank
    for a in np.linspace(0, 2 * math.pi, 20):
        I.dot(66 + math.cos(a) * 3.5, top + 32 + math.sin(a) * 3.5, 'paper', -0.05)
    for a in np.linspace(0, 2 * math.pi, 9)[:-1]:
        I.dot(66 + math.cos(a) * 6, top + 32 + math.sin(a) * 6, 'paper', -0.15)
    # chips and a curl of birch bark on the floor
    for (x, y, c) in ((1, bot, 'wood_h'), (2, bot, 'wood_h'), (93, bot, 'white'), (94, bot, 'white'), (95, bot - 1, 'black')):
        I.dot(x, y, c, 0.0)
    if opened:
        I.rect(60, bot - 2, 70, bot, 'white', flat(-0.1)); I.dot(63, bot - 1, 'black')
    return I.done()


# ------------------------------------------------------------------ the note by the door, pinned to the porch crate
def _sheet(I, pts, lines):
    """A sheet of paper (polygon) with a few rows of her handwriting."""
    I.poly(pts, 'paper', vgrad(min(p[1] for p in pts), max(p[1] for p in pts), 0.2, -0.15))
    rnd = np.random.default_rng(3)
    for (x0, x1, y) in lines:
        x = x0
        while x < x1:
            n = int(rnd.integers(2, 6))
            for i in range(n):
                I.dot(x + i, y + (1 if (x + i) % 3 == 0 else 0), 'black', 0.05)
            x += n + 2


def note_pinned(with_knife):
    """80×112 px (40×56 units), bottom row = the porch floor; the crate's front face is x 8..72, y 48..111.
    With the knife: the sheet is pinned to the crate by a kitchen knife driven in at an angle. Without it:
    the sheet has slid down to the floor and a slit is left in the wood."""
    I = Icon(80, 112)
    if with_knife:
        I.poly([(42, 60), (58, 61), (57, 96), (24, 95), (26, 61)], 'black', flat(-0.6))       # its shadow on the crate
        _sheet(I, [(24, 58), (55, 57), (56, 93), (22, 94)], [(27, 52, y) for y in (66, 71, 76, 81)] + [(27, 40, 87)])
        I.poly([(49, 93), (56, 93), (55, 87)], 'paper', flat(-0.35))                          # a curled corner
        I.dot(44, 89, 'black'); I.dot(45, 89, 'black'); I.dot(46, 88, 'black')                 # "— Н."
        # the knife: blade into the wood through the top of the sheet, handle out to the upper left
        I.rod((40, 61), (32, 50), 3.4, 'steel', flat(0.15))
        I.rod((39, 61), (32, 51), 1.2, 'steel', flat(0.42))
        I.rod((33, 51.5), (29.5, 47.5), 4.6, 'steel', flat(-0.15))                              # bolster
        I.rod((30, 48), (19, 34), 5.6, 'wood_d', cyl((30, 48), (19, 34), 5.6, amb=0.05, gain=0.6))
        I.dot(26, 43, 'gold', 0.3); I.dot(22, 38, 'gold', 0.3)                                 # rivets
        I.ellipse(41, 62, 1.6, 1.2, 'black', flat(-0.2))                                       # the slit it made
        return I.done()
    I.ellipse(40, 61, 1.6, 1.0, 'black', flat(-0.2))                                           # the slit in the crate
    I.hline(39, 41, 61, 'wood', -0.6)
    _sheet(I, [(26, 104), (56, 103), (60, 109), (22, 110)], [(30, 54, 106)])
    I.poly([(38, 104), (42, 104), (40, 106)], 'paper', flat(-0.4))                            # the torn hole
    return I.done()


def knife_hand():
    """52×14 px (26×7 units): the knife in her hand for a stab, handle at the left, edge down."""
    I = Icon(52, 14)
    I.rod((3, 7), (17, 7), 5.2, 'wood_d', cyl((3, 7), (17, 7), 5.2, amb=0.05, gain=0.6))
    I.dot(7, 7, 'gold', 0.3); I.dot(13, 7, 'gold', 0.3)
    I.rect(17, 3.5, 20, 10.5, 'steel', flat(-0.15))
    I.poly([(20, 4.5), (44, 5), (50, 8.5), (20, 9.5)], 'steel', flat(0.05))
    I.poly([(20, 7.5), (48, 7.6), (50, 8.5), (20, 9.5)], 'steel', flat(0.4))                    # the honed edge
    return I.done()
