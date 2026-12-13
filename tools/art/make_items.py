"""Item icons (16×16, one sheet) and crate sprites, in palette A "Ржавый закат".

Run: python3 tools/art/make_items.py
Output:
  src/assets/sprites/items/items_16.png       icons in one row, frame order = ICONS below
  src/content/item-icons.json                 item id -> frame index (the game reads it)
  src/assets/sprites/containers/<look>_<state>.png   crates: closed / open

Icons are drawn as ASCII pixel maps: each character is a palette role (see KEY). To change an icon,
edit its map and run the script. In the game an icon is shown 4× (64 px) inside an inventory slot.
"""
import json
from pathlib import Path
from PIL import Image

from palette import PAL

ROOT = Path(__file__).resolve().parents[2]

COL = dict(PAL)
COL.update(
    blue='#5b6f8c', blue_h='#7f8ea3', blue_s='#3d4a63',
    paper='#e8d9b0', paper_s='#b9a582',
    green='#3f6e6a', green_h='#62978a', green_s='#2a4a4c',
    red='#d0603e', red_s='#a9472f',
    glass='#ffe2a0', glow='#f6c66b',
    olive='#5d6a45', olive_h='#7c8a5a', olive_s='#3f4a30',
)

KEY = {
    '.': None, 'o': 'outline',
    'm': 'metal', 'M': 'metal_s', 'r': 'rust',
    'w': 'wood', 'W': 'wood_s', 'h': 'wood_h', 'd': 'wood_d',
    'b': 'blue', 'B': 'blue_s', 'i': 'blue_h',
    'p': 'paper', 'P': 'paper_s',
    'g': 'green', 'G': 'green_s', 'e': 'green_h',
    'x': 'red', 'X': 'red_s',
    'l': 'glass', 'y': 'glow',
    'k': 'pack', 'K': 'pack_s', 'j': 'pack_h',
    'c': 'brick_h', 'C': 'brick',
    'f': 'floor', 'F': 'floor_s',
}

