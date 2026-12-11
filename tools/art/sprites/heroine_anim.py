"""Heroine 48x64: idle, walk (12 frames), run (12 frames). Compact backpack. Built on rig.py."""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import Rig, ik, strip, gif, PAL, hx
# Scarf colour (Ваня: hair and scarf were both orange). Variants tried: bone, slate, olive; Ваня chose slate.
SCARF_COLOURS = {'bone': ('#e8d9b0', '#b9a582', '#f6ecd0'), 'slate': ('#5b6f8c', '#3e4c66', '#7f8ea3'),
                 'olive': ('#8a8f52', '#62673a', '#aab070')}
PAL['scarf'], PAL['scarf_s'], PAL['scarf_h'] = SCARF_COLOURS[os.environ.get('SCARF', 'slate')]

OUT = sys.argv[1] if len(sys.argv) > 1 else '/home/user/art/out4'
os.makedirs(OUT, exist_ok=True)
SKIN = ('skin', 'skin_s', 'skin_h'); HAIR = ('hair', 'hair_s', 'brick_h'); JACK = ('jacket', 'jacket_s', 'jacket_h')
PANT = ('pants', 'pants_s', 'floor'); PANT_B = ('pants_s', 'bg_s', 'pants'); BOOT = ('boots', 'outline', 'boots_h')
PACK = ('pack', 'pack_s', 'pack_h'); ROLL = ('floor', 'floor_s', 'floor_h'); SCARF = ('scarf', 'scarf_s', 'scarf_h')
JACK_B = ('jacket_s', 'outline', 'jacket'); BOOT_B = ('outline', 'outline', 'boots')

GROUND = 59     # ankle height; soles end at 63
STRIDE = 12

def foot_path(p):
    """p in [0,1): 0..0.5 stance (moves back on ground), 0.5..1 swing (moves forward, lifted)"""
    if p < .5:
        t = p / .5; return STRIDE * (1 - 2 * t), 0
    t = (p - .5) / .5; return -STRIDE + 2 * STRIDE * (t * t * (3 - 2 * t)), -4 * math.sin(t * math.pi)

def catmull(keys, p):
    """Smooth closed curve through (p, x, y) keys, p in [0,1)."""
    n = len(keys)
    for i in range(n):
        p0, p1 = keys[i][0], keys[(i + 1) % n][0] + (1 if i == n - 1 else 0)
        if p0 <= p < p1 or (i == n - 1):
            t = (p - p0) / (p1 - p0)
            a, b, c, d = keys[i - 1], keys[i], keys[(i + 1) % n], keys[(i + 2) % n]
            f = lambda q0, q1, q2, q3: .5 * (2 * q1 + (-q0 + q2) * t + (2 * q0 - 5 * q1 + 4 * q2 - q3) * t * t + (-q0 + 3 * q1 - 3 * q2 + q3) * t ** 3)
            return f(a[1], b[1], c[1], d[1]), min(0, f(a[2], b[2], c[2], d[2]))

RUN_STANCE = .3
RUN_REACH = 11
def run_foot(p):
    """Stance: foot planted, slides back linearly. Swing: heel kicks up behind, knee drives forward."""
    if p < RUN_STANCE:
        return RUN_REACH - 2 * RUN_REACH * p / RUN_STANCE, 0
    keys = [(RUN_STANCE, -RUN_REACH, 0), (.42, -14, -8), (.55, -8, -14), (.7, 4, -12), (.84, 12, -6), (.95, 12, -1)]
    return catmull(keys, p)

