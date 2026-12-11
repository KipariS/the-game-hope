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

/** Animation names: the hero's states, plus `walk` (slow movement; `run` is used from `runFrom` px/s). */
type AnimName = HeroState | 'walk';
const anims = config.anims as Record<AnimName, AnimDef>;
/** Story moments (waking up, ...): played on request, not picked from the hero's state. */
export type SceneAnim = keyof typeof config.scenes;
const sceneAnims = config.scenes as Record<SceneAnim, AnimDef & { repeat: number }>;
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
};

/** Which animation to show: moving on the ground is a walk at low speed and a run above `runFrom`. */
export function heroineAnim(state: HeroState, speed: number): AnimName {
  if (state === 'run' && speed < config.runFrom) return 'walk';
  return state;
}

const animKey = (name: AnimName) => `heroine-${name}`;

export function preloadHeroine(scene: Phaser.Scene): void {
  for (const [name, file] of Object.entries(sheets)) {
    scene.load.spritesheet(key(name), urlOf(file), { frameWidth: config.frameWidth, frameHeight: config.frameHeight });
  }
}

export function createHeroineAnims(scene: Phaser.Scene): void {
  for (const [name, def] of Object.entries(anims)) {
    const k = animKey(name as AnimName);
    if (scene.anims.exists(k)) continue;
    scene.anims.create({
      key: k,
      frames: def.frames.map((frame) => ({ key: key(def.sheet), frame })),
      frameRate: def.fps,
      repeat: -1,
    });
  }
  for (const [name, def] of Object.entries(sceneAnims)) {
    const k = `heroine-scene-${name}`;
    if (scene.anims.exists(k)) continue;
    scene.anims.create({
      key: k,
      frames: def.frames.map((frame) => ({ key: key(def.sheet), frame })),
      frameRate: def.fps,
      repeat: def.repeat,
    });
  }
}

/** Plays a story animation; `done` runs when a non-looping one ends. */
export function playHeroineScene(sprite: Phaser.GameObjects.Sprite, name: SceneAnim, done?: () => void): void {
  sprite.anims.timeScale = 1;
  sprite.anims.play(`heroine-scene-${name}`);
  if (done) sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, done);
}

/** Plays the right animation for the hero's state and speed, with steps matched to the speed. */
export function playHeroine(sprite: Phaser.GameObjects.Sprite, state: HeroState, speed: number): void {
  const name = heroineAnim(state, speed);
  sprite.anims.play(animKey(name), true);
  sprite.anims.timeScale = timeScale(name, speed);
}

/** Animation speed multiplier, so feet do not slide: faster steps when moving faster. */
function timeScale(name: AnimName, speed: number): number {
  const def = anims[name];
  if (!def.pixelsPerCycle) return 1;
  const naturalSpeed = (def.pixelsPerCycle * def.fps) / def.frames.length;
  return Math.max(0.3, speed / naturalSpeed);
}
