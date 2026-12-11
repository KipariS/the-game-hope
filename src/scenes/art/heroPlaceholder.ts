// Placeholder hero drawn from text, one character per pixel. Replaced by real pixel art later.
import Phaser from 'phaser';

export const HERO_TEXTURE = 'hero';
const W = 12;
const H = 16;

const PALETTE: Record<string, string> = {
  o: '#16161a', // outline
  h: '#5f6440', // hood
  s: '#c99a72', // skin
  e: '#16161a', // eye
  c: '#8a5a32', // jacket
  k: '#4d4030', // backpack
  p: '#3b475a', // trousers
  b: '#241d1a', // boots
};

const TOP = [
  '....oooo....',
  '...ohhhho...',
  '..ohhhhsso..',
  '..ohhhsseo..',
  '..ohhhssso..',
  '...ooooso...',
  '..kkcccco...',
  '.okkccccco..',
  '.okkcccco...',
  '.okkccsso...',
  '..oocccco...',
];

const FRAMES: Record<string, string[]> = {
  idle: [...TOP, '...opppo....', '...oppppo...', '...opoopo...', '...opo.opo..', '..obbo.obbo.'],
  run1: [...TOP, '...opppo....', '..oppppo....', '.oppo.opo...', 'obbo...opo..', 'oo.....obbo.'],
  run2: [...TOP, '...opppo....', '...oppo.....', '...oppo.....', '...obbo.....', '...obbbo....'],
  jump: [...TOP, '...opppo....', '..oppppoo...', '..opo.opbo..', '.obbo..oo...', '............'],
  climb1: [
    '....oooo....',
    '...ohhhho...',
    '..ohhhhhho..',
    '.sohhhhhho..',
    '.cohhhhhhos.',
    '.co.oooo.oc.',
    '.cokkkkkkoc.',
    '..okkkkkko..',
    '..okkkkkko..',
    '..occcccco..',
    '...occcco...',
    '...opppo....',
    '...oppppo...',
    '...opo.opo..',
    '...opo.obo..',
    '...obo......',
  ],
};
// The second climbing frame is the first one mirrored.
FRAMES.climb2 = FRAMES.climb1.map((row) => [...row].reverse().join(''));

/** Draws all hero frames into one texture and registers the animations. */
export function createHeroPlaceholder(scene: Phaser.Scene): void {
  if (scene.textures.exists(HERO_TEXTURE)) return;
  const names = Object.keys(FRAMES);
  const tex = scene.textures.createCanvas(HERO_TEXTURE, W * names.length, H);
  if (!tex) return;
  const ctx = tex.getContext();
  names.forEach((name, i) => {
    FRAMES[name].forEach((row, y) => {
      [...row].forEach((ch, x) => {
        const color = PALETTE[ch];
        if (!color) return;
        ctx.fillStyle = color;
        ctx.fillRect(i * W + x, y, 1, 1);
      });
    });
    tex.add(name, 0, i * W, 0, W, H);
  });
  tex.refresh();

  const anim = (key: string, frames: string[], frameRate: number) =>
    scene.anims.create({ key, frames: frames.map((frame) => ({ key: HERO_TEXTURE, frame })), frameRate, repeat: -1 });
  anim('hero-idle', ['idle'], 1);
  anim('hero-run', ['run1', 'run2'], 8);
  anim('hero-jump', ['jump'], 1);
  anim('hero-fall', ['jump'], 1);
  anim('hero-climb', ['climb1', 'climb2'], 6);
}
