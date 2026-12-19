"""Paints the house of a level: the facade (seen from the street) and the rooms' decor (seen inside).

Run:  python3 tools/art/bake_house.py [level-name]      (default: start; run after bake_level.py)
Reads: src/assets/levels/<level>.json: the `house` rectangle, `room` rectangles, `door`, `inspect`
       points, the `background` layer (empty cells = windows) and the `interior` layer (ladders, furniture).
Writes src/assets/levels/<level>/ (reads world.png from bake_level.py for the basement):
  (each saved as name@2x.png: 2 px per world unit, see hd2x.py)
  facade.png    the front of the house, the size of the `house` rectangle (covers the cutaway outside)
  interior.png  wallpaper, wooden floors and furniture of each room, same size; windows stay transparent
  basement.png  the `basement` rectangle: ground floor slab with the open hatch, boiler room and cellar
  hatch.png     the closed hatch lid with a padlock (44×14)

Mood (Ваня): pastel, a family nest with a history. Outside is wasteland, inside it is warm: faded
wallpaper, children's drawings, height marks on the door frame, a plaid, photos. Placeholder level of
detail: shapes and colours are right, an artist can redraw on top of these PNGs.
"""
import json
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
T = level['tilewidth']
GW, GH = level['width'], level['height']
objects = next(lyr for lyr in level['layers'] if lyr['name'] == 'objects')['objects']
house = next(o for o in objects if o.get('type') == 'house')
HX, HY, HW, HH = house['x'], house['y'], house['width'], house['height']


def layer(name):
    lyr = next((lyr for lyr in level['layers'] if lyr['name'] == name), None)
    return lyr['data'] if lyr else [0] * (GW * GH)


BACK, INSIDE = layer('background'), layer('interior')
mat = {}
for ts in level['tilesets']:
    for tile in ts.get('tiles', []):
        for p in tile.get('properties', []):
            if p['name'] == 'material':
                mat[ts['firstgid'] + tile['id']] = p['value']


def back_at(tx, ty):
    return mat.get(BACK[ty * GW + tx] & 0x1FFFFFFF)


def inside_at(tx, ty):
    return mat.get(INSIDE[ty * GW + tx] & 0x1FFFFFFF)


BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]


def dith(x, y, t):
    """Ordered dithering, same as bake_level.py."""
    return t * 16 > BAYER[y % 4][x % 4] + .5


def hexc(s, a=255):
    s = s.lstrip('#')
    return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4)) + (a,)


def C(c):
    """Palette role name or #rrggbb."""
    return hexc(c) if c.startswith('#') else rgba(c)


OUT = C('outline')
# Pastel family colours, a little dusty under the sunset light (base, shade, light).
WALLPAPER = {
    'living': ('#c79a98', '#b08283', '#d9b3ad'),     # dusty rose, stripes
    'hall': ('#9fae96', '#879a81', '#b6c3ab'),       # sage, dots
    'landing': ('#9fae96', '#879a81', '#b6c3ab'),
    'kitchen': ('#d4c08e', '#bba774', '#e6d6a8'),    # butter, tiles
    'kids': ('#9db2c6', '#8399b0', '#bccbd8'),       # powder blue, stars
    'bedroom': ('#ad98b4', '#94809d', '#c4b2c8'),    # lavender, small flowers
}
rnd = random.Random(7)


def local(x, y):
    return x - HX, y - HY


# rooms of the house itself (the basement's rooms are painted into basement.png further down)
rooms = {o['name']: (o['x'] - HX, o['y'] - HY, o['width'], o['height']) for o in objects
         if o.get('type') == 'room' and o['y'] < HY + HH}
door = next(o for o in objects if o.get('type') == 'door')
DOOR_X = door['x'] - HX
inspect = {o['name']: (o['x'] - HX, o['y'] - HY) for o in objects if o.get('type') in ('inspect', 'hearth')}


def is_window(x, y):
    """Local pixel inside a window opening of the back wall."""
    tx, ty = (x + HX) // T, (y + HY) // T
    return 0 <= tx < GW and 0 <= ty < GH and back_at(tx, ty) is None


def box(d, x0, y0, x1, y1, fill, line=OUT):
    d.rectangle((x0, y0, x1, y1), fill=C(fill) if isinstance(fill, str) else fill, outline=line)


# ====================================================================== interior
inner = Image.new('RGBA', (HW, HH), (0, 0, 0, 0))
ip = inner.load()
d = ImageDraw.Draw(inner)


def put(x, y, c):
    if 0 <= x < HW and 0 <= y < HH:
        ip[x, y] = C(c) if isinstance(c, str) else c


