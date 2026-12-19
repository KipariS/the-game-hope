"""Paints the road from the house to the hospital: old asphalt with a curb, a road sign, bent street lamps,
a burnt-out car, a bus stop with a poster, the dog's lair, an ambulance on its side and, at the end,
the hospital behind a chain-link fence with a locked gate.

Run:  python3 tools/art/bake_road.py [level-name]      (default: start; after make_level_start.py)
Reads: the `road` rectangle and the road's points in src/assets/levels/<level>.json
Writes src/assets/levels/<level>/road@2x-0.png, -1, ... (2× in columns, see hd2x.py; the size of the `road` rectangle; the ground line is one tile
above its bottom edge, so the asphalt can sink into the earth).

What she climbs on (the car roof, the bus stop roof and bench, the ambulance) is a one-way platform in the
map (material `prop`); the picture is placed so that the roofs sit exactly on those tiles.
Light comes from the sunset on the left: left edges are lit, right edges are in shade.
Every object is drawn on its own layer and gets the 1 px dark outline of the house style.
"""
import json
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
from palette import rgba  # noqa: E402
from hd2x import save_hd_tiles  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
LEVEL = sys.argv[1] if len(sys.argv) > 1 else 'start'
level = json.loads((ROOT / f'src/assets/levels/{LEVEL}.json').read_text())
T = level['tilewidth']
objects = next(lyr for lyr in level['layers'] if lyr['name'] == 'objects')['objects']
road = next(o for o in objects if o.get('type') == 'road')
RX, RY, RW, RH = road['x'], road['y'], road['width'], road['height']
G = RH - T          # ground line (local y): the bottom tile row is earth


def at(name):
    """Local x of a named point in the map."""
    o = next(o for o in objects if o.get('name') == name)
    return round(o['x'] - RX)


# Platforms of the map (material `prop`), as local pixel spans per row: [(x0, x1, top_y)].
mat = {}
for ts in level['tilesets']:
    for tile in ts.get('tiles', []):
        for p in tile.get('properties', []):
            if p['name'] == 'material':
                mat[ts['firstgid'] + tile['id']] = p['value']
world = next(lyr for lyr in level['layers'] if lyr['name'] == 'world')
GW = level['width']


def spans(kind_gid_material='prop'):
    out = []
    for ty in range(level['height']):
        tx = 0
        while tx < GW:
            gid = world['data'][ty * GW + tx]
            if mat.get(gid) != kind_gid_material:
                tx += 1
                continue
            t0 = tx
            while tx < GW and world['data'][ty * GW + tx] == gid:
                tx += 1
            out.append((t0 * T - RX, tx * T - RX, ty * T - RY, gid))
    return out


PROPS = spans()


def prop_near(x, solid=False):
    """The platform span whose middle is nearest to local x."""
    c = [s for s in PROPS if (mat.get(s[3]) == 'prop')]
    return min(c, key=lambda s: abs((s[0] + s[1]) / 2 - x))


def C(c):
    if c.startswith('#'):
        s = c.lstrip('#')
        return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4)) + (255,)
    return rgba(c)


OUT = C('outline')
rnd = random.Random(31)
img = Image.new('RGBA', (RW, RH), (0, 0, 0, 0))

FONT_DIR = ROOT / 'node_modules/@fontsource/press-start-2p/files'
FONTS = {}


def font(script):
    if script not in FONTS:
        FONTS[script] = ImageFont.truetype(str(FONT_DIR / f'press-start-2p-{script}-400-normal.woff'), 8)
    return FONTS[script]


