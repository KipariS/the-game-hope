"""Builds the test level (Tiled JSON) and the collision tileset from ASCII maps below.

Run: python3 tools/make_test_level.py
Output: src/assets/levels/test-level.json, src/assets/tilesets/collision.png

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
]
CHAR = {t[3]: i for i, t in enumerate(TILES)}

W, H = 72, 23
GROUND_TOP = 16


def blank():
    return [['.'] * W for _ in range(H)]


world, back = blank(), blank()


def fill(g, x0, x1, y0, y1, ch):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            g[y][x] = ch


# ---- building (cols 0..18) ----
fill(world, 0, 0, 0, GROUND_TOP - 1, '#')          # lit brick pillar on the left
fill(world, 0, 18, GROUND_TOP, GROUND_TOP, '=')    # ground floor slab
fill(world, 1, 14, 10, 10, '=')                    # upper floor slab, broken on the right
fill(world, 12, 12, 10, GROUND_TOP - 1, 'H')       # ladder between floors
fill(world, 5, 7, 8, 8, '-')                       # shelf of planks upstairs
world[9][2] = 'c'                                  # crate upstairs
fill(world, 15, 16, 15, 15, 'c')                   # crates downstairs
world[14][15] = 'c'
fill(world, 18, 18, 4, 12, '#')                    # right wall with a doorway below

tops = {1: 2, 2: 2, 3: 3, 4: 3, 5: 2, 6: 3, 7: 4, 8: 4, 9: 3, 10: 5, 11: 6, 12: 6, 13: 5, 14: 6, 15: 7, 16: 8, 17: 8}
for x, top in tops.items():
    fill(back, x, x, top, GROUND_TOP - 1, 'b')
for (x0, x1, y0, y1) in ((2, 4, 5, 7), (8, 9, 5, 7), (3, 5, 12, 14), (9, 11, 12, 14)):  # window holes
    fill(back, x0, x1, y0, y1, '.')

# ---- outside: ground surface height per column ----
surface = {}
for x in range(19, W):
    surface[x] = GROUND_TOP
for x in range(28, 36):
    surface[x] = 15
for x in range(45, 52):
    surface[x] = 17
for x in (52, 53):
    surface[x] = 19                                # ditch
for x in range(64, 68):
    surface[x] = 15
for x, s in surface.items():
    fill(world, x, x, s, H - 1, 'g')
fill(world, 0, 18, GROUND_TOP + 1, H - 1, 'g')
fill(world, 40, 42, 13, 13, '-')                   # old scaffold planks outside
fill(world, 66, 67, 14, 14, 'r')                   # rubble heap
world[13][67] = 'r'
fill(world, 70, 71, 7, 15, '#')                    # broken wall closing the level
fill(world, 68, 69, 14, 15, 'r')

SPAWN = (6 * T + T // 2, GROUND_TOP * T)


def layer(i, name, grid):
    return {
        'id': i, 'name': name, 'type': 'tilelayer', 'x': 0, 'y': 0, 'width': W, 'height': H,
        'opacity': 1, 'visible': True,
        'data': [0 if ch == '.' else CHAR[ch] + 1 for row in grid for ch in row],
    }


tiled = {
    'type': 'map', 'version': '1.10', 'tiledversion': '1.11.0', 'orientation': 'orthogonal',
    'renderorder': 'right-down', 'width': W, 'height': H, 'tilewidth': T, 'tileheight': T,
    'infinite': False, 'nextlayerid': 4, 'nextobjectid': 2,
    'properties': [{'name': 'name', 'type': 'string', 'value': 'Тестовый уровень'}],
    'tilesets': [{
        'firstgid': 1, 'name': 'collision', 'image': '../tilesets/collision.png',
        'imagewidth': T * 4, 'imageheight': T * 2, 'tilewidth': T, 'tileheight': T,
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
         'objects': [{'id': 1, 'name': 'spawn', 'type': 'spawn', 'point': True, 'x': SPAWN[0], 'y': SPAWN[1],
                      'width': 0, 'height': 0, 'rotation': 0, 'visible': True}]},
    ],
}
out = ROOT / 'src/assets/levels/test-level.json'
out.write_text(json.dumps(tiled, ensure_ascii=False, indent=1) + '\n')

# Collision tileset: flat colours with a letter, only for editing in Tiled.
img = Image.new('RGBA', (T * 4, T * 2), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
for i, (_, _, col, ch) in enumerate(TILES):
    x, y = (i % 4) * T, (i // 4) * T
    d.rectangle((x, y, x + T - 1, y + T - 1), fill=col + (200,), outline=(36, 22, 26, 255))
    d.text((x + 12, y + 10), ch, fill=(36, 22, 26, 255))
img.save(ROOT / 'src/assets/tilesets/collision.png')
print('\n'.join(''.join(r) for r in world))
