"""2x renderer for rig.py (HD=2): volume shading from each part's silhouette, sunset light, selective outline.

Each part gets a 5-tone ramp made from its base colour: shadows lean to purple, lights to warm (hue shift),
so one palette colour becomes a family of related tones. The light comes from the upper right (the sunset
in the demo); the side facing it gets a warm rim. Parts in front cast a soft shadow on the parts behind.
"""
import colorsys

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

from rig import PAL, hx

SUN = np.array([.62, -.38, .68]); SUN /= np.linalg.norm(SUN)
RIM = np.array((255, 196, 120))
OUTLINE = np.array(hx(PAL['outline']))
BIG = {'outline', 'eye', 'dog_eye', 'light'}          # details that stay full 2x2 (eyes, nose, teeth)


def ramp(hexcol, n=5):
    r, g, b = [c / 255 for c in hx(hexcol)]
    h, l, s = colorsys.rgb_to_hls(r, g, b)
    out = []
    for i in range(n):
        t = (i - (n - 1) / 2) / ((n - 1) / 2)          # -1 shadow .. +1 light
        hh = h + (-0.045 if t < 0 else 0.03) * abs(t)
        if t > 0 and not (0.02 < h < 0.2):
            hh = h + (0.11 - h) * 0.12 * t
        ll = max(0, min(1, l + 0.17 * t))
        ss = max(0, min(1, s + 0.10 * (-t if t < 0 else -0.5 * t)))
        out.append(tuple(int(round(c * 255)) for c in colorsys.hls_to_rgb(hh % 1, ll, ss)))
    return out


def _nudge(img, mask, hexcol, d):
    """Moves the pixels of `mask` one tone darker (d < 0) or lighter along the colour's own ramp."""
    tgt = np.array(ramp(hexcol, 7)[1 if d < 0 else 5])
    img[mask, :3] = (img[mask, :3] * .45 + tgt * .55).astype(np.uint8)


def texture(r, img, ids):
    """Small things only 2x can show: hair strands, a zip and folds on the jacket, creases on trousers,
    laces, stitches on the backpack, fur on the dog. Driven by the part masks, so every frame gets them."""
    H, W = ids.shape
    yy, xx = np.mgrid[0:H, 0:W]
    vis = {n: ids == i for i, n in enumerate(r.order)}
    base = lambda n: PAL[r.parts[n][1][0]]
    if 'hair' in vis and vis['hair'].any():
        m = vis['hair']; top = m.nonzero()[0].min()
        wave = (xx * 3 + yy * 1.2 + 7 * np.sin(yy * .35)) % 7
        _nudge(img, m & (wave < 1), base('hair'), -1)
        _nudge(img, m & (wave > 5.6) & (yy < top + 10), base('hair'), +1)
    for n in ('torso', 'body_back'):
        m = vis.get(n)
        if m is None or not m.any():
            continue
        ys, xs = m.nonzero(); cx = int(np.percentile(xs, 70))
        zip_ = m & (xx == cx) & (yy > ys.min() + 4) & (yy < ys.max() - 3)
        _nudge(img, zip_, base(n), -1); _nudge(img, zip_ & (yy % 3 == 0), base(n), +1)
        _nudge(img, m & (((xx - yy * .6) % 9) < .8) & (yy > ys.min() + 8) & ((xx * 7 + yy * 13) % 5 < 3), base(n), -1)
    for n in ('leg_f', 'leg_b'):
        m = vis.get(n)
        if m is not None and m.any():
            _nudge(img, m & (((xx + yy * .15) % 6) < .9) & ((yy * 7 + xx) % 4 != 0), base(n), -1)
    for n in ('leg_f_boot', 'leg_b_boot'):
        m = vis.get(n)
        if m is not None and m.any():
            top = m.nonzero()[0].min()
            _nudge(img, m & (yy == top + 2) & (xx % 2 == 0), base(n), +1)
    if 'pack' in vis and vis['pack'].any():
        m = vis['pack']; ys, xs = m.nonzero()
        _nudge(img, m & ((yy == ys.max() - 3) | (xx == xs.min() + 2)) & ((xx + yy) % 2 == 0), base('pack'), +1)
    for n in ('body', 'head', 'hackles'):
        m = vis.get(n)
        if m is not None and m.any() and r.parts[n][1][0] == 'fur':
            fur = ((xx * 2 - yy * 3 + 5 * np.sin(xx * .3)) % 8) < 1
            _nudge(img, m & fur, base(n), -1)
            _nudge(img, m & (((xx * 2 - yy * 3 + 5 * np.sin(xx * .3)) % 8) > 7.2) & (yy < H * .5), base(n), +1)


