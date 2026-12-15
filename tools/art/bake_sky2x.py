"""Sky and distant city at 2× density (style "Ржавый закат", wider palette).

Run:  python3 tools/art/bake_sky2x.py [level-name]      (default: start; needs numpy)
Writes src/assets/levels/<level>/:
  sky@2x.png        3200x1800 sunset sky: 11 hue-shifted bands, clouds lit from below, the sun and its glow
  city_far@2x.png   far skyline, 3200 wide, tiles horizontally: pale with haze (aerial perspective), 1 lit window
  city_near@2x.png  near ruins, 3200 wide, tiles horizontally: darker, broken tops, 3 lit windows
                    (Ваня: a few lit windows per screen at most, so it feels like people still live there)

`@2x` in a file name tells the game that the picture has 2 pixels per world unit (src/scenes/art/hd.ts).
Same seed -> same picture.
"""
import colorsys
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
LEVEL = sys.argv[1] if len(sys.argv) > 1 else 'start'
W, H = 3200, 1800
SUN = (2360, 1200)          # same place as the old 1x sun (1180, 600)
BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16


def C(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32)


def bayer(h, w):
    yy, xx = np.mgrid[0:h, 0:w]
    return BAYER[yy % 4, xx % 4]


def noise1(n, scale, seed):
    """Smooth 1D value noise, wraps around n (so skylines and clouds tile)."""
    k = max(2, round(n / scale))
    r = np.random.default_rng(seed).random(k)
    x = np.arange(n) * k / n
    i = x.astype(int) % k
    f = x - np.floor(x)
    f = f * f * (3 - 2 * f)
    return r[i] * (1 - f) + r[(i + 1) % k] * f


def shade(c, k):
    """Lighter (k > 0) or darker (k < 0) along a hue-shifted ramp: shadows lean purple, lights lean warm."""
    r, g, b = (c / 255).tolist()
    h, l, s = colorsys.rgb_to_hls(r, g, b)
    h = (h + (0.03 * k if k < 0 else -0.02 * k)) % 1
    l = min(1, max(0, l + 0.12 * k))
    return np.array(colorsys.hls_to_rgb(h, l, s), np.float32) * 255


# ------------------------------------------------------------------ sky
STOPS = [(0, '#241a3a'), (.12, '#3a2148'), (.24, '#5c2a52'), (.36, '#7e3250'), (.47, '#a3404a'),
         (.57, '#c4553f'), (.66, '#dd6f3c'), (.74, '#ec8a4a'), (.81, '#f4a656'), (.88, '#f8c46c'), (1, '#fbe0a0')]
HORIZON = 1500              # brightest row, as in the 1x sky (750)


def sky():
    B = bayer(H, W)
    yy, xx = np.mgrid[0:H, 0:W]
    bands = 48
    t = np.clip(yy / HORIZON + (B - .5) / bands, 0, 1)
    t = np.floor(t * bands) / bands
    img = np.zeros((H, W, 3), np.float32)
    for (a, ca), (b, cb) in zip(STOPS, STOPS[1:]):
        m = (t >= a) & (t <= b)
        k = ((t - a) / (b - a))[m][:, None]
        img[m] = C(ca) + (C(cb) - C(ca)) * k
    # warm glow around the sun, in a few dithered rings
    d = np.hypot((xx - SUN[0]) / 1.6, yy - SUN[1])
    glow = np.clip(1 - d / 950, 0, 1) ** 2
    glow = np.floor((glow + (B - .5) / 10) * 10) / 10
    img += glow[..., None] * (C('#ffe6a8') - img) * .5
    # clouds: long stratus banks, dark tops, lit undersides
    for cy, th, seed, col, lit in ((260, 120, 1, '#4a2450', '#9a4866'), (430, 110, 2, '#6a2e55', '#cc685e'),
                                   (610, 84, 3, '#8e404f', '#ec925e'), (780, 56, 4, '#b4543f', '#ffc07a'),
                                   (930, 30, 5, '#cc683c', '#ffdc9c')):
        n = noise1(W, 700, seed) * .6 + noise1(W, 180, seed + 10) * .3 + noise1(W, 40, seed + 20) * .1
        thick = np.clip((n - .42) * 2.2, 0, 1) * th
        top, bot = cy - thick * .6, cy + thick * .4
        m = (yy >= top[None, :]) & (yy <= bot[None, :]) & (thick[None, :] > 2)
        under = m & (yy >= (bot - np.maximum(2, thick * .28))[None, :])
        mid = m & ~under & (yy >= (bot - np.maximum(3, thick * .5))[None, :]) & (B > .5)
        img[m] = C(col)
        img[mid] = (C(col) + C(lit)) / 2
        img[under] = C(lit)
        img[m & ~np.roll(m, 1, 0)] = shade(C(col), .6)
    # faint rays from the sun
    ang = np.arctan2(yy - SUN[1], xx - SUN[0])
    rays = (np.sin(ang * 23) * .5 + .5) * (np.sin(ang * 7 + 1) * .5 + .5)
    rays = np.clip(rays - .55, 0, 1) * 2 * np.clip(1 - np.hypot(xx - SUN[0], yy - SUN[1]) / 1900, 0, 1)
    rays = np.floor((rays + (B - .5) / 4) * 4) / 4 * .16
    img += rays[..., None] * (C('#ffd8a0') - img)
    # the sun
    d0 = np.hypot(xx - SUN[0], yy - SUN[1])
    img[d0 < 104] = C('#fbe0a0')
    img[d0 < 88] = C('#fff2c8')
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), 'RGB').convert('RGBA')


