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
    ('solid', 'pipe', (120, 120, 110), 'p'),       # 10 old concrete pipe lying in the street (its top wall)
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
BASEMENT_FLOOR = 28     # basement under the whole house: rows 23..27, floor slab 28 (row 22 = ground floor slab with the hatch)
PIPE0, PIPE1 = HX2 + 2, HX2 + 8   # concrete pipe right of the house: crawl test; its far end is stuck in the mound (col PIPE1 + 1)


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
for x0, x1, s in ((6, 13, 20), (14, 16, 21), (22, 29, 21), (32, 34, 23), (35, 36, 25), (37, 38, 23),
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

# basement: one storey under the whole house, down the ladder from the hatch in the hall floor.
# Left part is the boiler room (an old stove right under the living-room fireplace), right part the cellar with the radio.
fill(I, HX, HX2, GROUND_TOP, GROUND_TOP, '=')                  # ground floor slab, seen from below
fill(I, HX, HX2, BASEMENT_FLOOR, BASEMENT_FLOOR, '=')
for wx in (HX, HX2):
    fill(I, wx, wx, GROUND_TOP + 1, BASEMENT_FLOOR - 1, '#')
fill(I, HX + 10, HX + 10, GROUND_TOP + 1, GROUND_TOP + 2, '#')  # partition, doorway below it
fill(I, HATCH, HATCH, GROUND_TOP, BASEMENT_FLOOR - 1, 'H')       # the hatch: the game keeps it solid until unlocked
fill(I, HX + 20, HX + 23, 25, 25, '-')                          # shelf with jars in the cellar

fill(back, HX, HX2, ROOF + 1, GROUND_TOP - 1, 'b')
for (x0, x1, y0, y1) in ((HX + 4, HX + 6, 12, 13), (HX + 21, HX + 23, 12, 13),   # kids' room, bedroom
                         (HX + 5, HX + 7, 18, 19), (HX + 21, HX + 23, 18, 19)):  # living room, kitchen
    fill(back, x0, x1, y0, y1, '.')
# roof: decoration only (no collision), the painter draws a gable over these cells
fill(back, HX - 1, HX2 + 1, ROOF - 4, ROOF - 1, 'R')

# ---- wasteland props ----
fill(world, 30, 32, 18, 18, '-')                        # old scaffold
fill(world, 102, 104, 18, 18, '-')
fill(world, 27, 28, 20, 20, 'r')                        # rubble heaps
world[19][28] = 'r'
fill(world, 118, 119, 21, 21, 'r')
# an old concrete pipe lying on the ground: the top wall collides, inside is one tile high, so you crawl through.
# Its far end runs into the mound and is clogged with earth: the key lies there.
fill(world, PIPE0, PIPE1 + 1, GROUND_TOP - 2, GROUND_TOP - 2, 'p')
# broken walls closing the level on both ends
fill(world, 0, 1, 9, 19, '#'); fill(world, 2, 3, 18, 19, 'r')
fill(world, W - 2, W - 1, 8, 19, '#'); fill(world, W - 4, W - 3, 18, 19, 'r')
for x in (0, 1, W - 2, W - 1):
    surface[x] = 20
    fill(world, x, x, 20, H - 1, 'g')

FLOOR1, FLOOR2, FLOORB = GROUND_TOP * T, 16 * T, BASEMENT_FLOOR * T
mid = lambda col: col * T + T // 2
SPAWN = (mid(PORCH_CRATE + 1), FLOOR1)                  # on the porch, against the crate, by the door
NOTE = (SPAWN[0] + 36, FLOOR1)                          # on the ground by her feet
CAMERA = ((HX + 13) * T, FLOOR1)                        # the intro frames the whole house


def rect(c0, r0, c1, r1):
    """Tile columns/rows (inclusive) -> pixel x, y, w, h."""
    return c0 * T, r0 * T, (c1 - c0 + 1) * T, (r1 - r0 + 1) * T


HOUSE = rect(HX, ROOF, HX2, GROUND_TOP - 1)
BASEMENT = rect(HX, GROUND_TOP, HX2, BASEMENT_FLOOR)          # ground floor slab with the hatch .. basement floor
# Rooms: a room is dark until the heroine walks in. `label` is shown when she enters.
ROOMS = [
    ('living', 'Гостиная', rect(HX + 1, 17, HX + 9, 21)),
    ('hall', 'Прихожая', rect(HX + 11, 17, HX + 16, 21)),
    ('kitchen', 'Кухня', rect(HX + 18, 17, HX + 24, 21)),
    ('kids', 'Детская', rect(HX + 1, 11, HX + 9, 15)),
    ('landing', 'Коридор', rect(HX + 11, 11, HX + 16, 15)),
    ('bedroom', 'Спальня родителей', rect(HX + 18, 11, HX + 24, 15)),
    ('boiler', 'Котельная', rect(HX + 1, GROUND_TOP + 1, HX + 9, BASEMENT_FLOOR - 1)),
    ('cellar', 'Подвал', rect(HX + 11, GROUND_TOP + 1, HX + 24, BASEMENT_FLOOR - 1)),
]
# Things to look at with E: a short line from content/strings.ru.json.
# `glint` = where the little sparkle sits, px from the point (x, y = the floor under it), and on what:
# `floor` sparkles rise out of the floor line, `wall` sparkles sit on the wall / the thing itself.
# Offsets match what tools/art/bake_house.py paints there.
FIREPLACE_X = mid(HX + 2)
INSPECT = [
    ('fireplace', (FIREPLACE_X, FLOOR1), 'inspect.fireplace', 'wall:1,-10'),
    ('marks', (mid(HX + 17), FLOOR1), 'inspect.marks', 'wall:9,-64'),
    ('bowl', (mid(HX + 18) + 8, FLOOR1), 'inspect.bowl', 'floor:6,0'),
    ('photo', (mid(HX + 21), FLOOR2), 'inspect.photo', 'wall:-2,-47'),
    ('window', (mid(HX + 5), FLOOR2), 'inspect.window', 'wall:-14,-82'),
    ('stove', (FIREPLACE_X, FLOORB), 'inspect.stove', 'wall:9,-30'),
    ('radio', (mid(HX + 15), FLOORB), 'inspect.radio', 'wall:8,-50'),
    ('jars', (mid(HX + 21) + 16, FLOORB), 'inspect.jars', 'wall:-18,-108'),
]
HATCH_AT = (mid(HATCH), FLOOR1)
KEY_AT = (PIPE1 * T - 14, FLOOR1)                       # at the clogged far end of the pipe, just before the earth
DRAWING = (HX * T + T + 14, FLOOR2)                     # a child's drawing, under the bed in the kids' room
# Crates to search (`loot` = table in content/loot.json, `look` = sprite in src/assets/sprites/containers/).
# One in the house (a firewood box by the fireplace), one out in the wasteland to the left (an old army crate).
CRATES = [
    ('firewood_box', (mid(HX + 4) + 16, FLOOR1), 'firewood_box', 'woodbox', 'inside', 'wall:-11,-27'),
    ('street_crate', (mid(24), 21 * T), 'street_crate', 'army', 'outside', 'wall:-14,-25'),
]

# ---- the yard: left of the house, behind a picket fence with a gate (painted by tools/art/bake_yard.py) ----
# Flat ground from YARD0 to the house wall. Three things to search (Ваня: "раскидать предметы в мусоре, бочке..."):
# a junk heap by the fence, the rain barrel under the drainpipe, the dustbin. And things to look at.
YARD0 = 40
YARD = rect(YARD0, ROOF, HX - 1, GROUND_TOP - 1)   # tall enough for the tree and the drainpipe from the eaves
CRATES += [
    ('yard_junk', (mid(YARD0 + 4) + 4, FLOOR1), 'yard_junk', 'junk', 'outside', 'wall:-6,-22'),
    ('yard_bin', (mid(YARD0 + 11) + 6, FLOOR1), 'yard_bin', 'bin', 'outside', 'wall:-8,-40'),
    ('yard_barrel', (HX * T - 26, FLOOR1), 'yard_barrel', 'barrel', 'outside', 'wall:-7,-44'),
]
YARD_INSPECT = [
    ('mailbox', (mid(YARD0) + 26, FLOOR1), 'inspect.mailbox', 'wall:0,-62'),
    ('swing', (mid(YARD0 + 2) + 30, FLOOR1), 'inspect.swing', 'wall:0,-40'),
    ('doghouse', (mid(YARD0 + 7) + 10, FLOOR1), 'inspect.doghouse', 'wall:10,-40'),
    ('garden', (mid(YARD0 + 9) + 10, FLOOR1), 'inspect.garden', 'wall:0,-44'),
]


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
    point(5, 'door', 'door', (mid(DOOR), FLOOR1), [('glint', 'wall:16,-49')]),
    point(6, 'drawing', 'note', DRAWING, [('note', 'drawing'), ('side', 'inside')]),
    point(7, 'basement', 'basement', BASEMENT[:2], size=BASEMENT[2:]),
    # the hatch to the basement: locked until she has the key (`key` = item id), then the ladder below opens
    point(8, 'hatch', 'hatch', HATCH_AT, [('key', 'basement_key'), ('text', 'inspect.hatch'), ('glint', 'floor:11,0'), ('side', 'inside')]),
    point(9, 'key', 'pickup', KEY_AT, [('item', 'basement_key'), ('text', 'pickup.basement_key'), ('side', 'outside')]),
    point(10, 'yard', 'yard', YARD[:2], size=YARD[2:]),
]
for name, xy, loot, look, side, glint in CRATES:
    objects.append(point(len(objects) + 1, name, 'container', xy, [('loot', loot), ('look', look), ('side', side), ('glint', glint)]))
for name, label, r in ROOMS:
    objects.append(point(len(objects) + 1, name, 'room', r[:2], [('label', label)], size=r[2:]))
for name, xy, text, glint in INSPECT:
    objects.append(point(len(objects) + 1, name, 'inspect', xy, [('text', text), ('glint', glint), ('side', 'inside')]))
for name, xy, text, glint in YARD_INSPECT:
    objects.append(point(len(objects) + 1, name, 'inspect', xy, [('text', text), ('glint', glint), ('side', 'outside')]))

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
in_rect = lambda r, x, y: r[0] <= x * T < r[0] + r[2] and r[1] <= y * T < r[1] + r[3]
merged = [[interior[y][x] if in_rect(HOUSE, x, y) or in_rect(BASEMENT, x, y) else world[y][x]
           for x in range(W)] for y in range(H)]
print('\n'.join(''.join(r) for r in merged[4:]))