class Layer:
    """One object: draw on it, then `done()` outlines it and lays it onto the picture."""

    def __init__(self):
        self.im = Image.new('RGBA', (RW, RH), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.im)
        self.d.fontmode = '1'

    def put(self, x, y, c):
        if 0 <= x < RW and 0 <= y < RH:
            self.im.putpixel((int(x), int(y)), C(c))

    def rect(self, x0, y0, x1, y1, c):
        self.d.rectangle((x0, y0, x1, y1), fill=C(c))

    def line(self, pts, c, w=1):
        self.d.line(pts, fill=C(c), width=w)

    def poly(self, pts, c):
        self.d.polygon(pts, fill=C(c))

    def text(self, x, y, s, c):
        """Pixel text (Press Start 2P, 8 px), Cyrillic and Latin glyphs from their own font files."""
        for ch in s:
            f = font('cyrillic' if ord(ch) > 0x400 else 'latin')
            self.d.text((x, y), ch, font=f, fill=C(c))
            x += 8

    def done(self, outline=True):
        im = self.im
        if outline:
            a = np.array(im)
            solid = (a[..., 3] > 0) & ~np.all(a[..., :3] == OUT[:3], axis=-1)
            near = np.zeros_like(solid)
            near[1:, :] |= solid[:-1, :]
            near[:-1, :] |= solid[1:, :]
            near[:, 1:] |= solid[:, :-1]
            near[:, :-1] |= solid[:, 1:]
            edge = near & (a[..., 3] == 0)
            a[edge] = OUT
            im = Image.fromarray(a)
        img.alpha_composite(im)


def speckle(layer, x0, y0, x1, y1, colors, n):
    for _ in range(n):
        layer.put(rnd.randint(x0, x1), rnd.randint(y0, y1), rnd.choice(colors))


ASPH, ASPH_S, ASPH_H = '#4a3d44', '#33282f', '#64545a'
ROAD0 = min(s[0] for s in PROPS) - 18 * T      # asphalt starts a little left of the first prop
ROAD0 = max(2 * T, at('sign') - 2 * T)

# ---------------------------------------------------------------- hospital (far back, behind the fence)
gate_x = at('gate')
HX0, HX1 = gate_x - 180, RW + 40
HTOP = 24
hosp = Layer()
hosp.rect(HX0, HTOP + 40, HX1, G - 1, '#5e4a4e')                    # main block
for x in range(HX0, HX1):
    if (x - HX0) % 3 == 0:
        for y in range(HTOP + 40, G, 7):
            hosp.put(x, y, '#54424a')
