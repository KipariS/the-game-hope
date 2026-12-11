"""Builds the starting level (a two-storey house in the middle of a wasteland) (Tiled JSON) and the collision tileset from ASCII maps below.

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
]
CHAR = {t[3]: i for i, t in enumerate(TILES)}

W, H = 140, 30
GROUND_TOP = 22
HX = 61                 # house: left outer wall column; the house is 18 columns wide (576 px)
HX2 = HX + 17           # right outer wall
ROOF = 10               # roof slab row; upper floor rows 11..15, floor slab 16, ground floor 17..21


def blank():
    return [['.'] * W for _ in range(H)]


world, back = blank(), blank()


def fill(g, x0, x1, y0, y1, ch):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            g[y][x] = ch


# ---- ground: wasteland to the left and right of the house, a little uneven ----
surface = {x: GROUND_TOP for x in range(W)}
for x0, x1, s in ((6, 13, 20), (14, 16, 21), (22, 29, 21), (36, 41, 23), (42, 43, 25), (44, 46, 23),
                  (88, 95, 21), (96, 99, 20), (106, 110, 23), (111, 112, 25), (113, 114, 23),
                  (122, 128, 21), (129, 133, 20)):
    for x in range(x0, x1 + 1):
        surface[x] = s
for x, s in surface.items():
    fill(world, x, x, s, H - 1, 'g')

# ---- the house (cutaway, like a dolls' house) ----
fill(world, HX, HX2, GROUND_TOP, GROUND_TOP, '=')       # ground floor slab
fill(world, HX, HX2, ROOF, ROOF, '=')                   # ceiling of the upper floor, the roof sits on it
fill(world, HX + 1, HX2 - 1, 16, 16, '=')               # upper floor
for wx in (HX, HX2):
    fill(world, wx, wx, ROOF + 1, 18, '#')              # outer walls, doorways at rows 19..21
fill(world, HX + 4, HX + 4, 16, 21, 'H')                # ladder up through the upper floor
fill(back, HX, HX2, ROOF + 1, GROUND_TOP - 1, 'b')
for (x0, x1, y0, y1) in ((HX + 6, HX + 8, 12, 14), (HX + 12, HX + 14, 12, 14),   # upper windows
                         (HX + 7, HX + 9, 18, 20)):                              # ground floor window
    fill(back, x0, x1, y0, y1, '.')
# roof: decoration only (no collision), the painter draws a gable over these cells
fill(back, HX - 1, HX2 + 1, ROOF - 4, ROOF - 1, 'R')

# furniture: upper floor
world[15][HX + 1] = 'c'
fill(world, HX + 2, HX + 2, 14, 15, 'c')
fill(world, HX + 10, HX + 11, 13, 13, '-')              # shelf
fill(world, HX + 15, HX + 16, 15, 15, 'c')
# ground floor: crates by the left door, and the crate the heroine leans on by the right door
fill(world, HX + 1, HX + 2, 21, 21, 'c')
world[20][HX + 1] = 'c'
world[21][HX + 14] = 'c'

# ---- wasteland props ----
fill(world, 30, 32, 18, 18, '-')                        # old scaffold
fill(world, 102, 104, 18, 18, '-')
fill(world, 50, 51, GROUND_TOP - 1, GROUND_TOP - 1, 'r')  # rubble heaps
world[GROUND_TOP - 2][51] = 'r'
fill(world, 118, 119, 21, 21, 'r')
# broken walls closing the level on both ends
fill(world, 0, 1, 9, 19, '#'); fill(world, 2, 3, 18, 19, 'r')
fill(world, W - 2, W - 1, 8, 19, '#'); fill(world, W - 4, W - 3, 18, 19, 'r')
for x in (0, 1, W - 2, W - 1):
    surface[x] = 20
    fill(world, x, x, 20, H - 1, 'g')

SPAWN = ((HX + 15) * T + T // 2, GROUND_TOP * T)        # by the right door, against the crate
NOTE = (SPAWN[0] + 36, GROUND_TOP * T)            # on the floor by her feet
CAMERA = ((HX + 9) * T, GROUND_TOP * T)                 # the intro frames the whole house


def layer(i, name, grid):
    return {
        'id': i, 'name': name, 'type': 'tilelayer', 'x': 0, 'y': 0, 'width': W, 'height': H,
        'opacity': 1, 'visible': True,
        'data': [0 if ch == '.' else CHAR[ch] + 1 for row in grid for ch in row],
    }



def point(i, name, typ, xy, props):
    obj = {'id': i, 'name': name, 'type': typ, 'point': True, 'x': xy[0], 'y': xy[1],
           'width': 0, 'height': 0, 'rotation': 0, 'visible': True}
    if props:
        obj['properties'] = [{'name': k, 'type': 'string', 'value': v} for k, v in props]
    return obj


tiled = {
    'type': 'map', 'version': '1.10', 'tiledversion': '1.11.0', 'orientation': 'orthogonal',
    'renderorder': 'right-down', 'width': W, 'height': H, 'tilewidth': T, 'tileheight': T,
    'infinite': False, 'nextlayerid': 4, 'nextobjectid': 4,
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
        {'id': 3, 'name': 'objects', 'type': 'objectgroup', 'draworder': 'topdown', 'x': 0, 'y': 0,
         'opacity': 1, 'visible': True,
         'objects': [
             point(1, 'spawn', 'spawn', SPAWN, [('pose', 'wake')]),
             point(2, 'note', 'note', NOTE, [('note', 'start')]),
             point(3, 'camera', 'camera', CAMERA, []),
         ]},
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
print('\n'.join(''.join(r) for r in world))
