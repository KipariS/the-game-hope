"""Generates style test sprites for The Game: Hope in two palettes."""
import os, random, sys
from PIL import Image, ImageDraw, ImageFont

OUT = sys.argv[1] if len(sys.argv) > 1 else "/home/user/art/out"
os.makedirs(OUT, exist_ok=True)

def hx(s):
    s = s.lstrip('#'); return tuple(int(s[i:i+2], 16) for i in (0, 2, 4))

# ---------------- palettes (semantic role -> colour) ----------------
PALETTES = {
 "A": dict(
  name="A: Ржавый закат", slug="A_rusty_sunset",
  outline="#24161a", eye="#24161a",
  skin="#d99a6c", skin_s="#a8664a", skin_h="#f0c08e",
  hair="#a9472f", hair_s="#6e2c20",
  scarf="#d0603e", scarf_s="#a9472f",
  jacket="#3f6e6a", jacket_s="#2a4a4c", jacket_h="#62978a",
  pants="#4f3f3a", pants_s="#36201f",
  boots="#4a2a26", boots_h="#7a4e29",
  pack="#b27b40", pack_s="#7a4e29", pack_h="#d9a25e",
  metal="#a19a88", metal_s="#6e5850",
  brick="#a9472f", brick_s="#6e2c20", brick_h="#d0603e", mortar="#4a2a26", rust="#ec8a4a",
  wood="#b27b40", wood_s="#7a4e29", wood_h="#d9a25e", wood_d="#4a2a26",
  fur="#8d6644", fur_s="#7a4e29", fur_h="#b27b40", dog_eye="#f6c66b",
  sky1="#f6c66b", sky2="#ec8a4a", sky3="#a9472f", sky4="#5c2a3e", city="#3a1c2c",
  floor="#6e5850", floor_s="#4f3f3a", floor_h="#93776a",
  bg="#4a2a26", bg_s="#36201f", bg_h="#5e3a36",
  light="#ffe2a0",
 ),
 "B": dict(
  name="B: Пыльная пустошь", slug="B_dusty_wasteland",
  outline="#1d1a14", eye="#1d1a14",
  skin="#c99a76", skin_s="#94684e", skin_h="#e6c49c",
  hair="#42372b", hair_s="#352e25",
  scarf="#7f9a52", scarf_s="#6d7048",
  jacket="#7d5434", jacket_s="#543722", jacket_h="#a5764a",
  pants="#56616a", pants_s="#3b434b",
  boots="#42372b", boots_h="#665036",
  pack="#6d7048", pack_s="#4a4c31", pack_h="#90935f",
  metal="#a8a894", metal_s="#6c6556",
  brick="#8f6f50", brick_s="#665036", brick_h="#b4966a", mortar="#42372b", rust="#b8612e",
  wood="#9b8253", wood_s="#665036", wood_h="#b4966a", wood_d="#42372b",
  fur="#7d7462", fur_s="#4a453b", fur_h="#8e8672", dog_eye="#b4e05c",
  sky1="#e8d9a0", sky2="#d4b46e", sky3="#9b8253", sky4="#665036", city="#42372b",
  floor="#6c6556", floor_s="#4a453b", floor_h="#8e8672",
  bg="#4a4034", bg_s="#352e25", bg_h="#5c5242",
  light="#e9f0b0",
 ),
}

# ---------------- character-map sprites ----------------
KEYS = {
 'O': 'outline', 's': 'skin', 'S': 'skin_s', 'h': 'skin_h', 'E': 'eye',
 'H': 'hair', 'I': 'hair_s', 'C': 'scarf', 'c': 'scarf_s',
 'J': 'jacket', 'K': 'jacket_s', 'L': 'jacket_h',
 'P': 'pants', 'Q': 'pants_s', 'B': 'boots', 'b': 'boots_h',
 'R': 'pack', 'T': 'pack_s', 'U': 'pack_h', 'M': 'metal', 'm': 'metal_s',
 'F': 'fur', 'f': 'fur_s', 'G': 'fur_h', 'Y': 'dog_eye', 'W': 'light',
}

