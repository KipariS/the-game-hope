"""Builds the starting level (a two-storey house in the middle of a wasteland, rooms open as you walk in) (Tiled JSON) and the collision tileset from ASCII maps below.

Run: python3 tools/make_level_start.py
Output: src/assets/levels/start.json, src/assets/tilesets/collision.png

The tiles are only an editing aid for Tiled: the game never draws them. What the player
sees is painted by tools/art/bake_level.py from this same map (run it after any change).

You can also edit the JSON in Tiled directly and then run only bake_level.py.
"""
import json
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
T = 32

# Tile id -> (kind for movement, material for the painter, colour in Tiled, ascii char)
TILES = [
    ('solid', 'brick', (208, 96, 62), '#'),      # 0 lit brick wall
    ('solid', 'concrete', (147, 119, 106), '='),  # 1 concrete floor slab
    ('solid', 'earth', (122, 78, 41), 'g'),       # 2 ground
    ('platform', 'plank', (217, 162, 94), '-'),    # 3 plank, jump up through it
    ('ladder', 'ladder', (246, 198, 107), 'H'),     # 4 ladder
    (None, 'backwall', (94, 58, 54), 'b'),        # 5 dark back wall (background layer)
    ('solid', 'crate', (178, 123, 64), 'c'),      # 6 crate
    ('solid', 'rubble', (110, 88, 80), 'r'),      # 7 rubble / stones
    (None, 'roof', (60, 40, 50), 'R'),            # 8 roof (background layer, decoration)
    ('solid', 'furniture', (190, 150, 170), 'f'),  # 9 furniture: solid, painted by tools/art/bake_house.py
]
CHAR = {t[3]: i for i, t in enumerate(TILES)}

W, H = 140, 30
GROUND_TOP = 22
HX = 57                 # house: left outer wall column; the house is 26 columns wide (832 px)
HX2 = HX + 25           # right outer wall
ROOF = 10               # roof slab row; upper floor rows 11..15, floor slab 16, ground floor 17..21
# Inside the house, columns from HX: 1..9 left rooms, 10 partition, 11..16 central corridor, 17 partition, 18..24 right rooms.
LADDER = HX + 11        # ladder from the corridor up to the upper corridor
HATCH = HX + 13         # locked hatch to the basement (in the corridor floor)
DOOR = HX + 15          # front door: from the street you see the facade, E goes in / out
PORCH_CRATE = HX + 12   # outside, left of the door: the crate the heroine leans on when she wakes up


def blank():
    return [['.'] * W for _ in range(H)]


# world = what collides outside (and everywhere outside the house); interior = what collides inside the house.
# Inside the `house` rectangle the game uses `interior` instead of `world`.
world, back, interior = blank(), blank(), blank()


def fill(g, x0, x1, y0, y1, ch):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            g[y][x] = ch


# ---- ground: wasteland to the left and right of the house, a little uneven ----
surface = {x: GROUND_TOP for x in range(W)}
for x0, x1, s in ((6, 13, 20), (14, 16, 21), (22, 29, 21), (36, 41, 23), (42, 43, 25), (44, 46, 23),
                  (90, 95, 21), (96, 99, 20), (106, 110, 23), (111, 112, 25), (113, 114, 23),
                  (122, 128, 21), (129, 133, 20)):
    for x in range(x0, x1 + 1):
        surface[x] = s
for x, s in surface.items():
    fill(world, x, x, s, H - 1, 'g')

# ---- the house ----
fill(world, HX, HX2, GROUND_TOP, GROUND_TOP, '=')       # ground floor slab: the street walks over it too
world[GROUND_TOP - 1][PORCH_CRATE] = 'c'                # outside only: drawn on the facade

# inside: a cutaway, like a dolls' house
I = interior
fill(I, HX, HX2, ROOF, ROOF, '=')                       # ceiling of the upper floor, the roof sits on it
fill(I, HX + 1, HX2 - 1, 16, 16, '=')                   # upper floor
for wx in (HX, HX2):
    fill(I, wx, wx, ROOF + 1, GROUND_TOP - 1, '#')      # outer walls, closed: you leave by the front door
