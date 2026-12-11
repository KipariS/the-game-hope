"""Palette A "Ржавый закат" (approved 2026-12-11). Colours are named by role, so the whole
game can be recoloured here. Same values as art/A_rusty_sunset/palette.gpl in the project files."""

PAL = dict(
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
    fur="#8d6644", fur_s="#7a4e29", fur_h="#b27b40",
    sky1="#f6c66b", sky2="#ec8a4a", sky3="#a9472f", sky4="#5c2a3e", city="#3a1c2c",
    floor="#6e5850", floor_s="#4f3f3a", floor_h="#93776a",
    bg="#4a2a26", bg_s="#36201f", bg_h="#5e3a36",
    light="#ffe2a0",
)


def rgb(role: str) -> tuple:
    s = PAL[role].lstrip('#')
    return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4))


def rgba(role: str) -> tuple:
    return rgb(role) + (255,)
