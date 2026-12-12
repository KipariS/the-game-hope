import Phaser from 'phaser';

/**
 * A small, quiet pixel sparkle on things you can use with E.
 * `wall`: a little four-pointed star on the thing itself (a wall, a door knob, a jar).
 * `floor`: a half-star that rises out of the floor line, with a thin glow along the floor, as if the light came from the floor.
 * Frames are generated here, one pixel = one game pixel, palette colours.
 */
export type SparkleOn = 'wall' | 'floor';

const LIGHT = 0xffe2a0;
const GOLD = 0xf6c66b;
const FRAMES = 4;
/** One twinkle: grows, peaks, shrinks; then a pause. Seconds. */
const BLINK = 0.75;
const PERIOD = 3.2;

/** Arm lengths per frame (0 = only the centre pixel). */
const ARMS = [0, 1, 2, 3];

function key(on: SparkleOn, frame: number): string {
  return `sparkle-${on}-${frame}`;
}

/** Makes the sparkle textures once per game. */
export function createSparkleTextures(scene: Phaser.Scene): void {
  if (scene.textures.exists(key('wall', 0))) return;
  for (let f = 0; f < FRAMES; f++) {
    const arm = ARMS[f];
    // wall: 7×7, centre (3, 3)
    const g = scene.make.graphics({}, false);
    for (let i = 1; i <= arm; i++) {
      g.fillStyle(i === arm ? GOLD : LIGHT, i === arm ? 0.7 : 1);
      g.fillRect(3 - i, 3, 1, 1).fillRect(3 + i, 3, 1, 1).fillRect(3, 3 - i, 1, 1).fillRect(3, 3 + i, 1, 1);
    }
    if (arm >= 2) g.fillStyle(GOLD, 0.45).fillRect(2, 2, 1, 1).fillRect(4, 2, 1, 1).fillRect(2, 4, 1, 1).fillRect(4, 4, 1, 1);
    g.fillStyle(f === 0 ? GOLD : LIGHT, 1).fillRect(3, 3, 1, 1);
    g.generateTexture(key('wall', f), 7, 7);
    g.clear();
    // floor: 13×5, the floor line is the bottom row (y = 4), centre (6, 4); arms go left, right and up, never down
    const len = arm + 1;
    g.fillStyle(GOLD, 0.35).fillRect(6 - len * 2, 4, len * 4 + 1, 1); // glow along the floor
    for (let i = 1; i <= arm; i++) {
      g.fillStyle(i === arm ? GOLD : LIGHT, i === arm ? 0.7 : 1);
      g.fillRect(6 - i, 4, 1, 1).fillRect(6 + i, 4, 1, 1);
      if (i <= 3) g.fillRect(6, 4 - i, 1, 1);
    }
    g.fillStyle(f === 0 ? GOLD : LIGHT, 1).fillRect(6, 4, 1, 1);
    g.generateTexture(key('floor', f), 13, 5);
    g.destroy();
  }
}

/** One sparkle in the world. Call `update` every frame; `phase` spreads sparkles out so they do not blink together. */
export class Sparkle {
  readonly image: Phaser.GameObjects.Image;
  private time: number;

  constructor(scene: Phaser.Scene, readonly on: SparkleOn, x: number, y: number, depth: number, phase: number) {
    // floor: the bottom row sits on the floor line (y = the floor); wall: centred on the point
    this.image = scene.add
      .image(Math.round(x), Math.round(y), key(on, 0))
      .setOrigin(on === 'floor' ? 0.5 : 0.5, on === 'floor' ? 1 : 0.5)
      .setDepth(depth)
      .setVisible(false);
    this.time = phase * PERIOD;
  }

  /** `shown` = it may be seen now (the place is visible and the thing is still worth a look). */
  update(dt: number, shown: boolean): void {
    this.time = (this.time + dt) % PERIOD;
    const t = this.time / BLINK;
    if (!shown || t >= 1) {
      this.image.setVisible(false);
      return;
    }
    // 0 1 2 3 2 1 0 over one blink
    const seq = [0, 1, 2, 3, 3, 2, 1, 0];
    const frame = seq[Math.min(seq.length - 1, Math.floor(t * seq.length))];
    this.image.setVisible(true).setTexture(key(this.on, frame));
  }

  destroy(): void {
    this.image.destroy();
  }
}

/** Parses the `glint` property of a level object: `floor:dx,dy` or `wall:dx,dy` (px from the object's point). */
export function parseGlint(value: string | undefined, fallback: SparkleOn): { on: SparkleOn; dx: number; dy: number } {
  const m = /^(floor|wall):(-?\d+),(-?\d+)$/.exec(value ?? '');
  if (!m) return { on: fallback, dx: 0, dy: fallback === 'floor' ? 0 : -24 };
  return { on: m[1] as SparkleOn, dx: Number(m[2]), dy: Number(m[3]) };
}
