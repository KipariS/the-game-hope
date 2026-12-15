"""Small sprites for the fire, the shovel and health, in palette A "Ржавый закат".

Run: python3 tools/art/make_props.py
Output (src/assets/sprites/props/):
  fire_40x44_6f.png   flames in a fireplace / stove: 6 frames in a row, bottom row = the hearth floor
  shovel_stuck.png    the shovel stuck in the garden bed (16×48, bottom row = the ground line)
  ash_heap.png        ash and soot spilled out of the choked stove (72×16, bottom row = the floor)
  hearts_9x8.png      health: full, half, empty (3 frames in a row)
  pipe_swing.png      the rusty pipe in her hand when she swings it (26×6, the grip on the left)
"""
import math
import random
from pathlib import Path

from PIL import Image

from palette import PAL

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / 'src/assets/sprites/props'
OUT_DIR.mkdir(parents=True, exist_ok=True)


def hexrgba(h, a=255):
    h = PAL.get(h, h).lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) + (a,)


OUTLINE = hexrgba('outline')


def outlined(img):
    """1 px dark outline around everything that is not transparent."""
    src = img.load()
    out = img.copy()
    px = out.load()
    w, h = img.size
    for y in range(h):
        for x in range(w):
            if src[x, y][3]:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                xx, yy = x + dx, y + dy
                if 0 <= xx < w and 0 <= yy < h and src[xx, yy][3] == 255 and src[xx, yy] != OUTLINE:
                    px[x, y] = OUTLINE
                    break
    return out


# ---------------------------------------------------------------- fire: 6 frames, 40×44
FW, FH = 40, 44
FIRE = [hexrgba('light'), hexrgba('sky1'), hexrgba('sky2'), hexrgba('brick_h'), hexrgba('sky3')]


def fire_frame(i):
    img = Image.new('RGBA', (FW, FH), (0, 0, 0, 0))
    px = img.load()
    rnd = random.Random(100 + i)
    ph = i / 6 * 2 * math.pi
    # three tongues: their height and sway move with the frame
    tongues = [(12, 26, 0.0), (20, 36, 1.7), (28, 24, 3.4)]
    for y in range(FH):
        for x in range(FW):
            heat = 0.0
            for cx, hgt, off in tongues:
                h = hgt + 5 * math.sin(ph + off)
                up = (FH - 1 - y) / max(1, h)                          # 0 at the bottom, 1 at the tip
                if up > 1:
                    continue
                sway = 3 * math.sin(ph * 1 + off + up * 3) * up
                width = 9 * (1 - up) ** 0.8 + 1
                d = abs(x - cx - sway) / width
                heat = max(heat, (1 - d) * (1 - up * 0.55))
            if heat <= 0:
                continue
            heat += (rnd.random() - .5) * .12
            if heat <= 0.05:
                continue
            k = 0 if heat > .78 else 1 if heat > .58 else 2 if heat > .38 else 3 if heat > .2 else 4
            px[x, y] = FIRE[k]
    # logs and embers at the bottom
    for x in range(6, 34):
        px[x, FH - 1] = hexrgba('wood_d')
        px[x, FH - 2] = hexrgba('wood_s') if x % 7 else hexrgba('sky2')
        if (x + i) % 5 == 0:
            px[x, FH - 3] = hexrgba('sky1')
    # sparks flying up
    for k in range(3):
        sx = 8 + (k * 11 + i * 5) % 26
        sy = FH - 30 - ((i * 7 + k * 13) % 14)
        px[sx, sy] = hexrgba('light')
    return img


sheet = Image.new('RGBA', (FW * 6, FH), (0, 0, 0, 0))
for i in range(6):
    sheet.alpha_composite(fire_frame(i), (i * FW, 0))
sheet.save(OUT_DIR / 'fire_40x44_6f.png')

