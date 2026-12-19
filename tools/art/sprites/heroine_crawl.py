"""Heroine 48x64: crawling on all fours for passing under 1-tile gaps. Built on rig.py.

Run:  python3 tools/art/sprites/heroine_crouch.py [out_dir]
Writes heroine_crouch_48x64_8f.png (horizontal strip). Frame 0 is also the still crouch.
The upper body is the standing pose from heroine_anim.py, drawn upright and then rotated forward
around the hip, so it stays the same character; legs and arms are posed in the final frame.
The whole figure fits under 32 px (one tile) so it can pass a gap one tile high.
"""
import math, os, sys
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import Rig, ik, strip, gif, PAL, hx, hd_name, HD

PAL['scarf'], PAL['scarf_s'], PAL['scarf_h'] = '#5b6f8c', '#3e4c66', '#7f8ea3'   # slate, chosen by Ваня
SKIN = ('skin', 'skin_s', 'skin_h'); HAIR = ('hair', 'hair_s', 'brick_h'); JACK = ('jacket', 'jacket_s', 'jacket_h')
PANT = ('pants', 'pants_s', 'floor'); PANT_B = ('pants_s', 'bg_s', 'pants'); BOOT = ('boots', 'outline', 'boots_h')
PACK = ('pack', 'pack_s', 'pack_h'); SCARF = ('scarf', 'scarf_s', 'scarf_h')
JACK_B = ('jacket_s', 'outline', 'jacket'); BOOT_B = ('outline', 'outline', 'boots')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '../../../src/assets/sprites/heroine')

GROUND = 59          # ankle height; soles end at 63
PIVOT = (26, 38)     # the hip in the standing pose's coordinates
LEAN = float(os.environ.get('LEAN', 84))   # degrees the upper body tips forward (90 = flat)
HEAD_LIFT = float(os.environ.get('LIFT', 40))   # degrees the head tips back up to look ahead
HIP = (int(os.environ.get('HIPX', 13)), int(os.environ.get('HIPY', 50)))
KNEE_Y = 58
N = 8


