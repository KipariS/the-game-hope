// The backpack window, and the search window (a crate on the left, the backpack on the right).
// Mouse: click a thing in the crate = take it, in the backpack = put it into the crate; drag = put it exactly there.
// Keys: arrows / WASD move the frame, Space or Enter = the same as a click, E = take everything, Esc / Tab / I = close.
import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, RENDER_SCALE } from '../../config';
import { itemDef, t } from '../../content';
import iconsJson from '../../content/item-icons.json';
import itemsSheetUrl from '../../assets/sprites/items/items_16@2x.png';
import { moveStack, type Inventory } from '../../core/inventory';
import type { ItemCategory } from '../../core/types';

const FONT = 'monospace';
export const ITEMS_TEXTURE = 'items16';
const icons = iconsJson.frames as Record<string, number>;
/** The icon sheet is drawn at 2× (tools/art/make_items.py): frames are 2 × iconsJson.size, scales below are halved. */
export const ICON_DENSITY = 2;

export function preloadItemIcons(scene: Phaser.Scene): void {
  const size = iconsJson.size * ICON_DENSITY;
  scene.load.spritesheet(ITEMS_TEXTURE, itemsSheetUrl, { frameWidth: size, frameHeight: size });
}

export function iconFrame(itemId: string): number {
  return icons[itemId] ?? icons['scrap_pipe'] ?? 0;
}

/** Colours by category (a strip at the bottom of a slot and the label in the description). */
export const CATEGORY_COLOR: Record<ItemCategory, number> = {
  scrap: 0x93776a,
  parts: 0x62978a,
  valuable: 0xd0603e,
  quest: 0xf6c66b,
};
const RARE = 0xf6c66b;
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

const SLOT = 84;
const GAP = 8;
const ICON_SCALE = 4 / ICON_DENSITY;
const DEPTH = 40;
const C = {
  shade: 0x0b0d12,
  panel: 0x2a1d1f,
  panelEdge: 0x6e5850,
  slot: 0x1b1215,
  slotEdge: 0x4f3f3a,
  cursor: 0xffe2a0,
  text: '#e8d9b0',
  dim: '#a19a88',
  warn: '#ec8a4a',
};

interface Grid {
  inv: Inventory;
  cols: number;
  x: number;
  y: number;
  title: Phaser.GameObjects.Text;
  titleKey: string;
  cells: Cell[];
}

interface Cell {
  grid: Grid;
  index: number;
  x: number;
  y: number;
  bg: Phaser.GameObjects.Rectangle;
  strip: Phaser.GameObjects.Rectangle;
  icon: Phaser.GameObjects.Image;
  count: Phaser.GameObjects.Text;
}

export interface PanelKeys {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  /** Space / Enter: the same as a click on the framed slot. */
  act: boolean;
  /** E: take everything from the crate. */
  takeAll: boolean;
  /** Esc / Tab / I. */
  close: boolean;
}

export interface InventoryPanelOptions {
  bag: Inventory;
  /** With a crate: the search window. Without: just the backpack. */
  crate?: { inventory: Inventory; title: string };
  touch: boolean;
  /** Something moved from the crate into the backpack (for the "+2 Доска" line). */
  onTaken?: (itemId: string, count: number) => void;
  /** Anything changed (the HUD counter refreshes). */
  onChange?: () => void;
  onClose: () => void;
}

export class InventoryPanel {
  private readonly scene: Phaser.Scene;
  private readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly grids: Grid[] = [];
  private cursor: { grid: number; index: number } = { grid: 0, index: 0 };
  /** Backpack only: a thing picked up with a click / Space, waiting to be put somewhere. */
  private held?: Cell;
  private press?: { cell: Cell; x: number; y: number; dragging: boolean };
  private ghost?: Phaser.GameObjects.Image;
  private frame!: Phaser.GameObjects.Rectangle;
  private name!: Phaser.GameObjects.Text;
  private desc!: Phaser.GameObjects.Text;
  private totals?: Phaser.GameObjects.Text;
  private flash?: Phaser.GameObjects.Text;
  private closed = false;

