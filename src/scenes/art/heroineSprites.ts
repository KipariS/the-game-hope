// Loads the heroine's sprite sheets and animations from content/heroine-sprites.json.
import Phaser from 'phaser';
import type { HeroState } from '../../core/platformer/hero';
import config from '../../content/heroine-sprites.json';
import { densityOfUrl } from './hd';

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

/** Pixels per world unit of the heroine's sheets (all the same: `@2x` in their names). */
const DENSITY = densityOfUrl(sheets[anims.idle.sheet]);

export const HEROINE = {
  /** First frame, to create the sprite with. */
  texture: key(anims.idle.sheet),
  /** Scale for the sprite, so a frame covers frameWidth × frameHeight world units. */
  scale: 1 / DENSITY,
  /** Horizontal offset from the hitbox center to the sprite center (the backpack makes the drawing wider). */
  bodyOffsetX: config.frameWidth / 2 - config.bodyCenterX,
};

/** Which animation to show: moving on the ground is a walk at low speed and a run above `runFrom`. */
export function heroineAnim(state: HeroState, speed: number): AnimName {
  if (state === 'run' && speed < config.runFrom) return 'walk';
  return state;
}

/**
 * Every sheet has a twin without the backpack (`*_nopack@2x.png`, tools/art/sprites with NOPACK=1). Until she
 * puts a backpack on, the game shows those: `look` is '' (with the backpack) or NOPACK.
 */
export const NOPACK = '_nopack';
export type HeroineLook = '' | typeof NOPACK;
const nopackFile = (file: string) => file.replace(/(@\dx)?\.png$/, (m) => NOPACK + m);
const LOOKS: HeroineLook[] = ['', NOPACK];

const animKey = (name: AnimName, look: HeroineLook) => `heroine-${name}${look}`;
const sceneKey = (name: SceneAnim, look: HeroineLook) => `heroine-scene-${name}${look}`;
/** The look a sprite wears now (kept on the sprite, so all the play functions agree). */
const lookOf = (sprite: Phaser.GameObjects.Sprite): HeroineLook => (sprite.getData('heroineLook') as HeroineLook | undefined) ?? '';

/** The first frame's texture for a look (her figure in the things window). */
export function heroineTexture(look: HeroineLook): string {
  return HEROINE.texture + look;
}

export function preloadHeroine(scene: Phaser.Scene): void {
  for (const [name, file] of Object.entries(sheets)) {
    const size = { frameWidth: config.frameWidth * densityOfUrl(file), frameHeight: config.frameHeight * densityOfUrl(file) };
    scene.load.spritesheet(key(name), urlOf(file), size);
    scene.load.spritesheet(key(name) + NOPACK, urlOf(nopackFile(file)), size);
  }
}

export function createHeroineAnims(scene: Phaser.Scene): void {
  for (const look of LOOKS) {
    for (const [name, def] of Object.entries(anims)) {
      const k = animKey(name as AnimName, look);
      if (scene.anims.exists(k)) continue;
      scene.anims.create({
        key: k,
        frames: def.frames.map((frame) => ({ key: key(def.sheet) + look, frame })),
        frameRate: def.fps,
        repeat: -1,
      });
    }
    for (const [name, def] of Object.entries(sceneAnims)) {
      const k = sceneKey(name as SceneAnim, look);
      if (scene.anims.exists(k)) continue;
      scene.anims.create({
        key: k,
        frames: def.frames.map((frame) => ({ key: key(def.sheet) + look, frame })),
        frameRate: def.fps,
        repeat: def.repeat,
      });
    }
  }
}

/**
 * With or without the backpack on her back. The running animation switches over on the same frame, so the
 * backpack just appears (or goes) without a hitch.
 */
export function setHeroineLook(sprite: Phaser.GameObjects.Sprite, look: HeroineLook): void {
  if (lookOf(sprite) === look) return;
  sprite.setData('heroineLook', look);
  const current = sprite.anims.currentAnim?.key;
  const frame = sprite.anims.currentFrame?.index ?? 1;
  const tex = sprite.texture.key.replace(NOPACK, '') + look;
  if (current && sprite.anims.isPlaying) {
    const next = current.replace(NOPACK, '') + look;
    const scale = sprite.anims.timeScale;
    sprite.anims.play({ key: next, startFrame: Math.max(0, frame - 1) });
    sprite.anims.timeScale = scale;
  } else if (sprite.scene.textures.exists(tex)) {
    sprite.setTexture(tex, sprite.frame.name);
  }
}

/** Plays a story animation; `done` runs when a non-looping one ends. */
export function playHeroineScene(sprite: Phaser.GameObjects.Sprite, name: SceneAnim, done?: () => void): void {
  sprite.anims.timeScale = 1;
  sprite.anims.play(sceneKey(name, lookOf(sprite)));
  if (done) sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, done);
}

/** Plays the right animation for the hero's state and speed, with steps matched to the speed. */
export function playHeroine(sprite: Phaser.GameObjects.Sprite, state: HeroState, speed: number): void {
  const name = heroineAnim(state, speed);
  sprite.anims.play(animKey(name, lookOf(sprite)), true);
  sprite.anims.timeScale = timeScale(name, speed);
}

/** Pull-up: the frame follows its progress `t` (0..1). */
export function showMantle(sprite: Phaser.GameObjects.Sprite, t: number): void {
  const frame = config.mantleFrames.filter((edge) => t >= edge).length;
  const tex = key(anims.mantle.sheet) + lookOf(sprite);
  sprite.anims.stop();
  if (sprite.texture.key !== tex) sprite.setTexture(tex, anims.mantle.frames[frame]);
  else sprite.setFrame(anims.mantle.frames[frame]);
}

/** Animation speed multiplier, so feet do not slide: faster steps when moving faster. */
function timeScale(name: AnimName, speed: number): number {
  const def = anims[name];
  if (!def.pixelsPerCycle) return 1;
  const naturalSpeed = (def.pixelsPerCycle * def.fps) / def.frames.length;
  return Math.max(0.3, speed / naturalSpeed);
}