for px_ in (HX + 10, HX + 17):                          # partitions with doorways (3 rows high)
    fill(I, px_, px_, 11, 12, '#')
    fill(I, px_, px_, 17, 18, '#')
fill(I, LADDER, LADDER, 16, 21, 'H')                    # ladder up through the upper floor
# kids' room: a low bed against the wall, you can crawl under it (one tile gap)
fill(I, HX + 1, HX + 3, 14, 14, 'f')
# kitchen: a shelf above the counter, the cupboard top
fill(I, HX + 19, HX + 20, 18, 18, '-')

fill(back, HX, HX2, ROOF + 1, GROUND_TOP - 1, 'b')
for (x0, x1, y0, y1) in ((HX + 4, HX + 6, 12, 13), (HX + 21, HX + 23, 12, 13),   # kids' room, bedroom
                         (HX + 5, HX + 7, 18, 19), (HX + 21, HX + 23, 18, 19)):  # living room, kitchen
    fill(back, x0, x1, y0, y1, '.')
# roof: decoration only (no collision), the painter draws a gable over these cells
fill(back, HX - 1, HX2 + 1, ROOF - 4, ROOF - 1, 'R')

# ---- wasteland props ----
fill(world, 30, 32, 18, 18, '-')                        # old scaffold
fill(world, 102, 104, 18, 18, '-')
fill(world, 48, 49, GROUND_TOP - 1, GROUND_TOP - 1, 'r')  # rubble heaps
world[GROUND_TOP - 2][49] = 'r'
fill(world, 118, 119, 21, 21, 'r')
# broken walls closing the level on both ends
fill(world, 0, 1, 9, 19, '#'); fill(world, 2, 3, 18, 19, 'r')
fill(world, W - 2, W - 1, 8, 19, '#'); fill(world, W - 4, W - 3, 18, 19, 'r')
for x in (0, 1, W - 2, W - 1):
    surface[x] = 20
    fill(world, x, x, 20, H - 1, 'g')

FLOOR1, FLOOR2 = GROUND_TOP * T, 16 * T
mid = lambda col: col * T + T // 2
SPAWN = (mid(PORCH_CRATE + 1), FLOOR1)                  # on the porch, against the crate, by the door
NOTE = (SPAWN[0] + 36, FLOOR1)                          # on the ground by her feet
CAMERA = ((HX + 13) * T, FLOOR1)                        # the intro frames the whole house


def rect(c0, r0, c1, r1):
    """Tile columns/rows (inclusive) -> pixel x, y, w, h."""
    return c0 * T, r0 * T, (c1 - c0 + 1) * T, (r1 - r0 + 1) * T


HOUSE = rect(HX, ROOF, HX2, GROUND_TOP - 1)
# Rooms: a room is dark until the heroine walks in. `label` is shown when she enters.
ROOMS = [
    ('living', 'Гостиная', rect(HX + 1, 17, HX + 9, 21)),
    ('hall', 'Прихожая', rect(HX + 11, 17, HX + 16, 21)),
    ('kitchen', 'Кухня', rect(HX + 18, 17, HX + 24, 21)),
    ('kids', 'Детская', rect(HX + 1, 11, HX + 9, 15)),
    ('landing', 'Коридор', rect(HX + 11, 11, HX + 16, 15)),
    ('bedroom', 'Спальня родителей', rect(HX + 18, 11, HX + 24, 15)),
]
# Things to look at with E: a short line from content/strings.ru.json.
INSPECT = [
    ('hatch', (mid(HATCH), FLOOR1), 'inspect.hatch'),
    ('fireplace', (mid(HX + 2), FLOOR1), 'inspect.fireplace'),
    ('marks', (mid(HX + 17), FLOOR1), 'inspect.marks'),
    ('bowl', (mid(HX + 18) + 8, FLOOR1), 'inspect.bowl'),
    ('photo', (mid(HX + 21), FLOOR2), 'inspect.photo'),
    ('window', (mid(HX + 5), FLOOR2), 'inspect.window'),
]
DRAWING = (HX * T + T + 14, FLOOR2)                     # a child's drawing, under the bed in the kids' room