ICONS = {
    'scrap_pipe': """
...........ooo..
..........ommMo.
.........ommmMo.
........omrmMo..
.......ommmMo...
......omrmMo....
.....ommmMo.....
....ommrMo......
...ommmMo.......
..ommmMo........
.oommMo.........
ommmMMo.........
oMMMMo..........
.oooo...........
""",
    'scrap_plank': """
................
.oooooooooooooo.
ohhhhhhhhhhhhhho
owwwwwdwwwwwwwwo
owwddwwwwwwwMwwo
owwwwwwwwwddwwwo
oWWWWWWWWWWWWWWo
.oooooooooooooo.
""",
    'scrap_cloth': """
.....ooooo......
...oopPppPoo....
..opppPppppPo...
.opPppppPPpppo..
.oxxxxxxxxxxxxo.
.oppPpppppPpppo.
opppppPppppppPpo
oxxxxxxxxxxxxxxo
oPppppPpppppPPPo
oPPPPPPPPPPPPPPo
.oooooooooooooo.
""",
    'scrap_nails': """
..ooo.....ooo...
.ommmo...ommmo..
..oMo.....oMo...
...mo.....om....
...mo..o..om....
...mo.omo.om....
...mo.oMo.om....
...mo..mo.om....
...Mo..mo.oM....
...Mo..mo.oM....
....o..Mo..o....
.......Mo.......
........o.......
""",
    'scrap_tape': """
.....oooooo.....
...oobbbbbboo...
..obbiiiiiibbo..
.obiioooooobbBo.
.obiofFFFFFobBo.
.obioF....FobBo.
.obioF....FobBo.
.obioF....FobBo.
.obbooFFFFoobBo.
..oBbbooooobBo..
...ooBBBBBBoo...
.....oooooo.....
""",
    'part_wires': """
....oooooooo....
..oocrrrrrrcoo..
.ocroooooooorco.
ocro..oooo..orco
ocro.orrrro.orco
ocro.oroocro.oco
ocrooroo.oco.oco
.ocrrooo.ocroooo
..oocrrrrrcoo.oc
....ooooooo...oc
...............o
""",
    'part_board': """
oooooooooooooooo
ogggggggggggggGo
ogeeeegggoooogGo
ogggegggoMMMMogo
ogyggeeeoMMMMogo
oggggggeooooogGo
ogeeeeeeeeegggGo
ogggggggggeggyGo
ogooooggggeggggo
ogoMMogeeeeggGGo
ogooooggggggggGo
oGGGGGGGGGGGGGGo
omMmMmMmMmMmMmMo
oooooooooooooooo
""",
    'part_battery': """
......oooo......
......ommo......
....oooooooo....
....ommmmmMo....
....occccccCo...
....occccccCo...
....oyyyyyyCo...
....occccccCo...
....occccccCo...
....occccccCo...
....oCCCCCCCo...
....ommmmmMMo...
....oMMMMMMMo...
.....ooooooo....
""",
    'part_tube': """
......ooo.......
.....olllo......
....ollllyo.....
...olly.yllo....
...oly...ylo....
...ol.yyy.lo....
...ol.yoy.lo....
...ol.y.y.yo....
...oly.y.yyo....
....oooooooo....
....ommmmmMo....
....oMMMMMMo....
.....mo.om......
.....o...o......
""",
    'valuable_medkit': """
......oooo......
.....oo..oo.....
oooooooooooooooo
oppppppppppppppo
oppppppxxppppppo
opppppoxxoppPppo
opppxxxxxxxxpPpo
opppxxxxxxxxpPpo
opppppoxxoppPppo
oppppppxxppppPpo
oPPPPPPPPPPPPPPo
oooooooooooooooo
""",
    'valuable_bandage': """
....oooooo......
..oopppppPoo....
.oppPPPPPPppo...
oppPooooooPppo..
opPo.oooo.oPpo..
opPo.o..o.oPpoo.
opPo.oooo.oPpppo
oppPooooooPpppPo
.oppPPPPPPppPPPo
..ooppppppooooo.
....oooooo......
""",
    'valuable_can': """
....oooooooo....
...ommmmmmmMo...
...oMmmmmmMMo...
...occcccccCo...
...opppppppPo...
...opxxpxxpPo...
...opxxxxxpPo...
...oppxxxppPo...
...opppppppPo...
...occcccccCo...
...ommmmmmmMo...
....oooooooo....
""",
    'valuable_matches': """
..o.o.o.........
.oxoxoxo........
.oXoXoXo........
..ohohoh........
..ohohoh........
oooooooooooooo..
owwwwwwwwwwwwWo.
owppppppppppwWo.
owpxpxpxpxppwWo.
owppppppppppwWo.
oWWWWWWWWWWWWWo.
.oooooooooooooo.
""",
    'basement_key': """
..oooo..........
.ojjjjo.........
ojjoojjo........
ojo..ojoooooooo.
ojo..ojjjjjjjjjo
ojjoojjooooojojo
.bjjjjo.....ojoo
..bbbo......oo..
""",
    'backpack': """
.....oooooo.....
....oKo..oKo....
...ooooooooooo..
..okkkkkkkkkKo..
.okjjjjjjjjkKKo.
.okkkkkkkkkkKKo.
.okkkoooookkKKo.
.okkkomMmokkKKo.
.okkkoooookkKKo.
.okkkkkkkkkkKKo.
.okjjjjjjjjkKKo.
.okkkkkkkkkkKKo.
..oKKKKKKKKKKo..
...oooooooooo...
""",
}


def hexrgba(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) + (255,)


def draw(art, size=16):
    rows = [r for r in art.strip('\n').split('\n')]
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    w = max(len(r) for r in rows)
    ox, oy = (size - w) // 2, (size - len(rows)) // 2
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            role = KEY.get(ch)
            if ch not in KEY:
                raise SystemExit(f'unknown pixel {ch!r}')
            if role:
                img.putpixel((ox + x, oy + y), hexrgba(COL[role]))
    return img


sheet = Image.new('RGBA', (16 * len(ICONS), 16), (0, 0, 0, 0))
frames = {}
for i, (name, art) in enumerate(ICONS.items()):
    sheet.paste(draw(art), (i * 16, 0))
    frames[name] = i
sheet.save(ROOT / 'src/assets/sprites/items/items_16.png')
(ROOT / 'src/content/item-icons.json').write_text(json.dumps(
    {'_doc': 'Generated by tools/art/make_items.py: item id -> frame in items_16.png', 'size': 16, 'frames': frames},
    ensure_ascii=False, indent=1) + '\n')


