"""Paints the yard left of the house: picket fence with a gate hanging on one hinge, a mailbox, a dead tree
with a tyre swing, a doghouse, a dry garden bed with sunflowers, a clothesline, a child's bike and the
drainpipe from the eaves into the rain barrel.

Run:  python3 tools/art/bake_yard.py [level-name]      (default: start; after make_level_start.py)
Reads: the `yard` rectangle and the yard's `inspect` / `container` points in src/assets/levels/<level>.json
Writes src/assets/levels/<level>/yard@2x.png (2 px per world unit, see hd2x.py; the size of the `yard` rectangle, bottom edge = ground line).

The things she can search (junk heap, dustbin, barrel) are sprites from make_items.py, placed by the
game at their points; this picture is what stands behind them. Everything is placed relative to the
points in the map, so moving a point in Tiled and re-running keeps the art in step.

Light comes from the sunset on the left: left edges are lit, right edges are in shade.
Each object is drawn on its own layer and gets the 1 px dark outline of the house style.
"""
import json

import numpy as np
import math
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
from palette import rgba  # noqa: E402
from hd2x import save_hd  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
LEVEL = sys.argv[1] if len(sys.argv) > 1 else 'start'
level = json.loads((ROOT / f'src/assets/levels/{LEVEL}.json').read_text())
objects = next(lyr for lyr in level['layers'] if lyr['name'] == 'objects')['objects']
yard = next(o for o in objects if o.get('type') == 'yard')
YX, YY, YW, YH = yard['x'], yard['y'], yard['width'], yard['height']
G = YH          # ground line (local y)


def at(name):
    """Local x of a named point in the map."""
    o = next(o for o in objects if o.get('name') == name)
    return round(o['x'] - YX)


def C(c):
    if c.startswith('#'):
        s = c.lstrip('#')
        return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4)) + (255,)
    return rgba(c)


OUT = C('outline')
rnd = random.Random(21)
img = Image.new('RGBA', (YW, YH), (0, 0, 0, 0))


class Layer:
    """One object: draw on it, then `done()` outlines it and lays it onto the picture."""

    def __init__(self):
        self.im = Image.new('RGBA', (YW, YH), (0, 0, 0, 0))
        self.px = self.im.load()
        self.d = ImageDraw.Draw(self.im)

    def put(self, x, y, c):
        if 0 <= x < YW and 0 <= y < YH:
            self.px[int(x), int(y)] = C(c)

    def rect(self, x0, y0, x1, y1, c):
        self.d.rectangle((x0, y0, x1, y1), fill=C(c))

    def line(self, pts, c, w=1):
        self.d.line(pts, fill=C(c), width=w)

    def done(self, outline=True):
        im = self.im
        if outline:
            src = im.load()
            out = im.copy()
            px = out.load()
            for y in range(YH):
                for x in range(YW):
                    if src[x, y][3]:
                        continue
                    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        xx, yy = x + dx, y + dy
                        if 0 <= xx < YW and 0 <= yy < YH and src[xx, yy][3] and src[xx, yy] != OUT:
                            px[x, y] = OUT
                            break
            im = out
        img.alpha_composite(im)


# ---------------------------------------------------------------- picket fence along the back of the yard
GATE0, GATE1 = 2, 34                     # gate posts (local x)
fence = Layer()
FTOP = G - 66
for y in (FTOP + 14, FTOP + 48):         # rails, seen through the gaps
    fence.rect(GATE1, y, YW - 1, y + 4, 'wood_d')
    fence.rect(GATE1, y, YW - 1, y, 'wood_s')
