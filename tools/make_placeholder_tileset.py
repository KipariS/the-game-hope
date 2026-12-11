"""Draws the placeholder tileset (16x16 tiles, 4 columns x 2 rows).

Run: python3 tools/make_placeholder_tileset.py
Output: src/assets/tilesets/placeholder.png
These are temporary tiles until the real pixel art is approved.
Tile order (Tiled tile id): 0 brick, 1 floor, 2 concrete, 3 plank platform,
4 ladder, 5 back wall, 6 back window, 7 crate.
"""
import random
from pathlib import Path
from PIL import Image

T = 16
img = Image.new("RGBA", (T * 4, T * 2), (0, 0, 0, 0))
px = img.load()
rnd = random.Random(7)


def tile(i):
    ox, oy = (i % 4) * T, (i // 4) * T

    def put(x, y, c):
        if 0 <= x < T and 0 <= y < T:
            px[ox + x, oy + y] = c + (255,) if len(c) == 3 else c

    return put


def noise(c, amt=8):
    d = rnd.randint(-amt, amt)
    return tuple(max(0, min(255, v + d)) for v in c)


# 0 brick
p = tile(0)
for y in range(T):
    for x in range(T):
        row = y // 4
        mortar = y % 4 == 3 or (x + (4 if row % 2 else 0)) % 8 == 7
        p(x, y, (40, 34, 36) if mortar else noise((92, 58, 48), 10))

# 1 floor: concrete with a light worn top edge
p = tile(1)
for y in range(T):
    for x in range(T):
        if y == 0:
            c = (176, 150, 118)
        elif y == 1:
            c = (130, 110, 90)
        else:
            c = noise((96, 84, 72), 6)
        p(x, y, c)
for _ in range(3):
    x = rnd.randint(1, 14)
    for y in range(4, rnd.randint(7, 13)):
        p(x, y, (64, 54, 46))
        x += rnd.choice((-1, 0, 1))

# 2 concrete fill
p = tile(2)
for y in range(T):
    for x in range(T):
        p(x, y, noise((74, 62, 52), 6))

# 3 plank platform (top 5 px only, rest transparent)
p = tile(3)
for x in range(T):
    p(x, 0, (168, 130, 82))
    for y in range(1, 4):
        p(x, y, noise((122, 88, 52), 6))
    p(x, 4, (70, 48, 30))
for x in (2, 13):
    for y in range(5, 10):
        p(x, y, (70, 48, 30))

# 4 ladder
p = tile(4)
for y in range(T):
    for x in (3, 12):
        p(x, y, (170, 120, 80))
        p(x + 1, y, (110, 70, 44))
    if y % 5 == 2:
        for x in range(5, 12):
            p(x, y, (150, 100, 62))
            p(x, y + 1, (92, 58, 36))

# 5 back wall (dark, peeling paint)
p = tile(5)
for y in range(T):
    for x in range(T):
        c = noise((54, 40, 33), 4)
        if rnd.random() < 0.05:
            c = (66, 50, 40)
        p(x, y, c)

# 6 back window: wall with a dim, cracked window
p = tile(6)
for y in range(T):
    for x in range(T):
        p(x, y, noise((54, 40, 33), 4))
for y in range(3, 13):
    for x in range(3, 13):
        edge = x in (3, 12) or y in (3, 12) or x == 8
        p(x, y, (58, 52, 44) if edge else (196, 112, 58))
for i in range(5):
    p(5 + i, 5 + i // 2, (238, 170, 96))

# 7 crate
p = tile(7)
for y in range(T):
    for x in range(T):
        edge = x in (0, 15) or y in (0, 15)
        diag = abs(x - y) <= 0 or abs(x - (15 - y)) <= 0
        if edge:
            c = (66, 44, 26)
        elif diag:
            c = (110, 78, 44)
        else:
            c = noise((140, 100, 58), 6)
        p(x, y, c)

out = Path(__file__).resolve().parent.parent / "src/assets/tilesets/placeholder.png"
img.save(out)
print("saved", out)
