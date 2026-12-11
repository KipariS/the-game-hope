// Placeholder heroine (16x32) drawn from simple shapes. Replaced by real pixel art later.
import Phaser from 'phaser';

export const HERO_TEXTURE = 'hero';
const W = 16;
const H = 32;

// Warm, rusty palette (dust and sunset).
const C = {
  outline: '#1c120d',
  skin: '#d9a27a',
  hair: '#7a3a1f',
  eye: '#1c120d',
  jacket: '#9a5530',
  jacketDark: '#6e3a22',
  pants: '#55493a',
  boots: '#2e221a',
  pack: '#6b5a3a',
  packDark: '#4a3d28',
};

type Grid = (string | null)[][];
const blank = (): Grid => Array.from({ length: H }, () => Array<string | null>(W).fill(null));

function rect(g: Grid, x: number, y: number, w: number, h: number, color: string): void {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) if (g[yy]?.[xx] !== undefined) g[yy][xx] = color;
}

/** Adds a 1px dark outline around everything drawn, like classic pixel sprites. */
function outline(g: Grid): Grid {
  const out = g.map((r) => [...r]);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (g[y][x]) continue;
      const near = [g[y - 1]?.[x], g[y + 1]?.[x], g[y]?.[x - 1], g[y]?.[x + 1]].some(Boolean);
      if (near) out[y][x] = C.outline;
    }
  return out;
}

interface Pose {
  /** Leg offsets: [thigh dx, shin dx] for back and front leg. */
  back: [number, number];
  front: [number, number];
  /** Front arm swing (px). */
  arm: number;
  /** Whole body shift up (px), e.g. tucked legs in a jump. */
  lift?: number;
}

function side(p: Pose): Grid {
  const g = blank();
  const top = 1;
  // Backpack behind the body.
  rect(g, 3, top + 11, 4, 9, C.pack);
  rect(g, 3, top + 14, 4, 1, C.packDark);
  // Back leg (darker) then front leg.
  const leg = (dx: [number, number], color: string, boot: string) => {
    rect(g, 7 + dx[0], top + 20, 3, 5, color);
    rect(g, 7 + dx[1], top + 25, 3, 4 - (p.lift ?? 0), color);
    rect(g, 7 + dx[1], top + 29 - (p.lift ?? 0), 4, 2, boot);
  };
  leg(p.back, C.pants, C.boots);
  leg(p.front, C.pants, C.boots);
  // Torso and belt.
  rect(g, 6, top + 11, 6, 9, C.jacket);
  rect(g, 6, top + 18, 6, 1, C.jacketDark);
  rect(g, 7, top + 11, 1, 6, C.packDark); // strap
  // Head, hair and ponytail.
  rect(g, 8, top + 9, 2, 2, C.skin);
  rect(g, 6, top + 2, 6, 7, C.skin);
  rect(g, 5, top + 1, 7, 3, C.hair);
  rect(g, 5, top + 3, 2, 5, C.hair);
  rect(g, 3, top + 4, 2, 6, C.hair);
  rect(g, 10, top + 5, 1, 1, C.eye);
  // Front arm with a hand.
  rect(g, 9 + p.arm, top + 12, 2, 6, C.jacketDark);
  rect(g, 9 + p.arm, top + 18, 2, 2, C.skin);
  return outline(g);
}

function climb(flip: boolean): Grid {
  const g = blank();
  const top = 1;
  // Back view: hair, backpack, arms up.
  rect(g, 4, top + 11, 8, 9, C.jacket);
  rect(g, 5, top + 11, 6, 8, C.pack);
  rect(g, 5, top + 14, 6, 1, C.packDark);
  rect(g, 5, top + 2, 6, 8, C.hair);
  rect(g, 7, top + 9, 2, 4, C.hair);
  const up = flip ? 11 : 3;
  const down = flip ? 3 : 11;
  rect(g, up, top + 4, 2, 8, C.jacketDark);
  rect(g, up, top + 2, 2, 2, C.skin);
  rect(g, down, top + 11, 2, 6, C.jacketDark);
  rect(g, down, top + 17, 2, 2, C.skin);
  rect(g, flip ? 8 : 5, top + 20, 3, 6, C.pants);
  rect(g, flip ? 5 : 8, top + 20, 3, 9, C.pants);
  rect(g, flip ? 8 : 5, top + 26, 3, 2, C.boots);
  rect(g, flip ? 5 : 8, top + 29, 3, 2, C.boots);
  return outline(g);
}

const FRAMES: Record<string, Grid> = {
  idle: side({ back: [-1, -1], front: [1, 1], arm: 0 }),
  run1: side({ back: [-2, -4], front: [2, 3], arm: 2 }),
  run2: side({ back: [0, 0], front: [0, 0], arm: 0 }),
  run3: side({ back: [2, 3], front: [-2, -4], arm: -2 }),
  jump: side({ back: [-2, -3], front: [2, 2], arm: 2, lift: 2 }),
  climb1: climb(false),
  climb2: climb(true),
};

/** Draws all hero frames into one texture and registers the animations. */
export function createHeroPlaceholder(scene: Phaser.Scene): void {
  if (scene.textures.exists(HERO_TEXTURE)) return;
  const names = Object.keys(FRAMES);
  const tex = scene.textures.createCanvas(HERO_TEXTURE, W * names.length, H);
  if (!tex) return;
  const ctx = tex.getContext();
  names.forEach((name, i) => {
    FRAMES[name].forEach((row, y) =>
      row.forEach((color, x) => {
        if (!color) return;
        ctx.fillStyle = color;
        ctx.fillRect(i * W + x, y, 1, 1);
      }),
    );
    tex.add(name, 0, i * W, 0, W, H);
  });
  tex.refresh();

  const anim = (key: string, frames: string[], frameRate: number) =>
    scene.anims.create({ key, frames: frames.map((frame) => ({ key: HERO_TEXTURE, frame })), frameRate, repeat: -1 });
  anim('hero-idle', ['idle'], 1);
  anim('hero-run', ['run1', 'run2', 'run3', 'run2'], 10);
  anim('hero-jump', ['jump'], 1);
  anim('hero-fall', ['jump'], 1);
  anim('hero-climb', ['climb1', 'climb2'], 6);
}
