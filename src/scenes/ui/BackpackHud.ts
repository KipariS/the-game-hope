// The backpack in the top-left corner (slots used, a click opens the backpack) and the "+2 Доска" lines under it.
import Phaser from 'phaser';
import { itemDef } from '../../content';
import type { Inventory } from '../../core/inventory';
import { iconFrame, ITEMS_TEXTURE } from './InventoryPanel';

const FONT = 'monospace';
const X = 28;
const Y = 24;
const DEPTH = 12;

export class BackpackHud {
  private readonly icon: Phaser.GameObjects.Image;
  private readonly label: Phaser.GameObjects.Text;
  private readonly toasts: Phaser.GameObjects.Container[] = [];

  constructor(private readonly scene: Phaser.Scene, private readonly bag: Inventory, onOpen: () => void, hint: string) {
    this.icon = scene.add
      .image(X, Y, ITEMS_TEXTURE, iconFrame('backpack'))
      .setOrigin(0)
      .setScale(4)
      .setScrollFactor(0)
      .setDepth(DEPTH)
      .setAlpha(0.85)
      .setInteractive({ useHandCursor: true });
    this.icon.on('pointerdown', onOpen);
    this.icon.on('pointerover', () => this.shown && this.icon.setAlpha(1));
    this.icon.on('pointerout', () => this.shown && this.icon.setAlpha(0.85));
    this.label = scene.add
      .text(X + 70, Y + 32, '', { fontFamily: FONT, fontSize: '22px', color: '#e8d9b0', stroke: '#0b0d12', strokeThickness: 5 })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH);
    if (hint) {
      const h = (this.hint = scene.add
        .text(X + 70, Y + 56, hint, { fontFamily: FONT, fontSize: '16px', color: '#a19a88', stroke: '#0b0d12', strokeThickness: 4 })
        .setOrigin(0, 0.5)
        .setScrollFactor(0)
        .setDepth(DEPTH));
      scene.tweens.add({ targets: h, alpha: 0, delay: 12000, duration: 1500 });
    }
    this.refresh();
  }

  private hint?: Phaser.GameObjects.Text;
  private shown = true;
  /** Called when the backpack appears (the scene clears the controls hint out of its way). */
  onShow?: () => void;

  hide(): void {
    this.shown = false;
    for (const o of [this.icon, this.label, this.hint]) o?.setAlpha(0);
  }

  show(): void {
    if (this.shown) return;
    this.shown = true;
    this.onShow?.();
    this.scene.tweens.add({ targets: [this.icon, this.label], alpha: 0.85, duration: 400 });
    if (this.hint?.active) {
      this.hint.setAlpha(1);
      this.scene.tweens.add({ targets: this.hint, alpha: 0, delay: 8000, duration: 1500 });
    }
  }

  refresh(): void {
    this.label.setText(`${this.bag.usedSlots}/${this.bag.size}`);
    this.label.setColor(this.bag.freeSlots === 0 ? '#ec8a4a' : '#e8d9b0');
  }

  /** A short line under the backpack: icon + "+2 Доска". Lines stack and fade. */
  toast(itemId: string, count: number): void {
    this.show();
    const def = itemDef(itemId);
    const icon = this.scene.add.image(0, 0, ITEMS_TEXTURE, iconFrame(itemId)).setScale(2.5).setOrigin(0, 0.5);
    const text = this.scene.add
      .text(46, 0, `+${count}  ${def.name}`, {
        fontFamily: FONT,
        fontSize: '22px',
        color: def.rarity === 'rare' ? '#f6c66b' : '#e8d9b0',
        stroke: '#0b0d12',
        strokeThickness: 5,
      })
      .setOrigin(0, 0.5);
    const row = this.scene.add.container(X, 0, [icon, text]).setScrollFactor(0).setDepth(DEPTH).setAlpha(0);
    this.toasts.unshift(row);
    this.layout();
    this.scene.tweens.add({ targets: row, alpha: 1, x: X + 6, duration: 200, yoyo: false });
    this.scene.tweens.add({
      targets: row,
      alpha: 0,
      delay: 2800,
      duration: 600,
      onComplete: () => {
        row.destroy();
        const i = this.toasts.indexOf(row);
        if (i >= 0) this.toasts.splice(i, 1);
      },
    });
    // the backpack gives a little hop
    this.scene.tweens.add({ targets: this.icon, y: Y - 6, duration: 90, yoyo: true, ease: 'Sine.easeOut' });
    this.refresh();
  }

  private layout(): void {
    this.toasts.forEach((row, i) => row.setY(Y + 112 + i * 44));
    while (this.toasts.length > 6) this.toasts.pop()!.destroy();
  }
}
