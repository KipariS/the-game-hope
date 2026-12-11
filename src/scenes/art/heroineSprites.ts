// Loads the heroine's sprite sheets and animations from content/heroine-sprites.json.
import Phaser from 'phaser';
import type { HeroState } from '../../core/platformer/hero';
import config from '../../content/heroine-sprites.json';

interface AnimDef {
  sheet: string;
  frames: number[];
  fps: number;
  /** For walking: how far the body moves in one full cycle, so feet do not slide at any speed. */
  pixelsPerCycle?: number;
}

const anims = config.anims as Record<HeroState, AnimDef>;
const sheets = config.sheets as Record<string, string>;

// Every PNG in the heroine folder, by file name -> built URL.
const urls = import.meta.glob('../../assets/sprites/heroine/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const urlOf = (file: string): string => {
  const hit = Object.entries(urls).find(([path]) => path.endsWith('/' + file));
  if (!hit) throw new Error(`Heroine sprite "${file}" not found in src/assets/sprites/heroine/`);
  return hit[1];
};

const key = (sheet: string) => `heroine-${sheet}`;

export const HEROINE = {
  /** First frame, to create the sprite with. */
  texture: key(anims.idle.sheet),
  /** Horizontal offset from the hitbox center to the sprite center (the backpack makes the drawing wider). */
  bodyOffsetX: config.frameWidth / 2 - config.bodyCenterX,
  anim: (state: HeroState) => `heroine-${state}`,
};

export function preloadHeroine(scene: Phaser.Scene): void {
  for (const [name, file] of Object.entries(sheets)) {
    scene.load.spritesheet(key(name), urlOf(file), { frameWidth: config.frameWidth, frameHeight: config.frameHeight });
  }
}

export function createHeroineAnims(scene: Phaser.Scene): void {
  for (const [state, def] of Object.entries(anims)) {
    const k = HEROINE.anim(state as HeroState);
    if (scene.anims.exists(k)) continue;
    scene.anims.create({
      key: k,
      frames: def.frames.map((frame) => ({ key: key(def.sheet), frame })),
      frameRate: def.fps,
      repeat: -1,
    });
  }
}

/** Animation speed multiplier for the current state, e.g. faster steps when running faster. */
export function heroineTimeScale(state: HeroState, speed: number): number {
  const def = anims[state];
  if (!def.pixelsPerCycle) return 1;
  const naturalSpeed = (def.pixelsPerCycle * def.fps) / def.frames.length;
  return Math.max(0.3, speed / naturalSpeed);
}
