"""Paints the house of a level: the facade (seen from the street) and the rooms' decor (seen inside).

Run:  python3 tools/art/bake_house.py [level-name]      (default: start; run after bake_level.py)
Reads: src/assets/levels/<level>.json: the `house` rectangle, `room` rectangles, `door`, `inspect`
       points, the `background` layer (empty cells = windows) and the `interior` layer (ladders, furniture).
Writes src/assets/levels/<level>/:
  facade.png    the front of the house, the size of the `house` rectangle (covers the cutaway outside)
  interior.png  wallpaper, wooden floors and furniture of each room, same size; windows stay transparent

Mood (Ваня): pastel, a family nest with a history. Outside is wasteland, inside it is warm: faded
wallpaper, children's drawings, height marks on the door frame, a plaid, photos. Placeholder level of
detail: shapes and colours are right, an artist can redraw on top of these PNGs.
"""
import json
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
from palette import rgba  # noqa: E402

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


rooms = {o['name']: (o['x'] - HX, o['y'] - HY, o['width'], o['height']) for o in objects if o.get('type') == 'room'}
door = next(o for o in objects if o.get('type') == 'door')
DOOR_X = door['x'] - HX
inspect = {o['name']: (o['x'] - HX, o['y'] - HY) for o in objects if o.get('type') == 'inspect'}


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
for col in sorted({((o['x'] + o['width']) // T) for o in objects if o.get('type') == 'room'}):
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
# the hatch in the floor: planks with an iron ring and a padlock
hxp = inspect['hatch'][0]
box(d, hxp - 18, fl - 2, hxp + 18, fl + 5, 'wood_s')
for x in range(hxp - 16, hxp + 17, 6):
    d.line((x, fl - 1, x, fl + 4), fill=C('wood_d'))
d.ellipse((hxp - 4, fl - 8, hxp + 4, fl), outline=C('metal_s'), width=2)
box(d, hxp + 8, fl - 9, hxp + 14, fl - 2, 'metal')                     # padlock
d.arc((hxp + 8, fl - 14, hxp + 14, fl - 6), 180, 360, fill=C('metal_s'), width=2)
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
fac = Image.new('RGBA', (HW, HH), (0, 0, 0, 0))
fp = fac.load()
fd = ImageDraw.Draw(fac)
PL, PL_S, PL_H = hexc('#c9a48a'), hexc('#a8846e'), hexc('#dcbba0')     # faded peach plaster
BR, BR_S, MOR = C('brick'), C('brick_s'), C('mortar')
rag = [rnd.randint(0, 2) for _ in range(16)]
peel = [(rnd.randint(20, HW - 80), rnd.randint(30, HH - 70), rnd.randint(24, 60), rnd.randint(14, 34)) for _ in range(9)]


def bricks_at(x, y):
    row = y // 8
    off = (row % 2) * 10
    if y % 8 == 7 or (x + off) % 20 == 19:
        return MOR
    return BR_S if (x * 7 + row * 13) % 11 == 0 else BR


for y in range(HH):
    for x in range(HW):
        c = PL
        if (x * 13 + y * 7) % 17 == 0 or (y // 3 + x // 40) % 9 == 0 and (x + y) % 3 == 0:
            c = PL_S
        for (px_, py_, pw, ph_) in peel:            # plaster fallen off: brick shows through
            # an irregular blob: the edge wobbles by brick course and column
            ex = (rag[(y // 8) % 16] * pw) // 6
            ey = (rag[(x // 10) % 16] * ph_) // 6
            if px_ + ex <= x < px_ + pw - ex // 2 and py_ + ey <= y < py_ + ph_ - ey // 2:
                c = bricks_at(x, y)
        if x < 22 or x >= HW - 22:                  # brick corners
            c = bricks_at(x, y)
        fp[x, y] = c
# a darker band of grime above the ground
for y in range(HH - 30, HH):
    for x in range(HW):
        if (x * 5 + y) % 4 < (y - HH + 30) // 8:
            r, g, b, a = fp[x, y]
            fp[x, y] = (int(r * .82), int(g * .8), int(b * .8), a)
# eave band (roof slab) and belt course between the floors
for (y0, y1) in ((0, 30), (rooms['kids'][1] + rooms['kids'][3], rooms['kids'][1] + rooms['kids'][3] + 22)):
    fd.rectangle((0, y0, HW - 1, y1), fill=C('floor'))
    fd.line((0, y0, HW - 1, y0), fill=C('floor_h'))
    fd.line((0, y1, HW - 1, y1), fill=OUT)
    fd.line((0, y1 - 3, HW - 1, y1 - 3), fill=C('floor_s'))
fd.rectangle((0, 0, HW - 1, HH - 1), outline=OUT)


def facade_window(x0, y0, x1, y1, curtain=None, boards=False, lit=False):
    fd.rectangle((x0 - 6, y0 - 6, x1 + 6, y1 + 6), fill=C('#e8dcc0'), outline=OUT)   # plaster surround
    fd.rectangle((x0, y0, x1, y1), fill=C('#3a1c2c'), outline=OUT)
    for y in range(y0 + 1, y1):                  # sunset reflections on the glass: diagonal streaks
        for x in range(x0 + 1, x1):
            k = (x - x0 + (y - y0) * 26 // max(1, y1 - y0)) % 22
            if k < 6:
                fp[x, y] = C('#5c2a3e')
            elif k == 7:
                fp[x, y] = C('#7a3a4e')
    if curtain:
        fd.rectangle((x0 + 1, y0 + 1, x0 + 12, y1 - 1), fill=hexc(curtain[0]))
        fd.rectangle((x1 - 12, y0 + 1, x1 - 1, y1 - 1), fill=hexc(curtain[0]))
        fd.line((x0 + 6, y0 + 1, x0 + 6, y1 - 1), fill=hexc(curtain[1])); fd.line((x1 - 6, y0 + 1, x1 - 6, y1 - 1), fill=hexc(curtain[1]))
    fd.line(((x0 + x1) // 2, y0, (x0 + x1) // 2, y1), fill=C('#e8dcc0'), width=3)
    fd.line((x0, (y0 + y1) // 2 - 6, x1, (y0 + y1) // 2 - 6), fill=C('#e8dcc0'), width=3)
    fd.polygon([(x1 - 2, y0 + 2), (x1 - 14, y0 + 2), (x1 - 2, y0 + 18)], fill=C('jacket_s'))   # a cracked pane
    for sx in (x0 - 22, x1 + 7):                 # shutters, faded teal
        fd.rectangle((sx, y0 - 4, sx + 14, y1 + 4), fill=C('#6f9a92'), outline=OUT)
        for yy in range(y0, y1 + 2, 6):
            fd.line((sx + 2, yy, sx + 12, yy), fill=C('#557a74'))
    fd.rectangle((x0 - 10, y1 + 6, x1 + 10, y1 + 11), fill=C('floor_h'), outline=OUT)        # sill
    if boards:
        fd.line((x0 - 8, y0 + 18, x1 + 8, y0 + 34), fill=C('wood'), width=9)
        fd.line((x0 - 8, y1 - 26, x1 + 8, y1 - 40), fill=C('wood_s'), width=9)
        for (bx, by) in ((x0 - 4, y0 + 20), (x1 + 4, y0 + 32), (x0 - 4, y1 - 28), (x1 + 4, y1 - 39)):
            fp[bx, by] = C('metal')


up = rooms['kids'][1]
f2 = rooms['kids'][1] + rooms['kids'][3]
f1 = HH
facade_window(118, up + 50, 206, up + 140, curtain=('#8ea8c8', '#7088a8'))          # kids' room: blue curtains
facade_window(624, up + 50, 712, up + 140, curtain=('#c0a0b8', '#a08098'))          # parents' bedroom
facade_window(128, f2 + 56, 216, f2 + 136, boards=True)                             # living room, boarded up
facade_window(634, f2 + 56, 722, f2 + 136)                                           # kitchen
# front door with a porch
dx0, dx1 = DOOR_X - 24, DOOR_X + 24
fd.rectangle((dx0 - 14, f1 - 116, dx1 + 14, f1 - 104), fill=C('floor'), outline=OUT)   # little canopy
fd.polygon([(dx0 - 18, f1 - 116), (dx1 + 18, f1 - 116), (dx1 + 10, f1 - 126), (dx0 - 10, f1 - 126)], fill=C('brick_s'), outline=OUT)
fd.rectangle((dx0 - 6, f1 - 104, dx1 + 6, f1 - 1), fill=C('#e8dcc0'), outline=OUT)
fd.rectangle((dx0, f1 - 98, dx1, f1 - 8), fill=C('#5f8f88'), outline=OUT)
for yy in (f1 - 90, f1 - 50):
    fd.rectangle((dx0 + 6, yy, dx1 - 6, yy + 34), fill=C('#55807a'), outline=C('#456a64'))
fd.rectangle((DOOR_X - 10, f1 - 86, DOOR_X + 10, f1 - 70), fill=C('#3a1c2c'), outline=OUT)
fd.line((DOOR_X - 9, f1 - 74, DOOR_X + 2, f1 - 85), fill=C('#7a3a4e'), width=2)
fd.rectangle((dx1 - 10, f1 - 52, dx1 - 5, f1 - 47), fill=C('metal'), outline=OUT)       # knob
fd.rectangle((dx1 + 12, f1 - 84, dx1 + 24, f1 - 72), fill=C('#e8d9b0'), outline=OUT)    # house number 7
fd.line((dx1 + 15, f1 - 81, dx1 + 21, f1 - 81), fill=OUT); fd.line((dx1 + 21, f1 - 81, dx1 + 17, f1 - 75), fill=OUT)
fd.rectangle((dx0 - 16, f1 - 8, dx1 + 16, f1 - 1), fill=C('floor_h'), outline=OUT)      # step
fd.line((dx0 - 15, f1 - 7, dx1 + 15, f1 - 7), fill=C('#b9a582'))
# dead wall lamp, a mailbox, a pot with a dry plant
fd.rectangle((dx0 - 30, f1 - 96, dx0 - 22, f1 - 84), fill=C('metal_s'), outline=OUT)
fd.rectangle((dx0 - 28, f1 - 84, dx0 - 24, f1 - 80), fill=C('#6e6050'))
fd.rectangle((dx1 + 28, f1 - 62, dx1 + 46, f1 - 48), fill=C('#5b6f8c'), outline=OUT)
fd.line((dx1 + 30, f1 - 58, dx1 + 44, f1 - 58), fill=C('#3e4c66'))
fd.polygon([(dx0 - 40, f1 - 18), (dx0 - 24, f1 - 18), (dx0 - 27, f1 - 1), (dx0 - 37, f1 - 1)], fill=C('brick'), outline=OUT)
for k in range(5):
    fd.line((dx0 - 32, f1 - 18, dx0 - 40 + k * 4, f1 - 34 + (k % 2) * 6), fill=C('wood_s'))
# dry ivy climbing the left corner
iv = random.Random(3)
x, y = 26, HH - 4
for _ in range(220):
    x = max(4, min(120, x + iv.choice((-1, 0, 0, 1))))
    y -= iv.choice((0, 1, 1, 2))
    if y < up + 20:
        break
    fp[x, y] = C('wood_s'); fp[min(HW - 1, x + 1), y] = C('wood_d')
    if iv.random() < .4:
        fp[min(HW - 1, x + 1), y] = C('#8a8f52')
        fp[max(0, x - 1), y + 1 if y + 1 < HH else y] = C('#62673a')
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

out_dir = ROOT / f'src/assets/levels/{LEVEL}'
inner.save(out_dir / 'interior.png', optimize=True)
fac.save(out_dir / 'facade.png', optimize=True)
print(f'baked {LEVEL} house: {HW}x{HH} at ({HX}, {HY}), {len(rooms)} rooms')