def frame(phase):
    r = Rig(48, 64)
    t = 0 if phase is None else 2 * math.pi * phase
    sw = 0 if phase is None else math.sin(t)                 # -1..1: which diagonal pair steps
    bob = 0 if phase is None else round(.7 * math.sin(2 * t))
    hip = (HIP[0] + round(sw * .8), HIP[1] + bob)
    lean = LEAN + (0 if phase is None else 1.5 * math.cos(t))
    a = math.radians(lean)

    def X(p):
        """Standing-pose point -> crawl frame: rotate forward around the hip, move to `hip`."""
        dx, dy = p[0] - PIVOT[0], p[1] - PIVOT[1]
        return (hip[0] + dx * math.cos(a) - dy * math.sin(a), hip[1] + dx * math.sin(a) + dy * math.cos(a))

    def moved(m, extra=None):
        if extra:
            m = m.rotate(extra[0], resample=Image.NEAREST, center=(extra[1][0] * HD, extra[1][1] * HD))
        return m.rotate(-lean, resample=Image.NEAREST, center=(PIVOT[0] * HD, PIVOT[1] * HD),
                        translate=((hip[0] - PIVOT[0]) * HD, (hip[1] - PIVOT[1]) * HD))

    def upper(name, roles, fn, rim=True, extra=None):
        r.part(name, roles, fn, rim)
        if name not in r.parts:   # the backpack, when drawing without it (NOPACK=1)
            return
        m, ro, ri = r.parts[name]
        r.parts[name] = (moved(m, extra), ro, ri)

    def leg(name, hp, knee_x, roles, boot_roles):
        knee = (knee_x, KNEE_Y)
        foot = (knee_x - 11, GROUND)
        r.part(name, roles, lambda d: (d.line([hp, knee], 255, 6), d.line([knee, foot], 255, 5),
                                       d.ellipse((knee[0] - 2.5, knee[1] - 2.5, knee[0] + 2.5, knee[1] + 2.5), 255)))
        fx, fy = foot   # boot lies on its toe, sole facing back
        r.part(name + '_boot', boot_roles, lambda d: d.polygon([(fx - 5, fy - 3), (fx + 1, fy - 2), (fx + 1, fy + 3), (fx - 5, fy + 2)], 255))
        return knee

    def arm(name, sh, hand, roles, with_hand=True):
        e = ik(sh, hand, 7.5, 6.5, 1)
        r.part(name, roles, lambda d: (d.line([sh, e], 255, 5), d.line([e, hand], 255, 4),
                                       d.ellipse((e[0] - 2, e[1] - 2, e[0] + 2, e[1] + 2), 255)))
        if with_hand:
            r.part(name + '_hand', SKIN, lambda d: d.ellipse((hand[0] - 2.5, hand[1] - 1.5, hand[0] + 2.5, hand[1] + 1.5), 255))

    sh_b, sh_f = X((24, 21)), X((29, 20))
    # Diagonal gait: near hand goes with the far knee and the other way round.
    hand_lift = lambda s: -2 if s > .3 else 0
    arm('arm_b', sh_b, (sh_b[0] + 2 - 3 * sw, GROUND + 2 + hand_lift(-sw)), JACK_B, with_hand=False)
    leg('leg_b', (hip[0] - 1, hip[1]), hip[0] + 1 + 3 * sw, PANT_B, BOOT_B)
    upper('pack', PACK, lambda d: d.rounded_rectangle((14, 20, 22, 34), 3, 255))
    upper('flap', ('pack_s', 'wood_d', 'pack'), lambda d: d.rounded_rectangle((13, 19, 22, 25), 2, 255))
    kf = leg('leg_f', (hip[0] + 1, hip[1]), hip[0] + 3 - 3 * sw, PANT, BOOT)
    upper('torso', JACK, lambda d: d.polygon([(21, 18), (30, 17), (33, 24), (32, 38), (21, 38), (20, 25)], 255))
    upper('belt', ('pants_s', 'outline', 'metal'), lambda d: d.rectangle((21, 35, 32, 36), 255), rim=False)
    upper('strap', ('pack_s', 'wood_d', 'pack'), lambda d: d.line([(22, 19), (25, 24), (26, 29)], 255, 2), rim='flat')
    upper('neck', ('skin_s', 'skin_s', 'skin'), lambda d: d.rectangle((25, 13, 28, 17), 255))
    # The head tips back up so she looks ahead, not at the floor.
    HC = (27, 15)
    tip = (HEAD_LIFT, HC)
    upper('face', SKIN, lambda d: (d.ellipse((21, 1, 33, 15), 255), d.polygon([(32, 8), (34, 10), (32, 11)], 255)), extra=tip)
    upper('hair', HAIR, lambda d: (d.chord((20, 0, 33, 11), 175, 360, 255), d.polygon([(19, 4), (24, 2), (25, 12), (21, 13)], 255),
                                    d.polygon([(20, 5), (14, 12), (12, 19), (15, 20), (19, 13), (23, 9)], 255)), extra=tip)
    upper('scarf', SCARF, lambda d: (d.rounded_rectangle((23, 15, 30, 18), 1, 255), d.polygon([(23, 16), (19, 20), (17, 23), (19, 23), (24, 18)], 255)))
    arm('arm_f', sh_f, (sh_f[0] + 3 + 3 * sw, GROUND + 2 + hand_lift(sw)), JACK)

    hl = math.radians(HEAD_LIFT)

    def H(p):
        dx, dy = p[0] - HC[0], p[1] - HC[1]
        return X((HC[0] + dx * math.cos(hl) + dy * math.sin(hl), HC[1] - dx * math.sin(hl) + dy * math.cos(hl)))

    for p, c in (((30, 6), 'outline'), ((30, 7), 'outline'), ((31, 6), 'hair_s'), ((29, 5), 'hair_s'), ((30, 5), 'hair_s'),
                 ((33, 9), 'skin_h'), ((32, 11), 'skin_s')):
        r.put(*H(p), c)
    for dx, dy in ((0, 0), (1, 0), (0, 1), (1, 1), (-1, 1)):
        r.put(kf[0] + dx, kf[1] - 2 + dy, 'floor')       # knee patch
    return r.render()


frames = [frame(i / N) for i in range(N)]
still = frame(None)
os.makedirs(OUT, exist_ok=True)
strip([still] + frames).save(os.path.join(OUT, hd_name('heroine_crawl_48x64_9f.png')))
top = min(f.getbbox()[1] for f in [still] + frames) / HD
print('ok, top row', top, 'height', 64 - top)
if len(sys.argv) > 1:
    gif(frames, os.path.join(OUT, 'heroine_crawl_preview_x6.gif'), 6, hx(PAL['bg']) + (255,), 120)
