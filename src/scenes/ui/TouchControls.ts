// On-screen buttons for phones and tablets. They produce the same HeroInput as the keyboard.
import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, UI_SCALE } from '../../config';
import type { HeroInput } from '../../core/platformer/hero';
import { services } from '../../services';

type Button = keyof HeroInput;

/** "Экранные кнопки" in the settings; on "авто" shown only on touch screens (or with ?touch=1 in the address bar, for testing on a computer). */
export class TouchControls {
  readonly state: HeroInput = { left: false, right: false, up: false, down: false, jump: false };

  static wanted(scene: Phaser.Scene): boolean {
    const setting = services.settings.get().touchButtons;
    if (setting !== 'auto') return setting === 'on';
    return scene.sys.game.device.input.touch || new URLSearchParams(location.search).has('touch');
  }

  constructor(scene: Phaser.Scene) {
    scene.input.addPointer(3); // several fingers at once: run + jump
    // Laid out in the old 480×270 units, then scaled.
    const S = UI_SCALE;
    const y = GAME_HEIGHT / S - 20;
    const right = GAME_WIDTH / S;
    this.button(scene, 20 * S, y * S, '◀', 'left');
    this.button(scene, 52 * S, y * S, '▶', 'right');
    this.button(scene, (right - 52) * S, (y - 24) * S, '▲', 'up');
    this.button(scene, (right - 52) * S, (y + 6) * S, '▼', 'down');
    this.button(scene, (right - 20) * S, (y - 8) * S, '⤒', 'jump', 15);
  }

  /**
   * An extra round button on the right, above the jump (F — strike, + — patch up). Not part of HeroInput:
   * it fires `onPress` once per tap. `slot` picks the place: 'attack' left of the arrows, 'heal' above it.
   */
  action(scene: Phaser.Scene, label: string, slot: 'attack' | 'heal', onPress: () => void): void {
    const S = UI_SCALE;
    const y = GAME_HEIGHT / S - 20;
    const right = GAME_WIDTH / S;
    const x = (slot === 'attack' ? right - 86 : right - 20) * S;
    const yy = (slot === 'attack' ? y - 8 : y - 44) * S;
    const r = 12 * S;
    const circle = scene.add.circle(x, yy, r, 0xd0603e, 0.22).setStrokeStyle(2, 0xe8d9b0, 0.5).setScrollFactor(0).setDepth(20).setInteractive();
    scene.add
      .text(x, yy, label, { fontFamily: 'monospace', fontSize: `${Math.round(10 * S)}px`, color: '#e8d9b0' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(21);
    circle.on('pointerdown', () => {
      circle.setFillStyle(0xd0603e, 0.45);
      onPress();
    });
    circle.on('pointerup', () => circle.setFillStyle(0xd0603e, 0.22));
    circle.on('pointerout', () => circle.setFillStyle(0xd0603e, 0.22));
  }

  private button(scene: Phaser.Scene, x: number, y: number, label: string, key: Button, radius = 13): void {
    const r = radius * UI_SCALE;
    const circle = scene.add
      .circle(x, y, r, 0xe8d9b0, 0.18)
      .setStrokeStyle(2, 0xe8d9b0, 0.5)
      .setScrollFactor(0)
      .setDepth(20)
      .setInteractive();
    scene.add
      .text(x, y, label, { fontFamily: 'monospace', fontSize: `${Math.round(10 * UI_SCALE)}px`, color: '#e8d9b0' })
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