hosp.rect(HX0, HTOP + 40, HX0 + 3, G - 1, '#7b666a')                # lit left edge
hosp.rect(HX0 - 6, HTOP + 32, HX1, HTOP + 40, '#3f3239')             # roof cornice
hosp.rect(HX0 + 40, HTOP, HX0 + 260, HTOP + 32, '#5e4a4e')            # roof block with the sign
hosp.rect(HX0 + 40, HTOP, HX0 + 43, HTOP + 32, '#7b666a')
hosp.rect(HX0 + 60, HTOP + 8, HX0 + 228, HTOP + 24, '#e8d9b0')        # sign board
hosp.text(HX0 + 76, HTOP + 12, 'БОЛЬНИЦА', '#a9472f')
hosp.rect(HX0 + 232, HTOP + 6, HX0 + 254, HTOP + 28, '#e8d9b0')       # red cross plate
hosp.rect(HX0 + 240, HTOP + 9, HX0 + 246, HTOP + 25, '#d0603e')
hosp.rect(HX0 + 235, HTOP + 14, HX0 + 251, HTOP + 20, '#d0603e')
# windows: five floors, dark, a few broken, a few boarded, one with a torn curtain
FLOORS = 5
fh = (G - 70 - (HTOP + 48)) // FLOORS
for f in range(FLOORS):
    wy = HTOP + 52 + f * fh
    for i, wx in enumerate(range(HX0 + 18, HX1 - 30, 46)):
        state = rnd.random()
        hosp.rect(wx - 2, wy - 2, wx + 25, wy + fh - 16, '#3f3239')        # reveal
        hosp.rect(wx, wy, wx + 23, wy + fh - 18, '#24161a' if state > .2 else '#3a1c2c')
        if state < .2:                                                   # sky glimpse through a gutted room
            for k in range(6):
                hosp.put(wx + 4 + k * 3, wy + 4 + (k * 7) % (fh - 26), '#5c2a3e')
        hosp.rect(wx + 11, wy, wx + 12, wy + fh - 18, '#4f3f3a')          # frame
        hosp.rect(wx, wy + (fh - 18) // 2, wx + 23, wy + (fh - 18) // 2 + 1, '#4f3f3a')
        if .2 <= state < .32:                                            # boarded up
            for b in range(3):
                by = wy + 4 + b * 9
                hosp.rect(wx - 3, by, wx + 26, by + 4, 'wood_s')
                hosp.rect(wx - 3, by, wx + 26, by, 'wood')
        elif state > .9:                                                 # broken glass: a jagged hole
            hosp.poly([(wx + 3, wy + 3), (wx + 9, wy + 10), (wx + 5, wy + 16), (wx + 10, wy + 22)], '#140c12')
        elif state > .82:                                                # torn curtain
            hosp.rect(wx + 1, wy + 1, wx + 8, wy + fh - 22, '#8f5a62')
        hosp.rect(wx - 3, wy + fh - 16, wx + 26, wy + fh - 14, '#7b666a')  # sill
# stains running down from the sills and the roof
for _ in range(60):
    x = rnd.randint(HX0 + 4, HX1 - 4)
    y = rnd.randint(HTOP + 44, G - 80)
    for k in range(rnd.randint(6, 30)):
        hosp.put(x, y + k, '#4f3f47')
# entrance canopy with the doors, left of the gate's line of sight
ex = HX0 + 120
hosp.rect(ex - 30, G - 70, ex + 70, G - 64, '#3f3239')
hosp.rect(ex - 10, G - 64, ex + 50, G - 1, '#24161a')
hosp.rect(ex + 19, G - 64, ex + 21, G - 1, '#4f3f3a')
hosp.rect(ex - 30, G - 64, ex - 27, G - 1, '#4f3f3a')
hosp.rect(ex + 67, G - 64, ex + 70, G - 1, '#4f3f3a')
hosp.done()

# ---------------------------------------------------------------- chain-link fence with the locked gate
fence = Layer()
FTOP = G - 88
F0 = gate_x - 60
for x in range(F0, RW):
    for y in range(FTOP, G):
        if (x + y) % 8 == 0 or (x - y) % 8 == 0:
            fence.put(x, y, '#6e5850' if (x // 3 + y) % 5 else '#93776a')
for px_ in list(range(F0, RW - 2 * T, 64)):
    fence.rect(px_, FTOP - 6, px_ + 3, G - 1, 'metal_s')
    fence.rect(px_, FTOP - 6, px_, G - 1, 'metal')
fence.rect(F0, FTOP, RW - 1, FTOP + 2, 'metal_s')                    # top rail
for x in range(F0, RW, 5):                                           # barbed wire on top
    fence.put(x, FTOP - 4 + (x // 5) % 2 * 2, 'metal')
    fence.put(x + 1, FTOP - 3, 'metal_s')
# gate: two frames, a chain and a padlock in the middle
gx0, gx1 = gate_x - 34, gate_x + 30
for fx0 in (gx0, (gx0 + gx1) // 2 + 1):
    fx1 = fx0 + (gx1 - gx0) // 2 - 2
    fence.rect(fx0, FTOP + 2, fx1, FTOP + 5, 'metal')
    fence.rect(fx0, G - 6, fx1, G - 3, 'metal_s')
    fence.rect(fx0, FTOP + 2, fx0 + 2, G - 3, 'metal')
    fence.rect(fx1 - 2, FTOP + 2, fx1, G - 3, 'metal_s')
    fence.line([(fx0 + 2, G - 6), (fx1 - 2, FTOP + 6)], 'metal_s', 2)
cx = (gx0 + gx1) // 2
for k in range(7):
    fence.rect(cx - 6 + (k % 2) * 6, G - 58 + k * 4, cx + (k % 2) * 6, G - 56 + k * 4, 'metal')
fence.rect(cx - 5, G - 28, cx + 5, G - 18, 'wood_h')                 # padlock
fence.rect(cx - 5, G - 28, cx + 5, G - 27, 'light')
fence.line([(cx - 3, G - 28), (cx - 3, G - 33), (cx + 3, G - 33), (cx + 3, G - 28)], 'metal_s', 2)
# a sign wired to the gate
fence.rect(gx0 + 4, G - 80, gx0 + 26, G - 64, '#e8d9b0')
fence.rect(gx0 + 13, G - 78, gx0 + 17, G - 66, '#d0603e')
fence.rect(gx0 + 7, G - 74, gx0 + 23, G - 70, '#d0603e')
# the concrete pillar closing the road on the right (solid in the map)
fence.rect(RW - 2 * T, G - 14 * T - 8, RW - 1, G - 1, 'floor')
fence.rect(RW - 2 * T, G - 14 * T - 8, RW - 2 * T + 4, G - 1, 'floor_h')
for y in range(G - 14 * T, G, 24):
    fence.rect(RW - 2 * T, y, RW - 1, y + 1, 'floor_s')
fence.done()

# ---------------------------------------------------------------- street lamps, bent and dead
lamps = Layer()
busy = [(s0 - 70, s1 + 60) for s0, s1, _, _ in PROPS] + [(at('sign') - 30, at('sign') + 100)]
lamp_xs = []
for lx in range(ROAD0 + 180, gate_x - 200, 520):
    while any(a <= lx <= b for a, b in busy):     # never through a car, the bus stop or the sign
        lx += 40
    lamp_xs.append(lx)
for i, lx in enumerate(lamp_xs):
    bend = (-1, 2, 0, 3, -2)[i % 5]
    top = G - 230
    lamps.rect(lx - 2, G - 18, lx + 5, G - 1, 'metal_s')                 # base
    for y in range(top, G - 18):
        k = (G - 18 - y) / (G - 18 - top)
        dx = round(bend * 8 * k * k)
        lamps.rect(lx + dx, y, lx + dx + 3, y, 'metal' if y % 9 else 'metal_s')
        lamps.put(lx + dx, y, 'light' if y % 4 == 0 else 'metal')
    ax = lx + round(bend * 8)
    if i % 3 == 2:                                                       # snapped head hanging on the wire
        lamps.line([(ax, top), (ax + 10, top + 24)], 'outline', 1)
        lamps.rect(ax + 6, top + 24, ax + 20, top + 30, 'metal_s')
    else:
        lamps.rect(ax, top - 3, ax + 30, top, 'metal_s')                 # arm
        lamps.rect(ax + 18, top, ax + 34, top + 6, 'metal_s')            # dead lamp head
        lamps.rect(ax + 21, top + 6, ax + 31, top + 7, '#6e5850')
lamps.done()

# ---------------------------------------------------------------- road sign at the start of the road
sx = at('sign')
sign = Layer()
sign.rect(sx - 2, G - 120, sx + 2, G - 1, 'metal_s')
sign.rect(sx - 2, G - 120, sx - 1, G - 1, 'metal')
sign.rect(sx - 10, G - 128, sx + 82, G - 96, '#3f6e6a')                 # blue-green road sign
sign.rect(sx - 8, G - 126, sx + 80, G - 98, '#2a4a4c')
sign.rect(sx - 7, G - 125, sx + 79, G - 99, '#3f6e6a')
sign.rect(sx - 4, G - 122, sx + 10, G - 102, '#e8d9b0')                 # white square with the red cross
sign.rect(sx + 1, G - 120, sx + 5, G - 104, '#d0603e')
sign.rect(sx - 2, G - 114, sx + 8, G - 110, '#d0603e')
sign.text(sx + 14, G - 121, '1,2км', '#e8d9b0')
sign.line([(sx + 16, G - 106), (sx + 70, G - 106)], '#e8d9b0', 2)        # arrow to the right
sign.poly([(sx + 70, G - 110), (sx + 76, G - 106), (sx + 70, G - 102)], '#e8d9b0')
for _ in range(14):                                                     # rust and bullet dents
    x, y = rnd.randint(sx - 6, sx + 78), rnd.randint(G - 124, G - 100)
    sign.put(x, y, 'rust')
sign.done()

# ---------------------------------------------------------------- burnt-out car (roof = platform)
car = Layer()
c0, c1, ctop, _ = prop_near(at('car_trunk') - 60)
# body: from a bit before the roof to a bit after it; the roof line sits exactly on the platform top
bx0, bx1 = c0 - 46, c1 + 40
car.rect(bx0, G - 34, bx1, G - 12, '#4a3236')                          # lower body
car.rect(bx0, G - 34, bx1, G - 32, '#6e4a46')
car.poly([(c0 - 18, G - 34), (c0 + 6, ctop), (c1 - 8, ctop), (c1 + 14, G - 34)], '#3d2a2e')   # cabin
car.rect(c0 + 6, ctop, c1 - 8, ctop + 2, '#6e4a46')                    # roof rim (lit)
car.poly([(c0 - 8, G - 36), (c0 + 10, ctop + 6), (c0 + 50, ctop + 6), (c0 + 50, G - 36)], '#140c12')  # empty windows
car.poly([(c0 + 58, G - 36), (c0 + 58, ctop + 6), (c1 - 12, ctop + 6), (c1 + 4, G - 36)], '#140c12')
car.rect(c0 + 50, ctop + 4, c0 + 58, G - 34, '#3d2a2e')                # door pillar
for x in range(bx0, bx1):                                              # rust and soot patches
    for y in range(G - 32, G - 12):
        r = rnd.random()
        if r < .05:
            car.put(x, y, 'rust')
        elif r < .1:
            car.put(x, y, '#2a1c20')
car.rect(bx0 + 2, G - 28, bx0 + 8, G - 24, '#6e5850')                  # dead headlight (left) and tail light
car.rect(bx1 - 6, G - 28, bx1 - 2, G - 22, '#6e3020')
car.rect(c0 + 52, G - 26, c0 + 62, G - 24, '#6e5850')                  # door handle
# trunk lid ajar (the glint sits there)
car.poly([(bx1 - 44, G - 34), (bx1 + 2, G - 46), (bx1 + 4, G - 42), (bx1 - 40, G - 32)], '#4a3236')
for wx in (bx0 + 28, bx1 - 36):                                        # wheels: bare rims on the ground
    car.d.ellipse((wx - 13, G - 24, wx + 13, G + 1), fill=C('#24161a'))
    car.d.ellipse((wx - 7, G - 18, wx + 7, G - 4), fill=C('#6e5850'))
    car.d.ellipse((wx - 3, G - 14, wx + 3, G - 8), fill=C('#4f3f3a'))
car.done()

# ---------------------------------------------------------------- bus stop with the poster (roof and bench = platforms)
stop = Layer()
roofs = sorted([s for s in PROPS if abs((s[0] + s[1]) / 2 - at('poster')) < 120], key=lambda s: s[2])
s0, s1, stop_top, _ = roofs[0]
b0, b1, bench_top, _ = roofs[-1]
stop.rect(s0 - 6, stop_top, s1 + 6, stop_top + 7, 'metal_s')           # roof slab
stop.rect(s0 - 6, stop_top, s1 + 6, stop_top + 1, 'metal')
for x in range(s0 - 6, s1 + 6, 11):
    stop.put(x, stop_top + 4, 'rust')
for px_ in (s0 + 4, s1 - 8):                                            # posts
    stop.rect(px_, stop_top + 7, px_ + 4, G - 1, 'metal_s')
    stop.rect(px_, stop_top + 7, px_, G - 1, 'metal')
# back glass panel, cracked
stop.rect(s0 + 9, stop_top + 12, s1 - 12, G - 36, '#3a2a34')
stop.line([(s0 + 30, stop_top + 14), (s0 + 50, stop_top + 50), (s0 + 44, stop_top + 70)], '#6e5850', 1)
stop.line([(s0 + 50, stop_top + 50), (s0 + 72, stop_top + 58)], '#6e5850', 1)
# poster: "СЛУШАЙТЕ ОФИЦИАЛЬНЫЕ ЧАСТОТЫ" with a loudspeaker
px0 = at('poster') - 22
stop.rect(px0, stop_top + 16, px0 + 44, stop_top + 62, '#e8d9b0')
stop.rect(px0 + 2, stop_top + 18, px0 + 42, stop_top + 24, '#a9472f')
stop.rect(px0 + 14, stop_top + 30, px0 + 22, stop_top + 42, '#24161a')  # loudspeaker
stop.poly([(px0 + 22, stop_top + 30), (px0 + 34, stop_top + 26), (px0 + 34, stop_top + 46), (px0 + 22, stop_top + 42)], '#24161a')
for k in range(3):
    stop.line([(px0 + 37 + k * 2, stop_top + 30 - k), (px0 + 37 + k * 2, stop_top + 42 + k)], '#a9472f', 1)
for ly in (stop_top + 48, stop_top + 52, stop_top + 56):
    stop.rect(px0 + 5, ly, px0 + 39, ly + 1, '#6e5850')
stop.poly([(px0 + 30, stop_top + 62), (px0 + 44, stop_top + 50), (px0 + 44, stop_top + 62)], '#3a2a34')   # torn corner
# bench
stop.rect(b0 + 2, bench_top, b1 - 2, bench_top + 4, 'wood')
stop.rect(b0 + 2, bench_top, b1 - 2, bench_top, 'wood_h')
for lx in (b0 + 6, b1 - 10):
    stop.rect(lx, bench_top + 4, lx + 3, G - 1, 'metal_s')
stop.done()

# ---------------------------------------------------------------- the dog's lair: a torn mattress, bones, a chewed boot
dog_x = at('dog')
lair = Layer()
lair.rect(dog_x - 50, G - 10, dog_x + 30, G - 1, '#7f6a5a')
lair.rect(dog_x - 50, G - 10, dog_x + 30, G - 9, '#a08a72')
for x in range(dog_x - 48, dog_x + 28, 8):
    lair.put(x, G - 6, '#5e4a40')
lair.poly([(dog_x - 20, G - 10), (dog_x - 6, G - 14), (dog_x + 6, G - 10)], '#c9b48e')   # stuffing out
for bx_, by_ in ((dog_x + 40, G - 3), (dog_x - 66, G - 2), (dog_x + 54, G - 4)):
    lair.rect(bx_, by_ - 1, bx_ + 10, by_, '#e8d9b0')
    lair.rect(bx_ - 1, by_ - 2, bx_, by_ + 1, '#e8d9b0')
    lair.rect(bx_ + 10, by_ - 2, bx_ + 11, by_ + 1, '#e8d9b0')
lair.rect(dog_x + 66, G - 9, dog_x + 76, G - 1, 'boots')                 # chewed boot
lair.rect(dog_x + 66, G - 4, dog_x + 82, G - 1, 'boots')
lair.done()

# ---------------------------------------------------------------- ambulance on its side (flank = platform)
amb = Layer()
a0, a1, atop, _ = prop_near(at('ambulance'))
ax0, ax1 = a0 - 20, a1 + 14
amb.rect(ax0, atop, ax1, G - 2, '#d8cbb0')                              # the flank, now facing up... and us
amb.rect(ax0, atop, ax1, atop + 2, '#f0e6cc')
amb.rect(ax0, G - 6, ax1, G - 2, '#b9a582')
amb.rect(ax0, atop + 20, ax1, atop + 26, '#d0603e')                    # red stripe
amb.rect(ax0 + 70, atop + 8, ax0 + 90, atop + 50, '#e8d9b0')           # cross plate
amb.rect(ax0 + 77, atop + 12, ax0 + 83, atop + 46, '#d0603e')
amb.rect(ax0 + 73, atop + 26, ax0 + 87, atop + 32, '#d0603e')
amb.rect(ax1 - 36, atop + 6, ax1 - 4, G - 10, '#c9bc9e')               # cab, a little lower
amb.rect(ax1 - 30, atop + 10, ax1 - 10, atop + 26, '#140c12')          # cab window (smashed)
amb.rect(ax0 - 6, atop + 4, ax0, atop + 30, '#a9472f')                 # rear doors hanging open
amb.rect(ax0 - 6, atop + 34, ax0, G - 8, '#a9472f')
amb.rect(ax0 + 106, atop - 6, ax0 + 120, atop, '#5b6f8c')              # beacon, blue glass
amb.rect(ax0 + 108, atop - 6, ax0 + 112, atop - 4, '#7f8ea3')
for _ in range(220):                                                    # dirt and rust
    x, y = rnd.randint(ax0, ax1), rnd.randint(atop + 2, G - 3)
    amb.put(x, y, rnd.choice(['#b9a582', '#93776a', 'rust']))
for wx in (ax0 + 30, ax1 - 54):                                         # wheels, seen from below: sticking out sideways
    amb.rect(wx, atop - 10, wx + 22, atop, '#24161a')
    amb.rect(wx + 4, atop - 8, wx + 18, atop - 2, '#4f3f3a')
amb.done()
# medical litter spilled from the open doors
lit = Layer()
for k in range(6):
    x = ax0 - 30 - k * 14 + rnd.randint(-4, 4)
    lit.rect(x, G - 4, x + 8, G - 1, rnd.choice(['#e8d9b0', '#b9a582', '#5b6f8c']))
lit.done()

# ---------------------------------------------------------------- asphalt, curb, weeds, puddles (front)
asp = Layer()
for x in range(ROAD0, RW):
    edge = 0 if x > ROAD0 + 12 else (ROAD0 + 12 - x) // 3              # crumbling start of the asphalt
    for y in range(G - 2 + edge, G + 12):
        k = y - (G - 2)
        col = ASPH_H if k == 0 else ASPH if k < 9 else ASPH_S
        if (x * 7 + y * 13) % 23 == 0:
            col = ASPH_S
        asp.put(x, y, col)
# cracks
for _ in range(40):
    x = rnd.randint(ROAD0 + 10, RW - 10)
    y = G - 1
    for k in range(rnd.randint(4, 12)):
        x += rnd.choice((-1, 0, 1))
        y += 1
        asp.put(x, y, ASPH_S)
# faded dashed lane marks seen on the top edge
for x in range(ROAD0 + 40, RW, 96):
    asp.rect(x, G - 2, x + 40, G - 1, '#b9a582')
# curb stones on the near edge
for x in range(ROAD0 + 6, RW, 24):
    asp.rect(x, G + 8, x + 21, G + 13, 'floor')
    asp.rect(x, G + 8, x + 21, G + 8, 'floor_h')
asp.done(outline=False)
weeds = Layer()
for x in range(ROAD0, RW):
    if rnd.random() < .07:
        h = rnd.randint(3, 12)
        lean = rnd.choice((-1, 0, 1))
        for i in range(h):
            weeds.put(x + (lean if i > h * .6 else 0), G - 2 - i, '#8a8f52' if i > h // 2 else 'wood_s')
weeds.done(outline=False)
puddle = Layer()
for x0 in (ROAD0 + 900, ROAD0 + 1960):
    puddle.rect(x0, G - 1, x0 + 46, G + 1, '#5c2a3e')
    puddle.rect(x0 + 6, G - 1, x0 + 18, G - 1, 'sky2')                   # the sunset in the puddle
puddle.done(outline=False)

out = ROOT / f'src/assets/levels/{LEVEL}/road.png'
save_hd_tiles(img, out)   # road@2x-0.png, -1, ...: 2 px per world unit (hd2x.py)
print(f'baked {LEVEL} road: {RW}x{RH} at ({RX}, {RY})')