# ------------------------------------------------------------------ skylines (wrap horizontally)
def skyline(seed, height, base, hmin, hmax, wmin, wmax, col, win, rim, lit, visible_to, haze=None):
    """Buildings stand on `base` and go down to the bottom of the strip. `lit` windows glow, each on a tall
    building above `visible_to` (where the ground in front starts to cover the strip), spread along the width."""
    rnd = random.Random(seed)
    img = np.zeros((height, W, 4), np.float32)
    top = np.full(W, height, int)
    towers = []
    x = 0
    while x < W:
        bw, bh = rnd.randint(wmin, wmax), rnd.randint(hmin, hmax)
        prof = np.full(bw, base - bh)
        r = rnd.random()
        if r < .4:                                  # broken, stepped top
            k = rnd.randint(2, 4)
            cuts = sorted(rnd.sample(range(1, bw), k - 1)) if bw > k else []
            edges = [0] + cuts + [bw]
            for a, b in zip(edges, edges[1:]):
                prof[a:b] += rnd.randint(0, max(1, bh // 4))
        elif r < .55:                               # a bite out of the roof
            a = rnd.randint(0, bw // 2)
            for i in range(bw // 2):
                prof[min(bw - 1, a + i)] += int(min(i, bw // 2 - i) * 1.4)
        if rnd.random() < .3:                       # antenna, crane or water tank
            ax = rnd.randint(4, max(5, bw - 6))
            if rnd.random() < .6:
                prof[ax:ax + 2] -= rnd.randint(20, 56)
            else:
                prof[ax:ax + 12] -= 14
        tint = 1 + rnd.uniform(-.07, .07)
        for i in range(bw):
            col_x = (x + i) % W
            top[col_x] = min(top[col_x], prof[i])
        towers.append((x, bw, prof, tint))
        x += bw + rnd.randint(-8, 8)
    # body colours, per building tint, sun-side rim
    for x0, bw, prof, tint in towers:
        for i in range(bw):
            cx = (x0 + i) % W
            t = max(0, int(prof[i]))
            img[t:, cx, :3] = np.clip(C(col) * tint, 0, 255)
            img[t:, cx, 3] = 255
            if i >= bw - 3:
                img[t:, cx, :3] = np.clip(C(col) * tint * 1.18 + C(rim) * .1, 0, 255)
            img[t:t + 2, cx, :3] = C(rim)
    # window grids (dark, empty)
    for x0, bw, prof, tint in towers:
        if rnd.random() < .35 or bw < 24:
            continue
        py, px = rnd.randint(16, 22), rnd.randint(10, 14)
        for wy in range(int(prof.max()) + 14, height - 6, py):
            for wx in range(x0 + 6, x0 + bw - 8, px):
                if rnd.random() < .75:
                    for dx in range(4):
                        img[wy:wy + 6, (wx + dx) % W, :3] = C(win)
    # lit windows
    for i in range(lit):
        want = W * (i + .5) / lit
        tall = [t for t in towers if t[2].min() + 30 < visible_to and t[1] >= 28 and t[0] + t[1] < W]
        x0, bw, prof, _ = min(tall, key=lambda t: abs(t[0] + t[1] / 2 - want))
        towers.remove(next(t for t in towers if t[0] == x0))
        wx = x0 + rnd.randint(6, bw - 16)
        wy = rnd.randint(int(prof.max()) + 16, max(int(prof.max()) + 17, visible_to - 24))
        img[wy - 4:wy + 18, wx - 4:wx + 14, :3] = img[wy - 4:wy + 18, wx - 4:wx + 14, :3] * .5 + C('#ec8a4a') * .5
        img[wy:wy + 14, wx:wx + 10, :3] = C('#f8c46c')
        img[wy + 2:wy + 7, wx + 2:wx + 8, :3] = C('#fff0b8')
        img[wy + 8, wx:wx + 10, :3] = C(col)
        img[wy:wy + 14, wx + 6, :3] = C(col)
    if haze is not None:                            # lower part fades into the warm haze
        yy = np.arange(height)[:, None]
        k = np.clip((yy - (base - 60)) / 220, 0, .45)
        k = np.floor((k + (bayer(height, W) - .5) / 8) * 8) / 8
        img[..., :3] = img[..., :3] * (1 - k[..., None]) + C(haze) * k[..., None]
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), 'RGBA')


out = ROOT / f'src/assets/levels/{LEVEL}'
out.mkdir(exist_ok=True)
sky().save(out / 'sky@2x.png')
skyline(11, 840, 400, 140, 400, 40, 112, '#9c4c62', '#a85a6a', '#d47a6a', 1, 380, haze='#e08a64') \
    .save(out / 'city_far@2x.png')
skyline(12, 600, 200, 60, 280, 32, 84, '#4e2440', '#5a2c4a', '#c0603e', 3, 148).save(out / 'city_near@2x.png')
print('baked sky@2x, city_far@2x, city_near@2x')
