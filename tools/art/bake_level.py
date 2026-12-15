"""Paints a Tiled level into seamless pixel art (style "Ржавый закат", 64 px heroine scale).

Run:  python3 tools/art/bake_level.py [level-name]      (default: start)
Reads: src/assets/levels/<level>.json  (tile property `material` says what to paint)
Writes src/assets/levels/<level>/:
  world.png     everything the hero stands on and walks past, level-sized, transparent sky and windows
  sky.png       1600x900 sunset sky with the sun (does not scroll)
  city_far.png  far skyline, tiles horizontally (scrolls slowly)
  city_near.png near ruins, tiles horizontally; only 3 lit windows (+1 far away): people still live there
  roof          background cells with material `roof` get a gable roof with a chimney (decoration)

Collisions stay on the 32 px grid, but nothing here is drawn per tile: edges are broken
with noise, soil layers follow a smooth line, and props are painted on top.
Same seed -> same picture, so re-running after a level edit only changes what moved.
"""
import json
import math
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
from palette import rgb, rgba  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
LEVEL = sys.argv[1] if len(sys.argv) > 1 else 'start'
SCREEN_W, SCREEN_H = 1600, 900

BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]


def dith(x, y, t):
    """Ordered dithering: True if this pixel takes the 'next' colour for a blend t in 0..1."""
    return t * 16 > BAYER[y % 4][x % 4] + .5


def vnoise(seed, scale):
    rnd = random.Random(seed)
    pts = [rnd.random() for _ in range(4096)]

    def f(x):
        x = x / scale
        i = math.floor(x)
        t = x - i
        t = t * t * (3 - 2 * t)
        return pts[i % 4096] * (1 - t) + pts[(i + 1) % 4096] * t
    return f


def mix(a, b, k):
    return tuple(int(a[i] + (b[i] - a[i]) * k) for i in range(3)) + (255,)


# ------------------------------------------------------------------ level
level = json.loads((ROOT / f'src/assets/levels/{LEVEL}.json').read_text())
T = level['tilewidth']
GW, GH = level['width'], level['height']
W, H = GW * T, GH * T
mat_by_gid = {}
for ts in level['tilesets']:
    for tile in ts.get('tiles', []):
        for p in tile.get('properties', []):
            if p['name'] == 'material':
                mat_by_gid[ts['firstgid'] + tile['id']] = p['value']


def grid_of(name):
    layer = next(lyr for lyr in level['layers'] if lyr['name'] == name)
    return [[mat_by_gid.get(layer['data'][y * GW + x] & 0x1FFFFFFF) for x in range(GW)] for y in range(GH)]


WORLD, BACK = grid_of('world'), grid_of('background')
# A house: inside its rectangle the `interior` layer replaces `world`, and that is what we paint here
# (the cutaway you see inside). The facade on top and the rooms' decor come from tools/art/bake_house.py.
HOUSE = next((o for o in next(lyr for lyr in level['layers'] if lyr['name'] == 'objects')['objects']
              if o.get('type') == 'house'), None)
if HOUSE and any(lyr['name'] == 'interior' for lyr in level['layers']):
    INTERIOR = grid_of('interior')
    for ty in range(GH):
        for tx in range(GW):
            cx, cy = tx * T + T // 2, ty * T + T // 2
            if HOUSE['x'] <= cx < HOUSE['x'] + HOUSE['width'] and HOUSE['y'] <= cy < HOUSE['y'] + HOUSE['height']:
                WORLD[ty][tx] = INTERIOR[ty][tx]


def cell(g, x, y):
    tx, ty = int(x) // T, int(y) // T
    if 0 <= tx < GW and 0 <= ty < GH:
        return g[ty][tx]
    return None


img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
px = img.load()
d = ImageDraw.Draw(img)
rr = random.Random(2026)


def put(x, y, role_or_rgba):
    if 0 <= x < W and 0 <= y < H:
        px[x, y] = rgba(role_or_rgba) if isinstance(role_or_rgba, str) else role_or_rgba


# ------------------------------------------------------------------ brickwork
DARK = dict(b='bg', s='bg_s', h='bg_h', m='outline')
LIT = dict(b='brick', s='brick_s', h='brick_h', m='mortar')


def brickwork(mask, x0, y0, x1, y1, fam, seed, damage=0.0):
    """Irregular courses 8 px high, bricks 14-26 px long, chipped and darkened at random."""
    rb = random.Random(seed)
    for y in range(y0 - y0 % 8, y1, 8):
        x = x0 - rb.randint(0, 20)
        while x < x1:
            bl = rb.randint(14, 26)
            kind = rb.random()
            for yy in range(y, y + 8):
                for xx in range(max(x, x0), min(x + bl, x1)):
                    if not (0 <= yy < H) or not mask(xx, yy):
                        continue
                    if yy == y + 7 or xx == x + bl - 1:
                        col = fam['m']
                    elif kind < damage:
                        col = fam['m'] if (xx + yy) % 2 else fam['s']      # missing brick
                    elif yy == y:
                        col = fam['h']
                    elif yy >= y + 5 and (xx * 7 + yy * 3) % 5 == 0:
                        col = fam['s']
                    else:
                        col = fam['b']
                    if kind > .93 and col == fam['b']:
                        col = fam['s']                                     # dark brick
                    if .88 < kind < .9 and yy == y + 1 and col == fam['b']:
                        col = fam['h']                                     # worn edge
                    px[xx, yy] = rgba(col)
            x += bl


# ------------------------------------------------------------------ back wall with windows
jy_n1, jy_n2, jx_n = vnoise(21, 9), vnoise(22, 3), vnoise(23, 1)
back_top = {}
for tx in range(GW):
    rows = [ty for ty in range(GH) if BACK[ty][tx] == 'backwall']
    if rows:
        back_top[tx] = rows[0] * T