x = GATE1 + 6
i = 0
while x < YW - 8:
    i += 1
    kind = rnd.random()
    if kind < .08 and i > 3:             # a missing picket: only the nail holes on the rail
        fence.put(x + 4, FTOP + 16, 'wood_d'); fence.put(x + 4, FTOP + 50, 'wood_d')
        x += 13
        continue
    h = 62 + rnd.randint(-3, 2)
    top = G - h
    if kind > .93:                       # broken short
        top = G - rnd.randint(30, 40)
    lean = rnd.choice((0, 0, 0, 0, 1, -1))
    for yy in range(top, G):
        k = (yy - top) / max(1, G - top)
        dx = round(lean * k * 3)
        for xx in range(9):
            # old grey-brown boards: they stand behind everything, so they are kept dark
            role = 'wood' if xx < 2 else 'wood_s' if xx < 6 else 'wood_d'
            if (yy * 3 + xx * 7 + i * 11) % 29 == 0:
                role = 'wood_d'                                   # grain
            if yy > G - 10 and (xx + yy) % 3 == 0:
                role = 'mortar'                                   # damp and dirt at the bottom
            fence.put(x + xx + dx, yy, role)
    if top > G - 50:                     # jagged break
        for xx in range(9):
            fence.put(x + xx, top - (xx * 5 % 4), 'wood')
    else:                                # pointed top
        for k in range(4):
            fence.rect(x + k, top - 4 + k, x + 8 - k, top - 4 + k, 'wood' if k < 2 else 'wood_s')
    # a few flecks of the old white paint
    for _ in range(rnd.randint(0, 3)):
        fence.put(x + rnd.randint(1, 7), top + rnd.randint(4, 50), '#b9a582')
    x += 13
fence.done()

# ---------------------------------------------------------------- gate posts and the gate on one hinge
gate = Layer()
for px_ in (GATE0, GATE1 - 6):
    gate.rect(px_, G - 80, px_ + 7, G - 1, 'wood_s')
    gate.rect(px_, G - 80, px_ + 1, G - 1, 'wood')
    gate.rect(px_ - 1, G - 84, px_ + 8, G - 80, 'wood_d')      # post cap
gate.done()
gate = Layer()
# the panel hangs from its top hinge on the right post, the free corner has dropped onto the ground
hx, hy = GATE1 - 7, G - 66
ang = math.radians(14)
for j in range(4):                       # four pickets of the gate
    for yy in range(0, 58):
        for xx in range(5):
            lx, ly = -(4 + j * 6 + xx), yy
            X = hx + lx * math.cos(ang) - ly * math.sin(-ang) * 0
            Y = hy + ly + (-lx) * math.sin(ang)
            gate.put(round(X), round(Y), 'wood_h' if xx == 4 else 'wood' if xx > 1 else 'wood_s')
for (y0, y1) in ((6, 9), (44, 47)):      # cross bars and the brace
    for t in range(0, 26):
        X = hx - t
        for yy in range(y0, y1):
            gate.put(X, hy + yy + t * math.sin(ang), 'wood_s')
for t in range(26):
    gate.put(hx - t, hy + 46 - t * 1.5 + t * math.sin(ang), 'wood_d')
    gate.put(hx - t, hy + 45 - t * 1.5 + t * math.sin(ang), 'wood_d')
gate.rect(hx - 1, hy + 5, hx + 2, hy + 9, 'metal_s')            # the one hinge that holds
gate.put(hx, hy + 45, 'rust'); gate.put(hx + 1, hy + 46, 'rust')  # the broken one
gate.done()

# ---------------------------------------------------------------- mailbox on a post, a newspaper sticking out
mb = Layer()
mx = at('mailbox')
mb.rect(mx - 2, G - 56, mx + 2, G - 1, 'wood_s'); mb.rect(mx - 2, G - 56, mx - 1, G - 1, 'wood')
mb.rect(mx - 12, G - 74, mx + 12, G - 57, '#5b6f8c')
mb.rect(mx - 12, G - 74, mx + 12, G - 72, '#7f8ea3')
mb.rect(mx - 12, G - 58, mx + 12, G - 57, '#3d4a63')
for yy in range(G - 71, G - 58, 4):
    mb.put(mx + 9, yy, 'rust')
mb.rect(mx + 13, G - 84, mx + 14, G - 66, 'metal_s')          # the little flag, up: there is mail
mb.rect(mx + 13, G - 84, mx + 19, G - 80, 'scarf')
mb.rect(mx - 15, G - 70, mx - 12, G - 62, '#e8d9b0')            # the paper poking out of the slot
mb.put(mx - 14, G - 68, '#b9a582'); mb.put(mx - 14, G - 65, '#b9a582')
mb.rect(mx - 6, G - 66, mx + 4, G - 64, '#e8d9b0')              # stencilled "7"
mb.done()