  constructor(scene: Phaser.Scene, private readonly opts: InventoryPanelOptions) {
    this.scene = scene;
    const crate = opts.crate;
    const bagCols = 4;
    const crateCols = 3;
    const gridW = (cols: number) => cols * SLOT + (cols - 1) * GAP;
    const gridH = (inv: Inventory, cols: number) => Math.ceil(inv.size / cols) * (SLOT + GAP) - GAP;
    const pad = 36;
    const between = 72;
    const infoW = crate ? 0 : 360;
    const contentW = crate ? gridW(crateCols) + between + gridW(bagCols) : gridW(bagCols) + between + infoW;
    const contentH = Math.max(gridH(opts.bag, bagCols), crate ? gridH(crate.inventory, crateCols) : 0);
    const w = contentW + pad * 2;
    const gy0 = 44; // grid top, from the content top (room for the titles)
    const infoH = crate ? 150 : 0; // the description sits under the grids in the search window
    const helpH = opts.touch ? 0 : 34;
    const h = pad + gy0 + contentH + infoH + 24 + helpH + 52 + pad;
    const left = Math.round((GAME_WIDTH - w) / 2);
    const top = Math.round((GAME_HEIGHT - h) / 2) + 20;
    const shade = this.add(scene.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, C.shade, 0.6).setOrigin(0));
    shade.setInteractive(); // eats clicks so they do not reach the world
    this.add(scene.add.rectangle(left, top, w, h, C.panel, 0.97).setOrigin(0).setStrokeStyle(4, C.panelEdge));
    // a stitched seam along the edge: it is a canvas backpack
    const seam = this.add(scene.add.graphics());
    seam.lineStyle(2, C.panelEdge, 0.7);
    for (let x = left + 14; x < left + w - 14; x += 14) {
      seam.lineBetween(x, top + 10, x + 7, top + 10);
      seam.lineBetween(x, top + h - 10, x + 7, top + h - 10);
    }

    const gy = top + pad + gy0;
    let x = left + pad;
    if (crate) {
      this.addGrid(crate.inventory, crateCols, x, gy, crate.title);
      x += gridW(crateCols) + between;
      // an arrow between the two: things go from the crate into the backpack
      this.add(scene.add.text(x - between / 2, gy + gridH(crate.inventory, crateCols) / 2, '→', { fontFamily: FONT, fontSize: '40px', color: C.dim }).setOrigin(0.5));
    }
    this.addGrid(opts.bag, bagCols, x, gy, 'inv.bag');

    // description: under the grids in the search window, on the right in the backpack window
    const infoX = crate ? left + pad : x + gridW(bagCols) + between;
    const infoY = crate ? gy + contentH + 24 : gy;
    const infoWidth = crate ? contentW : infoW;
    this.name = this.add(scene.add.text(infoX, infoY, '', { fontFamily: FONT, fontSize: '26px', color: C.text }));
    this.desc = this.add(
      scene.add.text(infoX, infoY + 38, '', { fontFamily: FONT, fontSize: '20px', color: C.dim, wordWrap: { width: infoWidth }, lineSpacing: 6 }),
    );
    if (!crate) {
      this.totals = this.add(scene.add.text(infoX, gy + contentH, '', { fontFamily: FONT, fontSize: '20px', color: C.text, lineSpacing: 8 }).setOrigin(0, 1));
    }

    // buttons / key hints at the bottom
    const hintY = top + h - pad + 8;
    const buttons: [string, () => void][] = [];
    if (crate) buttons.push([opts.touch ? 'inv.takeAll.touch' : 'inv.takeAll', () => this.takeAll()]);
    buttons.push([opts.touch ? 'inv.close.touch' : 'inv.close', () => this.close()]);
    let bx = left + w - pad;
    for (const [key, fn] of buttons.reverse()) {
      const b = this.add(
        scene.add
          .text(bx, hintY, t(key), { fontFamily: FONT, fontSize: '22px', color: C.text, backgroundColor: '#3a2a2c', padding: { x: 14, y: 8 } })
          .setOrigin(1, 1)
          .setInteractive({ useHandCursor: true }),
      );
      b.on('pointerdown', fn);
      b.on('pointerover', () => b.setBackgroundColor('#4f3f3a'));
      b.on('pointerout', () => b.setBackgroundColor('#3a2a2c'));
      bx -= b.width + 16;
    }
    if (!opts.touch) {
      this.add(
        scene.add
          .text(left + pad, hintY - 52 - 12, t(crate ? 'inv.help.crate' : 'inv.help.bag'), { fontFamily: FONT, fontSize: '17px', color: C.dim })
          .setOrigin(0, 1),
      );
    }

