"""Feral dog at heroine-64 density: 64x36, facing left. Idle (snarl) + 6-frame run."""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import Rig, ik, strip, gif, PAL, hx, hd_name

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../src/assets/sprites/dog')
FUR = ('fur', 'fur_s', 'fur_h'); FUR_B = ('fur_s', 'outline', 'fur'); DARK = ('fur_s', 'outline', 'fur')
GROUND = 32; STRIDE = 6

def path(p, stride):
    if p < .5:
        t = p / .5; return -stride * (1 - 2 * t), 0          # forward is -x
    t = (p - .5) / .5; return stride - 2 * stride * (t * t * (3 - 2 * t)), -4 * math.sin(t * math.pi)

def dog(phase=None):
    r = Rig(64, 36)
    if phase is None:
        offs = {'fl': (-2, 0), 'fr': (1, 0), 'hl': (-1, 0), 'hr': (2, 0)}; bob = 0; mouth = 2
    else:
        offs = {'fl': path(phase, STRIDE), 'hr': path(phase, STRIDE),
                'fr': path((phase + .5) % 1, STRIDE), 'hl': path((phase + .5) % 1, STRIDE)}
        bob = -1 if abs(offs['fl'][0]) < STRIDE * .5 else 0; mouth = 1
    B = lambda pts: [(x, y + bob) for x, y in pts]

    def leg(name, top, off, roles, l1, l2):
        fx, fy = top[0] + off[0], GROUND + off[1]
        k = ik(top, (fx, fy), l1, l2, 1)            # joint points backwards (+x)
        r.part(name, roles, lambda d: (d.line([top, k], 255, 4), d.line([k, (fx, fy)], 255, 3),
                                       d.ellipse((fx - 3, fy - 1, fx + 1, fy + 2), 255)))
    sh, hip = (19, 20 + bob), (45, 17 + bob)
    leg('fr', (sh[0] + 2, sh[1]), offs['fr'], FUR_B, 7, 7)
    leg('hr', (hip[0] + 2, hip[1]), offs['hr'], FUR_B, 8, 8)
    tail_up = 0 if phase is None else round(math.sin(phase * 2 * math.pi))
    r.part('tail', FUR, lambda d: d.line(B([(50, 13), (55, 9), (59, 6 + tail_up), (62, 7 + tail_up)]), 255, 3))
    r.part('body', FUR, lambda d: (d.ellipse(tuple(sum(B([(14, 9), (36, 26)]), ())), 255),
                                   d.ellipse(tuple(sum(B([(30, 8), (52, 22)]), ())), 255),
                                   d.polygon(B([(20, 10), (44, 9), (44, 21), (24, 25)]), 255)))
    # raised hackles along the spine
    r.part('hackles', FUR, lambda d: d.polygon(B([(15, 11), (17, 6), (19, 9), (21, 5), (23, 8), (25, 5), (27, 8), (29, 6),
                                                   (31, 9), (33, 7), (35, 10), (30, 12), (18, 13)]), 255))
    leg('fl', sh, offs['fl'], FUR, 7, 7)
    leg('hl', hip, offs['hl'], FUR, 8, 8)
    # head held low, snout forward
    r.part('head', FUR, lambda d: (d.ellipse(tuple(sum(B([(5, 11), (19, 24)]), ())), 255),
                                   d.polygon(B([(8, 15), (0, 18), (0, 22), (9, 23)]), 255)))
    r.part('ear', DARK, lambda d: d.polygon(B([(12, 12), (17, 8), (19, 11), (15, 14)]), 255))
    r.part('jaw', ('fur_s', 'outline', 'fur'), lambda d: d.polygon(B([(1, 22 + mouth), (9, 23), (10, 25), (3, 25 + mouth)]), 255))
    P = r.put
    for x, y, c in ((7, 16, 'dog_eye'), (8, 16, 'dog_eye'), (7, 15, 'outline'), (8, 15, 'outline'), (9, 16, 'outline'),
                    (0, 18, 'outline'), (1, 18, 'outline'), (0, 19, 'outline'),                    # nose
                    (2, 22, 'light'), (4, 22, 'light'), (6, 22, 'light'), (3, 23 + mouth, 'light'), (5, 23 + mouth, 'light'),  # teeth
                    (1, 21, 'outline'), (3, 21, 'outline'), (5, 21, 'outline'), (7, 21, 'outline')):
        P(x, y + bob, c)
    for i in range(4):                     # ribs showing: a starving feral dog
        for j in range(4): P(25 + i * 3 + j // 2, 15 + j + bob, 'fur_s')
    for x in range(16, 22): P(x, 24 + bob, 'fur_h')   # pale chest
    P(3, 17 + bob, 'fur_s'); P(5, 18 + bob, 'fur_s')   # snarl wrinkles
    return r.render()

idle = dog(None)
run = [dog(i / 6) for i in range(6)]
idle.save(os.path.join(OUT, hd_name('dog_idle_64x36.png')))
strip(run).save(os.path.join(OUT, hd_name('dog_run_64x36_6f.png')))
print('ok')