def render_hd(r, sun_side=1):
    W, H, S = r.W, r.H, r.S
    ids = np.full((H, W), -1, int)
    masks = [np.array(r.parts[n][0]) > 127 for n in r.order]
    for i, m in enumerate(masks):
        ids[m] = i
    img = np.zeros((H, W, 4), np.uint8)
    L = SUN.copy(); L[0] *= sun_side
    front = np.zeros((H, W), bool)
    fronts = [None] * len(masks)
    for i in range(len(masks) - 1, -1, -1):      # what lies in front of each part
        fronts[i] = front.copy(); front |= masks[i]
    for i, n in enumerate(r.order):
        vis = ids == i
        if not vis.any():
            continue
        rp = np.array(ramp(PAL[r.parts[n][1][0]]))
        sm = ndi.gaussian_filter(masks[i].astype(float), 1.1 * S)
        gy, gx = np.gradient(sm)
        nx, ny = -gx * 4, -gy * 4
        k = np.maximum(1, np.sqrt(nx ** 2 + ny ** 2)); nx, ny = nx / k, ny / k
        nz = np.sqrt(np.clip(1 - nx ** 2 - ny ** 2, 0, 1))
        I = nx * L[0] + ny * L[1] + nz * L[2]
        occ = ndi.gaussian_filter(fronts[i].astype(float), .8 * S)
        I = I - 0.55 * occ * (~fronts[i])
        lvl = np.clip(np.digitize(I, [.05, .35, .62, .86]), 0, 4)
        if r.parts[n][2] == 'flat':
            lvl = np.full_like(lvl, 2)
        img[vis, :3] = rp[lvl[vis]]; img[vis, 3] = 255
    alpha = ids >= 0
    texture(r, img, ids)
    # warm rim on the sun side
    edge = alpha & ~np.roll(alpha, -sun_side * S, axis=1) & (np.arange(H)[:, None] < H * .9)
    img[edge, :3] = (img[edge, :3] * .45 + RIM * .55).astype(np.uint8)
    # 1x details: eyes and teeth stay 2x2, shading marks become thin 1px strokes
    for x, y, role in r.details:
        X, Y = int(round(x * S)), int(round(y * S))
        if not (0 <= X < W and 0 <= Y < H) or not alpha[Y, X]:
            continue
        if role in BIG:
            c = OUTLINE if role in ('outline', 'eye') else np.array(hx(PAL[role]))
            img[Y:Y + S, X:X + S, :3] = c
        else:
            c = np.array(hx(PAL[role]))
            img[Y:Y + S, X + S - 1, :3] = (img[Y:Y + S, X + S - 1, :3] * .35 + c * .65).astype(np.uint8)
    # catch-light in dark eyes (an outline detail with skin around it)
    face = r.order.index('face') if 'face' in r.order else -1
    if face >= 0:
        fm = ids == face
        for x, y, role in r.details:
            X, Y = int(round(x * S)), int(round(y * S))
            if role == 'outline' and 0 <= X + 1 < W and 0 <= Y < H and fm[Y, min(W - 1, X + S)]:
                img[Y, X + 1, :3] = (236, 226, 210)
                break
    # selective outline: dark, tinted by the colour inside, lighter on the lit side
    out = ndi.binary_dilation(alpha, np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]])) & ~alpha
    ys, xs = np.nonzero(out)
    for y, x in zip(ys, xs):
        nb = [(y + dy, x + dx) for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0))
              if 0 <= y + dy < H and 0 <= x + dx < W and alpha[y + dy, x + dx]]
        c = np.mean([img[p][:3] for p in nb], axis=0)
        lit = any(p[1] - x == -sun_side for p in nb) and y < H * .85
        img[y, x, :3] = (OUTLINE * .45 + c * .55) if lit else (OUTLINE * .72 + c * .28)
        img[y, x, 3] = 255
    return Image.fromarray(img, 'RGBA')