HEROINE = """
......................
..........HHHH........
.........HHHHHH.......
........HHHHHHHH......
.......IHHHHHHHs......
.......IIHHHHsEs......
......IIIIHHssssh.....
.....IIIIIHHSsss......
.....III....SSs.......
....III....OCCCc......
....TTTTTT.CCCCcJ.....
...TUUUUURTCcJJJLJ....
...RRRRRRRTKJJJLLJ....
...RRMMRRRTKJJJLLJ....
...RRmmRRRTKJJJLLJ....
...RRRRRRRTKJJJLLJ....
...RRRRRRRTKJJKLLJ....
...TRRRRRRTKMMMKLs....
...TTRRRRTTKKJJKhs....
....TTTTTT.PPPPQ......
...........PPPPQP.....
..........PPPQ.QPP....
..........PPQ..QPP....
.........PPQ....QPP...
.........PPQ....QPP...
........PPQ......PPQ..
........PPQ......PPQ..
........PQ.......QPP..
.......bBB.......bBB..
.......BBBB......BBBB.
......BBBBB......BBBBB
......................
"""

DOG = """
............................
.......f..f..f..............
.....ffFffFffFffF...........
...ffFFFFFFFFFFFFFFF.......F
..fFFFFFFFFFFFFFFFFFFF....FF
.FfFFFFGFFFFFFFFFFFFFFF.FFf.
FYFFFFGGFFFFFFFFFFFFFFFFff..
FFFFFGGGFFfffffffffFFFFf....
OWWfGGG..ff.......fFFF......
.FFfGG...ff........fFF......
....GF...ff........fF.......
....FF....ff.......FF.......
....FF....ff......FF........
...Ff.....ff.....ff.........
...ff....fff.....ff.........
............................
"""

def parse(art):
    rows = [r for r in art.strip('\n').split('\n')]
    w = max(len(r) for r in rows)
    return [r.ljust(w, '.') for r in rows]

def render_map(rows, pal, outline=True):
    h, w = len(rows), len(rows[0])
    img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    px = img.load()
    for y, r in enumerate(rows):
        for x, ch in enumerate(r):
            if ch != '.':
                px[x, y] = hx(pal[KEYS[ch]]) + (255,)
    if outline:
        o = hx(pal['outline']) + (255,)
        add = []
        for y in range(h):
            for x in range(w):
                if px[x, y][3] == 0:
                    for dx, dy in ((1,0),(-1,0),(0,1),(0,-1)):
                        nx, ny = x+dx, y+dy
                        if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] and px[nx, ny] != o:
                            add.append((x, y)); break
        for p in add:
            px[p] = o
    return img

# ---------------- procedural tiles ----------------
def tile_wall(pal, seed=1, dark=False):
    rnd = random.Random(seed)
    c = (lambda k: hx(pal[k])) if not dark else (lambda k: hx(pal[{'brick':'bg','brick_s':'bg_s','brick_h':'bg_h','mortar':'outline','rust':'bg_h'}.get(k,k)]))
    img = Image.new('RGBA', (16, 16)); px = img.load()
    for y in range(16):
        row = y // 4; off = 0 if row % 2 == 0 else 4
        for x in range(16):
            if y % 4 == 3 or (x + off) % 8 == 7:
                col = c('mortar')
            else:
                col = c('brick')
                if y % 4 == 0: col = c('brick_h')
                elif y % 4 == 2 and rnd.random() < .5: col = c('brick_s')
                if (x + off) % 8 == 6: col = c('brick_s')
                if rnd.random() < .06: col = c('brick_s')
            px[x, y] = col + (255,)
    if not dark:
        for (x, y) in [(3,5),(4,5),(4,6),(10,9),(11,9),(11,10),(12,10)]:
            px[x, y] = c('rust') + (255,)
        for (x, y) in [(13,1),(12,2),(12,3)]:  # crack
            px[x, y] = c('mortar') + (255,)
    return img

def tile_floor(pal, seed=3):
    rnd = random.Random(seed)
    img = Image.new('RGBA', (16, 16)); px = img.load()
    for y in range(16):
        for x in range(16):
            col = 'floor' if y > 0 else 'floor_h'
            if y == 1: col = 'floor_h' if rnd.random() < .6 else 'floor'
            if y > 3 and rnd.random() < .05: col = 'floor_s'
            if y > 10 and rnd.random() < .12: col = 'floor_s'
            px[x, y] = hx(pal[col]) + (255,)
    for (x, y) in [(5,2),(6,3),(6,4),(7,5),(12,6),(12,7)]:
        px[x, y] = hx(pal['outline']) + (255,)
    return img

