"""Doubles the density of a baked picture (1 px per world unit -> 2 px), adding the detail a plain 2× zoom lacks.

Used by the bake scripts: they still lay a scene out in world units, then `save_hd(img, path)` writes `name@2x.png`
(the game scales `@2x` art down by 2, see src/scenes/art/hd.ts). Three passes on the 2× grid:

1. Edge smoothing (Scale2x / EPX): diagonal edges (cracks, curtains, boards, roofs, ivy) become half-pixel steps
   instead of 2×2 staircases. Flat areas and straight edges are untouched.
2. Half-pixel bevels: where a surface meets a darker one or an opening (mortar, frame, plank gap, a cut-out
   window), its outer half-pixel row catches the sunset light (top and right edges, warm) or falls into shade
   (bottom and left edges). Bricks, planks, frames and furniture get a lit lip and a shadowed underside.
3. Material: a faint per-pixel grain everywhere; wood (browns) gets long streaks of grain along the planks,
   brick and plaster (reds, pale warm greys) get small pits and specks, so they read as material, not fills.

The passes only touch pixels near a change of colour (1, 2) or vary them by a few percent (3), so the colours and
the shapes of the 1× picture are kept: an artist can still repaint the 1× layout and re-run the bake.
"""
from pathlib import Path

import numpy as np
from PIL import Image

LIGHT = np.array([1.13, 1.08, 0.98])    # warm lift on edges facing the sun (top, right)
SHADE = np.array([0.80, 0.80, 0.86])    # cool shade on edges facing away (bottom, left)
EDGE = 22                               # luminance step (0..255) that counts as an edge
GRAIN = 0.035


def _shift(a, dy, dx):
    """a[y+dy, x+dx], edges repeated."""
    h, w = a.shape[:2]
    ys = np.clip(np.arange(h) + dy, 0, h - 1)
    xs = np.clip(np.arange(w) + dx, 0, w - 1)
    return a[ys][:, xs]


def _eq(p, q):
    return np.all(p == q, axis=-1)


def scale2x(src):
    """EPX on an RGBA array (H, W, 4) -> (2H, 2W, 4)."""
    P = src
    A, B, C, D = _shift(P, -1, 0), _shift(P, 0, 1), _shift(P, 0, -1), _shift(P, 1, 0)   # up, right, left, down
    ca, ab, bd, dc = _eq(C, A), _eq(A, B), _eq(B, D), _eq(D, C)
    cd, ac = _eq(C, D), _eq(A, C)
    e0 = np.where((ca & ~_eq(C, D) & ~ab)[..., None], C, P)
    e1 = np.where((ab & ~_eq(A, C) & ~bd)[..., None], A, P)
    e2 = np.where((dc & ~bd & ~ac)[..., None], D, P)
    e3 = np.where((bd & ~_eq(B, A) & ~cd)[..., None], B, P)
    h, w = P.shape[:2]
    out = np.empty((h * 2, w * 2, 4), P.dtype)
    out[0::2, 0::2], out[0::2, 1::2], out[1::2, 0::2], out[1::2, 1::2] = e0, e1, e2, e3
    return out


def _lum(a):
    rgb = a[..., :3].astype(np.float32)
    return (rgb @ np.array([0.299, 0.587, 0.114], np.float32)) * (a[..., 3] > 0)