    this.frame = this.add(scene.add.rectangle(0, 0, SLOT + 8, SLOT + 8).setStrokeStyle(4, C.cursor).setFillStyle());
    this.ghost = this.add(scene.add.image(0, 0, ITEMS_TEXTURE, 0).setScale(ICON_SCALE).setVisible(false).setAlpha(0.9));

    // start on the first thing in the crate (or in the backpack)
    const first = this.grids[0].inv.slots.findIndex((s) => s !== null);
    this.cursor = { grid: 0, index: Math.max(0, first) };

    scene.input.on('pointermove', this.onMove, this);
    scene.input.on('pointerup', this.onUp, this);
    this.refresh();
    for (const o of this.objects) (o as unknown as Phaser.GameObjects.Components.AlphaSingle).setAlpha?.(0);
    scene.tweens.add({ targets: this.objects.filter((o) => o !== this.ghost), alpha: 1, duration: 150 });
    shade.setAlpha(0);
    scene.tweens.add({ targets: shade, alpha: 0.6, duration: 150 });
  }

  private add<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    const o = obj as unknown as Phaser.GameObjects.Components.ScrollFactor & Phaser.GameObjects.Components.Depth;
    o.setScrollFactor(0);
    o.setDepth(DEPTH + this.objects.length * 0.001);
    this.objects.push(obj);
    return obj;
  }

  private addGrid(inv: Inventory, cols: number, x: number, y: number, titleKey: string): void {
    const title = this.add(this.scene.add.text(x, y - 14, '', { fontFamily: FONT, fontSize: '24px', color: C.text }).setOrigin(0, 1));
    const grid: Grid = { inv, cols, x, y, title, titleKey, cells: [] };
    for (let i = 0; i < inv.size; i++) {
      const cx = x + (i % cols) * (SLOT + GAP) + SLOT / 2;
      const cy = y + Math.floor(i / cols) * (SLOT + GAP) + SLOT / 2;
      const bg = this.add(this.scene.add.rectangle(cx, cy, SLOT, SLOT, C.slot).setStrokeStyle(3, C.slotEdge).setInteractive());
      const strip = this.add(this.scene.add.rectangle(cx, cy + SLOT / 2 - 5, SLOT - 10, 4, 0).setVisible(false));
      const icon = this.add(this.scene.add.image(cx, cy - 2, ITEMS_TEXTURE, 0).setScale(ICON_SCALE).setVisible(false));
      const count = this.add(
        this.scene.add
          .text(cx + SLOT / 2 - 6, cy + SLOT / 2 - 8, '', { fontFamily: FONT, fontSize: '20px', color: C.text, stroke: '#0b0d12', strokeThickness: 5 })
          .setOrigin(1, 1),
      );
      const cell: Cell = { grid, index: i, x: cx, y: cy, bg, strip, icon, count };
      bg.on('pointerover', () => {
        if (this.press?.dragging) return;
        this.cursor = { grid: this.grids.indexOf(grid), index: i };
        this.refresh();
      });
      bg.on('pointerdown', (p: Phaser.Input.Pointer) => {
        this.cursor = { grid: this.grids.indexOf(grid), index: i };
        this.press = { cell, x: p.x / RENDER_SCALE, y: p.y / RENDER_SCALE, dragging: false };
        this.refresh();
      });
      grid.cells.push(cell);
    }
    this.grids.push(grid);
  }

  private onMove(p: Phaser.Input.Pointer): void {
    const press = this.press;
    if (!press || !p.isDown) return;
    // pointer coordinates are canvas pixels; the panel is laid out in view units
    const x = p.x / RENDER_SCALE;
    const y = p.y / RENDER_SCALE;
    if (!press.dragging && Phaser.Math.Distance.Between(x, y, press.x, press.y) > 10 && press.cell.grid.inv.slots[press.cell.index]) {
      press.dragging = true;
      this.held = undefined;
      press.cell.icon.setAlpha(0.3);
      this.ghost!.setFrame(iconFrame(press.cell.grid.inv.slots[press.cell.index]!.itemId)).setVisible(true).setAlpha(0.9);
    }
    if (press.dragging) this.ghost!.setPosition(x, y);
  }

  private onUp(p: Phaser.Input.Pointer): void {
    const press = this.press;
    this.press = undefined;
    if (!press) return;
    if (!press.dragging) {
      this.act(press.cell);
      return;
    }
    this.ghost!.setVisible(false);
    press.cell.icon.setAlpha(1);
    const target = this.cellAt(p.x / RENDER_SCALE, p.y / RENDER_SCALE);
    if (target) {
      this.transfer(press.cell, target);
      this.cursor = { grid: this.grids.indexOf(target.grid), index: target.index };
    }
    this.refresh();
  }

  private cellAt(x: number, y: number): Cell | undefined {
    for (const g of this.grids) for (const c of g.cells) if (Math.abs(x - c.x) <= SLOT / 2 + GAP / 2 && Math.abs(y - c.y) <= SLOT / 2 + GAP / 2) return c;
    return undefined;
  }

  private get isSearch(): boolean {
    return this.grids.length > 1;
  }

  /** A click or Space on a slot. Search window: send the stack to the other side. Backpack: pick up / put down. */
  private act(cell: Cell): void {
    const slot = cell.grid.inv.slots[cell.index];
    if (this.isSearch) {
      if (!slot) return;
      const other = this.grids.find((g) => g !== cell.grid)!;
      if (!other.inv.canHold(slot.itemId)) return this.say(t('inv.keepIt'));
      const moved = this.move(cell.grid.inv, cell.index, other.inv);
      if (moved === 0) this.say(t(other.inv === this.opts.bag ? 'inv.full' : 'inv.crateFull'));
    } else if (this.held) {
      const from = this.held;
      this.held = undefined;
      if (from !== cell) this.transfer(from, cell);
    } else if (slot) {
      this.held = cell;
    }
    this.refresh();
  }

  /** Drag-and-drop or a held thing put onto a slot. */
  private transfer(from: Cell, to: Cell): void {
    const slot = from.grid.inv.slots[from.index];
    if (!slot) return;
    if (!to.grid.inv.canHold(slot.itemId)) return this.say(t('inv.keepIt'));
    const moved = this.move(from.grid.inv, from.index, to.grid.inv, to.index);
    if (moved === 0 && from !== to && to.grid.inv.slots[to.index]) {
      const back = to.grid.inv.slots[to.index]!;
      if (!from.grid.inv.canHold(back.itemId)) this.say(t('inv.keepIt'));
    }
  }

  /** moveStack + notifications. */
  private move(from: Inventory, fromIndex: number, to: Inventory, toIndex?: number): number {
    const before = from.slots[fromIndex] ? { ...from.slots[fromIndex]! } : undefined;
    const backBefore = toIndex !== undefined && to.slots[toIndex] ? { ...to.slots[toIndex]! } : undefined;
    const moved = moveStack(from, fromIndex, to, toIndex);
    if (moved > 0 && before && from !== to) {
      if (to === this.opts.bag) this.opts.onTaken?.(before.itemId, moved);
      // a swap brought something from the crate back into the backpack as well
      if (from === this.opts.bag && backBefore && from.slots[fromIndex]?.itemId === backBefore.itemId) this.opts.onTaken?.(backBefore.itemId, backBefore.count);
    }
    if (moved > 0) this.opts.onChange?.();
    return moved;
  }

  /** E in the search window: everything that fits goes into the backpack. Closes if the crate is empty after it. */
  takeAll(): void {
    const crate = this.opts.crate?.inventory;
    if (!crate) return;
    let full = false;
    for (let i = 0; i < crate.size; i++) {
      const s = crate.slots[i];
      if (!s) continue;
      this.move(crate, i, this.opts.bag);
      if (crate.slots[i]) full = true;
    }
    this.refresh();
    if (full) this.say(t('inv.full'));
    else this.close();
  }

  private say(line: string): void {
    this.flash?.destroy();
    const f = (this.flash = this.add(
      this.scene.add.text(GAME_WIDTH / 2, this.frame.y, line, { fontFamily: FONT, fontSize: '22px', color: C.warn, backgroundColor: '#0b0d12ee', padding: { x: 12, y: 6 } }).setOrigin(0.5, 1),
    ));
    f.setPosition(this.frame.x, this.frame.y - SLOT / 2 - 10);
    this.scene.tweens.add({ targets: f, alpha: 0, delay: 1200, duration: 400, onComplete: () => f.destroy() });
  }

  /** Called every frame by the scene with the keys pressed this frame. */
  handleKeys(k: PanelKeys): void {
    if (this.closed) return;
    if (k.close) return this.close();
    if (k.takeAll) return this.takeAll();
    const dx = (k.right ? 1 : 0) - (k.left ? 1 : 0);
    const dy = (k.down ? 1 : 0) - (k.up ? 1 : 0);
    if (dx || dy) this.moveCursor(dx, dy);
    if (k.act) this.act(this.grids[this.cursor.grid].cells[this.cursor.index]);
  }

  private moveCursor(dx: number, dy: number): void {
    let { grid: gi, index } = this.cursor;
    let g = this.grids[gi];
    const rows = (gr: Grid) => Math.ceil(gr.inv.size / gr.cols);
    let col = index % g.cols;
    let row = Math.floor(index / g.cols);
    col += dx;
    row = Phaser.Math.Clamp(row + dy, 0, rows(g) - 1);
    if (col < 0 && gi > 0) {
      g = this.grids[--gi];
      col = g.cols - 1;
      row = Math.min(row, rows(g) - 1);
    } else if (col >= g.cols && gi < this.grids.length - 1) {
      g = this.grids[++gi];
      col = 0;
      row = Math.min(row, rows(g) - 1);
    }
    col = Phaser.Math.Clamp(col, 0, g.cols - 1);
    this.cursor = { grid: gi, index: Math.min(row * g.cols + col, g.inv.size - 1) };
    this.refresh();
  }

  /** Redraws every slot from the inventories (they are the truth; this is only a view). */
  refresh(): void {
    for (const g of this.grids) {
      const used = g.inv.usedSlots;
      g.title.setText(g.titleKey === 'inv.bag' ? `${t('inv.bag')}  ${used}/${g.inv.size}` : g.titleKey);
      for (const c of g.cells) {
        const s = g.inv.slots[c.index];
        const def = s ? itemDef(s.itemId) : undefined;
        c.icon.setVisible(!!s);
        if (s) c.icon.setFrame(iconFrame(s.itemId));
        if (!this.press?.dragging || this.press.cell !== c) c.icon.setAlpha(this.held === c ? 0.45 : 1);
        c.count.setText(s && (s.count > 1 || def!.maxStack > 1) && s.count > 1 ? String(s.count) : '');
        c.strip.setVisible(!!def).setFillStyle(def ? CATEGORY_COLOR[def.category] : 0, 0.9);
        const rare = def?.rarity === 'rare';
        c.bg.setStrokeStyle(3, rare ? RARE : C.slotEdge, rare ? 0.9 : 1).setFillStyle(rare ? 0x2b2117 : C.slot);
      }
    }
    const cell = this.grids[this.cursor.grid].cells[this.cursor.index];
    this.frame.setPosition(cell.x, cell.y).setStrokeStyle(4, this.held ? 0xec8a4a : C.cursor);
    const s = cell.grid.inv.slots[cell.index];
    if (s) {
      const def = itemDef(s.itemId);
      this.name.setText(def.name + (s.count > 1 ? `  ×${s.count}` : '')).setColor(def.rarity === 'rare' ? hex(RARE) : C.text);
      const kind = t(`item.category.${def.category}`) + (def.rarity === 'rare' ? ' · ' + t('item.rare') : '');
      this.desc.setText(kind + '\n' + (def.desc ?? ''));
    } else {
      this.name.setText('');
      this.desc.setText(this.isSearch ? '' : t('inv.emptySlot'));
    }
    if (this.totals) {
      const tot = this.opts.bag.totals();
      this.totals.setText(
        (['scrap', 'parts', 'valuable'] as const).map((c) => `${t(`item.category.${c}`)}: ${tot[c] ?? 0}`).join('\n'),
      );
    }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.scene.input.off('pointermove', this.onMove, this);
    this.scene.input.off('pointerup', this.onUp, this);
    const objs = this.objects;
    this.scene.tweens.add({ targets: objs, alpha: 0, duration: 120, onComplete: () => objs.forEach((o) => o.destroy()) });
    this.opts.onClose();
  }
}