def layer(i, name, grid):
    return {
        'id': i, 'name': name, 'type': 'tilelayer', 'x': 0, 'y': 0, 'width': W, 'height': H,
        'opacity': 1, 'visible': True,
        'data': [0 if ch == '.' else CHAR[ch] + 1 for row in grid for ch in row],
    }



def point(i, name, typ, xy, props=(), size=None):
    obj = {'id': i, 'name': name, 'type': typ, 'x': xy[0], 'y': xy[1],
           'width': 0, 'height': 0, 'rotation': 0, 'visible': True}
    if size:
        obj['width'], obj['height'] = size
    else:
        obj['point'] = True
    if props:
        obj['properties'] = [{'name': k, 'type': 'string', 'value': v} for k, v in props]
    return obj


objects = [
    point(1, 'spawn', 'spawn', SPAWN, [('pose', 'wake')]),
    point(2, 'note', 'note', NOTE, [('note', 'start'), ('side', 'outside')]),
    point(3, 'camera', 'camera', CAMERA),
    point(4, 'house', 'house', HOUSE[:2], size=HOUSE[2:]),
    point(5, 'door', 'door', (mid(DOOR), FLOOR1)),
    point(6, 'drawing', 'note', DRAWING, [('note', 'drawing'), ('side', 'inside')]),
]
for name, label, r in ROOMS:
    objects.append(point(len(objects) + 1, name, 'room', r[:2], [('label', label)], size=r[2:]))
for name, xy, text in INSPECT:
    objects.append(point(len(objects) + 1, name, 'inspect', xy, [('text', text), ('side', 'inside')]))

tiled = {
    'type': 'map', 'version': '1.10', 'tiledversion': '1.11.0', 'orientation': 'orthogonal',
    'renderorder': 'right-down', 'width': W, 'height': H, 'tilewidth': T, 'tileheight': T,
    'infinite': False, 'nextlayerid': 5, 'nextobjectid': 100,
    'properties': [{'name': 'name', 'type': 'string', 'value': 'Дом. Начало'}],
    'tilesets': [{
        'firstgid': 1, 'name': 'collision', 'image': '../tilesets/collision.png',
        'imagewidth': T * 4, 'imageheight': T * 3, 'tilewidth': T, 'tileheight': T,
        'tilecount': len(TILES), 'columns': 4, 'margin': 0, 'spacing': 0,
        'tiles': [
            {'id': i, 'properties': ([{'name': 'kind', 'type': 'string', 'value': k}] if k else [])
             + [{'name': 'material', 'type': 'string', 'value': m}]}
            for i, (k, m, _, _) in enumerate(TILES)
        ],
    }],
    'layers': [
        layer(1, 'background', back),
        layer(2, 'world', world),
        layer(4, 'interior', interior),
        {'id': 3, 'name': 'objects', 'type': 'objectgroup', 'draworder': 'topdown', 'x': 0, 'y': 0,
         'opacity': 1, 'visible': True, 'objects': objects},
    ],
}
out = ROOT / 'src/assets/levels/start.json'
out.write_text(json.dumps(tiled, ensure_ascii=False, indent=1) + '\n')

# Collision tileset: flat colours with a letter, only for editing in Tiled.
img = Image.new('RGBA', (T * 4, T * 3), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
for i, (_, _, col, ch) in enumerate(TILES):
    x, y = (i % 4) * T, (i // 4) * T
    d.rectangle((x, y, x + T - 1, y + T - 1), fill=col + (200,), outline=(36, 22, 26, 255))
    d.text((x + 12, y + 10), ch, fill=(36, 22, 26, 255))
img.save(ROOT / 'src/assets/tilesets/collision.png')
merged = [[interior[y][x] if HOUSE[0] <= x * T < HOUSE[0] + HOUSE[2] and HOUSE[1] <= y * T < HOUSE[1] + HOUSE[3] else world[y][x]
           for x in range(W)] for y in range(H)]
print('\n'.join(''.join(r) for r in merged[4:]))