def tile_crate(pal):
    img = Image.new('RGBA', (16, 16)); px = img.load()
    W, S, H, D, O = (hx(pal[k]) + (255,) for k in ('wood', 'wood_s', 'wood_h', 'wood_d', 'outline'))
    for y in range(16):
        for x in range(16):
            col = W
            if y % 4 == 3: col = S            # plank seams
            if y % 4 == 0: col = H
            px[x, y] = col
    # diagonal brace
    for i in range(2, 14):
        px[i, 15 - i] = D; px[i, 14 - i] = H if i < 13 else D; px[i, 16 - i] = S
    # frame
    for i in range(16):
        for (x, y) in ((i, 0), (i, 1), (i, 14), (i, 15), (0, i), (1, i), (14, i), (15, i)):
            px[x, y] = S
        px[i, 0] = O; px[i, 15] = O; px[0, i] = O; px[15, i] = O
        if 0 < i < 15:
            px[i, 1] = H; px[1, i] = H
    # nails
    for (x, y) in ((2, 2), (13, 2), (2, 13), (13, 13)):
        px[x, y] = hx(pal['metal']) + (255,)
    return img

def window(pal, w=64, h=64):
    img = Image.new('RGBA', (w, h)); d = ImageDraw.Draw(img)
    bands = ['sky1', 'sky2', 'sky3', 'sky4']
    for y in range(h):
        t = y / h * 4
        i = min(int(t), 3); frac = t - i
        k = bands[i]
        # ordered dither between bands
        nxt = bands[min(i + 1, 3)]
        for x in range(w):
            thr = ((x % 2) * 2 + (y % 2)) / 4
            d.point((x, y), hx(pal[nxt if frac > .6 + thr * .35 else k]))
    # sun
    d.ellipse((38, 28, 52, 42), fill=hx(pal['light']))
    # ruined city skyline
    rnd = random.Random(7); x = 0
    while x < w:
        bw = rnd.randint(5, 11); bh = rnd.randint(8, 22)
        d.rectangle((x, h - bh, x + bw, h), fill=hx(pal['city']))
        if rnd.random() < .5:  # broken top
            d.polygon([(x, h - bh), (x + bw, h - bh), (x + bw, h - bh - rnd.randint(2, 6))], fill=hx(pal['city']))
        x += bw + rnd.randint(0, 2)
    return img

# ---------------- build everything ----------------
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONTB = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"

def scene(pal):
    S = Image.new('RGBA', (320, 180), hx(pal['bg']) + (255,))
    bgt = tile_wall(pal, 5, dark=True)
    for ty in range(0, 144, 16):
        for tx in range(0, 320, 16):
            S.paste(bgt, (tx, ty))
    # window with frame
    wx, wy = 48, 40
    S.paste(window(pal, 64, 56), (wx, wy))
    d = ImageDraw.Draw(S)
    d.rectangle((wx - 2, wy - 2, wx + 65, wy + 57), outline=hx(pal['wood_d']), width=2)
    d.line((wx + 32, wy, wx + 32, wy + 55), fill=hx(pal['wood_d']), width=2)
    d.line((wx, wy + 24, wx + 63, wy + 24), fill=hx(pal['wood_d']), width=2)
    # boards nailed across the window
    d.line((wx - 4, wy + 10, wx + 68, wy + 18), fill=hx(pal['wood']), width=4)
    d.line((wx - 4, wy + 11, wx + 68, wy + 19), fill=hx(pal['wood_s']), width=1)
    # warm light spill on floor-ish wall below window
    for y in range(wy + 58, 144):
        for x in range(wx - 6, wx + 70):
            if (x + y) % 3 == 0 and (y - wy) % 2 == 0:
                d.point((x, y), hx(pal['bg_h']))
    # solid foreground walls
    wt = tile_wall(pal, 2)
    for ty in range(0, 144, 16):
        S.paste(wt, (0, ty)); S.paste(wt, (304, ty))
        S.paste(tile_wall(pal, 9), (288, ty))
    # floor
    ft = tile_floor(pal)
    for ty in range(144, 180, 16):
        for tx in range(0, 320, 16):
            S.paste(ft if ty == 144 else tile_floor(pal, tx + ty), (tx, ty))
    # crates
    cr = tile_crate(pal)
    for (x, y) in ((176, 128), (192, 128), (184, 112)):
        S.alpha_composite(cr, (x, y))
    # characters
    S.alpha_composite(render_map(parse(HEROINE), pal), (118, 112))
    S.alpha_composite(render_map(parse(DOG), pal), (232, 128))
    return S