def _hsv(rgb):
    """Hue in degrees, saturation and value in 0..1."""
    r, g, b = (rgb[..., i] / 255 for i in range(3))
    mx, mn = np.maximum(np.maximum(r, g), b), np.minimum(np.minimum(r, g), b)
    d = mx - mn + 1e-6
    hue = np.where(mx == r, (g - b) / d % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return hue, d / (mx + 1e-6), mx


def _smear_x(a, n):
    """Running mean over n pixels along x: random noise becomes long thin streaks."""
    c = np.cumsum(np.pad(a, ((0, 0), (n, 0))), axis=1)
    return (c[:, n:] - c[:, :-n]) / n * np.sqrt(n)


def hd(img, seed=7, bevel=True, grain=True, pits=True):
    """A 1× RGBA picture -> its 2× version (a new PIL image)."""
    src = np.asarray(img.convert('RGBA'))
    big = scale2x(src).astype(np.float32)
    h, w = src.shape[:2]
    if bevel:
        L = _lum(src)
        opaque = src[..., 3] > 0

        def drop(dy, dx):
            """The neighbour on that side is an opening or clearly darker: this pixel has an edge there."""
            n_op = _shift(opaque, dy, dx)
            n_l = _shift(L, dy, dx)
            return opaque & (~n_op | (L - n_l > EDGE))

        mul = np.ones((h * 2, w * 2, 3), np.float32)
        up, right, down, left = drop(-1, 0), drop(0, 1), drop(1, 0), drop(0, -1)
        # each 1× pixel is 2×2 here: lit half-rows on its top/right, shaded on its bottom/left
        for mask, ys, xs, k in ((up, 0, slice(None), LIGHT), (right, slice(None), 1, LIGHT),
                                (down, 1, slice(None), SHADE), (left, slice(None), 0, SHADE)):
            m = np.repeat(np.repeat(mask, 2, 0), 2, 1)
            sub = np.zeros((h * 2, w * 2), bool)
            if isinstance(ys, int):
                sub[ys::2, :] = True
            else:
                sub[:, xs::2] = True
            sel = m & sub
            mul[sel] *= k
        big[..., :3] *= mul
    if grain:
        rng = np.random.default_rng(seed)
        H, W = h * 2, w * 2
        n = rng.uniform(-1, 1, (H, W)).astype(np.float32)
        k = 1 + GRAIN * n
        hue, sat, val = _hsv(big[..., :3])
        # wood: browns -> streaks along x (noise smeared over 12 px, varying per row)
        wood = (hue > 18) & (hue < 48) & (sat > 0.25) & (val > 0.18) & (val < 0.75)
        streak = _smear_x(rng.uniform(-1, 1, (H, W)).astype(np.float32), 12)
        k += np.where(wood, 0.09 * streak / (np.abs(streak).max() + 1e-6), 0)
        # brick and plaster: pits (darker specks) and a few pale grains
        stone = (((hue < 20) | (hue > 345)) & (sat > 0.4) & (val > 0.45) | (sat < 0.3) & (val > 0.5) & (hue < 45)) & pits
        r = rng.random((H, W))
        k = np.where(stone & (r < 0.025), k * 0.88, k)
        k = np.where(stone & (r > 0.985), k * 1.08, k)
        big[..., :3] *= k[..., None]
    out = np.clip(big + 0.5, 0, 255).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def save_hd(img, path, **kw):
    """Writes `<name>@2x.png` next to `path` (`.../facade.png` -> `.../facade@2x.png`) and removes the old 1× file."""
    path = Path(path)
    out = path.with_name(f'{path.stem}@2x{path.suffix}')
    hd(img, **kw).save(out)
    if path.exists():
        path.unlink()
    return out


def save_hd_tiles(img, path, tile=2048, keep_1x=False, **kw):
    """Like save_hd, but cut into columns `tile` world units wide: `name@2x-0.png`, `name@2x-1.png`, ...
    (a 2× picture of a long level is wider than the textures phones and many GPUs accept: keep each <= 4096 px)."""
    path = Path(path)
    for old in path.parent.glob(f'{path.stem}@2x-*{path.suffix}'):
        old.unlink()
    big = hd(img, **kw)
    outs = []
    for i, x in enumerate(range(0, img.width, tile)):
        out = path.with_name(f'{path.stem}@2x-{i}{path.suffix}')
        big.crop((x * 2, 0, min(img.width, x + tile) * 2, big.height)).save(out)
        outs.append(out)
    if not keep_1x and path.exists():
        path.unlink()
    return outs


if __name__ == '__main__':
    import sys
    for p in sys.argv[1:]:
        hd(Image.open(p)).save(Path(p).with_name(Path(p).stem + '@2x-preview.png'))
