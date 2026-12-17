// Draws a Dog (src/core/dog.ts): idle / run sprites, a crouch before the bite, the lunge, the yelp,
// and little marks over its head ("!" when it notices her, "Гав!" when it barks).
import Phaser from 'phaser';
import { Dog, type DogEvent, type DogParams, type DogTarget } from '../core/dog';
import type { LevelGrid } from '../core/platformer/level';
import idleUrl from '../assets/sprites/dog/dog_idle_64x36@2x.png';
import runUrl from '../assets/sprites/dog/dog_run_64x36_6f@2x.png';
import { UI_FONT } from './ui/pixelUi';

const IDLE = 'dog-idle';
const RUN = 'dog-run';
/** The drawing is 64×36 world units (drawn at 2×: 128×72) and faces left; its paws touch the bottom row. */
const FRAME_H = 36;
const D = 2;

export function preloadDog(scene: Phaser.Scene): void {
  scene.load.image(IDLE, idleUrl);
  scene.load.spritesheet(RUN, runUrl, { frameWidth: 64 * D, frameHeight: FRAME_H * D });
}

function createDogAnims(scene: Phaser.Scene): void {
  if (scene.anims.exists('dog-run')) return;
  scene.anims.create({ key: 'dog-run', frames: scene.anims.generateFrameNumbers(RUN, { start: 0, end: 5 }), frameRate: 14, repeat: -1 });
}

export class DogActor {
  readonly dog: Dog;
  readonly sprite: Phaser.GameObjects.Sprite;
  private mark?: Phaser.GameObjects.Text;

  constructor(
    private readonly scene: Phaser.Scene,
    params: DogParams,
    home: { x: number; y: number },
    range: { from: number; to: number },
    depth: number,
  ) {
    createDogAnims(scene);
    this.dog = new Dog(params, home, range);
    this.sprite = scene.add.sprite(home.x, home.y, IDLE).setOrigin(0.5, 1).setDepth(depth);
    this.sync();
  }

  /** One fixed step of the dog's rules. */
  step(target: DogTarget, grid: LevelGrid, dt: number): DogEvent[] {
    return this.dog.step(target, grid, dt);
  }

  /** Once a frame: sprite, animation and the marks for what happened this frame. */
  draw(events: DogEvent[]): void {
    const d = this.dog;
    const s = this.sprite;
    if (!s.active) return;
    for (const e of events) {
      if (e === 'growl') this.say('!', '#ec8a4a');
      if (e === 'bark') this.say('Гав!', '#e8d9b0');
      if (e === 'yelp') {
        this.say('Скуль!', '#e8d9b0');
        s.setTint(0xffe2a0).setTintMode(Phaser.TintModes.FILL);
        this.scene.time.delayedCall(90, () => s.active && s.clearTint().setTintMode(Phaser.TintModes.MULTIPLY));
      }
      if (e === 'fled') {
        this.scene.tweens.add({ targets: s, alpha: 0, duration: 400, onComplete: () => s.destroy() });
      }
    }
    if (!d.active) return;
    this.sync();
  }

  /** Chased off before this save was made: it is simply not there. */
  remove(): void {
    this.dog.setGone();
    this.sprite.destroy();
    this.mark?.destroy();
  }

  private sync(): void {
    const d = this.dog;
    const s = this.sprite;
    s.setPosition(Math.round(d.centerX), Math.round(d.bottom));
    s.setFlipX(d.facing > 0);
    const moving = Math.abs(d.vx) > 5;
    s.setScale((1) / D, (1) / D);
    s.angle = 0;
    if (d.state === 'windup') {
      // crouches, about to spring
      s.anims.stop();
      s.setTexture(IDLE);
      s.setScale((1.06) / D, (0.9) / D);
    } else if (d.state === 'lunge') {
      s.anims.stop();
      s.setTexture(RUN, 2);
      s.setScale((1.12) / D, (0.95) / D);
    } else if (d.state === 'stunned') {
      s.anims.stop();
      s.setTexture(IDLE);
      s.angle = d.facing * 8;
    } else if (moving) {
      if (s.anims.currentAnim?.key !== 'dog-run' || !s.anims.isPlaying) s.play('dog-run');
      s.anims.timeScale = Math.max(0.4, Math.abs(d.vx) / d.params.runSpeed);
    } else {
      s.anims.stop();
      s.setTexture(IDLE);
      // breathing while it lies in wait
      if (d.state === 'rest') s.setScale(1, 1 + 0.02 * Math.sin(this.scene.time.now / 400));
    }
    this.mark?.setPosition(Math.round(d.centerX), Math.round(d.y - 14));
  }

  private say(text: string, color: string): void {
    this.mark?.destroy();
    const m = (this.mark = this.scene.add
      .text(Math.round(this.dog.centerX), Math.round(this.dog.y - 14), text, { fontFamily: UI_FONT, fontSize: '16px', color, stroke: '#24161a', strokeThickness: 4 })
      .setOrigin(0.5, 1)
      .setDepth(this.sprite.depth + 0.1));
    this.scene.tweens.add({
      targets: m,
      alpha: 0,
      delay: 500,
      duration: 300,
      onComplete: () => {
        m.destroy();
        if (this.mark === m) this.mark = undefined;
      },
    });
  }
}