# ---------------------------------------------------------------- crates
def box(look, opened):
    """A crate seen from the side, 48×30 (closed) on a 48×60 canvas so the open lid fits. Bottom row = the floor."""
    W, H = 48, 60
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    px = img.load()

    def put(x, y, role):
        if 0 <= x < W and 0 <= y < H:
            px[x, y] = hexrgba(COL[role])

    def rect(x0, y0, x1, y1, role):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                put(x, y, role)

    if look == 'woodbox':
        base, hi, sh, dk, band = 'wood', 'wood_h', 'wood_s', 'wood_d', 'metal_s'
    else:  # army: olive-painted crate with metal corners and a stencil
        base, hi, sh, dk, band = 'olive', 'olive_h', 'olive_s', 'outline', 'metal'
    top = H - 26          # top edge of the body
    # body
    rect(2, top, W - 3, H - 1, 'outline')
    rect(3, top + 1, W - 4, H - 2, base)
    for y in range(top + 1, H - 1):
        if (y - top) % 6 == 0:
            rect(3, y, W - 4, y, sh)        # plank seams
        elif (y - top) % 6 == 1:
            rect(3, y, W - 4, y, hi)
    rect(3, H - 2, W - 4, H - 2, sh)
    # vertical end battens
    for x0 in (3, W - 8):
        rect(x0, top + 1, x0 + 4, H - 2, sh if x0 > 3 else base)
        rect(x0, top + 1, x0, H - 2, hi)
        rect(x0 + 4, top + 1, x0 + 4, H - 2, dk)
    # metal corners / band
    for (x, y) in ((3, top + 1), (W - 5, top + 1), (3, H - 3), (W - 5, H - 3)):
        rect(x, y, x + 1, y + 1, band)
    if look == 'army':
        # stencil marks and rope handle
        for i, x in enumerate(range(15, 33)):
            if i % 3 != 2:
                put(x, top + 9, 'paper_s')
        rect(20, top + 13, 27, top + 13, 'paper_s'); rect(20, top + 15, 24, top + 15, 'paper_s')
        rect(21, top + 3, 26, top + 3, 'outline'); put(20, top + 4, 'outline'); put(27, top + 4, 'outline')
    else:
        # firewood ends sticking out above the rim
        pass
    # lid
    if not opened:
        rect(1, top - 3, W - 2, top, 'outline')
        rect(2, top - 2, W - 3, top - 1, hi)
        rect(2, top - 1, W - 3, top - 1, base)
        if look == 'army':
            rect(W // 2 - 2, top - 1, W // 2 + 1, top + 3, 'metal'); put(W // 2 - 1, top + 2, 'outline')  # latch
        else:
            for x in (10, 22, 34):
                put(x, top + 2, 'metal_s')
            # a few logs poking out from under the lid
            rect(30, top - 6, 40, top - 3, 'outline'); rect(31, top - 5, 39, top - 4, 'wood_h'); put(39, top - 5, 'wood_s'); put(31, top - 4, 'wood_s')
    else:
        # dark inside, lid thrown back on its hinge (right): a thick board standing up at an angle
        rect(3, top, W - 4, top + 2, 'outline')
        rect(4, top + 1, W - 5, top + 2, 'bg_s')
        hx, hy = W - 3, top - 1          # hinge
        n = 30
        pts = [(hx - round(i * 0.55), hy - round(i * 0.95)) for i in range(n)]
        for (x, y) in pts:
            rect(x - 2, y - 1, x + 3, y + 1, 'outline')
        for i, (x, y) in enumerate(pts[1:-1]):
            put(x - 1, y, hi); put(x, y, base); put(x + 1, y, base); put(x + 2, y, sh)
            if look == 'woodbox' and i % 9 == 4:
                put(x + 1, y, 'metal_s')
        if look == 'woodbox':
            # what is left: a log end and some bark
            rect(8, top - 2, 14, top + 1, 'outline'); rect(9, top - 1, 13, top, 'wood_h'); put(11, top - 1, 'wood_s')
    return img


for look in ('woodbox', 'army'):
    for opened in (False, True):
        box(look, opened).save(ROOT / f'src/assets/sprites/containers/{look}_{"open" if opened else "closed"}.png')

# preview for review: icons 6×, crates 4×
prev = Image.new('RGBA', (16 * 6 * 8 + 40, 16 * 6 * 2 + 60 * 4 + 40), hexrgba(COL['bg_s']))
for i, name in enumerate(ICONS):
    icon = draw(ICONS[name]).resize((96, 96), Image.NEAREST)
    prev.alpha_composite(icon, (10 + (i % 8) * 98, 10 + (i // 8) * 98))
for j, (look, opened) in enumerate([(l, o) for l in ('woodbox', 'army') for o in (False, True)]):
    c = box(look, opened).resize((48 * 4, 60 * 4), Image.NEAREST)
    prev.alpha_composite(c, (10 + j * 200, 16 * 6 * 2 + 30))
prev.save('/tmp/items_preview.png')
print('ok', len(ICONS), 'icons')
