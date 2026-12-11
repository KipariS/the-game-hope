// On-screen buttons for phones and tablets. They produce the same HeroInput as the keyboard.
import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../config';
import type { HeroInput } from '../../core/platformer/hero';

type Button = keyof HeroInput;

/** Shown only on touch screens (or with ?touch=1 in the address bar, for testing on a computer). */
export class TouchControls {
  readonly state: HeroInput = { left: false, right: false, up: false, down: false, jump: false };

  static wanted(scene: Phaser.Scene): boolean {
    return scene.sys.game.device.input.touch || new URLSearchParams(location.search).has('touch');
  }

  constructor(scene: Phaser.Scene) {
    scene.input.addPointer(3); // several fingers at once: run + jump
    const y = GAME_HEIGHT - 20;
    this.button(scene, 20, y, '◀', 'left');
    this.button(scene, 52, y, '▶', 'right');
    this.button(scene, GAME_WIDTH - 52, y - 24, '▲', 'up');
    this.button(scene, GAME_WIDTH - 52, y + 6, '▼', 'down');
    this.button(scene, GAME_WIDTH - 20, y - 8, '⤒', 'jump', 15);
  }

  private button(scene: Phaser.Scene, x: number, y: number, label: string, key: Button, r = 13): void {
    const circle = scene.add
      .circle(x, y, r, 0xe8d9b0, 0.18)
      .setStrokeStyle(1, 0xe8d9b0, 0.5)
      .setScrollFactor(0)
      .setDepth(20)
      .setInteractive();
    scene.add
      .text(x, y, label, { fontFamily: 'monospace', fontSize: '10px', color: '#e8d9b0' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(21);
    const set = (down: boolean) => {
      this.state[key] = down;
      circle.setFillStyle(0xe8d9b0, down ? 0.4 : 0.18);
    };
    circle.on('pointerdown', () => set(true));
    circle.on('pointerup', () => set(false));
    circle.on('pointerout', () => set(false));
  }
}
