"""Heroine 48x64: waking up on the floor and getting up (start of the game). Built on rig.py.

Run:  python3 tools/art/sprites/heroine_wake.py [out_dir]
Writes heroine_wake_48x64_7f.png (horizontal strip) and a x6 preview GIF.
Frames: 0-1 unconscious, slumped against a crate (breathing), 2 lifts the head, 3 awake,
4 pulls the knees up, 5 crouches, 6 rises. After frame 6 the game switches to the idle pose.
The upper body reuses the coordinates of the standing pose from heroine_anim.py, moved and tilted.
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import Rig, strip, gif, PAL, hx, hd_name

PAL['scarf'], PAL['scarf_s'], PAL['scarf_h'] = '#5b6f8c', '#3e4c66', '#7f8ea3'   # slate, chosen by Ваня
SKIN = ('skin', 'skin_s', 'skin_h'); HAIR = ('hair', 'hair_s', 'brick_h'); JACK = ('jacket', 'jacket_s', 'jacket_h')
PANT = ('pants', 'pants_s', 'floor'); PANT_B = ('pants_s', 'bg_s', 'pants'); BOOT = ('boots', 'outline', 'boots_h')
PACK = ('pack', 'pack_s', 'pack_h'); SCARF = ('scarf', 'scarf_s', 'scarf_h')
JACK_B = ('jacket_s', 'outline', 'jacket'); BOOT_B = ('outline', 'outline', 'boots')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '../../../src/assets/sprites/heroine')


def ik(a, b, l1, l2, prefer):
    """Two-bone joint between a and b; of the two solutions take the one further along `prefer`."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    d = max(1e-3, min(math.hypot(dx, dy), l1 + l2 - .01))
    ang = math.acos(max(-1, min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))))
    base = math.atan2(dy, dx)
    k = [(a[0] + l1 * math.cos(base + s * ang), a[1] + l1 * math.sin(base + s * ang)) for s in (1, -1)]
    return max(k, key=lambda p: p[0] * prefer[0] + p[1] * prefer[1])


