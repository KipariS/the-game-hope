// Нора's hearts, in a framed plate right of the backpack. A lost heart shakes and flashes; healed ones pop in.
import Phaser from 'phaser';
import { drawFrame, P } from './pixelUi';

export const HEARTS_TEXTURE = 'hud-hearts';
const X = 200;
const Y = 24;
const DEPTH = 12;
const SCALE = 4;
const HEART = 9 * SCALE;
const GAP = 4;
const PAD = 4 * P;

export class HealthHud {
  private readonly plate: Phaser.GameObjects.Container;
  private readonly hearts: Phaser.GameObjects.Image[] = [];
  private hp: number;
  private shown = true;

  constructor(private readonly scene: Phaser.Scene, readonly max: number, hp: number) {
    const g = scene.add.graphics();
    const w = PAD * 2 + max * HEART + (max - 1) * GAP;
    const h = PAD * 2 + 8 * SCALE + 4;
    drawFrame(g, 0, 0, w, h, { accent: 'warn', fillAlpha: 0.85 });
    const parts: Phaser.GameObjects.GameObject[] = [g];
    for (let i = 0; i < max; i++) {
      const img = scene.add.image(PAD + i * (HEART + GAP) + HEART / 2, h / 2 + 2, HEARTS_TEXTURE, 0).setScale(SCALE);
      this.hearts.push(img);
      parts.push(img);
    }
    this.plate = scene.add.container(X, Y, parts).setScrollFactor(0).setDepth(DEPTH).setAlpha(0.92);
    this.hp = hp;
    this.draw();
  }

  hide(): void {
    this.shown = false;
    this.plate.setAlpha(0);
  }

  show(): void {
    if (this.shown) return;
    this.shown = true;
    this.plate.setY(Y - 10);
    this.scene.tweens.add({ targets: this.plate, alpha: 0.92, y: Y, duration: 400, ease: 'Back.easeOut' });
  }

  /** New number of hearts: lost ones shake, gained ones pop. */
  set(hp: number): void {
    const before = this.hp;
    this.hp = hp;
    this.draw();
    if (hp < before) {
      this.scene.tweens.add({ targets: this.plate, x: X + 6, duration: 40, yoyo: true, repeat: 3, onComplete: () => this.plate.setX(X) });
      for (let i = hp; i < before && i < this.hearts.length; i++) {
        const heart = this.hearts[i];
        heart.setTint(0xffe2a0).setTintMode(Phaser.TintModes.FILL);
        this.scene.time.delayedCall(120, () => heart.clearTint().setTintMode(Phaser.TintModes.MULTIPLY));
      }
    } else if (hp > before) {
      for (let i = before; i < hp && i < this.hearts.length; i++) {
        this.scene.tweens.add({ targets: this.hearts[i], scale: SCALE * 1.35, duration: 120, yoyo: true, delay: (i - before) * 90 });
      }
    }
  }

  private draw(): void {
    this.hearts.forEach((img, i) => img.setFrame(i < this.hp ? 0 : 2));
  }
}