def wallpaper(name, x0, y0, w, h):
    base, shade, light = (hexc(c) for c in WALLPAPER[name])
    for y in range(y0, y0 + h):
        for x in range(x0, x0 + w):
            if is_window(x, y):
                continue
            lx, ly = x - x0, y - y0
            c = base
            if name == 'living' and lx % 16 in (0, 1):
                c = shade
            elif name == 'living' and lx % 16 == 8 and ly % 6 < 3:
                c = light
            elif name in ('hall', 'landing') and (lx + (ly // 12) * 6) % 12 == 0 and ly % 12 == 0:
                c = light
            elif name == 'kitchen' and ly > h - 70 and ly < h - 30:   # tiled backsplash band
                c = light if (lx // 10 + ly // 10) % 2 else base
                if lx % 10 == 0 or ly % 10 == 0:
                    c = shade
            elif name == 'kids' and ((lx * 7 + ly * 13) % 97 == 0 or ((lx * 7 + ly * 13) % 97 == 1 and ly % 2 == 0)):
                c = hexc('#e8d9b0')                                      # little stars
            elif name == 'bedroom' and (lx % 14, ly % 14) in ((3, 4), (4, 3), (4, 5), (5, 4)):
                c = shade
            # faded towards the top, a little darker near the floor
            if ly < 6:
                c = tuple(int(v * .86) for v in c[:3]) + (255,)
            ip[x, y] = c
    # wear: water stain, peeling corner, pale rectangles where frames used to hang
    for _ in range(3):
        px_, py_ = x0 + rnd.randint(8, max(9, w - 20)), y0 + rnd.randint(10, max(11, h // 2))
        for y in range(py_, py_ + rnd.randint(2, 5)):
            for x in range(px_, px_ + rnd.randint(6, 14)):
                if 0 <= x < HW and not is_window(x, y) and ip[x, y][3]:
                    ip[x, y] = hexc(WALLPAPER[name][1])
    # skirting board
    for x in range(x0, x0 + w):
        for y in range(y0 + h - 7, y0 + h):
            put(x, y, 'wood_s' if y > y0 + h - 3 else 'wood')
        put(x, y0 + h - 8, 'wood_d')
    # cornice under the ceiling
    for x in range(x0, x0 + w):
        put(x, y0, hexc('#e8d9b0')); put(x, y0 + 1, hexc('#d8c8a0')); put(x, y0 + 2, hexc(WALLPAPER[name][1]))


def pale_frame(x, y, w, h, name):
    """A lighter rectangle where a picture hung for years."""
    light = hexc(WALLPAPER[name][2])
    for yy in range(y, y + h):
        for xx in range(x, x + w):
            if ip[xx, yy][3]:
                ip[xx, yy] = light
    put(x + w // 2, y - 3, 'metal_s')


def window_dressing(name, x0, y0, x1, y1, curtain, curtain_s):
    """Frame, sill and curtains around a window opening (local px, inclusive box of the hole)."""
    d.rectangle((x0 - 4, y0 - 4, x1 + 4, y1 + 4), outline=C('wood_s'), width=3)
    d.rectangle((x0 - 5, y0 - 5, x1 + 5, y1 + 5), outline=OUT)
    d.line((x0, (y0 + y1) // 2, x1, (y0 + y1) // 2), fill=C('wood_s'), width=2)   # transom
    d.line(((x0 + x1) // 2, y0, (x0 + x1) // 2, y1), fill=C('wood_s'), width=2)   # mullion
    box(d, x0 - 10, y1 + 4, x1 + 10, y1 + 9, 'wood')
    d.line((x0 - 9, y1 + 5, x1 + 9, y1 + 5), fill=C('wood_h'))
    for side, xa, xb in ((0, x0 - 12, x0 + 10), (1, x1 - 10, x1 + 12)):
        for y in range(y0 - 8, y1 + 2):
            sway = (y - y0) // 16
            for x in range(xa + (sway if side == 0 else 0), xb - (0 if side == 0 else sway)):
                put(x, y, curtain_s if (x // 3) % 2 else curtain)
            put(xa + (sway if side == 0 else 0) - 1, y, OUT); put(xb - (0 if side == 0 else sway), y, OUT)
    d.line((x0 - 14, y0 - 9, x1 + 14, y0 - 9), fill=C('metal_s'), width=2)        # curtain rod


def floorboards(x0, x1, y):
    """Wooden floor over the concrete slab top (y = floor line, local)."""
    for x in range(x0, x1):
        if inside_at((x + HX) // T, (y + HY) // T) == 'ladder':
            continue
        put(x, y, 'wood_h'); put(x, y + 1, 'wood'); put(x, y + 2, 'wood'); put(x, y + 3, 'wood_s'); put(x, y + 4, 'wood_d')
        if (x * 37) % 53 == 0:
            for yy in range(y + 1, y + 4):
                put(x, yy, 'wood_d')


for name, (x0, y0, w, h) in rooms.items():
    wallpaper(name, x0, y0, w, h)
    floorboards(x0 - 2, x0 + w + 2, y0 + h)

# partitions: wall cut-away (plaster section) and door frames in the doorways
for col in sorted({((o['x'] + o['width']) // T) for o in objects if o.get('type') == 'room' and o['y'] < HY + HH}):
    tx = col
    if tx * T >= HX + HW - T:
        continue
    x0 = tx * T - HX
    for ty in range(HY // T, (HY + HH) // T):
        y0 = ty * T - HY
        k = inside_at(tx, ty)
        if k == 'brick':                                   # wall section above the doorway
            d.rectangle((x0 + 6, y0, x0 + T - 7, y0 + T - 1), fill=C('#d8c8a8'))
            d.line((x0 + 6, y0, x0 + 6, y0 + T - 1), fill=OUT); d.line((x0 + T - 7, y0, x0 + T - 7, y0 + T - 1), fill=OUT)
            for yy in range(y0, y0 + T):
                put(x0 + 7, yy, '#e8dcbc'); put(x0 + T - 8, yy, '#b9a582')
        elif k is None and ty * T < HY + HH and back_at(tx, ty) == 'backwall':   # doorway: wall behind + frame
            room_left = next((n for n, r in rooms.items() if r[0] + r[2] == x0), 'hall')
            base = hexc(WALLPAPER[room_left][1])
            for yy in range(y0, y0 + T):
                for xx in range(x0, x0 + T):
                    put(xx, yy, base)
for col in (rooms['living'][0] + rooms['living'][2], rooms['hall'][0] + rooms['hall'][2]):
    for top in (rooms['kids'][1] + 2 * T, rooms['living'][1] + 2 * T):
        x0, y0, y1 = col, top, top + 3 * T
        box(d, x0 + 2, y0 - 6, x0 + T - 3, y0, 'wood')                      # lintel
        box(d, x0 + 2, y0, x0 + 6, y1 - 1, 'wood'); box(d, x0 + T - 7, y0, x0 + T - 3, y1 - 1, 'wood')
        for yy in range(y0, y1):
            put(x0 + 3, yy, 'wood_h'); put(x0 + T - 6, yy, 'wood_h')

def draw_ladder(put_, tx, ty0, ty1, ox, oy):
    """Same ladder as tools/art/bake_level.py paints: rails and rungs over cells ty0..ty1-1 of column tx."""
    y0, y1 = ty0 * T, ty1 * T
    x0, x1 = tx * T + 5, tx * T + T - 8
    for y in range(y0 - 6, y1):
        for rx in (x0, x1):
            for dx, c in ((-1, 'outline'), (0, 'wood_h'), (1, 'wood'), (2, 'wood_s'), (3, 'outline')):
                put_(rx + dx - ox, y - oy, c)
        if (y - y0) % 14 == 6:
            for x in range(x0 + 3, x1):
                for dy, c in ((0, 'wood_h'), (1, 'wood'), (2, 'wood_s'), (3, 'outline')):
                    put_(x - ox, y + dy - oy, c)


def ladders(rows):
    """Runs of ladder cells of the interior layer within the given rows: (column, first row, row after the last)."""
    out = []
    for tx in range(GW):
        ty = rows[0]
        while ty < rows[1]:
            if inside_at(tx, ty) != 'ladder':
                ty += 1
                continue
            start = ty
            while ty < rows[1] and inside_at(tx, ty) == 'ladder':
                ty += 1
            out.append((tx, start, ty))
    return out


# The stair ladder of the hall goes over the wallpaper (before, the wallpaper hid it once the hall was lit).
for tx, ty0, ty1 in ladders((HY // T, (HY + HH) // T)):
    draw_ladder(put, tx, ty0, ty1, HX, HY)

# ---- living room: cold fireplace, armchair with a plaid, rug, lamp
lx0, ly0, lw, lh = rooms['living']
fl = ly0 + lh                                   # floor line
fx = inspect['fireplace'][0] - 30
box(d, fx, fl - 78, fx + 62, fl - 1, 'brick')
for yy in range(fl - 76, fl - 1, 8):
    d.line((fx + 1, yy, fx + 61, yy), fill=C('mortar'))
    for xx in range(fx + 1 + (yy // 8 % 2) * 7, fx + 61, 14):
        d.line((xx, yy, xx, yy + 7), fill=C('mortar'))
box(d, fx - 6, fl - 84, fx + 68, fl - 78, 'wood')                     # mantel
d.line((fx - 5, fl - 83, fx + 67, fl - 83), fill=C('wood_h'))
box(d, fx + 12, fl - 46, fx + 50, fl - 1, '#2a1a1e')                   # firebox
d.arc((fx + 12, fl - 58, fx + 50, fl - 34), 180, 360, fill=OUT, width=2)
for i in range(38):                                                     # cold ash
    put(fx + 13 + i, fl - 3 - (1 if i % 5 == 0 else 0), 'metal_s' if i % 3 else 'metal')
d.line((fx + 18, fl - 6, fx + 42, fl - 9), fill=C('wood_d'), width=4)   # charred logs
d.line((fx + 20, fl - 9, fx + 40, fl - 5), fill=C('#3a2a2a'), width=3)
for i, (w_, h_, c) in enumerate(((10, 12, 'wood_s'), (8, 10, 'metal'), (12, 9, 'wood_s'))):   # photos on the mantel
    x = fx + 4 + i * 20
    box(d, x, fl - 84 - h_, x + w_, fl - 85, c)
    box(d, x + 2, fl - 82 - h_, x + w_ - 2, fl - 87, '#e8d9b0', None)
box(d, fx + 52, fl - 96, fx + 55, fl - 85, '#f0e6cc')                  # candle stub
pale_frame(lx0 + 104, ly0 + 22, 30, 22, 'living')
# rug
for x in range(lx0 + 96, lx0 + 236):
    for y in range(fl - 3, fl):
        put(x, y, '#8f5a62' if (x // 4 + y) % 3 else '#c9a07a')
# armchair facing the fireplace, a plaid over the back
ax = lx0 + 176
box(d, ax, fl - 34, ax + 46, fl - 14, '#7f9a8c')                       # seat
box(d, ax + 30, fl - 62, ax + 48, fl - 14, '#6c8678')                  # back
box(d, ax - 2, fl - 40, ax + 10, fl - 14, '#6c8678')                   # arm
for xx in (ax + 2, ax + 42):
    box(d, xx, fl - 14, xx + 3, fl - 1, 'wood_d')
for y in range(fl - 62, fl - 30):                                       # plaid
    for x in range(ax + 26, ax + 44):
        if x - ax - 26 < (y - fl + 62) // 2 + 6:
            put(x, y, '#d9c7a0' if (x // 4 + y // 4) % 2 else '#8a5a5f')
# side table with a lamp by the window
tx_ = lx0 + lw - 34
box(d, tx_, fl - 30, tx_ + 22, fl - 26, 'wood')
box(d, tx_ + 9, fl - 26, tx_ + 13, fl - 1, 'wood_s')
d.polygon([(tx_ + 4, fl - 48), (tx_ + 18, fl - 48), (tx_ + 21, fl - 36), (tx_ + 1, fl - 36)], fill=C('#e8c8a0'), outline=OUT)
box(d, tx_ + 10, fl - 36, tx_ + 12, fl - 31, 'metal_s', None)

# ---- windows with curtains (per room)
for name, (x0, y0, w, h) in rooms.items():
    xs = [x for x in range(x0, x0 + w) if any(is_window(x, y) for y in range(y0, y0 + h))]
    if not xs:
        continue
    ys = [y for y in range(y0, y0 + h) if is_window(xs[0], y)]
    curtains = {'living': ('#b88a8a', '#9c7070'), 'kitchen': ('#e8dcb8', '#c8b88a'), 'kids': ('#8ea8c8', '#7088a8'),
                'bedroom': ('#c0a0b8', '#a08098')}.get(name, ('#b6c3ab', '#879a81'))
    window_dressing(name, xs[0], ys[0], xs[-1], ys[-1], hexc(curtains[0]), hexc(curtains[1]))

# ---- hall: front door (on the back wall, it leads out), coat hooks, the locked hatch, height marks
hx0, hy0, hw, hh = rooms['hall']
fl = hy0 + hh
dx0, dx1 = DOOR_X - 22, DOOR_X + 22
box(d, dx0 - 5, fl - 100, dx1 + 5, fl - 1, 'wood_s')                   # frame
box(d, dx0, fl - 95, dx1, fl - 1, '#5f8f88')                           # door, faded teal
for yy in (fl - 88, fl - 46):
    box(d, dx0 + 6, yy, dx1 - 6, yy + 34, '#55807a')
box(d, dx0 + 12, fl - 84, dx1 - 12, fl - 66, '#f6c66b')                # little window, sunset light
d.line((DOOR_X, fl - 84, DOOR_X, fl - 66), fill=OUT)
box(d, dx1 - 9, fl - 50, dx1 - 5, fl - 46, 'metal')                    # knob
for x in range(dx0 - 8, dx1 + 9):                                       # doormat
    for y in range(fl - 3, fl):
        put(x, y, '#7a4e29' if (x + y) % 3 else '#b27b40')
# coat hooks with a coat and a child's scarf
cx = hx0 + hw - 30
d.line((cx - 14, fl - 104, cx + 18, fl - 104), fill=C('wood_s'), width=4)
d.polygon([(cx - 8, fl - 102), (cx + 4, fl - 102), (cx + 8, fl - 52), (cx - 12, fl - 52)], fill=C('#6e5850'), outline=OUT)
d.line((cx - 2, fl - 100, cx - 2, fl - 56), fill=C('#4f3f3a'))
d.polygon([(cx + 11, fl - 102), (cx + 16, fl - 102), (cx + 15, fl - 70), (cx + 11, fl - 72)], fill=C('#d0a0a8'), outline=OUT)
# height marks on the kitchen door post
mx = inspect['marks'][0] - 16 + T - 7
for i, h_ in enumerate((40, 52, 64)):
    d.line((mx - 3, fl - h_, mx + 3, fl - h_), fill=OUT)
    put(mx - 4, fl - h_ - 2, 'outline'); put(mx - 5, fl - h_ - 2, 'outline')
pale_frame(hx0 + 74, hy0 + 30, 24, 18, 'hall')

# ---- kitchen: table and chairs, counter with sink and cupboards, stove, jars on the shelf, the dog's bowl
kx0, ky0, kw, kh = rooms['kitchen']
fl = ky0 + kh
box(d, kx0 + 6, fl - 40, kx0 + 70, fl - 34, 'wood')                    # table
for xx in (kx0 + 10, kx0 + 62):
    box(d, xx, fl - 34, xx + 4, fl - 1, 'wood_s')
d.rectangle((kx0 + 6, fl - 42, kx0 + 70, fl - 40), fill=C('#e8dcb8'))   # tablecloth edge
for xx in range(kx0 + 8, kx0 + 70, 8):
    put(xx, fl - 41, '#c0606a')
box(d, kx0 + 46, fl - 48, kx0 + 54, fl - 42, '#e8d9b0')                 # a mug
box(d, kx0 + 76, fl - 56, kx0 + 80, fl - 1, 'wood_s')                   # chair back
box(d, kx0 + 66, fl - 26, kx0 + 80, fl - 22, 'wood')
box(d, kx0 + 67, fl - 22, kx0 + 70, fl - 1, 'wood_s')
cx0, cx1 = kx0 + 92, kx0 + kw - 2                                       # counter under the window
box(d, cx0, fl - 40, cx1, fl - 1, '#c8d0c0')
box(d, cx0 - 2, fl - 44, cx1 + 1, fl - 40, '#e8dcb8')
for xx in range(cx0 + 4, cx1 - 20, 34):
    box(d, xx, fl - 34, xx + 28, fl - 6, '#b0baa8')
    box(d, xx + 12, fl - 22, xx + 16, fl - 20, 'metal')
box(d, cx0 + 50, fl - 46, cx0 + 80, fl - 42, 'metal_s')                 # sink
d.line((cx0 + 70, fl - 46, cx0 + 70, fl - 56), fill=C('metal'), width=2)
d.line((cx0 + 70, fl - 56, cx0 + 63, fl - 56), fill=C('metal'), width=2)
shelf = [(x, y) for y in range(ky0, fl) for x in range(kx0, kx0 + kw) if inside_at((x + HX) // T, (y + HY) // T) == 'plank']
if shelf:
    sx0 = min(p[0] for p in shelf); sy = min(p[1] for p in shelf)
    for i, c in enumerate(('#d0603e', '#e8d9b0', '#8a8f52', '#b27b40', '#5b6f8c')):
        x = sx0 + 4 + i * 11
        box(d, x, sy - 12 + (i % 2) * 2, x + 7, sy - 1, c)
        box(d, x - 1, sy - 14 + (i % 2) * 2, x + 8, sy - 12 + (i % 2) * 2, 'metal_s', None)
bx_ = inspect['bowl'][0]
d.chord((bx_ - 9, fl - 10, bx_ + 9, fl + 6), 180, 360, fill=C('#b04040'), outline=OUT)
d.line((bx_ - 6, fl - 5, bx_ + 6, fl - 5), fill=C('#d06060'))

# ---- kids' room: low bed by the wall (you crawl under it), toy chest with a bear, drawings on the wall
kx0, ky0, kw, kh = rooms['kids']
fl = ky0 + kh
bed = [(x, y) for y in range(ky0, fl) for x in range(kx0, kx0 + kw) if inside_at((x + HX) // T, (y + HY) // T) == 'furniture']
if bed:
    bx0, bx1 = min(p[0] for p in bed), max(p[0] for p in bed)
    by0, by1 = min(p[1] for p in bed), max(p[1] for p in bed)
    box(d, bx1 - 8, by1 - 2, bx1 - 4, fl - 1, 'wood_d')                # back leg (she crawls in front of it)
    box(d, bx0, by0 - 26, bx0 + 7, fl - 1, 'wood')                     # headboard
    d.ellipse((bx0 - 1, by0 - 32, bx0 + 8, by0 - 22), fill=C('wood'), outline=OUT)
    box(d, bx0 + 7, by0 + 6, bx1, by1 - 4, 'wood_s')                   # frame
    box(d, bx0 + 7, by0 - 2, bx1, by0 + 8, '#e8dcc8')                  # mattress
    box(d, bx0 + 9, by0 - 10, bx0 + 30, by0, '#f0e6d8')                # pillow
    for y in range(by0 - 4, by0 + 14):                                  # blanket with stars, hanging over the side
        for x in range(bx0 + 32, bx1 + 1):
            if y > by0 + 8 and x < bx1 - 6:
                continue
            put(x, y, '#e8d9b0' if (x * 5 + y * 3) % 23 == 0 else '#8ea8c8')
    d.line((bx0 + 32, by0 - 4, bx1, by0 - 4), fill=OUT)
    # a shoebox and a sock under the bed, in the dark
    box(d, bx0 + 50, fl - 10, bx0 + 66, fl - 1, '#a07860')
# toy chest with a bear on it
tx_ = kx0 + kw - 64
box(d, tx_, fl - 30, tx_ + 44, fl - 1, '#c08870')
d.line((tx_ + 1, fl - 24, tx_ + 43, fl - 24), fill=C('#a07060'))
d.ellipse((tx_ + 12, fl - 50, tx_ + 30, fl - 30), fill=C('fur_h'), outline=OUT)        # bear body
d.ellipse((tx_ + 14, fl - 62, tx_ + 28, fl - 48), fill=C('fur_h'), outline=OUT)        # head
d.ellipse((tx_ + 13, fl - 65, tx_ + 18, fl - 60), fill=C('fur'), outline=OUT)
d.ellipse((tx_ + 24, fl - 65, tx_ + 29, fl - 60), fill=C('fur'), outline=OUT)
put(tx_ + 18, fl - 57, 'outline'); put(tx_ + 24, fl - 57, 'outline')
# drawings pinned to the wall
for i, (x, y, c1, c2) in enumerate(((kx0 + kw - 98, ky0 + 26, '#d0603e', '#5b8f5b'), (kx0 + kw - 66, ky0 + 20, '#f6c66b', '#5b6f8c'),
                                     (kx0 + kw - 40, ky0 + 30, '#8ea8c8', '#c06070'))):
    box(d, x, y, x + 22, y + 18, '#f0ead8')
    d.line((x + 3, y + 13, x + 10, y + 6), fill=C(c1)); d.line((x + 10, y + 6, x + 18, y + 12), fill=C(c1))
    d.ellipse((x + 13, y + 3, x + 18, y + 8), fill=C(c2))
    put(x + 11, y + 1, 'metal')

# ---- landing: a bulb on a wire, small bookshelf, pale frames
lx0, ly0, lw, lh = rooms['landing']
fl = ly0 + lh
d.line((lx0 + lw // 2, ly0 + 3, lx0 + lw // 2, ly0 + 34), fill=OUT)
d.ellipse((lx0 + lw // 2 - 5, ly0 + 34, lx0 + lw // 2 + 5, ly0 + 45), fill=C('#d8d0b8'), outline=OUT)
bs = lx0 + lw - 50
box(d, bs, fl - 64, bs + 40, fl - 1, 'wood_s')
for i, yy in enumerate((fl - 60, fl - 40, fl - 20)):
    for j in range(7):
        c = ('#a9472f', '#5b6f8c', '#8a8f52', '#e8d9b0', '#b27b40')[(i * 3 + j) % 5]
        box(d, bs + 3 + j * 5, yy + 2 + (j % 3), bs + 6 + j * 5, yy + 17, c, None)
    d.line((bs + 1, yy + 18, bs + 39, yy + 18), fill=C('wood'), width=2)
pale_frame(lx0 + 70, ly0 + 40, 26, 34, 'landing')
pale_frame(lx0 + 104, ly0 + 48, 18, 22, 'landing')

# ---- parents' bedroom: wardrobe, nightstand with the family photo, double bed under the window
bx0, by0, bw, bh = rooms['bedroom']
fl = by0 + bh
box(d, bx0 + 6, fl - 124, bx0 + 62, fl - 1, '#8a6a58')                # wardrobe
d.line((bx0 + 34, fl - 122, bx0 + 34, fl - 3), fill=OUT)
box(d, bx0 + 29, fl - 70, bx0 + 31, fl - 62, 'metal', None); box(d, bx0 + 37, fl - 70, bx0 + 39, fl - 62, 'metal', None)
box(d, bx0 + 4, fl - 128, bx0 + 64, fl - 124, '#6e5040')
box(d, bx0 + 12, fl - 140, bx0 + 34, fl - 128, '#a07860')               # suitcase on top
ph = inspect['photo'][0]
box(d, ph - 12, fl - 34, ph + 12, fl - 1, 'wood')                       # nightstand
box(d, ph - 8, fl - 52, ph + 6, fl - 34, 'wood_s')                      # photo frame
box(d, ph - 6, fl - 50, ph + 4, fl - 36, '#c9b9a0', None)
d.line((ph - 6, fl - 50, ph + 4, fl - 36), fill=C('metal'))             # the crack
bdx0, bdx1 = ph + 16, bx0 + bw - 4
box(d, bdx1 - 8, fl - 76, bdx1, fl - 1, '#8a6a58')                      # headboard
box(d, bdx0, fl - 34, bdx1 - 8, fl - 22, '#8a6a58')
for xx in (bdx0 + 2,):
    box(d, xx, fl - 22, xx + 4, fl - 1, '#6e5040')
box(d, bdx0, fl - 42, bdx1 - 8, fl - 34, '#efe6d6')
for y in range(fl - 48, fl - 26):                                        # quilt
    for x in range(bdx0 - 2, bdx1 - 30):
        put(x, y, '#c0a0b8' if (x // 6 + y // 6) % 2 else '#d8c0cc')
d.line((bdx0 - 2, fl - 48, bdx1 - 30, fl - 48), fill=OUT)
box(d, bdx1 - 30, fl - 50, bdx1 - 10, fl - 40, '#f4ece0')                # pillows
box(d, bdx1 - 28, fl - 54, bdx1 - 12, fl - 46, '#f4ece0')

# ====================================================================== facade
# The front of the house, seen from the street. Light comes from the sunset on the left: lit edges are
# on the top/left of things, cast shadows fall down and to the right. Plaster is a faded peach with blotches,
# rain streaks under every ledge, hairline cracks and patches where it fell off and the brick shows.
fac = Image.new('RGBA', (HW, HH), (0, 0, 0, 0))
fp = fac.load()
fd = ImageDraw.Draw(fac)
PL, PL_S, PL_H, PL_D = hexc('#c9a48a'), hexc('#a8846e'), hexc('#dcbba0'), hexc('#8f6f5e')   # faded peach plaster
BR, BR_S, BR_H, MOR = C('brick'), C('brick_s'), C('brick_h'), C('mortar')
TRIM, TRIM_S, TRIM_H = hexc('#e8dcc0'), hexc('#b9a582'), hexc('#f4ece0')                   # window surrounds
SH_T, SH_S, SH_H = hexc('#6f9a92'), hexc('#557a74'), hexc('#8fb8ae')                       # shutters, faded teal
up = rooms['kids'][1]
f2 = rooms['kids'][1] + rooms['kids'][3]
f1 = HH
EAVE, BELT = (0, 30), (f2, f2 + 22)
PLINTH = HH - 24


def shade(c, k):
    r, g, b, a = c
    return (max(0, min(255, int(r * k))), max(0, min(255, int(g * k))), max(0, min(255, int(b * k))), a)


def fput(x, y, c):
    if 0 <= x < HW and 0 <= y < HH:
        fp[x, y] = C(c) if isinstance(c, str) else c


def darken(x, y, k):
    if 0 <= x < HW and 0 <= y < HH and fp[x, y][3]:
        fp[x, y] = shade(fp[x, y], k)


def bricks_at(x, y):
    row = y // 8
    off = (row % 2) * 10
    if y % 8 == 7 or (x + off) % 20 == 19:
        return MOR
    v = (x // 20 * 7 + row * 13) % 11
    if v == 0:
        return BR_S
    if v == 5 and y % 8 == 0:
        return BR_H
    return BR


def vnoise(seed, scale):
    r = random.Random(seed)
    pts = [r.random() for _ in range(256)]

    def f(x):
        i, t = int(x // scale), (x % scale) / scale
        t = t * t * (3 - 2 * t)
        return pts[i % 256] * (1 - t) + pts[(i + 1) % 256] * t
    return f


nx, ny = vnoise(5, 37), vnoise(6, 23)
# patches where the plaster fell off: irregular blobs (row-by-row wobble), brick shows through
peel = [(rnd.randint(30, HW - 90), rnd.randint(40, HH - 80), rnd.randint(22, 56), rnd.randint(14, 30)) for _ in range(8)]
peel_rag = [[rnd.randint(-5, 5) for _ in range(80)] for _ in peel]


def in_peel(x, y):
    for i, (px_, py_, pw, ph_) in enumerate(peel):
        if py_ <= y < py_ + ph_:
            k = y - py_
            wob = peel_rag[i][k % 80] // 2 + peel_rag[i][(k // 3) % 80] // 2
            taper = int(abs(k - ph_ / 2) * 0.9)
            if px_ + taper + wob <= x < px_ + pw - taper + wob:
                return True
    return False


for y in range(HH):
    for x in range(HW):
        if in_peel(x, y):
            fp[x, y] = bricks_at(x, y)
            continue
        n = nx(x + y * .3) * .6 + ny(y + x * .2) * .4      # soft blotches of damp and sun-fade
        c = PL_H if n > .74 and dith(x, y, (n - .74) * 4) else PL
        if n < .3 and dith(x, y, (.3 - n) * 3):
            c = PL_S
        if ((x * 73856093) ^ (y * 19349663)) % 29 == 0:
            c = PL_S                                 # grain of the render (scattered, no diagonal pattern)
        fp[x, y] = c
# the plaster edge around each patch: a lit lip on top/left, a shadow on bottom/right
for y in range(1, HH - 1):
    for x in range(1, HW - 1):
        if fp[x, y] in (PL, PL_S, PL_H):
            if in_peel(x + 1, y) or in_peel(x, y + 1):
                fp[x, y] = PL_H
            elif in_peel(x - 1, y) or in_peel(x, y - 1):
                fp[x, y] = PL_D
# corners: the plaster wraps round to the edge, with pale stone quoins set into it (Ваня: no brick columns
# down the sides). Blocks alternate long and short, each with a lit top/left lip and a shaded bottom/right.
STONE, STONE_H, STONE_S, STONE_D = hexc('#d8c6a6'), hexc('#ece0c6'), hexc('#b7a283'), hexc('#8f7a62')
for side in (0, 1):
    for i, qy in enumerate(range(EAVE[1], HH - 24, 17)):
        qw = 17 if i % 2 == 0 else 10
        x0_ = 1 if side == 0 else HW - 1 - qw
        x1_ = x0_ + qw
        y1_ = min(qy + 15, HH - 25)
        for y in range(qy, y1_):
            for x in range(x0_, x1_):
                c = STONE
                if y == qy or (x == x0_ and side == 0):
                    c = STONE_H
                elif y == y1_ - 1 or (x == x1_ - 1 and side == 1) or x == x1_ - 1:
                    c = STONE_S
                if ((x * 7349 + y * 1931) % 23) == 0:
                    c = STONE_S                              # pores in the stone
                fp[x, y] = c
        for x in range(x0_, x1_ + 1):                        # the shadow under each block on the plaster
            if 0 <= x < HW and y1_ < HH and fp[x, y1_] in (PL, PL_S, PL_H):
                fp[x, y1_] = PL_D
        for y in range(qy, y1_):                             # and beside it, away from the corner
            xs_ = x1_ if side == 0 else x0_ - 1
            if fp[xs_, y] in (PL, PL_S, PL_H):
                fp[xs_, y] = PL_D if side == 0 else PL_S
for y in range(HH):
    fput(0, y, OUT); fput(HW - 1, y, OUT)
    fput(1, y, PL_H) if fp[1, y] in (PL, PL_S) else None

# hairline cracks: random walks, darker line with a light lip under it
cr = random.Random(9)
for (sx, sy, n) in ((60, 60, 70), (300, 40, 90), (560, 230, 60), (770, 120, 80), (420, 300, 50), (250, 250, 40)):
    x, y = sx, sy
    for _ in range(n):
        x += cr.choice((-1, 0, 1, 1)); y += cr.choice((0, 1, 1))
        if 23 < x < HW - 23 and 0 < y < HH - 1 and fp[x, y] in (PL, PL_S, PL_H):
            fp[x, y] = PL_D
            if fp[x, y + 1] in (PL, PL_S):
                fp[x, y + 1] = PL_H

# eave band (roof slab) and the belt course between floors: a moulding with dentils and a cast shadow
for (y0, y1) in (EAVE, BELT):
    fd.rectangle((0, y0, HW - 1, y1), fill=C('floor'))
    fd.line((0, y0, HW - 1, y0), fill=C('floor_h'))
    fd.line((0, y0 + 1, HW - 1, y0 + 1), fill=C('floor_h'))
    fd.line((0, y0 + 6, HW - 1, y0 + 6), fill=C('floor_s'))            # the top fillet
    fd.line((0, y1, HW - 1, y1), fill=OUT)
    fd.line((0, y1 - 3, HW - 1, y1 - 3), fill=C('floor_s'))
    for x in range(6, HW - 6, 14):                                     # dentil blocks under the moulding
        fd.rectangle((x, y1 + 1, x + 7, y1 + 4), fill=C('floor'), outline=OUT)
        fd.line((x + 1, y1 + 2, x + 6, y1 + 2), fill=C('floor_h'))
    for x in range(1, HW - 1):                                         # cast shadow under it
        for k in range(5, 9):
            darken(x, y1 + k, .78 if k < 7 else .88)
    for x in range(0, HW, 3):                                          # grime streaks running down from it
        if (x * 37) % 11 < 3:
            for k in range(9, 9 + (x * 13) % 26):
                if dith(x, y1 + k, .5 - k / 70):
                    darken(x, y1 + k, .86)

# plinth: rough concrete blocks along the ground, damp at the bottom
for y in range(PLINTH, HH):
    for x in range(1, HW - 1):
        c = C('floor') if (x // 44 + y // 12) % 2 else shade(C('floor'), .92)
        if (y - PLINTH) % 12 == 0 or (x + (y // 12) * 22) % 44 == 0:
            c = C('floor_s')
        if y - PLINTH == 1:
            c = C('floor_h')
        if y > HH - 8 and dith(x, y, (y - HH + 8) / 9):
            c = shade(c, .75)
        fp[x, y] = c
fd.line((0, PLINTH - 1, HW - 1, PLINTH - 1), fill=OUT)
# a darker band of grime above the plinth
for y in range(PLINTH - 26, PLINTH - 1):
    for x in range(1, HW - 1):
        if dith(x, y, (y - PLINTH + 26) / 40):
            darken(x, y, .88)
# two basement vents in the plinth: the cellar is under here (a hint for the curious)
for vx in (150, 660):
    fd.rectangle((vx, PLINTH + 5, vx + 26, PLINTH + 17), fill=C('bg_s'), outline=OUT)
    for k in range(vx + 3, vx + 25, 4):
        fd.line((k, PLINTH + 6, k, PLINTH + 16), fill=C('metal_s'))
    fd.line((vx + 1, PLINTH + 6, vx + 25, PLINTH + 6), fill=C('metal'))
fd.rectangle((0, 0, HW - 1, HH - 1), outline=OUT)

SKY_REFLECT = [C('sky2'), C('sky3'), C('sky4'), C('city'), hexc('#2a1420')]   # glass, top to bottom


def glass(x0, y0, x1, y1):
    """Glass reflecting the sunset: warm at the top, dark below, with dithered transitions and diagonal glints."""
    h = max(1, y1 - y0)
    for y in range(y0, y1 + 1):
        t = (y - y0) / h * (len(SKY_REFLECT) - 1.01)
        i = int(t)
        for x in range(x0, x1 + 1):
            c = SKY_REFLECT[i + 1] if dith(x, y, t - i) else SKY_REFLECT[i]
            k = (x - x0 + (y - y0)) % 40
            if k < 3:
                c = shade(c, 1.35)                  # a sheen running diagonally
            elif k == 3:
                c = shade(c, 1.15)
            fput(x, y, c)


def star_crack(cx, cy, r, x0, y0, x1, y1):
    """A broken pane: a dark hole with cracks radiating out of it."""
    for y in range(cy - r // 3, cy + r // 3 + 1):
        for x in range(cx - r // 3, cx + r // 3 + 1):
            if (x - cx) ** 2 + (y - cy) ** 2 <= (r // 3) ** 2 and x0 <= x <= x1 and y0 <= y <= y1:
                fput(x, y, '#1c0f16')
    for a in (10, 60, 115, 170, 220, 290, 330):
        for s in range(r // 3, r):
            x = cx + round(math.cos(math.radians(a)) * s)
            y = cy + round(math.sin(math.radians(a)) * s)
            if x0 <= x <= x1 and y0 <= y <= y1:
                fput(x, y, TRIM_H if s % 4 else TRIM_S)


def curtain(x0, y0, x1, y1, base, side):
    """A curtain gathered to one side and tied back: folds as darker stripes, a lit edge."""
    b, s = hexc(base[0]), hexc(base[1])
    w = x1 - x0
    for y in range(y0, y1 + 1):
        t = (y - y0) / max(1, y1 - y0)
        pinch = 1 - .55 * math.exp(-((t - .62) ** 2) / .01)      # the tie-back
        cw = int(w * pinch)
        for k in range(cw):
            x = x0 + k if side < 0 else x1 - k
            c = s if (k * 5 // max(1, cw)) % 2 else b
            if k == cw - 1:
                c = OUT
            elif k == cw - 2:
                c = shade(b, 1.15)
            fput(x, y, c)


def shutter(sx, y0, y1, askew=0):
    """A louvred shutter; `askew` px = it hangs off its lower hinge and the bottom swings out."""
    h = y1 - y0
    for y in range(y0, y1 + 1):
        off = round(askew * (y - y0) / h)
        for x in range(sx, sx + 15):
            X = x + off
            if x in (sx, sx + 14) or y in (y0, y1):
                c = OUT
            elif x in (sx + 1, sx + 2) or y in (y0 + 1, y0 + 2):
                c = SH_H if x == sx + 1 or y == y0 + 1 else SH_T
            elif (y - y0) % 5 == 0:
                c = shade(SH_S, .85)
            elif (y - y0) % 5 == 1:
                c = SH_H
            else:
                c = SH_T if x < sx + 11 else SH_S
            if (x * 7 + y * 3) % 31 == 0:
                c = TRIM_S                                       # flaking paint
            fput(X, y, c)
    for hy in (y0 + 8, y1 - 8):                                  # hinges
        fd.rectangle((sx - 3 + (askew if hy > y0 + 20 else 0), hy, sx + 4, hy + 2), fill=C('metal_s'), outline=OUT)


def facade_window(x0, y0, x1, y1, curtain_cols=None, boards=False, broken=None, tape=False, askew=0, box=False, lit=False):
    # stone surround with a keystone; a shadow cast down-right onto the wall
    for y in range(y0 - 8, y1 + 20):
        for x in range(x0 - 8, x1 + 14):
            darken(x + 3, y + 3, .9) if (x > x1 + 8 or y > y1 + 8) else None
    fd.rectangle((x0 - 8, y0 - 8, x1 + 8, y1 + 8), fill=TRIM, outline=OUT)
    fd.line((x0 - 7, y0 - 7, x1 + 7, y0 - 7), fill=TRIM_H); fd.line((x0 - 7, y0 - 7, x0 - 7, y1 + 7), fill=TRIM_H)
    fd.line((x0 - 7, y1 + 7, x1 + 7, y1 + 7), fill=TRIM_S); fd.line((x1 + 7, y0 - 7, x1 + 7, y1 + 7), fill=TRIM_S)
    kx = (x0 + x1) // 2
    fd.polygon([(kx - 8, y0 - 14), (kx + 8, y0 - 14), (kx + 6, y0 - 4), (kx - 6, y0 - 4)], fill=TRIM, outline=OUT)
    fd.line((kx - 7, y0 - 13, kx + 7, y0 - 13), fill=TRIM_H)
    # the deep reveal: the opening is set back, the top and left inner faces are in shadow
    fd.rectangle((x0, y0, x1, y1), fill=hexc('#2a1420'), outline=OUT)
    glass(x0 + 5, y0 + 5, x1 - 1, y1 - 1)
    fd.rectangle((x0 + 1, y0 + 1, x1 - 1, y0 + 4), fill=shade(TRIM_S, .7))
    fd.rectangle((x0 + 1, y0 + 1, x0 + 4, y1 - 1), fill=shade(TRIM_S, .8))
    if lit:                                                     # a warm light deep inside (unused for now)
        fd.rectangle((x0 + 10, y0 + 30, x0 + 20, y1 - 8), fill=C('light'))
    if curtain_cols:
        curtain(x0 + 5, y0 + 5, x0 + 5 + (x1 - x0) // 4, y1 - 2, curtain_cols, -1)
        curtain(x1 - 1 - (x1 - x0) // 4, y0 + 5, x1 - 1, y1 - 2, curtain_cols, 1)
        fd.rectangle((x0 + 3, y0 + 3, x1 - 1, y0 + 5), fill=C('wood_s'))         # curtain rod
    # sash bars: thick off-white wood, a lit top/left edge on each bar
    mx, my = (x0 + x1) // 2, (y0 + y1) // 2 - 6
    fd.rectangle((mx - 2, y0 + 1, mx + 2, y1 - 1), fill=TRIM, outline=OUT)
    fd.rectangle((x0 + 1, my - 2, x1 - 1, my + 2), fill=TRIM, outline=OUT)
    fd.line((mx - 1, y0 + 2, mx - 1, y1 - 2), fill=TRIM_H); fd.line((x0 + 2, my - 1, x1 - 2, my - 1), fill=TRIM_H)
    if broken:
        bx, by = broken
        star_crack(bx, by, 18, x0 + 5, y0 + 5, x1 - 1, y1 - 1)
    if tape:                                                    # a cracked pane held with a blue tape cross
        tx0, ty0, tx1, ty1 = mx + 6, my + 6, x1 - 6, y1 - 6
        fd.line((tx0, ty0, tx1, ty1), fill=C('#5b6f8c'), width=3); fd.line((tx0, ty1, tx1, ty0), fill=C('#5b6f8c'), width=3)
        fd.line((tx0, ty0 - 1, tx1, ty1 - 1), fill=C('#7f8ea3'))
    # the sill sticks out: a lit top, a dark front, a shadow and a rust-brown drip stain under it
    fd.rectangle((x0 - 14, y1 + 8, x1 + 14, y1 + 14), fill=TRIM, outline=OUT)
    fd.line((x0 - 13, y1 + 9, x1 + 13, y1 + 9), fill=TRIM_H)
    fd.line((x0 - 13, y1 + 13, x1 + 13, y1 + 13), fill=TRIM_S)
    for x in range(x0 - 13, x1 + 16):
        for k in range(15, 19):
            darken(x, y1 + k, .8)
    for x in range(x0 - 6, x1 + 6, 3):
        n = (x * 17) % 13 + 6
        for k in range(19, 19 + n):
            if dith(x, y1 + k, 1 - (k - 19) / n):
                darken(x, y1 + k, .88)
    shutter(x0 - 26, y0 - 4, y1 + 4)
    shutter(x1 + 11, y0 - 4, y1 + 4, askew)
    if boards:                                                  # boarded up: two planks with grain and rusty nails
        for (ya, yb, col) in ((y0 + 16, y0 + 34, 'wood'), (y1 - 24, y1 - 42, 'wood_s')):
            fd.line((x0 - 10, ya, x1 + 10, yb), fill=OUT, width=13)
            fd.line((x0 - 9, ya, x1 + 9, yb), fill=C(col), width=10)
            fd.line((x0 - 9, ya - 3, x1 + 9, yb - 3), fill=C('wood_h'))
            for k in range(x0 - 4, x1 + 6, 17):
                t = (k - x0 + 9) / (x1 - x0 + 18)
                yy = round(ya + (yb - ya) * t)
                fput(k, yy + 1, 'wood_d'); fput(k + 1, yy + 1, 'wood_d')
            for (nx_, ny_) in ((x0 - 4, ya + (yb - ya) * .04), (x1 + 4, yb - (yb - ya) * .04)):
                fput(nx_, round(ny_), 'metal'); fput(nx_, round(ny_) + 1, 'rust'); fput(nx_, round(ny_) + 2, 'rust'); fput(nx_, round(ny_) + 4, 'rust')
    if box:                                                     # a flower box under the window, dry stalks in it
        fd.rectangle((x0 - 4, y1 + 15, x1 + 4, y1 + 27), fill=C('wood_s'), outline=OUT)
        fd.line((x0 - 3, y1 + 16, x1 + 3, y1 + 16), fill=C('wood'))
        for k in range(x0 + 2, x1, 7):
            h = 6 + (k * 7) % 11
            fd.line((k, y1 + 15, k + (k % 3) - 1, y1 + 15 - h), fill=hexc('#8a8f52'))
            fput(k + (k % 3) - 1, y1 + 14 - h, hexc('#62673a'))


facade_window(118, up + 48, 206, up + 130, curtain_cols=('#8ea8c8', '#7088a8'))                         # kids' room: blue curtains
facade_window(624, up + 48, 712, up + 130, curtain_cols=('#c0a0b8', '#a08098'), broken=(696, up + 64))  # parents' bedroom
facade_window(128, f2 + 70, 216, f2 + 146, boards=True, broken=(150, f2 + 120))                       # living room, boarded up
facade_window(634, f2 + 70, 722, f2 + 146, tape=True, askew=7, box=True)                               # kitchen

# ---- front door: a recessed panelled door with a fanlight, a little canopy, steps and a lamp
dx0, dx1 = DOOR_X - 24, DOOR_X + 24
# canopy on two brackets, with its shadow
for x in range(dx0 - 16, dx1 + 22):
    for k in range(0, 10):
        darken(x, f1 - 104 + k, .78)
fd.polygon([(dx0 - 20, f1 - 116), (dx1 + 20, f1 - 116), (dx1 + 12, f1 - 128), (dx0 - 12, f1 - 128)], fill=C('brick_s'), outline=OUT)
for k in range(dx0 - 10, dx1 + 12, 6):                          # roof tiles on the canopy
    fd.line((k, f1 - 127, k - 2, f1 - 117), fill=C('brick'))
fd.line((dx0 - 11, f1 - 127, dx1 + 11, f1 - 127), fill=C('brick_h'))
fd.rectangle((dx0 - 16, f1 - 116, dx1 + 16, f1 - 106), fill=C('floor'), outline=OUT)
fd.line((dx0 - 15, f1 - 115, dx1 + 15, f1 - 115), fill=C('floor_h'))
for bx in (dx0 - 12, dx1 + 6):
    fd.polygon([(bx, f1 - 106), (bx + 6, f1 - 106), (bx + 6, f1 - 92)], fill=C('wood_s'), outline=OUT)
# door frame (architrave), then the dark recess, then the door itself
fd.rectangle((dx0 - 8, f1 - 106, dx1 + 8, f1 - 1), fill=TRIM, outline=OUT)
fd.line((dx0 - 7, f1 - 105, dx0 - 7, f1 - 2), fill=TRIM_H); fd.line((dx1 + 7, f1 - 105, dx1 + 7, f1 - 2), fill=TRIM_S)
fd.rectangle((dx0 - 2, f1 - 100, dx1 + 2, f1 - 6), fill=hexc('#2a1420'), outline=OUT)
glass(dx0 + 1, f1 - 99, dx1 - 1, f1 - 90)                       # fanlight
for k in range(dx0 + 8, dx1, 8):
    fd.line((k, f1 - 99, k, f1 - 90), fill=TRIM)
fd.line((dx0 - 1, f1 - 89, dx1 + 1, f1 - 89), fill=TRIM)
fd.rectangle((dx0, f1 - 88, dx1, f1 - 7), fill=C('#5f8f88'), outline=OUT)
fd.line((dx0 + 1, f1 - 87, dx0 + 1, f1 - 8), fill=SH_H)
fd.line((dx1 - 1, f1 - 87, dx1 - 1, f1 - 8), fill=SH_S)
for (py0, py1) in ((f1 - 82, f1 - 56), (f1 - 46, f1 - 14)):     # raised panels: lit top/left, dark bottom/right
    for (qx0, qx1) in ((dx0 + 5, DOOR_X - 3), (DOOR_X + 3, dx1 - 5)):
        fd.rectangle((qx0, py0, qx1, py1), fill=C('#55807a'))
        fd.line((qx0, py0, qx1, py0), fill=SH_H); fd.line((qx0, py0, qx0, py1), fill=SH_H)
        fd.line((qx0, py1, qx1, py1), fill=C('#3f625c')); fd.line((qx1, py0, qx1, py1), fill=C('#3f625c'))
fd.rectangle((DOOR_X - 8, f1 - 80, DOOR_X + 8, f1 - 66), fill=hexc('#2a1420'), outline=OUT)   # a little window in the door
glass(DOOR_X - 7, f1 - 79, DOOR_X + 7, f1 - 67)
for (sx, sy) in ((dx0 + 4, f1 - 30), (dx0 + 20, f1 - 20), (dx0 + 9, f1 - 64)):                # scratches and chipped paint
    fd.line((sx, sy, sx + 5, sy + 3), fill=TRIM_S)
fd.rectangle((dx1 - 10, f1 - 52, dx1 - 5, f1 - 47), fill=C('metal'), outline=OUT)            # knob (her E sparkle sits here)
fput(dx1 - 9, f1 - 51, 'light')
fd.rectangle((dx1 - 9, f1 - 44, dx1 - 6, f1 - 40), fill=C('metal_s'))                        # keyhole plate
# house number plaque, a dead wall lamp with a cracked glass, the electricity meter with its cable
fd.rectangle((dx1 + 14, f1 - 86, dx1 + 28, f1 - 70), fill=C('#e8d9b0'), outline=OUT)
fd.line((dx1 + 17, f1 - 82, dx1 + 25, f1 - 82), fill=OUT); fd.line((dx1 + 25, f1 - 82, dx1 + 20, f1 - 74), fill=OUT)
fd.rectangle((dx0 - 32, f1 - 98, dx0 - 20, f1 - 82), fill=C('metal_s'), outline=OUT)
fd.rectangle((dx0 - 30, f1 - 94, dx0 - 22, f1 - 84), fill=hexc('#6e6050'))
fd.line((dx0 - 29, f1 - 93, dx0 - 24, f1 - 86), fill=TRIM_S)
fd.rectangle((dx0 - 28, f1 - 102, dx0 - 24, f1 - 98), fill=C('metal_s'), outline=OUT)
mx0 = dx1 + 40
fd.rectangle((mx0, f1 - 98, mx0 + 22, f1 - 70), fill=C('metal_s'), outline=OUT)                 # meter box
fd.rectangle((mx0 + 3, f1 - 94, mx0 + 19, f1 - 84), fill=hexc('#2a1420'), outline=OUT)
fd.ellipse((mx0 + 7, f1 - 92, mx0 + 15, f1 - 86), outline=C('metal'))
fd.line((mx0 + 1, f1 - 97, mx0 + 21, f1 - 97), fill=C('metal'))
for (cx, cy) in ((mx0 + 11, f1 - 99),):
    x, y = cx, cy
    while y > EAVE[1] + 10:                                     # the cable up to the eaves, stapled
        fput(x, y, OUT); fput(x + 1, y, OUT)
        if y % 30 == 0:
            fd.rectangle((x - 1, y, x + 2, y + 1), fill=C('metal'))
        y -= 1
# mailbox by the door, two steps and a worn doormat
fd.rectangle((dx1 + 30, f1 - 62, dx1 + 48, f1 - 46), fill=C('#5b6f8c'), outline=OUT)
fd.line((dx1 + 31, f1 - 61, dx1 + 47, f1 - 61), fill=C('#7f8ea3'))
fd.line((dx1 + 32, f1 - 56, dx1 + 46, f1 - 56), fill=C('#3e4c66'))
for (sx0, sx1, sy0, sy1) in ((dx0 - 18, dx1 + 18, f1 - 6, f1 - 1), (dx0 - 10, dx1 + 10, f1 - 11, f1 - 6)):
    fd.rectangle((sx0, sy0, sx1, sy1), fill=C('floor_h'), outline=OUT)
    fd.line((sx0 + 1, sy0 + 1, sx1 - 1, sy0 + 1), fill=hexc('#b9a582'))
    fd.line((sx1 - 6, sy0 + 2, sx1 - 2, sy1 - 1), fill=C('floor_s'))     # a chip off the corner
fd.rectangle((dx0 - 2, f1 - 13, dx1 + 2, f1 - 11), fill=C('scarf_s'), outline=OUT)                  # doormat
for k in range(dx0, dx1, 4):
    fput(k, f1 - 12, 'scarf')
# a pot with a dry plant
fd.polygon([(dx0 - 44, f1 - 20), (dx0 - 26, f1 - 20), (dx0 - 29, f1 - 1), (dx0 - 41, f1 - 1)], fill=C('brick'), outline=OUT)
fd.line((dx0 - 43, f1 - 19, dx0 - 27, f1 - 19), fill=C('brick_h'))
for k in range(5):
    fd.line((dx0 - 35, f1 - 20, dx0 - 44 + k * 4, f1 - 38 + (k % 2) * 7), fill=C('wood_s'))
# dry ivy climbing the left corner, with a few dead leaves
iv = random.Random(3)
for (x, y, top) in ((26, HH - 26, up + 20), (40, HH - 26, f2 + 40)):
    for _ in range(260):
        x = max(4, min(120, x + iv.choice((-1, 0, 0, 1))))
        y -= iv.choice((0, 1, 1, 2))
        if y < top:
            break
        fput(x, y, 'wood_s'); fput(min(HW - 1, x + 1), y, 'wood_d')
        if iv.random() < .35:
            fput(min(HW - 1, x + 1), y, '#8a8f52')
            fput(max(0, x - 1), min(HH - 1, y + 1), '#62673a')
            if iv.random() < .4:
                fput(max(0, x - 2), min(HH - 1, y + 1), '#8a8f52')

# the porch crate she wakes up against (it collides outside; see make_level_start.py)
for ty in range(HY // T, (HY + HH) // T):
    for tx in range(HX // T, (HX + HW) // T):
        if mat.get(layer('world')[ty * GW + tx] & 0x1FFFFFFF) == 'crate':
            x0, y0 = tx * T - HX, ty * T - HY
            fd.rectangle((x0, y0, x0 + T - 1, y0 + T - 1), fill=C('wood'), outline=OUT)
            for yy in range(y0 + 8, y0 + T, 8):
                fd.line((x0 + 1, yy, x0 + T - 2, yy), fill=C('wood_s'))
            fd.line((x0 + 3, y0 + T - 4, x0 + T - 4, y0 + 3), fill=C('wood_s'), width=3)
            fd.rectangle((x0 + 1, y0 + 1, x0 + T - 2, y0 + 3), fill=C('wood_h'))

# ====================================================================== basement + hatch lid
# basement.png covers the `basement` rectangle: the ground floor slab (with the open hatch) and the storey under it.
# The game shows it only inside the house once the hatch is unlocked; until then you see plain earth (world.png).
# hatch.png is the closed lid with the padlock, drawn over the hall floor until she opens it.
base_obj = next((o for o in objects if o.get('type') == 'basement'), None)
hatch_obj = next((o for o in objects if o.get('type') == 'hatch'), None)
basement_png = None
if base_obj:
    BX, BY, BW, BH = base_obj['x'], base_obj['y'], base_obj['width'], base_obj['height']
    world_img = Image.open(ROOT / f'src/assets/levels/{LEVEL}/world.png').convert('RGBA')
    bas = world_img.crop((BX, BY, BX + BW, BY + BH))            # slab on top and earth under the floor, as outside
    bp = bas.load()
    bd = ImageDraw.Draw(bas)
    br = random.Random(11)

    def bput(x, y, c):
        if 0 <= x < BW and 0 <= y < BH:
            bp[x, y] = C(c) if isinstance(c, str) else c

    def bbox(x0, y0, x1, y1, fill, line=OUT):
        bd.rectangle((x0, y0, x1, y1), fill=C(fill) if isinstance(fill, str) else fill, outline=line)

    CEIL = T                     # local y where the basement starts (under the ground floor slab)
    FLB = BH - T                 # local y of the basement floor
    # slab underside
    for x in range(BW):
        for y in range(20, CEIL):
            bput(x, y, 'floor_s' if y < CEIL - 3 else 'outline' if y == CEIL - 1 else 'bg_s')
    # back wall: rough dark stone of the old foundation, damp towards the floor
    stone = ('bg', 'bg_h', 'bg_s')
    for row, y0 in enumerate(range(CEIL, FLB, 14)):
        x = -(row % 2) * 11
        while x < BW:
            w = br.randint(16, 30)
            c = br.choice(stone)
            for y in range(y0, min(y0 + 14, FLB)):
                for xx in range(max(0, x), min(BW, x + w)):
                    col = c
                    if y == y0 or xx == x:
                        col = 'outline' if (xx + y) % 3 else 'mortar'
                    elif y == y0 + 1 and c != 'bg_s':
                        col = 'bg_h'
                    if y > FLB - 30 and dith(xx, y, (y - (FLB - 30)) / 40):
                        col = 'bg_s'                              # damp
                    bput(xx, y, col)
            x += w
    # cutaway of the outer walls: brick, like the walls of the house above
    for wx0 in (0, BW - T):
        for y in range(CEIL, FLB):
            for x in range(wx0, wx0 + T):
                lx = x - wx0
                row = y // 8
                c = 'mortar' if y % 8 == 7 or (lx + (row % 2) * 10) % 20 == 19 else 'brick_s' if (x * 7 + row * 13) % 11 == 0 else 'brick'
                bput(x, y, c)
            bput(wx0 + (T - 1 if wx0 == 0 else 0), y, 'outline')
    # floor slab
    for x in range(BW):
        for y in range(FLB, FLB + 16):
            bput(x, y, 'floor_h' if y == FLB else 'floor' if y < FLB + 12 else 'floor_s')
        bput(x, FLB + 16, 'outline')
        if (x * 13) % 29 == 0:
            bput(x, FLB + 1, 'floor_s')

    def local_b(px_x):
        return px_x - BX

    # partition between the boiler room and the cellar (brick above a doorway, like upstairs)
    rooms_b = {o['name']: (o['x'] - BX, o['y'] - BY, o['width'], o['height']) for o in objects
               if o.get('type') == 'room' and o['y'] >= BY}
    for tx in range(BX // T, (BX + BW) // T):
        for ty in range(BY // T + 1, (BY + BH) // T - 1):
            if inside_at(tx, ty) == 'brick' and BX < tx * T < BX + BW - T:
                x0, y0 = tx * T - BX, ty * T - BY
                for y in range(y0, y0 + T):                       # brick section, like the outer walls
                    for x in range(x0 + 4, x0 + T - 4):
                        row = y // 8
                        bput(x, y, 'mortar' if y % 8 == 7 or (x + (row % 2) * 10) % 20 == 19 else 'brick')
                    bput(x0 + 4, y, 'outline'); bput(x0 + T - 5, y, 'outline')
                if inside_at(tx, ty + 1) is None:                 # lintel and posts of the doorway
                    y1 = ty * T - BY + T
                    bbox(x0 + 1, y1 - 6, x0 + T - 2, y1, 'wood')
                    bbox(x0 + 3, y1, x0 + 8, FLB - 1, 'wood_s'); bbox(x0 + T - 9, y1, x0 + T - 4, FLB - 1, 'wood_s')

    # ---- the open hatch in the slab and the ladder down
    if hatch_obj:
        hx = hatch_obj['x'] - BX
        bbox(hx - 16, 0, hx + 15, CEIL - 1, 'outline', None)
        for y in range(2, CEIL - 1):
            for x in range(hx - 14, hx + 14):
                bput(x, y, 'bg_s' if y > 10 and dith(x, y, .4) else 'outline')
        bd.line((hx - 17, 0, hx - 17, CEIL - 1), fill=C('floor_h')); bd.line((hx + 16, 0, hx + 16, CEIL - 1), fill=C('floor_s'))
    for tx, ty0, ty1 in ladders((BY // T, (BY + BH) // T)):
        draw_ladder(bput, tx, ty0, ty1, BX, BY)

    # ---- boiler room: an old cast-iron stove right under the fireplace upstairs, its flue goes up into the chimney
    fire = inspect.get('fireplace', (0, 0))[0] + HX            # world px
    sx = fire - BX
    IRON, IRON_H, IRON_S = hexc('#3e3536'), hexc('#5d5150'), hexc('#2a2224')
    bd.rectangle((sx - 6, CEIL - 12, sx + 6, FLB - 78), fill=C('metal_s'), outline=OUT)   # flue, straight up into the slab (to the fireplace)
    bd.line((sx - 3, CEIL - 11, sx - 3, FLB - 78), fill=C('metal'))
    for yy in (CEIL + 20, CEIL + 58):
        bbox(sx - 8, yy, sx + 8, yy + 4, 'metal_s')                               # pipe clamps
    bbox(sx - 31, FLB - 80, sx + 31, FLB - 74, IRON_H)                            # top plate
    bbox(sx - 28, FLB - 74, sx + 28, FLB - 12, IRON)                              # body
    for yy in range(FLB - 70, FLB - 14, 6):
        bd.line((sx - 26, yy, sx - 22, yy), fill=IRON_H)
    for (rx, ry) in ((sx - 24, FLB - 70), (sx + 24, FLB - 70), (sx - 24, FLB - 17), (sx + 24, FLB - 17)):
        bput(rx, ry, 'metal')
    bbox(sx - 14, FLB - 52, sx + 14, FLB - 22, 'metal_s')                         # fire door frame
    bbox(sx - 11, FLB - 49, sx + 11, FLB - 25, IRON_S)
    for xx in range(sx - 8, sx + 9, 4):
        bd.line((xx, FLB - 45, xx, FLB - 37), fill=hexc('#6e3020'))               # slits, a faint old glow
    bbox(sx + 7, FLB - 31, sx + 12, FLB - 29, 'metal', None)                      # handle (the sparkle sits here)
    bbox(sx - 20, FLB - 19, sx + 20, FLB - 14, IRON_S)                            # ash pan
    for lx in (sx - 26, sx + 22):
        bbox(lx, FLB - 12, lx + 4, FLB - 1, IRON_S)
    # coal heap, firewood, an empty hook and a bucket
    for i in range(70):
        cx_, cy_ = sx + 40 + br.randint(0, 56), FLB - 1 - br.randint(0, 14)
        if cy_ > FLB - 1 - (14 - abs(cx_ - (sx + 68)) // 3):
            bd.ellipse((cx_ - 3, cy_ - 2, cx_ + 3, cy_ + 2), fill=IRON_S if i % 3 else IRON_H, outline=OUT)
    wx0 = sx + 106
    for r_ in range(4):
        for k in range(4 - r_ // 2):
            lx = wx0 + k * 15 + (r_ % 2) * 7
            ly = FLB - 8 - r_ * 13
            bd.ellipse((lx, ly - 7, lx + 13, ly + 6), fill=C('wood'), outline=OUT)
            bd.ellipse((lx + 4, ly - 3, lx + 9, ly + 2), outline=C('wood_s'))
    shx = wx0 + 70   # the shovel that stood here is gone: Нора finds it in the yard (the stove needs cleaning first)
    bd.line((shx + 8, FLB - 70, shx + 8, FLB - 64), fill=C('metal_s'), width=2)   # an empty hook on the wall
    bbox(shx + 30, FLB - 22, shx + 48, FLB - 1, 'metal_s')
    bd.arc((shx + 30, FLB - 34, shx + 48, FLB - 14), 180, 360, fill=OUT)

    # ---- cellar: workbench with the broken radio, a shelf of jars over food crates, a bulb, a sled
    rad = inspect.get('radio', (0, 0))[0] + HX - BX
    bbox(rad - 40, FLB - 34, rad + 64, FLB - 29, 'wood')                          # workbench
    bd.line((rad - 39, FLB - 33, rad + 63, FLB - 33), fill=C('wood_h'))
    for lx in (rad - 36, rad + 56):
        bbox(lx, FLB - 29, lx + 4, FLB - 1, 'wood_s')
    bbox(rad - 22, FLB - 60, rad + 20, FLB - 34, '#7a5638')                       # the radio
    bbox(rad - 18, FLB - 56, rad - 2, FLB - 42, '#3a2a26', None)                  # speaker grille
    for yy in range(FLB - 55, FLB - 42, 2):
        bd.line((rad - 17, yy, rad - 3, yy), fill=C('#5a4436'))
    bbox(rad, FLB - 54, rad + 16, FLB - 46, '#c9b9a0')                            # dial window
    bd.line((rad + 6, FLB - 53, rad + 6, FLB - 47), fill=C('brick'))
    for kx in (rad + 3, rad + 13):
        bd.ellipse((kx - 2, FLB - 43, kx + 2, FLB - 39), fill=C('metal'), outline=OUT)
    bd.line((rad + 18, FLB - 60, rad + 30, FLB - 84), fill=C('metal'))           # bent antenna
    bd.line((rad - 20, FLB - 36, rad + 18, FLB - 58), fill=C('metal_s'))          # crack across the case
    for i, (dx, c) in enumerate(((28, 'metal'), (36, 'wood_h'), (44, 'brick'))):  # screwdriver, wires, a tube
        bd.line((rad + dx, FLB - 35, rad + dx + 10, FLB - 37 + i), fill=C(c), width=2)
    shelf_cells = [(tx, ty) for ty in range(BY // T, (BY + BH) // T) for tx in range(BX // T, (BX + BW) // T)
                   if inside_at(tx, ty) == 'plank']
    if shelf_cells:
        s0 = min(c[0] for c in shelf_cells) * T - BX - 4
        s1 = (max(c[0] for c in shelf_cells) + 1) * T - BX + 4
        sy = shelf_cells[0][1] * T - BY
        bbox(s0, sy, s1, sy + 6, 'wood')
        bd.line((s0, sy, s1, sy), fill=C('wood_h'))
        for bx_ in (s0 + 8, s1 - 12):
            bd.polygon([(bx_, sy + 7), (bx_ + 4, sy + 7), (bx_ + 4, sy + 20)], fill=C('metal_s'))
        jar_cols = ('#a9472f', '#d0603e', '#8a8f52', '#e0a050', '#a9472f', '#c06070', '#8a8f52', '#e0a050')
        x = s0 + 6
        for i, c in enumerate(jar_cols):
            h_ = 10 + (i * 5) % 5
            bbox(x, sy - h_, x + 9, sy - 1, c)
            bbox(x + 1, sy - h_ - 3, x + 8, sy - h_, 'metal_s', None)
            bput(x + 2, sy - h_ + 2, 'light')
            bbox(x + 2, sy - h_ + 4, x + 7, sy - h_ + 6, '#e8d9b0', None)          # label
            x += 13 + (i % 3 == 2) * 4
        for i, cx_ in enumerate(range(s0 + 44, s1 - 30, 38)):                       # crates of tins under the shelf
            bbox(cx_, FLB - 30, cx_ + 34, FLB - 1, 'wood')
            for yy in range(FLB - 22, FLB - 1, 8):
                bd.line((cx_ + 1, yy, cx_ + 33, yy), fill=C('wood_s'))
            if i % 2 == 0:
                for k in range(3):
                    bbox(cx_ + 4 + k * 10, FLB - 40, cx_ + 11 + k * 10, FLB - 31, 'metal')
    bulb_x = rad + 110
    bd.line((bulb_x, CEIL, bulb_x, CEIL + 30), fill=OUT)
    bd.ellipse((bulb_x - 5, CEIL + 30, bulb_x + 5, CEIL + 41), fill=C('#d8d0b8'), outline=OUT)
    bk = rad + 96                                                               # an old bicycle leaning on the wall
    for wx_ in (bk, bk + 50):
        bd.ellipse((wx_ - 16, FLB - 33, wx_ + 16, FLB - 1), outline=OUT, width=3)
        bd.ellipse((wx_ - 14, FLB - 31, wx_ + 14, FLB - 3), outline=C('metal_s'))
        bput(wx_, FLB - 17, 'metal')
    for a, b in (((bk, FLB - 17), (bk + 20, FLB - 40)), ((bk + 20, FLB - 40), (bk + 44, FLB - 40)),
                 ((bk + 44, FLB - 40), (bk + 50, FLB - 17)), ((bk + 20, FLB - 40), (bk + 26, FLB - 17)),
                 ((bk + 26, FLB - 17), (bk, FLB - 17)), ((bk + 26, FLB - 17), (bk + 44, FLB - 40))):
        bd.line(a + b, fill=C('#5b6f8c'), width=3)
    bd.line((bk + 18, FLB - 44, bk + 26, FLB - 44), fill=OUT, width=3)            # saddle
    bd.line((bk + 44, FLB - 40, bk + 42, FLB - 50), fill=C('metal_s'), width=2)
    bd.line((bk + 38, FLB - 50, bk + 48, FLB - 50), fill=OUT, width=2)            # handlebar
    # cobwebs in the corners
    for (cx_, dirx) in ((T, 1), (BW - T - 1, -1)):
        for k in range(0, 22, 5):
            bd.line((cx_, CEIL + k, cx_ + dirx * (22 - k), CEIL), fill=C('metal_s'))
        bd.line((cx_, CEIL, cx_ + dirx * 16, CEIL + 16), fill=C('metal_s'))
    basement_png = bas

# the closed hatch lid with an iron ring and a padlock: 44×14, its bottom edge 5 px under the floor line
lid = Image.new('RGBA', (44, 14), (0, 0, 0, 0))
ld = ImageDraw.Draw(lid)
ld.rectangle((4, 7, 39, 13), fill=C('wood_s'), outline=OUT)
for x in range(6, 39, 6):
    ld.line((x, 8, x, 12), fill=C('wood_d'))
ld.line((5, 8, 38, 8), fill=C('wood'))
ld.ellipse((18, 1, 26, 9), outline=C('metal_s'), width=2)
ld.rectangle((30, 1, 36, 8), fill=C('metal'), outline=OUT)
ld.arc((30, -4, 36, 4), 180, 360, fill=C('metal_s'), width=2)

out_dir = ROOT / f'src/assets/levels/{LEVEL}'
# laid out in world units, saved at 2 px per unit with half-pixel detail (hd2x.py)
# the rooms: painted natively at 2× by interior2x.py (the 1× `inner` above is kept only as a reference layout)
from interior2x import paint as paint_rooms  # noqa: E402
from palette import PAL  # noqa: E402
house_rooms = {n: r for n, r in rooms.items() if r[1] < HH}
win_boxes = []
for name, (x0, y0, w, h) in house_rooms.items():
    xs = [x for x in range(x0, x0 + w) if any(is_window(x, y) for y in range(y0, y0 + h))]
    if xs:
        ys = [y for y in range(y0, y0 + h) if is_window(xs[0], y)]
        win_boxes.append((xs[0], ys[0], xs[-1], ys[-1]))
house_ladders = [(tx * T - HX, ty0 * T - HY, ty1 * T - HY) for tx, ty0, ty1 in ladders((HY // T, (HY + HH) // T))]
kit_shelf = [(tx, ty) for ty in range(HY // T, (HY + HH) // T) for tx in range(HX // T, (HX + HW) // T) if inside_at(tx, ty) == 'plank']
partitions = []
for px_col in sorted({r[0] + r[2] for r in house_rooms.values()}):
    if px_col >= HW - T:
        continue
    for name in ('kids', 'living'):
        ry, rh = house_rooms[name][1], house_rooms[name][3]
        top = next(ty * T - HY for ty in range((HY + ry) // T, (HY + ry + rh) // T) if inside_at((px_col + HX) // T, ty) is None)
        partitions.append((px_col, top, ry + rh))
interior_img = paint_rooms(dict(
    w=HW, h=HH, T=T, rooms=house_rooms, is_window=is_window, windows=win_boxes, ladders=house_ladders,
    door_x=DOOR_X, inspect={**inspect, 'drawing': next(((o['x'] - HX, o['y'] - HY) for o in objects if o.get('note') == 'drawing' or o['name'] == 'drawing'), (46, 192))},
    shelf=(min(c[0] for c in kit_shelf) * T - HX, (max(c[0] for c in kit_shelf) + 1) * T - HX, kit_shelf[0][1] * T - HY) if kit_shelf else None,
    partitions=partitions, roles=PAL))
interior_img.save(out_dir / 'interior@2x.png')
# a softly blurred copy: the game shows it in rooms that are dark or dim (Ваня: "чуть-чуть размытие")
from PIL import ImageFilter  # noqa: E402
interior_img.filter(ImageFilter.GaussianBlur(1.6)).save(out_dir / 'interior_blur@2x.png')
(out_dir / 'interior.png').unlink(missing_ok=True)
save_hd(fac, out_dir / 'facade.png')
save_hd(lid, out_dir / 'hatch.png')
if basement_png:
    save_hd(basement_png, out_dir / 'basement.png')
print(f'baked {LEVEL} house: {HW}x{HH} at ({HX}, {HY}), {len(rooms)} rooms')