def heroine(phase=None, mode='walk'):
    r = Rig(48, 64)
    if phase is None:   # idle
        ff, fb, bob, swing = (3, 0), (-3, 0), 0, 0
    else:
        if mode == 'run':
            ff, fb = run_foot(phase), run_foot((phase + .5) % 1)
            bob = round(1.5 * math.cos(4 * math.pi * (phase - RUN_STANCE / 2)))   # low mid-stance, high in flight
            swing = -1.7 * math.cos((phase - RUN_STANCE / 2) * 2 * math.pi)
        else:
            ff, fb = foot_path(phase), foot_path((phase + .5) % 1)
            bob = -1 if abs(ff[0]) < STRIDE * .55 else 0           # up when legs pass each other
            swing = -math.cos(phase * 2 * math.pi)                  # arm opposite to near leg
    L = 2 if mode == 'run' and phase is not None else 0         # forward lean of the upper body
    B = lambda pts: [(x + L * (1 - y / 40), y + bob) for x, y in pts]
    hip_f, hip_b = (28, 38 + bob), (24, 38 + bob)

    def leg(name, hip, foot, roles, boot_roles, d_hint):
        fx, fy = hip[0] + foot[0], GROUND + foot[1]
        k = ik(hip, (fx, fy), 12.5, 12.5, 1)
        r.part(name, roles, lambda d: (d.line([hip, k], 255, 6), d.line([k, (fx, fy)], 255, 5),
                                       d.ellipse((k[0] - 2.5, k[1] - 2.5, k[0] + 2.5, k[1] + 2.5), 255)))
        lift = foot[1] < -.5
        toe = 1 if lift else 0
        r.part(name + '_boot', boot_roles, lambda d: d.polygon(
            [(fx - 3, fy - 3), (fx + 2, fy - 3), (fx + 6, fy + 1 - toe), (fx + 6, fy + 4 - toe), (fx - 3, fy + 4)], 255))
        return k, (fx, fy)

    def arm(name, sh, swing_amt, roles, hand=True):
        a = swing_amt * .55
        e = (sh[0] + 7.5 * math.sin(a), sh[1] + 7.5 * math.cos(a))
        a2 = a + .55 + max(0, swing_amt) * .35 + (.6 if mode == 'run' and phase is not None else 0)
        hpos = (e[0] + 6.5 * math.sin(a2), e[1] + 6.5 * math.cos(a2))
        r.part(name, roles, lambda d: (d.line([sh, e], 255, 5), d.line([e, hpos], 255, 4),
                                       d.ellipse((e[0] - 2, e[1] - 2, e[0] + 2, e[1] + 2), 255)))
        if hand:
            r.part(name + '_hand', SKIN, lambda d: d.ellipse((hpos[0] - 2.2, hpos[1] - 2, hpos[0] + 2.2, hpos[1] + 2.4), 255))
        return hpos

    arm('arm_b', (24 + L, 21 + bob), -swing, JACK_B, hand=False)
    leg('leg_b', hip_b, fb, PANT_B, BOOT_B, 0)
    r.part('pack', PACK, lambda d: d.rounded_rectangle(tuple(sum(B([(14, 20), (22, 34)]), ())), 3, 255))
    r.part('flap', ('pack_s', 'wood_d', 'pack'), lambda d: d.rounded_rectangle(tuple(sum(B([(13, 19), (22, 25)]), ())), 2, 255))
    kf, af = leg('leg_f', hip_f, ff, PANT, BOOT, 1)
    r.part('torso', JACK, lambda d: d.polygon(B([(21, 18), (30, 17), (33, 24), (32, 38), (21, 38), (20, 25)]), 255))
    r.part('belt', ('pants_s', 'outline', 'metal'), lambda d: d.rectangle(tuple(sum(B([(21, 35), (32, 36)]), ())), 255), rim=False)
    r.part('strap', ('pack_s', 'wood_d', 'pack'), lambda d: d.line(B([(22, 19), (25, 24), (26, 29)]), 255, 2), rim='flat')
    r.part('neck', ('skin_s', 'skin_s', 'skin'), lambda d: d.rectangle(tuple(sum(B([(25, 13), (28, 17)]), ())), 255))
    r.part('face', SKIN, lambda d: (d.ellipse(tuple(sum(B([(21, 1), (33, 15)]), ())), 255), d.polygon(B([(32, 8), (34, 10), (32, 11)]), 255)))
    tail = 0 if phase is None else round(math.sin(phase * 4 * math.pi))
    r.part('hair', HAIR, lambda d: (d.chord(tuple(sum(B([(20, 0), (33, 11)]), ())), 175, 360, 255),
                                     d.polygon(B([(19, 4), (24, 2), (25, 12), (21, 13)]), 255),
                                     d.polygon(B([(20, 5), (14, 12), (12 - tail, 19 + tail), (15 - tail, 20 + tail), (19, 13), (23, 9)]), 255)))
    r.part('scarf', SCARF, lambda d: (d.rounded_rectangle(tuple(sum(B([(23, 15), (30, 18)]), ())), 1, 255),
                                      d.polygon(B([(23, 16), (19, 20 - tail), (17, 23 - tail), (19, 23), (24, 18)]), 255)))
    hand = arm('arm_f', (29 + L, 20 + bob), swing, JACK)

    P = r.put
    for x, y, c in ((30, 6, 'outline'), (30, 7, 'outline'), (31, 6, 'hair_s'), (29, 5, 'hair_s'), (30, 5, 'hair_s'),
                    (33, 9, 'skin_h'), (32, 11, 'skin_s'), (31, 12, 'skin_s'), (30, 12, 'scarf_s'), (28, 9, 'skin_s'), (28, 10, 'skin_s'),
                    (31, 3, 'hair'), (32, 4, 'hair'), (31, 4, 'hair_s'), (32, 5, 'hair_s'),
                    (17, 25, 'metal'), (17, 26, 'metal_s'), (26, 35, 'metal'), (27, 35, 'metal')):
        P(x + L * (1 - y / 40), y + bob, c)
    for y in range(5, 11): P(25 + L, y + bob, 'hair_s')
    for y in range(27, 33): P(15 + L * .3, y + bob, 'pack_s')      # side seam
    for y in range(20, 34): P(29 + L * (1 - y / 40), y + bob, 'jacket_s')
    # knee patch follows the near knee
    for dx, dy in ((0, 0), (1, 0), (0, 1), (1, 1), (-1, 1)): P(kf[0] + 1 + dx, kf[1] + dy, 'floor')
    # soles
    for x in range(int(af[0]) - 3, int(af[0]) + 7): P(x, af[1] + 3 - (1 if ff[1] < -.5 else 0), 'outline')
    return r.render()

N = 12
walk = [heroine(i / N) for i in range(N)]
run = [heroine(i / N, 'run') for i in range(N)]
idle = heroine(None)
strip(walk).save(os.path.join(OUT, 'heroine_walk_48x64_12f.png'))
strip(run).save(os.path.join(OUT, 'heroine_run_48x64_12f.png'))
idle.save(os.path.join(OUT, 'heroine_idle_48x64.png'))
bg = hx(PAL['bg']) + (255,)
gif(walk, os.path.join(OUT, 'heroine_walk12_preview_x6.gif'), 6, bg, 75)
gif(run, os.path.join(OUT, 'heroine_run12_preview_x6.gif'), 6, bg, 45)
from PIL import Image
sheet = Image.new('RGBA', (13 * 52 * 3, 2 * 68 * 3), bg)
for row, fr in enumerate(([idle] + walk, [idle] + run)):
    for i, f in enumerate(fr):
        sheet.alpha_composite(f.resize((48 * 3, 64 * 3), Image.NEAREST), (i * 52 * 3 + 6, row * 68 * 3 + 6))
sheet.save(os.path.join(OUT, '_review_walk_run.png'))
print('ok')