# ---------------------------------------------------------------- dead tree with a tyre swing
tree = Layer()
sw = at('swing')
tx0 = sw - 40                            # trunk
trunk_top = 40
for yy in range(trunk_top, G):
    k = (yy - trunk_top) / (G - trunk_top)
    w = int(6 + k * 6 + max(0, yy - (G - 18)) ** 2 / 22)          # flares out into roots at the bottom
    sway = round(math.sin(yy / 41) * 5 + math.sin(yy / 13) * 1.2)
    for xx in range(-w, w + 1):
        kx = (xx + w) / (2 * w)
        role = 'fur' if kx < .22 else 'wood_s' if kx < .7 else 'wood_d'
        if rnd.random() < .16 and 2 < xx + w < 2 * w - 1:
            role = 'wood_d' if role != 'wood_d' else 'bg_s'        # bark cracks, irregular
        if (yy - 150) ** 2 + (xx - 2) ** 2 < 10:
            role = 'bg_s'                                           # a knot hole
        tree.put(tx0 + xx + sway, yy, role)


def branch(x, y, angle, length, width):
    for s in range(length):
        bx = x + math.cos(angle) * s
        by = y - math.sin(angle) * s
        ww = max(1, width - s * width // max(1, length))
        for k in range(-ww // 2, ww - ww // 2):
            tree.put(bx, by + k, 'fur' if k < 0 else 'wood_d' if k > 1 else 'wood_s')
    return x + math.cos(angle) * length, y - math.sin(angle) * length


# the long branch the swing hangs from (right), and bare twigs
end = branch(tx0, 96, math.radians(6), sw - tx0 + 50, 9)
branch(tx0 + 2, 70, math.radians(60), 50, 5)
branch(tx0 - 3, 120, math.radians(150), 46, 6)
branch(tx0, 50, math.radians(100), 30, 4)
for (bx, by, a, l) in ((sw + 20, 94, 50, 22), (sw - 10, 92, 75, 18), (tx0 - 30, 102, 120, 16), (tx0 + 20, 34, 30, 18)):
    branch(bx, by, math.radians(a), l, 2)
tree.done()
swing = Layer()
for rx in (sw - 9, sw + 9):              # ropes
    for yy in range(92, G - 60):
        swing.put(rx + (1 if yy % 9 < 4 else 0), yy, 'wood_h' if yy % 4 else 'wood')
for xx in range(-17, 18):                # the tyre, seen a little from above
    for yy in range(-9, 10):
        dd = (xx / 17) ** 2 + (yy / 9) ** 2
        if dd <= 1:
            role = 'bg_s' if dd > .35 else None
            if role:
                if yy < -3 and dd > .55:
                    role = 'floor_s'                                  # the lit rim
                swing.put(sw + xx, G - 52 + yy, role)
swing.done()

# ---------------------------------------------------------------- doghouse, an empty broken chain
dog = Layer()
dx = at('doghouse')
dw, dh = 30, 40
for yy in range(G - dh, G):              # plank walls
    for xx in range(-dw, dw + 1):
        role = 'wood' if xx < dw // 2 else 'wood_s'
        if xx < -dw + 3:
            role = 'wood_h'
        if (yy - G) % 8 == 0:
            role = 'wood_d'
        dog.put(dx + xx, yy, role)
for k in range(22):                      # gable roof, red like the house trim
    dog.rect(dx - dw - 6 + k * 1.6, G - dh - k, dx + dw + 6 - k * 1.6, G - dh - k, 'brick' if k % 5 else 'brick_s')
dog.rect(dx - dw - 7, G - dh, dx + dw + 7, G - dh + 2, 'brick_s')
for yy in range(G - 30, G):              # arched opening
    for xx in range(-11, 12):
        if yy > G - 22 or xx * xx + (yy - (G - 22)) ** 2 * 1.6 < 121:
            dog.put(dx + xx - 4, yy, 'bg_s')
dog.rect(dx - 2, G - dh + 6, dx + 14, G - dh + 12, '#e8d9b0')   # name plate, the name scraped off
dog.put(dx + 2, G - dh + 9, '#b9a582'); dog.rect(dx + 5, G - dh + 9, dx + 11, G - dh + 9, '#b9a582')
dog.rect(dx - 16, G - 4, dx - 6, G - 2, 'pants')               # a worn blanket in the doorway
dog.done()
chain = Layer()
for k in range(14):                      # chain from the stake, broken at the end
    cx, cy = dx + dw + 4 + k * 3, G - 3 - (k % 2)
    chain.put(cx, cy, 'metal'); chain.put(cx + 1, cy, 'metal_s')
chain.rect(dx + dw + 1, G - 8, dx + dw + 3, G - 1, 'metal_s')
chain.done(outline=False)

# ---------------------------------------------------------------- dry garden bed with drooping sunflowers
bed = Layer()
gx = at('garden')
bed.rect(gx - 30, G - 9, gx + 30, G - 1, 'wood_s')
bed.rect(gx - 30, G - 9, gx + 30, G - 8, 'wood')
bed.rect(gx - 28, G - 11, gx + 28, G - 10, 'wood_d')           # dry soil, a little heaped
bed.done()
flowers = Layer()
for i, (fx, h, droop) in enumerate(((gx - 20, 58, 1), (gx - 6, 72, -1), (gx + 8, 64, 1), (gx + 22, 44, 1))):
    for yy in range(G - 10 - h, G - 10):
        flowers.put(fx + (1 if (yy // 13) % 2 and yy < G - 30 else 0), yy, '#8a8f52' if i % 2 else '#62673a')
    for (ly, side) in ((G - 30, -1), (G - 44, 1)):              # dry leaves
        if ly > G - 10 - h:
            for k in range(6):
                flowers.put(fx + side * (k + 1), ly + k // 2, '#8a8f52')
    hx_, hy_ = fx + droop * 6, G - 10 - h + 6                    # the head, bowed
    for xx in range(-6, 7):
        for yy in range(-6, 7):
            r = xx * xx + yy * yy
            if r <= 36:
                flowers.put(hx_ + xx, hy_ + yy, 'wood_d' if r < 12 else 'wood_s' if r < 22 else 'wood' if (xx + yy) % 2 else 'pack')
flowers.done()

# ---------------------------------------------------------------- clothesline from the tree to a T-post
line = Layer()
post_x = at('yard_bin') + 44
line.rect(post_x - 2, G - 170, post_x + 2, G - 1, 'wood_s'); line.rect(post_x - 2, G - 170, post_x - 1, G - 1, 'wood')
line.rect(post_x - 14, G - 172, post_x + 14, G - 168, 'wood_s')
line.done()
rope = Layer()
ax, ay = round(end[0]) - 20, 100
bx, by = post_x - 12, G - 168
pts = []
for x in range(ax, bx + 1):
    t = (x - ax) / (bx - ax)
    y = ay + (by - ay) * t + math.sin(t * math.pi) * 22
    pts.append((x, round(y)))
    rope.put(x, round(y), '#b9a582')
rope.done(outline=False)


def hang(x0, w, h, colours, stripe=8):
    """Something pinned to the line: a sheet / a shirt, fading toward the bottom, its hem a little ragged."""
    lay = Layer()
    for x in range(x0, x0 + w):
        y_top = next(y for (xx, y) in pts if xx == x) + 1
        hh = h + (2 if (x * 7) % 5 == 0 else 0) - (3 if (x * 3) % 11 == 0 else 0)
        for y in range(y_top, y_top + hh):
            c = colours[((x - x0) // stripe) % len(colours)]
            if x - x0 > w - 4:
                c = colours[-1]
            lay.put(x, y, c)
    for x in (x0 + 2, x0 + w - 3):     # pegs
        y_top = next(y for (xx, y) in pts if xx == x)
        lay.rect(x, y_top - 2, x + 1, y_top + 2, 'wood_h')
    lay.done()


hang(ax + 40, 52, 46, ('#efe6d6', '#c0a0b8', '#efe6d6', '#d8c0cc'), stripe=6)      # a pastel sheet
hang(ax + 112, 16, 18, ('#8ea8c8', '#7088a8'))                                      # a child's shirt
hang(ax + 136, 6, 10, ('#d0603e',))                                                 # one sock

# ---------------------------------------------------------------- a child's bike leaning on the fence
# drawn natively at 2× after the save (see bike2x below): only its spot is kept here
bkx = post_x + 26

# ---------------------------------------------------------------- drainpipe down the house corner into the barrel
pipe = Layer()
barrel_x = at('yard_barrel')
px0 = YW - 10                              # just left of the house wall
top = 30                                   # the gutter under the eaves (the slab is 30 px thick on the facade)
pipe.rect(px0 - 6, top, YW - 1, top + 6, 'metal_s')                      # gutter end
pipe.rect(px0 - 6, top, YW - 1, top + 1, 'metal')
pipe.rect(px0, top + 6, px0 + 6, G - 62, 'metal')
pipe.rect(px0 + 4, top + 6, px0 + 6, G - 62, 'metal_s')
pipe.rect(px0, top + 6, px0, G - 62, 'light')
for yy in range(top + 40, G - 70, 70):                                   # brackets
    pipe.rect(px0 - 1, yy, YW - 1, yy + 3, 'mortar')
for yy in range(top + 20, G - 70, 23):                                   # rust runs
    pipe.put(px0 + 3, yy, 'rust'); pipe.put(px0 + 3, yy + 1, 'rust')
for k in range(10):                                                      # elbow out over the barrel
    pipe.rect(px0 - k * 2 - 1, G - 62 + k, px0 + 6 - k * 2, G - 56 + k, 'metal')
    pipe.put(px0 + 6 - k * 2, G - 56 + k, 'metal_s')
pipe.done()

# ---------------------------------------------------------------- ground: dry grass, a stone path, litter
gr = Layer()
for x in range(GATE1, YW - 4):
    if rnd.random() < .22:
        h = rnd.randint(3, 11)
        lean = rnd.choice((-1, 0, 1))
        for i in range(h):
            gr.put(x + (lean if i > h * .6 else 0), G - 1 - i, '#8a8f52' if i > h // 2 else 'wood_s')
gr.done(outline=False)
stones = Layer()
for sx in range(GATE1 + 10, YW - 20, 34):
    w = rnd.randint(10, 16)
    stones.rect(sx, G - 3, sx + w, G - 1, 'floor')
    stones.rect(sx + 1, G - 3, sx + w - 2, G - 3, 'floor_h')
stones.done()

out = ROOT / f'src/assets/levels/{LEVEL}/yard.png'
save_hd(img, out)   # yard@2x.png: 2 px per world unit with half-pixel detail (hd2x.py)


def bike2x(path):
    """The child's bike, painted natively at 2× over the yard: knee-high to Нора, 16" wheels with spokes and soft
    tyres, a faded blue frame with a rusty chain guard, a wicker basket with a plastic flower, grip streamers."""
    from interior2x import Room, tone, setup
    from palette import PAL
    setup(PAL)
    R = Room(YW, YH, lambda x, y: False)
    r, cy = 8.5, G - 8.5
    rx, fx = bkx + 4, bkx + 34                      # rear and front wheel centres
    R.shade(rx - 10, G - 1, fx + 10, G + 0.5, 0.35, soft=3)
    for cx in (rx, fx):
        for k in range(16):                         # spokes
            a = k * math.pi / 8
            R.line([(cx, cy), (cx + math.cos(a) * (r - 2), cy + math.sin(a) * (r - 2))], '#b8b2a4')
        R.d.ellipse(((cx - r) * 2, (cy - r) * 2, (cx + r) * 2, (cy + r) * 2), outline=(46, 36, 40, 255), width=4)   # tyre
        R.d.ellipse(((cx - r + 0.5) * 2, (cy - r + 0.5) * 2, (cx + r - 0.5) * 2, (cy + r - 0.5) * 2), outline=(74, 60, 62, 255), width=1)
        R.d.ellipse(((cx - r + 2) * 2, (cy - r + 2) * 2, (cx + r - 2) * 2, (cy + r - 2) * 2), outline=(196, 190, 176, 255), width=2)   # rim
        R.ellipse(cx - 1.2, cy - 1.2, cx + 1.2, cy + 1.2, '#a19a88', '#4a3a36')                               # hub
        R.d.arc(((cx - r - 1.5) * 2, (cy - r - 1.5) * 2, (cx + r + 1.5) * 2, (cy + r + 1.5) * 2), 200, 330, fill=(91, 111, 140, 255), width=2)   # mudguard
    blue, blue_h, blue_s = '#5b7fa8', '#8fb0d0', '#3e5878'
    bb = (bkx + 17, cy + 1)                         # bottom bracket
    seat = (bkx + 12, G - 22)
    head = (fx - 4, G - 21)

    def tube(p, q, w=3):
        R.line([p, q], blue_s, width=w + 2)
        R.line([p, q], blue, width=w)
        R.line([(p[0], p[1] - 0.5), (q[0], q[1] - 0.5)], blue_h, width=1)
    tube((rx, cy), bb); tube((rx, cy), seat); tube(seat, bb); tube(bb, head); tube(seat, (head[0], head[1] + 2))
    tube(head, (fx, cy), w=2)
    R.line([seat, (seat[0] - 1, seat[1] - 5)], '#a19a88', width=2)                       # seat post
    R.poly([(seat[0] - 6, seat[1] - 6), (seat[0] + 4, seat[1] - 7), (seat[0] + 3, seat[1] - 4.5), (seat[0] - 5, seat[1] - 4)], '#3a2a2a', '#24161a')
    R.line([(seat[0] - 5, seat[1] - 6.5), (seat[0] + 3, seat[1] - 7)], '#6e5850')
    R.line([head, (head[0] - 1, head[1] - 6), (head[0] - 5, head[1] - 7)], '#a19a88', width=2)   # stem, bars
    R.line([(head[0] - 1, head[1] - 6), (head[0] + 3, head[1] - 8)], '#a19a88', width=2)
    R.block(head[0] - 7, head[1] - 8, head[0] - 4, head[1] - 6, '#d0603e')            # grip
    for k, c in enumerate(('#f0e2b0', '#d0603e', '#8ea8c8')):                         # streamers in the wind
        R.line([(head[0] - 7, head[1] - 7), (head[0] - 11 - k, head[1] - 4 + k * 1.5)], c)
    bx0 = head[0] + 1                                                                   # wicker basket
    R.block(bx0, head[1] - 9, bx0 + 9, head[1] - 2, '#c8a060')
    for k in np.arange(bx0 + 1, bx0 + 9, 1.5):
        R.rect(k, head[1] - 9, k + 0.5, head[1] - 2, '#8a6a3c')
    for k in np.arange(head[1] - 8, head[1] - 2, 1.5):
        R.rect(bx0, k, bx0 + 9, k + 0.5, '#e0bc7c')
    R.line([(bx0 + 4, head[1] - 9), (bx0 + 5, head[1] - 14)], '#5b8f5b')            # plastic flower
    R.ellipse(bx0 + 3, head[1] - 16, bx0 + 7.5, head[1] - 12, '#e8a0a8', '#a05060'); R.px(bx0 + 5.2, head[1] - 14, '#f6c66b')
    R.poly([(bb[0] - 8, bb[1] - 2), (bb[0] + 3, bb[1] - 3), (bb[0] + 3, bb[1] + 1.5), (bb[0] - 8, bb[1] + 0.5)], '#8a7a6a', '#4a3a36')  # chain guard
    R.ellipse(bb[0] - 2.5, bb[1] - 2.5, bb[0] + 2.5, bb[1] + 2.5, '#a19a88', '#4a3a36')
    R.line([bb, (bb[0] + 3, bb[1] + 5)], '#6e5850', width=2); R.block(bb[0] + 1.5, bb[1] + 5, bb[0] + 5.5, bb[1] + 6.5, '#3a2a2a')   # crank, pedal
    for (x, y) in ((bkx + 20, cy - 6), (bkx + 24, cy - 10), (rx + 3, cy - 3), (head[0] - 2, head[1] + 3)):
        R.ellipse(x - 0.8, y - 0.6, x + 0.8, y + 0.6, '#b8642e')                        # rust
    R.line([(bkx + 12, cy + 2), (bkx + 9, G)], '#6e5850', width=2)                       # kickstand
    yard_img = Image.open(path).convert('RGBA')
    yard_img.alpha_composite(R.img)
    yard_img.save(path)


bike2x(out.with_name('yard@2x.png'))
print(f'baked {LEVEL} yard: {YW}x{YH} at ({YX}, {YY})')
