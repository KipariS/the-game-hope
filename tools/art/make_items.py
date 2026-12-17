"""Item icons (16×16, one sheet) and crate sprites, in palette A "Ржавый закат".

Run: python3 tools/art/make_items.py
Output:
  src/assets/sprites/items/items_16@2x.png    (2×: 32 px frames) icons in one row, frame order = ICONS below
  src/content/item-icons.json                 item id -> frame index (the game reads it)
  src/assets/sprites/containers/<look>_<state>@2x.png   crates: closed / open

Icons are drawn as ASCII pixel maps: each character is a palette role (see KEY). To change an icon,
edit its map and run the script. In the game an icon is shown 4× (64 px) inside an inventory slot.
"""
import json
from pathlib import Path
from PIL import Image

from palette import PAL
from hd2x import save_hd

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
    'shovel': """
............ooo.
...........ohWo.
...........owWo.
............oo..
...........owo..
..........owo...
.........owo....
........owo.....
...oo..owo......
..ommoowo.......
.ommmmoo........
ommmmmMo........
ommmmMMo........
.ommMMo.........
..oMMo..........
...oo...........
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
save_hd(sheet, ROOT / 'src/assets/sprites/items/items_16.png', pits=False)   # items_16@2x.png: 32 px frames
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


# ---------------------------------------------------------------- yard things to search (Ваня: "в куче мусора, в бочке")
def outlined(img):
    """Adds the 1 px dark outline around every opaque shape (the house style)."""
    W, H = img.size
    src = img.load()
    out = img.copy()
    px = out.load()
    o = hexrgba(COL['outline'])
    for y in range(H):
        for x in range(W):
            if src[x, y][3]:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                if 0 <= x + dx < W and 0 <= y + dy < H and src[x + dx, y + dy][3] and src[x + dx, y + dy] != o:
                    px[x, y] = o
                    break
    return out


def yard_thing(look, opened):
    """Barrel / dustbin / junk heap on the same 48×60 canvas as the crates. Bottom row = the ground."""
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

    if look == 'barrel':
        # a rusty steel drum for rain water: bands, streaks, a dent
        x0, x1, top = 11, 36, 22
        for x in range(x0, x1 + 1):
            k = (x - x0) / (x1 - x0)
            role = 'brick_h' if k < .18 else 'brick' if k < .62 else 'brick_s' if k < .9 else 'mortar'
            rect(x, top, x, H - 2, role)
        for y in (top + 8, top + 24):           # rolled bands
            rect(x0, y, x1, y, 'rust'); rect(x0, y + 1, x1, y + 1, 'brick_s')
        for (sx, sy, n) in ((16, top + 3, 9), (27, top + 12, 6), (21, top + 27, 8), (31, top + 2, 4)):
            for i in range(n):                  # rust streaks running down
                put(sx, sy + i, 'rust' if i % 3 else 'mortar')
        rect(24, top + 15, 27, top + 18, 'brick_s'); put(24, top + 15, 'mortar')     # dent
        rect(x0 + 1, H - 2, x1 - 1, H - 1, 'mortar')
        if not opened:
            rect(x0 - 1, top - 3, x1 + 1, top - 1, 'metal_s'); rect(x0, top - 3, x1, top - 3, 'metal')
            rect(22, top - 5, 25, top - 4, 'metal_s')        # bung
        else:
            rect(x0, top - 2, x1, top - 1, 'mortar'); rect(x0 + 2, top - 1, x1 - 2, top, 'bg_s')
            put(14, top - 1, 'light'); put(30, top - 1, 'jacket_s')   # a glint of water inside
            # the lid leaning on the barrel's right side
            for i in range(24):
                rect(37 + i // 5, H - 2 - i, 39 + i // 5, H - 2 - i, 'metal' if i % 7 else 'metal_s')
    elif look == 'bin':
        # a galvanised dustbin with ribs and a lid on a hinge
        x0, x1, top = 12, 35, 22
        for y in range(top, H - 1):
            shrink = (H - 1 - y) // 14              # a little wider at the top
            for x in range(x0 + 1 - shrink + 1, x1 - 1 + shrink):
                k = (x - x0) / (x1 - x0)
                role = 'light' if k < .1 else 'metal' if k < .55 else 'metal_s' if k < .88 else 'floor_s'
                if (x - x0) % 5 == 2 and k > .1:
                    role = 'metal_s' if role == 'metal' else 'floor_s'      # vertical ribs
                put(x, y, role)
        rect(x0 + 1, top + 4, x1 - 1, top + 4, 'floor_s'); rect(x0 + 2, H - 4, x1 - 2, H - 4, 'floor_s')
        rect(8, top + 8, 10, top + 11, 'metal_s'); rect(37, top + 8, 39, top + 11, 'metal_s')   # handles
        put(18, top + 16, 'rust'); put(19, top + 17, 'rust'); put(28, top + 26, 'rust')
        if not opened:
            rect(x0 - 2, top - 4, x1 + 2, top - 1, 'metal'); rect(x0 - 2, top - 1, x1 + 2, top - 1, 'metal_s')
            rect(x0 - 1, top - 4, x1 + 1, top - 4, 'light')
            rect(21, top - 7, 26, top - 6, 'metal_s')
            rect(14, top - 8, 18, top - 5, 'paper'); put(15, top - 7, 'paper_s')    # a crumpled paper under the lid
        else:
            rect(x0, top - 1, x1, top, 'bg_s')
            for i in range(28):                      # lid flipped back on its hinge, seen edge-on
                y = top - 1 - i
                xx = x1 + 3 - i // 5
                rect(xx - 4, y, xx - 3, y, 'light'); rect(xx - 2, y, xx - 1, y, 'metal'); put(xx, y, 'metal_s')
            rect(x1 - 6, top - 18, x1 - 5, top - 12, 'metal_s')   # its handle
            rect(15, top - 3, 19, top - 1, 'paper_s')
    else:  # junk: a heap of rubbish bags, a board, a tyre and a can
        heap = [(10, 44, 15, 'bg_h'), (24, 40, 14, 'bg_s'), (36, 46, 11, 'bg_h'), (17, 34, 10, 'bg_s')]
        for (cx, cy, r, role) in heap:
            for y in range(cy - r, H - 1):
                for x in range(cx - r, cx + r + 1):
                    if (x - cx) ** 2 + ((y - cy) * 1.25) ** 2 <= r * r or (y > cy and abs(x - cx) <= r):
                        put(x, y, role)
            for i in range(-r + 3, r - 2, 2):        # creases and a shine on the plastic
                put(cx + i // 2, cy - r // 2 + abs(i) // 3, 'floor')
            put(cx - r // 3, cy - r // 2 - 1, 'floor_h')
            rect(cx - 1, cy - r - 2, cx + 1, cy - r, role)   # the knot
        if not opened:
            for i in range(22):                      # a board sticking out
                rect(4 + i, 30 - i // 2, 4 + i, 32 - i // 2, 'wood' if i % 9 else 'wood_s')
            rect(38, 36, 43, 42, 'metal'); rect(38, 36, 43, 36, 'light')   # a can on top
            for x in range(26, 42):                  # a tyre against the heap
                for y in range(46, 59):
                    d = ((x - 34) ** 2) / 64 + ((y - 52.5) ** 2) / 42
                    if d <= 1:
                        put(x, y, 'outline' if d > .45 else 'bg_s' if d > .2 else None or 'mortar')
        else:
            # torn open: bags slumped, rags and paper spilled on the ground
            rect(1, H - 5, 12, H - 2, 'scarf'); rect(3, H - 6, 8, H - 6, 'scarf_s'); put(5, H - 4, 'scarf_s')   # rags
            rect(33, H - 4, 45, H - 2, 'paper'); rect(35, H - 5, 40, H - 5, 'paper_s'); put(38, H - 3, 'paper_s')  # newspaper
            rect(26, H - 6, 30, H - 2, 'metal'); rect(26, H - 6, 30, H - 6, 'light')                              # a can
            rect(16, 28, 22, 31, 'bg_s')
            for i in range(9):
                put(20 + i, 30 + (i % 3), 'floor_h')
    return outlined(img)


for look in ('woodbox', 'army'):
    for opened in (False, True):
        save_hd(box(look, opened), ROOT / f'src/assets/sprites/containers/{look}_{"open" if opened else "closed"}.png')
for look in ('barrel', 'bin', 'junk'):
    for opened in (False, True):
        save_hd(yard_thing(look, opened), ROOT / f'src/assets/sprites/containers/{look}_{"open" if opened else "closed"}.png')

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