def label(d, xy, text, size=18, bold=False, fill=(235, 225, 210)):
    d.text(xy, text, font=ImageFont.truetype(FONTB if bold else FONT, size), fill=fill)

def gpl(pal, path):
    seen = []
    for k, v in pal.items():
        if k in ('name', 'slug'): continue
        if v not in [s for s, _ in seen]: seen.append((v, k))
    with open(path, 'w') as f:
        f.write(f"GIMP Palette\nName: The Game Hope {pal['slug']}\nColumns: 8\n#\n")
        for v, k in seen:
            r, g, b = hx(v); f.write(f"{r:3d} {g:3d} {b:3d}\t{k}\n")
    return seen

panels = []
for key, pal in PALETTES.items():
    d_out = os.path.join(OUT, pal['slug']); os.makedirs(d_out, exist_ok=True)
    sprites = {
        'heroine': render_map(parse(HEROINE), pal),
        'dog': render_map(parse(DOG), pal),
        'wall': tile_wall(pal, 2),
        'crate': tile_crate(pal),
        'floor': tile_floor(pal),
    }
    for n, im in sprites.items():
        im.save(os.path.join(d_out, f"{n}.png"))
    sc = scene(pal); sc.save(os.path.join(d_out, "scene_320x180.png"))
    colors = gpl(pal, os.path.join(d_out, "palette.gpl"))

    # panel: title, scene x3, sprites x8, swatches
    PW = 960 + 40 + 470
    P = Image.new('RGB', (PW, 700), (28, 24, 26)); d = ImageDraw.Draw(P)
    label(d, (20, 14), pal['name'], 28, True)
    P.paste(sc.resize((960, 540), Image.NEAREST), (20, 60))
    x0 = 1000; y = 60
    label(d, (x0, y - 4), "Спрайты ×8", 16); y += 22
    hx_ = sprites['heroine'].resize((22 * 8, 32 * 8), Image.NEAREST)
    bgc = hx(pal['bg']) + (255,)
    def card(im, x, y):
        c = Image.new('RGBA', (im.width + 16, im.height + 16), bgc); c.alpha_composite(im, (8, 8)); P.paste(c, (x, y))
    card(hx_, x0, y)
    card(sprites['wall'].resize((128, 128), Image.NEAREST), x0 + 200, y)
    card(sprites['crate'].resize((128, 128), Image.NEAREST), x0 + 200 + 150, y - 0) if False else None
    card(sprites['crate'].resize((128, 128), Image.NEAREST), x0 + 200, y + 150)
    card(sprites['dog'].resize((28 * 6, 16 * 6), Image.NEAREST), x0, y + 290)
    card(sprites['floor'].resize((96, 96), Image.NEAREST), x0 + 200 + 160 - 10, y + 290) if False else None
    # swatches
    sy = 620; sx = 20
    label(d, (sx, sy - 6), f"Палитра: {len(colors)} цветов", 16)
    for i, (v, k) in enumerate(colors):
        cx = sx + 210 + (i % 26) * 34; cy = sy - 8 + (i // 26) * 34
        d.rectangle((cx, cy, cx + 30, cy + 30), fill=hx(v))
    panels.append(P)

sheet = Image.new('RGB', (panels[0].width, sum(p.height for p in panels) + 10), (12, 10, 12))
y = 0
for p in panels:
    sheet.paste(p, (0, y)); y += p.height + 10
sheet.save(os.path.join(OUT, "style_compare.png"))
print("ok", sheet.size)
