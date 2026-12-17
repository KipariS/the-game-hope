"""Heroine 48x64 (draw with HD=2 for the game): climbing a ladder and pulling up onto a ledge. Built on rig.py.

Run:  HD=2 python3 tools/art/sprites/heroine_climb.py [out_dir]
Writes:
  heroine_climb_48x64_8f@2x.png   seen from behind on a ladder: hands on the rails, the backpack towards us.
                                  The body centre is x=24 (the ladder's centre): rails at x=14 and x=34, rungs
                                  every 14 px, as tools/art/bake_house.py draws them. Hands and feet take
                                  turns (left hand with right foot), so it reads the same going up or down.
  heroine_mantle_48x64_5f@2x.png  side view, facing right: 0 reaches for the edge, 1 pulls up, 2 pushes up
                                  with a knee on the edge, 3 kneels on top, 4 gets up. The game picks the
                                  frame from how far the pull-up has gone.
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import Rig, ik, strip, gif, PAL, hx, hd_name
from heroine_wake import pose, SKIN, HAIR, JACK, JACK_B, PANT, PANT_B, BOOT, BOOT_B, PACK, SCARF

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../src/assets/sprites/heroine')
RAIL_L, RAIL_R = 14, 34
N = 8


def climb(i):
    t = 2 * math.pi * i / N
    s = math.sin(t)
    bob = round(.8 * math.cos(2 * t))
    r = Rig(48, 64)
    B = lambda pts: [(x, y + bob) for x, y in pts]
    hip_l, hip_r = (21, 38 + bob), (27, 38 + bob)
    feet = {'l': (20, min(61, 57 + 5 * s)), 'r': (28, min(61, 57 - 5 * s))}
    hands = {'l': (RAIL_L + 1, 9 - 5 * s + bob), 'r': (RAIL_R - 1, 9 + 5 * s + bob)}

    def leg(name, hp, foot, side, roles, boots):
        k = ik(hp, foot, 12.5, 12.5, side[0])      # knees bend outwards, seen from behind
        r.part(name, roles, lambda d: (d.line([hp, k], 255, 6), d.line([k, foot], 255, 5),
                                       d.ellipse((k[0] - 2.5, k[1] - 2.5, k[0] + 2.5, k[1] + 2.5), 255)))
        fx, fy = foot
        r.part(name + '_boot', boots, lambda d: d.rounded_rectangle((fx - 3, fy - 3, fx + 3, fy + 3), 1, 255))

    def arm(name, sh, hand, side, roles):
        e = ik(sh, hand, 7.5, 6.5, side[0])
        r.part(name, roles, lambda d: (d.line([sh, e], 255, 5), d.line([e, hand], 255, 4),
                                       d.ellipse((e[0] - 2, e[1] - 2, e[0] + 2, e[1] + 2), 255)))
        r.part(name + '_hand', SKIN, lambda d: d.ellipse((hand[0] - 2.2, hand[1] - 2.2, hand[0] + 2.2, hand[1] + 2.2), 255))

    leg('leg_b', hip_l, feet['l'], (-1, 0), PANT_B, BOOT_B)
    leg('leg_f', hip_r, feet['r'], (1, 0), PANT, BOOT)
    r.part('seat', PANT, lambda d: d.rounded_rectangle(tuple(sum(B([(18, 34), (30, 41)]), ())), 3, 255))
    r.part('torso', JACK, lambda d: d.polygon(B([(18, 18), (30, 18), (31, 26), (30, 37), (18, 37), (17, 26)]), 255))
    arm('arm_b', (18, 20 + bob), hands['l'], (-1, 0), JACK)
    arm('arm_f', (30, 20 + bob), hands['r'], (1, 0), JACK)
    r.part('neck', ('skin_s', 'skin_s', 'skin'), lambda d: d.rectangle(tuple(sum(B([(22, 13), (26, 17)]), ())), 255))
    sway = round(1.5 * s)
    r.part('hair', HAIR, lambda d: (d.ellipse(tuple(sum(B([(18, 1), (30, 15)]), ())), 255),
                                     d.polygon(B([(22, 12), (26, 12), (25 + sway, 24), (23 + sway, 24)]), 255)))
    r.part('scarf', SCARF, lambda d: d.rounded_rectangle(tuple(sum(B([(19, 15), (29, 19)]), ())), 2, 255))
    r.part('pack', PACK, lambda d: d.rounded_rectangle(tuple(sum(B([(17, 20), (31, 35)]), ())), 3, 255))
    r.part('flap', ('pack_s', 'wood_d', 'pack'), lambda d: d.rounded_rectangle(tuple(sum(B([(17, 19), (31, 25)]), ())), 2, 255))
    for x in (19, 29):                                   # straps over the shoulders
        r.part(f'strap{x}', ('pack_s', 'wood_d', 'pack'), lambda d, x=x: d.line(B([(x, 17), (x, 21)]), 255, 2), rim='flat')
    P = r.put
    for x, y, c in ((24, 27, 'metal'), (24, 28, 'metal_s'), (20, 30, 'pack_s'), (28, 30, 'pack_s')):
        P(x, y + bob, c)
    return r.render()


# pull-up, side view (poses from heroine_wake.py)
MANTLE = [
    dict(hip=(26, 40), foot_f=(28, 61), foot_b=(24, 62), knee=(1, 0), hand_f=(34, 6), hand_b=(31, 7), elbow=(1, 0), boots_up=False),
    dict(hip=(27, 40), foot_f=(27, 60), foot_b=(23, 59), knee=(1, 0), hand_f=(36, 17), hand_b=(33, 18), elbow=(-1, .5), boots_up=False),
    dict(hip=(28, 38), lean=3, foot_f=(37, 45), foot_b=(25, 60), knee=(1, -1), hand_f=(37, 31), hand_b=(34, 32), elbow=(-1, -1),
         boots_up=False),
    dict(hip=(22, 51), lean=6, foot_f=(31, 59), foot_b=(24, 59), knee=(1, -.2), hand_f=(34, 50), hand_b=(30, 51), elbow=(0, 1),
         boots_up=False),
    dict(hip=(25, 45), lean=3, foot_f=(30, 59), foot_b=(22, 59), knee=(1, 0), hand_f=(33, 44), hand_b=(28, 45), elbow=(0, 1),
         boots_up=False),
]

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    frames = [climb(i) for i in range(N)]
    strip(frames).save(os.path.join(OUT, hd_name('heroine_climb_48x64_8f.png')))
    mantle = [pose(**p) for p in MANTLE]
    strip(mantle).save(os.path.join(OUT, hd_name('heroine_mantle_48x64_5f.png')))
    if len(sys.argv) > 1:
        gif(frames, os.path.join(OUT, 'heroine_climb_preview_x6.gif'), 6, hx(PAL['bg']) + (255,), 110)
        gif(mantle, os.path.join(OUT, 'heroine_mantle_preview_x6.gif'), 6, hx(PAL['bg']) + (255,), 160)
    print('ok')