def back_mask(x, y):
    """Back wall pixels: grid cells, with brick-course-ragged sides and a jagged ruined top."""
    course = y // 8
    jx = int((jx_n(course * 1.7) - .5) * 14)
    if cell(BACK, x + jx, y) != 'backwall':
        return False
    top = back_top.get((x + jx) // T)
    if top is not None and y < top + 40 and not cell(WORLD, x + jx, top - 1):   # open to the sky: ruined top
        jag = top + (jy_n1(x) - .5) * 26 + (jy_n2(x) - .5) * 10 + 12
        return y >= jag
    return True


xs = [tx * T for tx in back_top]
if xs:
    bx0, bx1 = min(xs) - 16, max(xs) + T + 16
    brickwork(back_mask, bx0, 0, bx1, H, DARK, 3, damage=.05)

    # windows: rectangles of empty background cells under the wall top
    windows, seen = [], set()
    for ty in range(GH):
        for tx in range(GW):
            if BACK[ty][tx] or (tx, ty) in seen or tx not in back_top or ty * T < back_top[tx]:
                continue
            x1 = tx
            while x1 + 1 < GW and not BACK[ty][x1 + 1] and (x1 + 1) in back_top and ty * T >= back_top[x1 + 1]:
                x1 += 1
            y1 = ty
            while y1 + 1 < GH and all(not BACK[y1 + 1][c] for c in range(tx, x1 + 1)):
                y1 += 1
            for yy in range(ty, y1 + 1):
                for xx in range(tx, x1 + 1):
                    seen.add((xx, yy))
            windows.append((tx * T, ty * T, (x1 + 1) * T, (y1 + 1) * T))

    for i, (wx0, wy0, wx1, wy1) in enumerate(windows):
        # sill
        d.rectangle((wx0 - 6, wy1 + 1, wx1 + 5, wy1 + 6), fill=rgba('floor'))
        d.line((wx0 - 6, wy1 + 1, wx1 + 5, wy1 + 1), fill=rgba('floor_h'))
        d.line((wx0 - 6, wy1 + 7, wx1 + 5, wy1 + 7), fill=rgba('outline'))
        for k in range(wx0 - 4, wx1 + 4, rr.randint(9, 15)):
            put(k, wy1 + 4, 'floor_s')
        # lintel shadow
        d.line((wx0, wy0 - 1, wx1 - 1, wy0 - 1), fill=rgba('outline'))
        # broken glass in a corner
        gx, gy = (wx0, wy0) if i % 2 == 0 else (wx1 - 1, wy0)
        s = -1 if i % 2 else 1
        d.polygon([(gx, gy), (gx + s * 12, gy), (gx, gy + 18)], fill=rgba('jacket_s'))
        d.line((gx + s * 2, gy + 2, gx + s * 8, gy + 2), fill=rgba('jacket_h'))
        d.line((gx + s * 1, gy + 3, gx + s * 1, gy + 10), fill=rgba('jacket_h'))
        if i == 1:   # boards nailed across
            d.line((wx0 - 8, wy0 + 26, wx1 + 8, wy0 + 50), fill=rgba('wood'), width=8)
            d.line((wx0 - 8, wy0 + 30, wx1 + 8, wy0 + 54), fill=rgba('wood_s'), width=2)
            d.line((wx0 - 8, wy0 + 22, wx1 + 8, wy0 + 46), fill=rgba('wood_h'), width=1)
            put(wx0 - 4, wy0 + 26, 'metal'); put(wx1 + 4, wy0 + 49, 'metal')
        if i == 2:   # curtain rag
            for y in range(wy0, wy0 + 64):
                for x in range(wx0, wx0 + 14 + (y - wy0) // 8):
                    put(x, y, 'scarf_s' if (x + y // 4) % 5 else 'pants_s')

    # light shafts falling from windows onto the floor
    for (wx0, wy0, wx1, wy1) in windows:
        floor_y = wy1
        while floor_y < H and cell(WORLD, (wx0 + wx1) // 2, floor_y + 1) is None:
            floor_y += 1
        for y in range(wy1 + 8, floor_y + 1):
            sh = (y - wy1) * .55
            for x in range(int(wx0 + sh), int(wx1 + sh)):
                if 0 <= x < W and back_mask(x, y) and dith(x, y, .45):
                    px[x, y] = mix(px[x, y], rgb('light'), .18)

    # plaster patches and dust
    pn = vnoise(31, 6)
    wall_top = min(back_top.values())
    for (cx, cy, r) in ((bx0 + 260, wall_top + 70, 22), (bx0 + 120, wall_top + 260, 16), (bx1 - 130, wall_top + 230, 18)):
        for y in range(cy - r, cy + r):
            for x in range(cx - r * 2, cx + r * 2):
                if 0 <= x < W and 0 <= y < H and back_mask(x, y) and \
                        ((x - cx) / 2) ** 2 + (y - cy) ** 2 < r * r * (.6 + .4 * pn(x + y)):
                    px[x, y] = rgba('bg_h' if y - cy < r * .6 else 'bg')
    for _ in range(160):
        x, y = rr.randint(bx0, bx1), rr.randint(0, H)
        if back_mask(x, y):
            put(x, y, 'bg_h' if rr.random() < .6 else 'sky2')

# ------------------------------------------------------------------ ground (earth)
def earth_cell(x, y):
    return cell(WORLD, x, y) in ('earth',)


sn1, sn2, sn3 = vnoise(1, 7), vnoise(2, 23), vnoise(3, 3)
b1, b2, b3 = vnoise(4, 80), vnoise(5, 110), vnoise(6, 26)


def surface_at(x):
    """Visible top of the earth: grid top with a little wobble, banks rounded at steps."""
    tx = x // T
    ty = next((r for r in range(GH) if WORLD[r][tx] == 'earth'), GH)
    top = ty * T
    # round off the corner where a higher column meets a lower neighbour
    for side in (-1, 1):
        nx = (tx + side)
        if 0 <= nx < GW:
            nty = next((r for r in range(GH) if WORLD[r][nx] in ('earth', 'concrete', 'rubble')), GH)
            if nty > ty and WORLD[ty][nx] is None:
                edge = (tx + (1 if side > 0 else 0)) * T
                dist = abs(edge - x)
                if dist < 12:
                    top += int((12 - dist) ** 2 / 12)
    return top + int((sn1(x) - .5) * 3 + (sn3(x) - .5) * 1.5)


def is_earth(x, y):
    if not earth_cell(x, y):
        # earth also bleeds a few px into empty cells beside a bank for a natural edge
        return False
    tx = x // T
    lx = x - tx * T
    # ragged vertical sides of banks and the ditch
    for side, near in ((-1, lx < 4), (1, lx > T - 5)):
        if near:
            nx = tx + side
            if 0 <= nx < GW and WORLD[y // T][nx] is None:
                if (sn3(y * 1.3 + tx * 17) - .5) * 8 > (lx if side < 0 else T - 1 - lx) - 2:
                    return False
    return True


SURF = [surface_at(x) for x in range(W)]
# a smoothed copy of the surface: soil layers follow it, so they flow instead of stepping with the grid
R = 90
pref = [0]
for v in SURF:
    pref.append(pref[-1] + min(v, H))
SMOOTH = [(pref[min(W, x + R)] - pref[max(0, x - R)]) / (min(W, x + R) - max(0, x - R)) for x in range(W)]
for x in range(W):
    s = SURF[x]
    sm = SMOOTH[x]
    L1 = 8 + b3(x) * 6                       # topsoil
    L2 = 44 + (b1(x) - .5) * 26              # pale clay band starts
    L3 = L2 + 10 + b3(x + 99) * 8            # clay band ends
    L4 = 120 + (b2(x) - .5) * 40             # deep dark soil
    for y in range(0, H):
        if y < s and earth_cell(x, y) and cell(WORLD, x, y - T) is None:
            continue                         # above the wobbly surface: leave empty
        if not is_earth(x, y):
            continue
        dd = y - s if y >= s else 0
        ds = y - sm                          # depth along the smooth line, so layers flow
        if dd == 0 and cell(WORLD, x, y - 1) is None:
            col = 'wood'                     # dry crust
        elif dd == 1 and cell(WORLD, x, y - 2) is None:
            col = 'wood_s'
        elif ds < L1:
            col = 'fur' if dith(x, y, .35) else 'wood_s'
        elif ds < L2:
            col = 'wood_s' if dith(x, y, max(0, 1 - (ds - L1) / 6)) else 'mortar'
        elif ds < L3:
            col = 'fur' if 2 < ds - L2 and L3 - ds > 2 else ('fur_s' if dith(x, y, .5) else 'mortar')
        elif ds < L4:
            col = 'bg_s' if dith(x, y, max(0, (ds - (L4 - 12)) / 12)) else 'mortar'
        else:
            col = 'bg_s'
        if ds > L1 and rr.random() < .012:
            col = 'floor_s'                  # grit
        px[x, y] = rgba(col)
    # dark outline on the very top edge of the earth for readability
    if is_earth(x, s) and cell(WORLD, x, s - 1) is None and s - 1 >= 0 and px[x, s - 1][3] == 0:
        px[x, s - 1] = rgba('outline')


# back soil in pits: empty pixels lower than the ground on both sides
for x in range(W):
    left = min(SURF[max(0, x - 90):x + 1])
    right = min(SURF[x:x + 91])
    level_y = max(left, right) + 4 + int((sn2(x * 2) - .5) * 10)
    for y in range(level_y, H):
        if px[x, y][3] == 0 and cell(WORLD, x, y) is None and not cell(BACK, x, y):
            px[x, y] = rgba('bg_s' if dith(x, y, .6 + .3 * min(1, (y - level_y) / 40)) else 'mortar')


def rock(cx, cy, rx, ry, keep=is_earth):
    for y in range(int(cy - ry - 2), int(cy + ry + 3)):
        for x in range(int(cx - rx - 2), int(cx + rx + 3)):
            if not (0 <= x < W and 0 <= y < H) or (keep and not keep(x, y)):
                continue
            v = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2
            if v <= 1:
                lit = (cx - x) / rx + (cy - y) / ry
                col = 'floor_h' if lit > .9 else 'floor' if lit > -.5 else 'floor_s'
                if dith(x, y, .3) and col == 'floor' and lit < 0:
                    col = 'floor_s'
                px[x, y] = rgba(col)
            elif v <= 1.3 and y >= cy - ry * .3:
                px[x, y] = rgba('outline')


for _ in range(int(W / 28)):
    x = rr.randint(0, W - 1)
    y = SURF[x] + rr.randint(40, 210)
    if y < H - 8:
        rock(x, y, rr.randint(6, 20), rr.randint(4, 11))
for _ in range(int(W / 9)):
    x = rr.randint(0, W - 1)
    y = SURF[x] + rr.randint(10, 90)
    if y < H - 2:
        rock(x, y, rr.randint(2, 4), rr.randint(1, 2))

# roots under open sky
for _ in range(int(W / 70)):
    x = rr.randint(0, W - 1)
    if cell(BACK, x, SURF[x] - 4) or cell(WORLD, x, SURF[x]) != 'earth':
        continue
    y = SURF[x] + 3
    for i in range(rr.randint(14, 36)):
        if is_earth(x, y):
            put(x, y, 'outline' if i % 4 else 'mortar')
            if i % 5 == 2:
                put(x + 1, y, 'outline')
        y += 1
        x += rr.choice((-1, 0, 0, 1))


# ------------------------------------------------------------------ buried finds (scale2x of the approved stamps)
AK = {'O': 'outline', 'l': 'light', 'g': 'jacket_h', 'G': 'jacket', 'k': 'jacket_s', 'b': 'skin_h', 'B': 'floor_h',
      'r': 'rust', 'R': 'scarf_s', 'm': 'metal', 'M': 'metal_s', 'y': 'sky1', 'p': 'pants', 'P': 'pants_s'}
ART = {
    'gem': ["...O...", "..OlO..", ".OlggO.", "OlggGGO", ".OgGkO.", "..OkO..", "...O..."],
    'skull': ["..OOOO...", ".ObbbbBO.", "ObbbbbbBO", "ObOObOOBO", "ObOObOOBO", ".ObbbbbO.", "..ObObO..", "...OOO..."],
    'bone': ["OO.........OO", "bBOOOOOOOOObO", ".ObbbbbbbbbO.", "bBOOOOOOOOObO", "OO.........OO"],
    'can': ["OOOOOO", "ORrrRO", "OrrrrO", "OyyyyO", "OrRrrO", "ORrrRO", "OOOOOO"],
    'board': ["OOOOOOOOOOOO", "OGGGGkGGGGGO", "OGmOmGGlGyGO", "OGmOmGkkkkGO", "OGGGGGGlGyGO", "OOOOOOOOOOOO",
              ".m.m.m.m.m.."],
    'pipe': ["OOOOOOOOOOOOOOOOOO", "OmmmmmmmmmmmmmmrmO", "OMMMMrMMMMMMMMMMMO", "OOOOOOOOOOOOOOOOOO"],
    'tire': ["...OOOOOO...", ".OOPPPPPPOO.", "OPPpOOOOpPPO", "OPpO....OpPO", "OPpO....OpPO", "OPPpOOOOpPPO",
             ".OOPPPPPPOO.", "...OOOOOO..."],
    'radio': ["......O.....", "......O.....", "OOOOOOOOOOOO", "OMMMMMMMMMMO", "OMOOOMmlmMMO", "OMOyOMmmmMMO",
              "OMOOOMMMMMMO", "OOOOOOOOOOOO"],
}


def scale2x(rows):
    """EPX/Scale2x: doubles a sprite and keeps diagonals smooth, so small props match the 64 px scale."""
    h, w = len(rows), len(rows[0])
    g = lambda x, y: rows[y][x] if 0 <= x < w and 0 <= y < h else '.'
    out = [[''] * (w * 2) for _ in range(h * 2)]
    for y in range(h):
        for x in range(w):
            p, a, b, c, dd = g(x, y), g(x, y - 1), g(x + 1, y), g(x - 1, y), g(x, y + 1)
            e0 = e1 = e2 = e3 = p
            if c == a and c != dd and a != b: e0 = a
            if a == b and a != c and b != dd: e1 = b
            if dd == c and dd != b and c != a: e2 = c
            if b == dd and b != a and dd != c: e3 = dd
            out[y * 2][x * 2], out[y * 2][x * 2 + 1], out[y * 2 + 1][x * 2], out[y * 2 + 1][x * 2 + 1] = e0, e1, e2, e3
    return out


def stamp(name, x, y):
    for j, r in enumerate(scale2x(ART[name])):
        for i, ch in enumerate(r):
            if ch != '.' and is_earth(x + i, y + j):
                put(x + i, y + j, AK[ch])


def sparkle(x, y):
    """Very quiet glint: four dim pixels."""
    for dx, dy in ((0, -3), (0, 3), (-3, 0), (3, 0)):
        if is_earth(x + dx, y + dy):
            put(x + dx, y + dy, 'sky1')
    put(x, y, 'light')


# Nothing under the house: the basement is there (skull, bone and the buried radio moved out from under it).
finds = [('pipe', .12, 50), ('gem', .3, 70), ('skull', .395, 56), ('bone', .375, 74), ('board', .6, 60),
         ('can', .7, 24), ('tire', .8, 120), ('gem', .9, 64), ('radio', .665, 150)]
OLD_W = 140 * T   # the spots were picked when the level ended at the pipe; the road to the hospital came later
for name, fx, depth in finds:
    x = int(OLD_W * fx)
    stamp(name, x, SURF[x] + depth)
    if name == 'gem':
        sparkle(x + 7, SURF[x] + depth + 7)

# ------------------------------------------------------------------ concrete slabs
cn = vnoise(41, 5)
for ty in range(GH):
    for tx in range(GW):
        if WORLD[ty][tx] != 'concrete':
            continue
        y0 = ty * T
        under_earth = ty + 1 < GH and WORLD[ty + 1][tx] == 'earth'
        thick = 14 if under_earth else 22
        left_open = tx == 0 or WORLD[ty][tx - 1] not in ('concrete', 'brick')
        right_open = tx == GW - 1 or WORLD[ty][tx + 1] not in ('concrete', 'brick')
        if under_earth or (ty + 1 < GH and WORLD[ty + 1][tx] == 'brick'):
            left_open = right_open = False          # a slab resting on the ground or on a wall is whole
        for x in range(tx * T, tx * T + T):
            bot = y0 + thick - int(cn(x) * 4)
            lx = x - tx * T
            top = y0
            if right_open and lx > T - 14:           # broken end
                top += int((lx - (T - 14)) * .5 + cn(x * 3) * 3)
                bot -= int((lx - (T - 14)) * .4)
            if left_open and lx < 14 and not under_earth:
                top += int((14 - lx) * .5 + cn(x * 3) * 3)
                bot -= int((14 - lx) * .4)
            for y in range(top, bot):
                col = 'floor_h' if y == top else 'floor' if y < bot - 3 else 'floor_s'
                if y == top + 1:
                    col = 'floor_s' if (x // 24) % 2 and x % 24 == 0 else 'floor'
                if (x * 13 + y * 7) % 29 == 0:
                    col = 'floor_s'
                put(x, y, col)
            put(x, bot, 'outline')
            if under_earth:
                for y in range(bot + 1, y0 + T):
                    put(x, y, 'mortar' if dith(x, y, .7) else 'bg_s')
        if right_open and not under_earth:          # rebar
            ex = tx * T + T
            d.line((ex - 2, y0 + 6, ex + 10, y0 - 2), fill=rgba('rust'))
            d.line((ex - 2, y0 + 12, ex + 8, y0 + 18), fill=rgba('rust'))
            d.line((ex - 3, y0 + 16, ex + 4, y0 + 26), fill=rgba('metal_s'))

# ------------------------------------------------------------------ lit brick walls
def lit_mask(x, y):
    if cell(WORLD, x, y) != 'brick':
        return False
    tx, ty = x // T, y // T
    if ty == 0 or WORLD[ty - 1][tx] is None:        # broken top of a wall (nothing on top of it)
        return y - ty * T >= int(sn2(x * 3) * 14 + sn1(x) * 6)
    return True


brickwork(lit_mask, 0, 0, W, H, LIT, 7, damage=.03)
for y in range(H):
    for x in range(W):
        if lit_mask(x, y):
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1)):
                if 0 <= nx < W and 0 <= ny < H and px[nx, ny][3] == 0 and not lit_mask(nx, ny):
                    px[nx, ny] = rgba('outline')

# door jambs: a brick wall that ends above the floor gets posts and a lintel beam (no collision)
for tx in range(GW):
    for ty in range(1, GH):
        if WORLD[ty - 1][tx] == 'brick' and WORLD[ty][tx] is None:
            fy = ty
            while fy < GH and WORLD[fy][tx] is None:
                fy += 1
            if fy - ty > 4:
                continue
            x0, y0, y1 = tx * T, ty * T, fy * T
            jamb = lambda x, y, x0=x0, y0=y0, y1=y1: (x0 + T - 14 <= x < x0 + T) and y0 <= y < y1
            brickwork(jamb, x0 + T - 14, y0, x0 + T, y1, LIT, 9)
            for y in range(y0, y1):
                put(x0 + T - 15, y, 'outline'); put(x0 + T, y, 'outline')
            d.rectangle((x0 - 6, y0, x0 + T + 2, y0 + 6), fill=rgba('wood_s'), outline=rgba('outline'))
            d.line((x0 - 5, y0 + 1, x0 + T + 1, y0 + 1), fill=rgba('wood'))

# ------------------------------------------------------------------ gable roof (decoration, no collision)
roof_cells = [(tx, ty) for ty in range(GH) for tx in range(GW) if BACK[ty][tx] == 'roof']
if roof_cells:
    rx0 = min(c[0] for c in roof_cells) * T
    rx1 = (max(c[0] for c in roof_cells) + 1) * T
    ry0 = min(c[1] for c in roof_cells) * T
    ry1 = (max(c[1] for c in roof_cells) + 1) * T          # eaves line = top of the slab under the roof
    peak_x = (rx0 + rx1) // 2
    BAND = 16                                              # thickness of the roof boards + shingles

    def slope_y(x):
        """Top edge of the roof at x."""
        return ry0 + (ry1 - ry0) * abs(x - peak_x) / (peak_x - rx0)

    # gable wall: dark bricks inside the triangle, with a small round attic window
    def gable(x, y):
        return rx0 + 40 <= x < rx1 - 40 and slope_y(x) + BAND - 2 <= y < ry1
    brickwork(gable, rx0, ry0, rx1, ry1, DARK, 17, damage=.04)
    wx, wy = peak_x, (ry0 + ry1) // 2 + 14
    d.ellipse((wx - 15, wy - 15, wx + 15, wy + 15), fill=rgba('floor_s'), outline=rgba('outline'))
    d.ellipse((wx - 11, wy - 11, wx + 11, wy + 11), fill=rgba('city'))
    d.line((wx - 11, wy, wx + 11, wy), fill=rgba('floor_s'), width=2)
    d.line((wx, wy - 11, wx, wy + 11), fill=rgba('floor_s'), width=2)
    put(wx - 5, wy - 6, 'sky3'); put(wx - 6, wy - 5, 'sky3')

    # chimney right above the fireplace (the `chimney` point = top of its cap, where the smoke comes out),
    # drawn before the roof so the slope covers its base
    CHIM = next((o for o in next(lyr for lyr in level['layers'] if lyr['name'] == 'objects')['objects']
                 if o.get('type') == 'chimney'), None)
    cx0 = int(CHIM['x']) - 15 if CHIM else peak_x + (rx1 - peak_x) // 2 - 10
    cx1 = cx0 + 30
    ctop = int(CHIM['y']) + 6 if CHIM else ry0 - 22
    brickwork(lambda x, y: cx0 <= x < cx1 and ctop <= y < slope_y(x) + 6, cx0, ctop, cx1, ry1, LIT, 19)
    d.rectangle((cx0 - 4, ctop - 6, cx1 + 3, ctop), fill=rgba('floor'), outline=rgba('outline'))
    d.line((cx0 - 3, ctop - 5, cx1 + 2, ctop - 5), fill=rgba('floor_h'))
    for y in range(ctop, ry1):
        if y < slope_y(cx0):
            put(cx0 - 1, y, 'outline')
        if y < slope_y(cx1):
            put(cx1, y, 'outline')

    # the two slopes: dark boards, shingle teeth on top, sunset rim light, outline
    hole = (rx0 + 300, rx0 + 352)                          # a few shingles torn off on the left slope
    for x in range(rx0 - 6, rx1 + 6):
        top = int(slope_y(x))
        teeth = 2 if (x // 9) % 2 else 0
        for y in range(top - 1, top + BAND):
            if not (0 <= x < W and 0 <= y < H):
                continue
            k = y - top
            if hole[0] <= x < hole[1] and k < BAND - 5 and x < peak_x:
                if k > 4 and (x - hole[0]) % 14 < 4:
                    put(x, y, 'wood_s')                    # bare rafter
                continue
            if k < 0:
                col = 'outline'
            elif k < 2:
                col = 'brick_h' if x < peak_x else 'brick'
            elif k == teeth + 6 or k == teeth + 11:
                col = 'outline'
            elif k < BAND - 4:
                col = 'brick_s' if dith(x, y, .25) else 'wood_d'
            elif k < BAND - 1:
                col = 'wood_s'
            else:
                col = 'outline'
            put(x, y, col)
    for (tx0, tw) in ((rx0 + 230, 34), (rx1 - 120, 26)):    # rusty tin patches
        for x in range(tx0, tx0 + tw):
            top = int(slope_y(x))
            for y in range(top + 2, top + 10):
                put(x, y, 'rust' if y == top + 2 else 'metal_s' if dith(x, y, .5) else 'rust')

# ------------------------------------------------------------------ ladders
for tx in range(GW):
    ty = 0
    while ty < GH:
        if WORLD[ty][tx] != 'ladder':
            ty += 1
            continue
        y0 = ty * T
        while ty < GH and WORLD[ty][tx] == 'ladder':
            ty += 1
        y1 = ty * T
        x0 = tx * T + 5
        x1 = tx * T + T - 8
        for y in range(y0 - 6, y1):
            for rx in (x0, x1):
                put(rx - 1, y, 'outline'); put(rx, y, 'wood_h'); put(rx + 1, y, 'wood'); put(rx + 2, y, 'wood_s')
                put(rx + 3, y, 'outline')
            if (y - y0) % 14 == 6:
                for x in range(x0 + 3, x1):
                    put(x, y, 'wood_h'); put(x, y + 1, 'wood'); put(x, y + 2, 'wood_s'); put(x, y + 3, 'outline')

# ------------------------------------------------------------------ planks
for ty in range(GH):
    tx = 0
    while tx < GW:
        if WORLD[ty][tx] != 'plank':
            tx += 1
            continue
        start = tx
        while tx < GW and WORLD[ty][tx] == 'plank':
            tx += 1
        x0, x1, y0 = start * T - 4, tx * T + 4, ty * T
        d.rectangle((x0, y0, x1, y0 + 6), fill=rgba('wood'))
        d.line((x0, y0, x1, y0), fill=rgba('wood_h'))
        d.line((x0, y0 + 5, x1, y0 + 5), fill=rgba('wood_s'))
        d.rectangle((x0 - 1, y0 - 1, x1 + 1, y0 + 7), outline=rgba('outline'))
        for k in range(x0 + 10, x1, 22):
            put(k, y0 + 2, 'wood_s'); put(k + 1, y0 + 2, 'wood_s')
        # supports down to whatever is below
        for sx in (x0 + 6, x1 - 9):
            y = y0 + 8
            while y < H and px[sx, y][3] == 0 and cell(WORLD, sx, y) in (None, 'plank') and y < y0 + 260:
                y += 1
            inside = cell(BACK, sx, y0 + 10) == 'backwall'
            if inside:   # bracket on the wall
                d.polygon([(sx, y0 + 7), (sx + 4, y0 + 7), (sx + 4, y0 + 20)], fill=rgba('metal_s'))
            else:
                d.rectangle((sx - 1, y0 + 7, sx + 4, y), fill=rgba('outline'))
                d.rectangle((sx, y0 + 7, sx + 3, y), fill=rgba('wood_s'))
                d.line((sx, y0 + 7, sx, y), fill=rgba('wood'))

# ------------------------------------------------------------------ crates
def crate(x, y):
    for yy in range(T):
        for xx in range(T):
            col = 'wood'
            if yy % 8 == 7:
                col = 'wood_s'
            elif yy % 8 == 0:
                col = 'wood_h'
            put(x + xx, y + yy, col)
    for i in range(4, 28):
        put(x + i, y + 31 - i, 'wood_d'); put(x + i, y + 30 - i, 'wood_h'); put(x + i, y + 32 - i, 'wood_s')
        put(x + i, y + 29 - i, 'wood')
    for i in range(T):
        for (xx, yy) in ((i, 1), (i, 2), (i, 3), (i, 28), (i, 29), (i, 30), (1, i), (2, i), (3, i), (28, i), (29, i), (30, i)):
            put(x + xx, y + yy, 'wood_s')
        for (xx, yy) in ((i, 0), (i, 31), (0, i), (31, i)):
            put(x + xx, y + yy, 'outline')
        if 0 < i < 31:
            put(x + i, y + 1, 'wood_h'); put(x + 1, y + i, 'wood_h')
    for (xx, yy) in ((2, 2), (29, 2), (2, 29), (29, 29)):
        put(x + xx, y + yy, 'metal')


for ty in range(GH):
    for tx in range(GW):
        if WORLD[ty][tx] == 'crate':
            crate(tx * T, ty * T)

# ------------------------------------------------------------------ rubble heaps
for ty in range(GH):
    for tx in range(GW):
        if WORLD[ty][tx] != 'rubble':
            continue
        cx0 = tx * T
        for _ in range(14):
            rock(cx0 + rr.randint(2, T - 2), ty * T + rr.randint(6, T - 4), rr.randint(4, 10), rr.randint(3, 7), keep=None)
        for _ in range(3):
            bx, by = cx0 + rr.randint(0, T - 10), ty * T + rr.randint(2, T - 8)
            d.rectangle((bx, by, bx + 10, by + 5), fill=rgba('brick'), outline=rgba('outline'))
            d.line((bx + 1, by + 1, bx + 9, by + 1), fill=rgba('brick_h'))

# ------------------------------------------------------------------ surface details outside
for x in range(W):
    s = SURF[x]
    if cell(BACK, x, s - 4) or cell(WORLD, x, s) != 'earth' or cell(WORLD, x, s - 1) is not None:
        continue
    if rr.random() < .2:
        h = rr.randint(2, 9)
        lean = rr.choice((-1, 0, 0, 1))
        for i in range(h):
            xx = x + (lean if i > h * .6 else 0)
            put(xx, s - 2 - i, 'wood_h' if i >= h - 2 else 'wood' if i > 1 else 'wood_s')
    if rr.random() < .03:
        rock(x, s - 1, rr.randint(2, 4), rr.randint(1, 2), keep=None)

# rubble spilling out of the doorway and debris on floors
for ty in range(1, GH):
    for tx in range(GW):
        if WORLD[ty][tx] in ('concrete',) and WORLD[ty - 1][tx] is None and rr.random() < .35:
            for _ in range(rr.randint(1, 4)):
                rock(tx * T + rr.randint(0, T), ty * T - 1, rr.randint(2, 5), rr.randint(1, 3), keep=None)

# utility poles and sagging wires: from the house to a pole past the pipe, then pole to pole out towards the road.
# Every wire ends on a crossarm (Ваня: a wire hanging in mid-air looked like a bug); the last pole only takes one in.
def pole(px, height, lean):
    """Draws a leaning wooden pole standing on the ground at px; returns where the wires hang on its crossarm."""
    base = SURF[px] + 6
    tp = (px + lean, max(40, base - height))
    d.line((px, base, tp[0], tp[1]), fill=rgba('outline'), width=9)
    d.line((px + 1, base, tp[0] + 1, tp[1]), fill=rgba('wood_d'), width=5)
    d.line((px - 1, base, tp[0] - 1, tp[1]), fill=rgba('wood_s'), width=1)
    d.line((tp[0] - 18, tp[1] + 14, tp[0] + 26, tp[1] + 20), fill=rgba('outline'), width=4)
    return tp


def wire(x0, y0, x1, y1, sag):
    for x in range(x0, x1 + 1):
        t = (x - x0) / max(1, x1 - x0)
        put(x, int(y0 + t * (y1 - y0) + math.sin(t * math.pi) * sag), 'outline')


outside = [x for x in range(min(W, OLD_W)) if not cell(BACK, x, SURF[x] - 4) and cell(WORLD, x, SURF[x]) == 'earth']
if outside:
    pole_x = outside[int(len(outside) * .62)]
    top = pole(pole_x, 380, 30)
    wall_x = max(xs) + T if xs else 0
    wy0 = (back_top.get(max(back_top)) if back_top else 200) + 30
    wire(wall_x, wy0, top[0], top[1] + 16, 70)
    # the next poles along the wasteland, each a little lower and leaning its own way, up to the road
    for i, (step, height, lean) in enumerate(((540, 360, -14), (520, 340, 22))):
        nx = pole_x + step
        if nx >= min(W, OLD_W) - T:
            break
        ntop = pole(nx, height, lean)
        wire(top[0] - 2, top[1] + 18, ntop[0] - 2, ntop[1] + 16, 90 - 12 * i)
        pole_x, top = nx, ntop

# ------------------------------------------------------------------ concrete pipe lying in the street
# Tiles `pipe` = its top wall (solid). Under it one empty tile: she crawls through. Drawn as a cutaway,
# like the house: a dark tube with her inside. Where earth fills the tube (it runs into a mound) it is clogged.
def paint_pipe(c0, c1, ty):
    x0, x1 = c0 * T - 6, c1 * T
    yt, yi, yf = ty * T + 4, ty * T + 21, (ty + 2) * T          # outer top, inner top (visual), floor = ground line
    yb = yf + 4                                                  # bottom wall, sunk into the ground
    open_x1 = next((c * T for c in range(c0, c1) if WORLD[ty + 1][c] is not None), c1 * T)
    for x in range(x0, min(x1, open_x1 + 10)):              # past the clog only the heap of earth is seen
        rim = x < x0 + 9                                         # the socket (bell) end is a little fatter
        top = yt - (3 if rim else 0)
        for y in range(top, yb + 1):
            inner = yi <= y < yf and x >= x0 + 9
            if inner and x < open_x1:
                k = (y - yi) / (yf - yi)
                col = 'outline' if k < .25 else 'bg_s' if k < .8 or not dith(x, y, .5) else 'mortar'
                if (x - x0) % 56 in (0, 1) and .15 < k < .85:   # ring joints on the far wall
                    col = 'mortar'
                if y >= yf - 3:
                    col = 'wood_s' if dith(x, y, .6) else 'mortar'   # silt on the bottom
            elif inner:
                col = 'wood_s' if dith(x, y, .55) else ('fur_s' if dith(x + 3, y, .4) else 'mortar')   # clogged with earth
            else:
                col = 'floor'
                if y == top or y == yb:
                    col = 'outline'
                elif y == top + 1:
                    col = 'floor_h'
                elif y in (yi - 1, yf) and x >= x0 + 9:
                    col = 'outline'
                elif y > yf:
                    col = 'floor_s'
                elif y > yi - 5 and y < yi:
                    col = 'floor_s'
                elif (x * 13 + y * 7) % 23 == 0:
                    col = 'floor_s'
                if (x - x0) % 56 in (0, 1) and not inner:
                    col = 'floor_s' if y not in (top, yb) else col
                if x in (x0, x0 + 9) and y != yb:
                    col = 'outline'
            put(x, y, col)
    for x in range(x0 + 12, x1, 37):                             # rust streaks from old fittings
        for y in range(yt + 3, yt + 3 + 3 + (x % 5)):
            put(x, y, 'rust' if y % 2 else 'brick_s')
    for x in range(x0 + 4, x1, 3):                               # dry grass along the top
        if (x * 7) % 5 < 2:
            for i in range(1 + (x * 11) % 4):
                put(x, yt - 1 - i, 'wood_h' if i else 'wood')
    # the far end disappears into the mound: a rounded heap of earth over it, flowing into the hill
    cx, hx0, hx1 = open_x1 + 18, open_x1 - 14, x1 + 46
    for x in range(hx0, hx1):
        t = (x - cx) / ((cx - hx0) if x < cx else (hx1 - cx))
        base = SURF[x] if 0 <= x < W else yf
        ytop = int(yt - 7 + (base - (yt - 7)) * min(1, t * t) + (sn1(x * 4) - .5) * 3)
        for y in range(ytop, base + 2):
            col = 'outline' if y == ytop else 'wood' if y == ytop + 1 else 'fur' if dith(x, y, .3) else 'wood_s'
            put(x, y, col)
        if (x * 7) % 9 < 2:
            for i in range(1 + (x * 5) % 5):
                put(x, ytop - 1 - i, 'wood_h' if i > 1 else 'wood')

for ty in range(GH - 1):
    tx = 0
    while tx < GW:
        if WORLD[ty][tx] != 'pipe':
            tx += 1
            continue
        start = tx
        while tx < GW and WORLD[ty][tx] == 'pipe':
            tx += 1
        paint_pipe(start, tx, ty)

out_dir = ROOT / f'src/assets/levels/{LEVEL}'
out_dir.mkdir(exist_ok=True)
img.save(out_dir / 'world.png', optimize=True)

# ------------------------------------------------------------------ sky
HORIZON = 750       # screen y where the sky is brightest
sky = Image.new('RGBA', (SCREEN_W, SCREEN_H))
sp = sky.load()
BANDS = ['city', 'sky4', 'sky3', 'sky2', 'sky1', 'sky1']
for y in range(SCREEN_H):
    t = min(len(BANDS) - 1.001, max(0, y / HORIZON * (len(BANDS) - 1)))
    i, f = int(t), t - int(t)
    for x in range(SCREEN_W):
        sp[x, y] = rgba(BANDS[i + 1] if dith(x, y, f) else BANDS[i])
sd = ImageDraw.Draw(sky)
SUN = (1180, 600)
sd.ellipse((SUN[0] - 52, SUN[1] - 52, SUN[0] + 52, SUN[1] + 52), fill=rgba('sky1'))
sd.ellipse((SUN[0] - 44, SUN[1] - 44, SUN[0] + 44, SUN[1] + 44), fill=rgba('light'))
sky.save(out_dir / 'sky.png', optimize=True)


# ------------------------------------------------------------------ skylines (wrap horizontally)
def skyline(seed, width, height, base, hmin, hmax, wmin, wmax, col, cut, lit, visible_to):
    """`lit` = how many windows glow in the whole strip (Ваня: 3-4 per screen at most, so it feels like
    a few people still live there). Each sits on a tall building, above `visible_to` (where the ground
    in front starts to cover the strip), spread evenly along the width."""
    im = Image.new('RGBA', (width, height), (0, 0, 0, 0))
    sd = ImageDraw.Draw(im)
    rnd = random.Random(seed)
    x = 0
    towers = []
    while x < width:
        bw, bh = rnd.randint(wmin, wmax), rnd.randint(hmin, hmax)
        top = base - bh
        for ox in (0, -width):
            sd.rectangle((x + ox, top, x + bw + ox, height), fill=rgba(col))
        r = rnd.random()
        for ox in (0, -width):
            if r < .3:
                sd.polygon([(x + ox, top), (x + bw + ox, top), (x + ox + rnd.randint(0, bw), top - rnd.randint(6, 18))],
                           fill=rgba(col))
            elif r < .45:
                ax = x + ox + rnd.randint(4, max(5, bw - 4))
                sd.line((ax, top, ax + rnd.randint(-4, 4), top - rnd.randint(10, 26)), fill=rgba(col), width=2)
        if .45 <= r < .62:   # a bite taken out of the roof
            bx = x + rnd.randint(0, bw // 2)
            for ox in (0, -width):
                sd.polygon([(bx + ox, top - 1), (bx + bw // 2 + ox, top - 1), (bx + bw // 3 + ox, top + rnd.randint(8, 20))],
                           fill=(0, 0, 0, 0))
        towers.append((x, top, bw))
        x += bw + rnd.randint(-4, 8)
    for i in range(lit):
        want = width * (i + .5) / lit
        tall = [t for t in towers if t[1] + 22 < visible_to and t[0] + t[2] < width and t[2] >= 14]
        bx, top, bw = min(tall, key=lambda t: abs(t[0] + t[2] / 2 - want))
        towers.remove((bx, top, bw))
        wx = bx + rnd.randint(3, bw - 10)
        wy = rnd.randint(top + 10, min(visible_to - 14, top + 30))
        sd.rectangle((wx - 2, wy - 2, wx + 7, wy + 9), fill=rgba('sky3'))       # faint glow around the frame
        sd.rectangle((wx, wy, wx + 5, wy + 7), fill=rgba('sky1'))
        sd.rectangle((wx + 1, wy + 1, wx + 4, wy + 3), fill=rgba('light'))
        sd.line((wx, wy + 4, wx + 5, wy + 4), fill=rgba(col))                    # window cross
        sd.line((wx + 3, wy, wx + 3, wy + 7), fill=rgba(col))
    return im


# Both strips are exactly one screen wide, so a screen never shows more than 3 + 1 lit windows.
skyline(11, SCREEN_W, 420, 200, 70, 200, 20, 56, 'sky4', 'sky2', 1, 190).save(out_dir / 'city_far.png', optimize=True)
skyline(12, SCREEN_W, 300, 100, 30, 140, 16, 40, 'city', 'sky3', 3, 74).save(out_dir / 'city_near.png', optimize=True)
print(f'baked {LEVEL}: world {W}x{H}, {len(windows) if xs else 0} windows')