def pose(hip, lean=0, head=(0, 0), eyes=True, foot_f=(42, 59), foot_b=(37, 59), knee=(0, -1),
         hand_f=(34, 61), hand_b=(28, 61), elbow=(-1, 0), boots_up=True):
    r = Rig(48, 64)
    hxp, hyp = hip
    ux, uy = hxp - 26, hyp - 38

    def U(pts, extra=(0, 0)):
        return [(x + extra[0] + ux + lean * (38 - y) / 20, y + extra[1] + uy) for x, y in pts]

    def box(a, b, extra=(0, 0)):
        return tuple(sum(U([a, b], extra), ()))

    Hd = lambda pts: U(pts, head)
    sh_b, sh_f = U([(24, 21)])[0], U([(29, 20)])[0]

    def arm(name, sh, hand, roles, with_hand=True):
        e = ik(sh, hand, 7.5, 6.5, elbow)
        r.part(name, roles, lambda d: (d.line([sh, e], 255, 5), d.line([e, hand], 255, 4),
                                       d.ellipse((e[0] - 2, e[1] - 2, e[0] + 2, e[1] + 2), 255)))
        if with_hand:
            r.part(name + '_hand', SKIN, lambda d: d.ellipse((hand[0] - 2.2, hand[1] - 2, hand[0] + 2.2, hand[1] + 2.4), 255))

    def leg(name, hp, foot, roles, boot_roles):
        k = ik(hp, foot, 12.5, 12.5, knee)
        fx, fy = foot
        r.part(name, roles, lambda d: (d.line([hp, k], 255, 6), d.line([k, foot], 255, 5),
                                       d.ellipse((k[0] - 2.5, k[1] - 2.5, k[0] + 2.5, k[1] + 2.5), 255)))
        if boots_up and fx - hp[0] > 15:      # leg stretched out: heel on the floor, toes up
            shape = [(fx - 2, fy - 7), (fx + 3, fy - 6), (fx + 4, fy + 4), (fx - 3, fy + 4)]
        else:
            shape = [(fx - 3, fy - 3), (fx + 2, fy - 3), (fx + 6, fy + 1), (fx + 6, fy + 4), (fx - 3, fy + 4)]
        r.part(name + '_boot', boot_roles, lambda d: d.polygon(shape, 255))
        return k

    arm('arm_b', sh_b, hand_b, JACK_B, with_hand=hand_b[1] < 60)
    leg('leg_b', (hxp - 2, hyp), foot_b, PANT_B, BOOT_B)
    r.part('pack', PACK, lambda d: d.rounded_rectangle(box((14, 20), (22, 34)), 3, 255))
    r.part('flap', ('pack_s', 'wood_d', 'pack'), lambda d: d.rounded_rectangle(box((13, 19), (22, 25)), 2, 255))
    r.part('seat', PANT, lambda d: d.rounded_rectangle((hxp - 6, hyp - 4, hxp + 4, min(63, hyp + 5)), 3, 255))
    kf = leg('leg_f', (hxp + 2, hyp), foot_f, PANT, BOOT)
    r.part('torso', JACK, lambda d: d.polygon(U([(21, 18), (30, 17), (33, 24), (32, 38), (21, 38), (20, 25)]), 255))
    r.part('belt', ('pants_s', 'outline', 'metal'), lambda d: d.rectangle(box((21, 35), (32, 36)), 255), rim=False)
    r.part('strap', ('pack_s', 'wood_d', 'pack'), lambda d: d.line(U([(22, 19), (25, 24), (26, 29)]), 255, 2), rim='flat')
    r.part('neck', ('skin_s', 'skin_s', 'skin'), lambda d: d.rectangle(box((25, 13), (28, 17), (head[0] * .5, head[1] * .5)), 255))
    r.part('face', SKIN, lambda d: (d.ellipse(tuple(sum(Hd([(21, 1), (33, 15)]), ())), 255), d.polygon(Hd([(32, 8), (34, 10), (32, 11)]), 255)))
    r.part('hair', HAIR, lambda d: (d.chord(tuple(sum(Hd([(20, 0), (33, 11)]), ())), 175, 360, 255),
                                     d.polygon(Hd([(19, 4), (24, 2), (25, 12), (21, 13)]), 255),
                                     d.polygon(Hd([(20, 5), (14, 12), (12, 19), (15, 20), (19, 13), (23, 9)]), 255)))
    r.part('scarf', SCARF, lambda d: (d.rounded_rectangle(box((23, 15), (30, 18)), 1, 255),
                                      d.polygon(U([(23, 16), (19, 20), (17, 23), (19, 23), (24, 18)]), 255)))
    arm('arm_f', sh_f, hand_f, JACK)

    P = lambda pts, c: [r.put(x, y, c) for x, y in pts]
    if eyes:
        P(Hd([(30, 6), (30, 7)]), 'outline')
    else:
        P(Hd([(30, 7), (31, 7)]), 'outline')           # closed eye: a short line
    P(Hd([(31, 6), (29, 5), (30, 5)]), 'hair_s')
    P(Hd([(33, 9)]), 'skin_h'); P(Hd([(32, 11), (31, 12), (28, 9), (28, 10)]), 'skin_s')
    P(Hd([(31, 3), (32, 4)]), 'hair'); P(Hd([(31, 4), (32, 5)]), 'hair_s')
    P(Hd([(25, y) for y in range(5, 11)]), 'hair_s')
    P(U([(17, 25)]), 'metal'); P(U([(17, 26)]), 'metal_s'); P(U([(26, 35), (27, 35)]), 'metal')
    P(U([(29, y) for y in range(20, 34)]), 'jacket_s')
    for dx, dy in ((0, 0), (1, 0), (0, 1), (1, 1), (-1, 1)):
        r.put(kf[0] + 1 + dx, kf[1] + dy, 'floor')       # knee patch
    return r.render()


SIT = (18, 57)
if __name__ == '__main__':
    frames = [pose(SIT, lean=-1, head=(2, 4), eyes=False, hand_f=(28, 61), hand_b=(24, 61)),          # 0 out cold
        pose(SIT, lean=-1, head=(2, 5), eyes=False, hand_f=(28, 61), hand_b=(24, 61)),          # 1 breathing
        pose(SIT, lean=0, head=(1, 2), eyes=False, hand_f=(28, 60), hand_b=(24, 61)),           # 2 head comes up
        pose(SIT, lean=0, head=(0, 0), eyes=True, hand_f=(28, 55), hand_b=(23, 61), elbow=(0, 1)),  # 3 awake
        pose(SIT, lean=3, foot_f=(33, 59), foot_b=(30, 59), knee=(1, -1),                       # 4 knees up
             hand_f=(31, 49), hand_b=(12, 61), elbow=(0, 1)),
        pose((22, 51), lean=6, foot_f=(31, 59), foot_b=(24, 59), knee=(1, -.2),                 # 5 crouch
             hand_f=(34, 50), hand_b=(30, 51), elbow=(0, 1), boots_up=False),
        pose((25, 45), lean=3, foot_f=(30, 59), foot_b=(22, 59), knee=(1, 0),                   # 6 rising
             hand_f=(33, 44), hand_b=(28, 45), elbow=(0, 1), boots_up=False),
    ]
    os.makedirs(OUT, exist_ok=True)
    strip(frames).save(os.path.join(OUT, hd_name('heroine_wake_48x64_7f.png')))
    if len(sys.argv) > 1:
        gif(frames, os.path.join(OUT, 'heroine_wake_preview_x6.gif'), 6, hx(PAL['bg']) + (255,), 400)
    print('ok')
