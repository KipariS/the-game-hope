// Her things in the top-left corner (a framed plate: the backpack she wears, slots used; a click opens the window)
// and the item cards under it: "+2 Доска" with the item's icon, sliding in when she finds something.
import Phaser from 'phaser';
import { itemDef } from '../../content';
import type { Gear } from '../../core/gear';
import { ICON_DENSITY, iconFrame, ITEMS_TEXTURE } from './InventoryPanel';
import { drawFrame, P, UI, UI_FONT } from './pixelUi';

const X = 24;
const Y = 24;
const DEPTH = 12;
const CARD_GAP = 6;
const PAD = 4 * P;

export class BackpackHud {
  private readonly plate: Phaser.GameObjects.Container;
  private readonly icon: Phaser.GameObjects.Image;
  private readonly label: Phaser.GameObjects.Text;
  private readonly cards: Phaser.GameObjects.Container[] = [];
  private shown = true;
  private readonly plateH: number;

  constructor(private readonly scene: Phaser.Scene, private readonly gear: Gear, onOpen: () => void) {
    const g = scene.add.graphics();
    this.icon = scene.add.image(PAD + 2, PAD + 2, ITEMS_TEXTURE, iconFrame('backpack')).setOrigin(0).setScale(3 / ICON_DENSITY);
    this.label = scene.add.text(0, 0, '', { fontFamily: UI_FONT, fontSize: '16px', color: UI.text });
    const w = PAD * 2 + 48 + 3 * P + 5 * 16;
    this.plateH = PAD * 2 + 48 + 4;
    drawFrame(g, 0, 0, w, this.plateH, { accent: 'item', fillAlpha: 0.85 });
    this.label.setPosition(PAD + 48 + 3 * P + 2, this.plateH / 2 - 8 + 1);
    const hit = scene.add.zone(0, 0, w, this.plateH).setOrigin(0).setInteractive({ useHandCursor: true });
    hit.on('pointerdown', onOpen);
    hit.on('pointerover', () => this.shown && this.plate.setAlpha(1));
    hit.on('pointerout', () => this.shown && this.plate.setAlpha(0.92));
    this.plate = scene.add.container(X, Y, [g, this.icon, this.label, hit]).setScrollFactor(0).setDepth(DEPTH).setAlpha(0.92);
    this.refresh();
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

  refresh(): void {
    const bag = this.gear.carry;
    this.label.setText(`${bag.usedSlots}/${bag.size}`);
    this.label.setColor(bag.freeSlots === 0 ? '#ec8a4a' : UI.text);
    // the backpack she wears; with none, a faint outline of one: she only has her pockets
    const pack = this.gear.backpack;
    this.icon.setFrame(iconFrame(pack ?? 'backpack')).setAlpha(pack ? 1 : 0.35);
  }

  /** A card under the backpack: the item's icon in a slot, "+2" and its name. Cards stack, slide in and fade. */
  toast(itemId: string, count: number): void {
    this.show();
    const scene = this.scene;
    const def = itemDef(itemId);
    const rare = def.rarity === 'rare';
    const accent = rare ? 'rare' : def.category === 'quest' ? 'look' : 'item';
    const plus = scene.add.text(0, 0, `+${count}`, { fontFamily: UI_FONT, fontSize: '16px', color: UI.gold });
    const name = scene.add.text(0, 0, def.name, { fontFamily: UI_FONT, fontSize: '16px', color: rare ? UI.gold : UI.text });
    const slot = 12 * P;
    const w = Math.ceil((PAD * 2 + slot + 3 * P + plus.width + 2 * P + name.width) / P) * P;
    const h = PAD * 2 + slot;
    const g = scene.add.graphics();
    drawFrame(g, 0, 0, w, h, { accent, rivets: false, fillAlpha: 0.9 });
    // the slot: a sunken square, the icon in it
    g.fillStyle(UI.outline, 1).fillRect(PAD, PAD, slot, slot);
    g.fillStyle(0x2a1a1e, 1).fillRect(PAD + P, PAD + P, slot - 2 * P, slot - 2 * P);
    g.fillStyle(UI.band, 1).fillRect(PAD + P, PAD + slot - 2 * P, slot - 2 * P, P);
    const icon = scene.add.image(PAD + slot / 2, PAD + slot / 2, ITEMS_TEXTURE, iconFrame(itemId)).setScale(2 / ICON_DENSITY);
    plus.setPosition(PAD + slot + 3 * P, h / 2 - 8 + 1);
    name.setPosition(plus.x + plus.width + 2 * P, h / 2 - 8 + 1);
    const parts: Phaser.GameObjects.GameObject[] = [g, icon, plus, name];
    if (rare) {
      // a little twinkle in the corner of the slot
      const star = scene.add.graphics();
      star.fillStyle(0xffe2a0, 1).fillRect(0, -P, P, 3 * P).fillRect(-P, 0, 3 * P, P);
      star.setPosition(PAD + slot - 2 * P, PAD + 2 * P);
      scene.tweens.add({ targets: star, alpha: 0.2, duration: 380, yoyo: true, repeat: 6 });
      parts.push(star);
    }
    const card = scene.add.container(-w, 0, parts).setScrollFactor(0).setDepth(DEPTH).setAlpha(0);
    card.setData('h', h);
    this.cards.unshift(card);
    this.layout();
    scene.tweens.add({ targets: card, x: X, alpha: 1, duration: 320, ease: 'Back.easeOut' });
    scene.tweens.add({ targets: icon, scale: 2.6 / ICON_DENSITY, duration: 120, delay: 200, yoyo: true });
    scene.tweens.add({
      targets: card,
      alpha: 0,
      x: X - 16,
      delay: 3000,
      duration: 450,
      ease: 'Sine.easeIn',
      onComplete: () => {
        card.destroy();
        const i = this.cards.indexOf(card);
        if (i >= 0) this.cards.splice(i, 1);
        this.layout();
      },
    });
    // the backpack gives a little hop
    scene.tweens.add({ targets: this.plate, y: Y - 6, duration: 90, yoyo: true, ease: 'Sine.easeOut' });
    this.refresh();
  }

  private layout(): void {
    while (this.cards.length > 5) this.cards.pop()!.destroy();
    let y = Y + this.plateH + 10;
    for (const card of this.cards) {
      if (card.y === 0) card.setY(y);
      else this.scene.tweens.add({ targets: card, y, duration: 160, ease: 'Sine.easeOut' });
      y += (card.getData('h') as number) + CARD_GAP;
    }
  }
}