# ---------------------------------------------------------------- the shovel stuck in the earth: 16×48
sh = Image.new('RGBA', (16, 48), (0, 0, 0, 0))
p = sh.load()
for y in range(0, 30):                       # handle, leaning a little to the right at the top
    x = 7 + (1 if y < 12 else 0)
    p[x, y] = hexrgba('wood_h')
    p[x + 1, y] = hexrgba('wood')
    p[x + 2, y] = hexrgba('wood_s')
for x in range(5, 12):                       # D-grip
    p[x, 0] = hexrgba('wood_s')
p[5, 1] = p[11, 1] = hexrgba('wood_s')
for y in range(28, 32):                      # collar
    for x in range(6, 11):
        p[x, y] = hexrgba('metal_s')
for y in range(32, 46):                      # blade, half in the earth
    w = 5 if y < 42 else 5 - (y - 41)
    for x in range(8 - w, 9 + w):
        p[x, y] = hexrgba('metal') if x < 8 else hexrgba('metal_s')
    p[8 - w, y] = hexrgba('light') if y < 38 else hexrgba('metal')
for x in range(1, 15):                       # the clod it is stuck in
    for y in range(44, 48):
        if abs(x - 8) < 8 - (y - 44):
            p[x, y] = hexrgba('wood_d') if (x + y) % 3 else hexrgba('fur_s')
outlined(sh).save(OUT_DIR / 'shovel_stuck.png')

# ---------------------------------------------------------------- ash heap in front of the stove: 72×16
ash = Image.new('RGBA', (72, 16), (0, 0, 0, 0))
p = ash.load()
rnd = random.Random(7)
for x in range(2, 70):
    h = int(9 * math.exp(-((x - 30) / 18) ** 2) + 3 * math.exp(-((x - 56) / 6) ** 2) + rnd.random() * 1.5)
    for y in range(16 - 1 - h, 15):
        r = rnd.random()
        p[x, y] = hexrgba('#5a5354') if r < .45 else hexrgba('#3e3536') if r < .8 else hexrgba('metal_s')
    if h > 2:
        p[x, 15 - h] = hexrgba('#7d7472')
for _ in range(10):                          # half-burnt bits
    x, y = rnd.randint(8, 60), rnd.randint(9, 14)
    p[x, y] = hexrgba('wood_d')
    p[x + 1, y] = hexrgba('wood_d')
outlined(ash).save(OUT_DIR / 'ash_heap.png')

# ---------------------------------------------------------------- hearts: full, half, empty (9×8 each)
HEART = [
    '.oo...oo.',
    'oaao.oaao',
    'oaaaoaaao',
    'oaaaaaaao',
    '.oaaaaao.',
    '..oaaao..',
    '...oao...',
    '....o....',
]
hearts = Image.new('RGBA', (27, 8), (0, 0, 0, 0))
for f in range(3):
    for y, row in enumerate(HEART):
        for x, ch in enumerate(row):
            if ch == '.':
                continue
            if ch == 'o':
                c = OUTLINE
            else:
                full = f == 0 or (f == 1 and x < 4)
                c = hexrgba('brick_h') if full else hexrgba('bg_s')
                if full and (x, y) in ((2, 1), (1, 2), (2, 2)):
                    c = hexrgba('light')
            hearts.putpixel((f * 9 + x, y), c)
hearts.save(OUT_DIR / 'hearts_9x8.png')

# ---------------------------------------------------------------- the pipe in her hand: 26×6
pipe = Image.new('RGBA', (26, 6), (0, 0, 0, 0))
p = pipe.load()
for x in range(1, 25):
    p[x, 1] = hexrgba('light') if x % 6 == 0 else hexrgba('metal')
    p[x, 2] = hexrgba('metal')
    p[x, 3] = hexrgba('metal_s') if x % 5 else hexrgba('rust')
    p[x, 4] = hexrgba('metal_s')
for y in range(1, 5):
    p[1, y] = p[2, y] = hexrgba('scarf_s')   # a bit of rag wound round the grip
outlined(pipe).save(OUT_DIR / 'pipe_swing.png')

print('ok props')
