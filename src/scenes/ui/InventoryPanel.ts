// The things window, and the search window (a crate on the left, her things on the right).
//
// Things window: her body on the left (head, torso, legs, two trinkets, hands, backpack and bag around her figure),
// the description on the right, her carry slots under them in blocks: pockets (always), then a divider and the
// backpack's slots (locked, "Нужен рюкзак", until she wears one), then the bag's (only while she wears a bag).
// A thing that can be worn lights up the body slots where it goes (both hands for the shovel).
// Mouse: click a thing = pick it up, click a slot = put it there; drag = put it exactly there. E = put on / take off.
// Search window: click a thing in the crate = take it, in her slots = put it into the crate; E = take everything.
// Keys: arrows / WASD move the frame, Space or Enter = the same as a click, Esc / Tab / I = close.
import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, RENDER_SCALE } from '../../config';
import { itemDef, t } from '../../content';
import iconsJson from '../../content/item-icons.json';
import itemsSheetUrl from '../../assets/sprites/items/items_16@2x.png';
import { BASE_CARRY, HAND_LEFT, HAND_RIGHT, slotLabelKey, twoHanded, type CarryPart, type CarrySection, type Gear, type MoveResult } from '../../core/gear';
import type { Inventory } from '../../core/inventory';
import type { ItemDef } from '../../core/types';
import { HEROINE, heroineTexture, NOPACK } from '../art/heroineSprites';
import { UI_FONT } from './pixelUi';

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

/** A strip at the bottom of a slot: story things gold, gear blue, everything else none. */
function stripColor(def: ItemDef): number | undefined {
  return def.quest ? 0xf6c66b : def.equip ? 0x7f8ea3 : undefined;
}

/** A stat line: good (green), bad (orange) or just a fact (pale: "В две руки"). */
export type StatTone = boolean | 'info';

/** What a thing gives or takes, as separate lines under its description: [text, tone]. */
export function itemStats(def: ItemDef): [string, StatTone][] {
  const out: [string, StatTone][] = [];
  const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);
  if (def.equip === 'hand') out.push([t(def.hands === 2 ? 'stat.twoHands' : 'stat.oneHand'), 'info']);
  if (def.bagSlots) out.push([withN(t('stat.bagSlots'), sign(def.bagSlots)), def.bagSlots > 0]);
  if (def.heal) out.push([withN(t('stat.heal'), sign(def.heal)), def.heal > 0]);
  return out;
}

const withN = (line: string, n: string) => line.split('{n}').join(n);
const RARE = 0xf6c66b;
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

/** A slot, in view units: a 32-unit icon (2 screen pixels per texel) with a thin margin. */
const SLOT = 44;
/** Trinkets are small things: their slots are smaller. */
const SMALL = 36;
const GAP = 6;
const ICON_SCALE = 2 / ICON_DENSITY;
const DEPTH = 40;
/** Her carry slots: rows of 6 (her pockets are one row; a bigger backpack just adds rows). */
const CARRY_COLS = BASE_CARRY;
/** A block of carry slots: its title above it, and a divider between two blocks. */
const SEC_TITLE = 26;
const SEC_GAP = 18;
/** Her figure in the things window: twice her size in the world (whole screen pixels per texel). */
const FIGURE_SCALE = 2;
/**
 * The body area, after Minecraft and Diablo: her figure in a dark frame in the middle, head / torso / legs in a
 * column beside it (each at the height of what it dresses), the two hands in tall slots on the outer sides
 * (right hand on the left, as she faces us in Diablo), small trinket slots above them, the backpack and the bag under her feet.
 */
const BODY_W = 264;
const BODY_H = 206;
const FIG = { x: 102, y: 0, w: 110, h: 152 };
/** Hand slots reach from the top of the torso slot to the bottom of the legs slot. */
const HAND_H = 130 + SLOT / 2 - (76 - SLOT / 2);
/** Body slots (EQUIP_SLOTS order): centre from the top-left of the body area, width and height. */
const BODY_SLOTS: { x: number; y: number; w: number; h: number }[] = [
  { x: 74, y: 22, w: SLOT, h: SLOT }, // head: at the height of her head
  { x: 74, y: 76, w: SLOT, h: SLOT }, // torso
  { x: 74, y: 130, w: SLOT, h: SLOT }, // legs
  { x: 22, y: SMALL / 2, w: SMALL, h: SMALL }, // trinket (small), level with the head slot's top
  { x: 242, y: SMALL / 2, w: SMALL, h: SMALL }, // trinket (small)
  { x: FIG.x + FIG.w / 2 - (SLOT + GAP) / 2, y: 184, w: SLOT, h: SLOT }, // backpack: under her feet
  { x: 22, y: 76 - SLOT / 2 + HAND_H / 2, w: SLOT, h: HAND_H }, // right hand (tall, like a weapon slot in Diablo)
  { x: 242, y: 76 - SLOT / 2 + HAND_H / 2, w: SLOT, h: HAND_H }, // left hand
  { x: FIG.x + FIG.w / 2 + (SLOT + GAP) / 2, y: 184, w: SLOT, h: SLOT }, // bag: beside the backpack
];
const C = {
  shade: 0x0b0d12,
  panel: 0x2a1d1f,
  panelEdge: 0x6e5850,
  slot: 0x1b1215,
  slotEdge: 0x4f3f3a,
  wornEdge: 0x5b6f8c,
  cursor: 0xffe2a0,
  text: '#e8d9b0',
  dim: '#a19a88',
  warn: '#ec8a4a',
  good: '#9fca7a',
  info: '#c9b98f',
  /** A body slot where the selected thing can be worn. */
  fits: 0x9fca7a,
  fitsFill: 0x1f2a1a,
};

/** Where her carry slots go, block by block (in units from the top-left of the carry area). */
interface CarryPlan {
  cells: { x: number; y: number }[];
  /** Block titles: which part, at what height (the top of the title line). */
  heads: { part: CarryPart; section?: CarrySection; y: number }[];
  /** Dividers between blocks. */
  rules: number[];
  /** The backpack's locked row while she has none. */
  locked?: number;
  h: number;
}

/** Pockets, then the backpack (or its locked row), then the bag if she wears one. */
function planCarry(sections: CarrySection[]): CarryPlan {
  const plan: CarryPlan = { cells: [], heads: [], rules: [], h: 0 };
  let y = 0;
  for (const part of ['pockets', 'pack', 'bag'] as const) {
    const sec = sections.find((s) => s.part === part);
    if (!sec && part !== 'pack') continue;
    if (part !== 'pockets') {
      plan.rules.push(y + SEC_GAP / 2 - GAP / 2);
      y += SEC_GAP;
    }
    plan.heads.push({ part, section: sec, y });
    y += SEC_TITLE;
    if (!sec) {
      plan.locked = y;
      y += SLOT + GAP;
      continue;
    }
    for (let k = 0; k < sec.size; k++) plan.cells[sec.start + k] = { x: (k % CARRY_COLS) * (SLOT + GAP), y: y + Math.floor(k / CARRY_COLS) * (SLOT + GAP) };
    y += Math.ceil(sec.size / CARRY_COLS) * (SLOT + GAP);
  }
  plan.h = y - GAP;
  return plan;
}

type GridKind = 'crate' | 'carry' | 'worn';

interface Grid {
  kind: GridKind;
  inv: Inventory;
  title?: Phaser.GameObjects.Text;
  titleText: string;
  cells: Cell[];
}

interface Cell {
  grid: Grid;
  index: number;
  x: number;
  y: number;
  w: number;
  h: number;
  bg: Phaser.GameObjects.Rectangle;
  strip: Phaser.GameObjects.Rectangle;
  icon: Phaser.GameObjects.Image;
  count: Phaser.GameObjects.Text;
  /** Body slots: what goes there ("голова"), shown while it is empty. */
  label?: Phaser.GameObjects.Text;
}

export interface PanelKeys {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  /** Space / Enter: the same as a click on the framed slot. */
  act: boolean;
  /** E: take everything from the crate; in the things window: put on / take off the framed thing. */
  takeAll: boolean;
  /** Esc / Tab / I. */
  close: boolean;
}

export interface InventoryPanelOptions {
  gear: Gear;
  /** With a crate: the search window. Without: her things and her body. */
  crate?: { inventory: Inventory; title: string };
  touch: boolean;
  /** Something moved from the crate to her (for the "+2 Доска" card). */
  onTaken?: (itemId: string, count: number) => void;
  /** Anything changed (the HUD counter refreshes). */
  onChange?: () => void;
  onClose: () => void;
}

export class InventoryPanel {
  private readonly scene: Phaser.Scene;
  private objects: Phaser.GameObjects.GameObject[] = [];
  private grids: Grid[] = [];
  private cursor: { grid: GridKind; index: number } = { grid: 'carry', index: 0 };
  /** Things window only: a thing picked up with a click / Space, waiting to be put somewhere. */
  private held?: { grid: GridKind; index: number };
  private press?: { cell: Cell; x: number; y: number; dragging: boolean };
  private ghost?: Phaser.GameObjects.Image;
  private frame!: Phaser.GameObjects.Rectangle;
  private name!: Phaser.GameObjects.Text;
  /** A gold plate under the name of a story thing ("Сюжетная вещь"). */
  private questTag!: Phaser.GameObjects.Text;
  private desc!: Phaser.GameObjects.Text;
  private statRule!: Phaser.GameObjects.Graphics;
  private statLines: Phaser.GameObjects.Text[] = [];
  /** The titles of the carry blocks ("Карманы 2/6"): their counts change as things move. */
  private heads: { text: Phaser.GameObjects.Text; part: CarryPart; section?: CarrySection }[] = [];
  private statWidth = 0;
  private flash?: Phaser.GameObjects.Text;
  private closed = false;
  /** The carry blocks and the backpack the window was laid out for: a backpack or bag put on / taken off lays it out again. */
  private builtFor = '';

  constructor(scene: Phaser.Scene, private readonly opts: InventoryPanelOptions) {
    this.scene = scene;
    // start on the first thing in the crate (or on her first thing)
    const first = (opts.crate?.inventory ?? opts.gear.carry).slots.findIndex((s) => s !== null);
    this.cursor = { grid: opts.crate ? 'crate' : 'carry', index: Math.max(0, first) };
    this.build();
    scene.input.on('pointermove', this.onMove, this);
    scene.input.on('pointerup', this.onUp, this);
    // fade in
    const shade = this.objects[0];
    for (const o of this.objects) (o as unknown as Phaser.GameObjects.Components.AlphaSingle).setAlpha?.(0);
    scene.tweens.add({ targets: this.objects.filter((o) => o !== this.ghost && o !== shade), alpha: 1, duration: 150 });
    scene.tweens.add({ targets: shade, alpha: 0.6, duration: 150 });
  }

  private get gear(): Gear {
    return this.opts.gear;
  }

  private get isSearch(): boolean {
    return !!this.opts.crate;
  }

  /**
   * Lays out the whole window (again, after the backpack changed the number of carry slots). A compact,
   * nearly square window. Things window: her figure with the body slots top-left, the description top-right,
   * her carry slots under them. Search window: the crate and her slots side by side, the description below.
   */
  private build(): void {
    const scene = this.scene;
    const crate = this.opts.crate;
    this.builtFor = this.layoutKey();
    const plan = planCarry(this.gear.sections());
    const crateCols = 3;
    const gridW = (cols: number) => cols * SLOT + (cols - 1) * GAP;
    const rowsOf = (n: number, cols: number) => Math.ceil(n / cols);
    const gridH = (rows: number) => rows * (SLOT + GAP) - GAP;
    const pad = 24;
    const titleH = 28; // a grid's title sits above it
    // with no backpack, its row is drawn locked: so it is clear where the backpack's slots go
    const carryW = gridW(CARRY_COLS);
    // the first block title sits where a grid title would: level with the crate's in the search window
    const carryH = plan.h - SEC_TITLE;
    const infoW = crate ? 0 : 230;
    const topW = crate ? gridW(crateCols) + 44 + carryW : BODY_W + 20 + infoW;
    const contentW = Math.max(topW, carryW);
    const w = contentW + pad * 2;
    const helpText = this.opts.touch ? '' : t(crate ? 'inv.help.crate' : 'inv.help.bag');

    // measure from the top down
    const left = 0;
    let y = pad + titleH;
    const topY = y; // body area / crate + carry grids
    y += crate ? Math.max(gridH(rowsOf(crate.inventory.size, crateCols)), carryH) : BODY_H;
    y += 16;
    const carryY = crate ? topY : y + SEC_TITLE; // the top of her first row of slots
    if (!crate) y = carryY + carryH + 10;
    const infoY = crate ? y : topY;
    if (crate) y += 130; // the description (and what the thing gives) under the grids
    const helpY = y + 6;
    if (helpText) y += 22;
    const btnY = y + 10;
    const h = btnY + 34 + pad;

    const ox = Math.round((GAME_WIDTH - w) / 2);
    const oy = Math.round((GAME_HEIGHT - h) / 2) + 20;
    const shade = this.add(scene.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, C.shade, 0.6).setOrigin(0));
    shade.setInteractive(); // eats clicks so they do not reach the world
    this.add(scene.add.rectangle(ox, oy, w, h, C.panel, 0.97).setOrigin(0).setStrokeStyle(3, C.panelEdge));
    // a stitched seam along the edge: it is a canvas bag
    const seam = this.add(scene.add.graphics());
    seam.lineStyle(2, C.panelEdge, 0.7);
    for (let x = ox + 10; x < ox + w - 10; x += 10) {
      seam.lineBetween(x, oy + 7, x + 5, oy + 7);
      seam.lineBetween(x, oy + h - 7, x + 5, oy + h - 7);
    }

    const x0 = ox + left + pad;
    let carryX = x0;
    if (crate) {
      this.addGrid('crate', crate.inventory, x0, oy + topY, crate.title, (i) => ({ x: (i % crateCols) * (SLOT + GAP), y: Math.floor(i / crateCols) * (SLOT + GAP), w: SLOT, h: SLOT }));
      carryX = x0 + gridW(crateCols) + 44;
      // an arrow between the two: things go from the crate to her
      this.add(scene.add.text(carryX - 22, oy + topY + SLOT / 2, '→', { fontFamily: FONT, fontSize: '26px', color: C.dim }).setOrigin(0.5));
    } else {
      this.addBody(x0, oy + topY);
    }
    this.addCarry(plan, carryX, oy + carryY - SEC_TITLE);

    // description: on the right of her figure, or under the grids in the search window
    const infoX = crate ? x0 : x0 + BODY_W + 20;
    const infoWidth = crate ? contentW : infoW;
    this.name = this.add(scene.add.text(infoX, oy + infoY, '', { fontFamily: FONT, fontSize: '19px', color: C.text, wordWrap: { width: infoWidth } }));
    this.questTag = this.add(
      scene.add
        .text(infoX, oy + infoY + 28, t('item.kind.quest'), { fontFamily: UI_FONT, fontSize: '10px', color: '#24161a', backgroundColor: '#f6c66b', padding: { x: 6, y: 4 } })
        .setVisible(false),
    );
    this.desc = this.add(
      scene.add.text(infoX, oy + infoY + 28, '', { fontFamily: FONT, fontSize: '14px', color: C.dim, wordWrap: { width: infoWidth }, lineSpacing: 4 }),
    );
    // what the thing gives or takes: under a divider, in the pixel font, green / orange
    this.statRule = this.add(scene.add.graphics());
    this.statLines = [0, 1, 2].map(() => this.add(scene.add.text(infoX, 0, '', { fontFamily: UI_FONT, fontSize: '11px', color: C.good })));
    this.statWidth = infoWidth;
    if (helpText) {
      this.add(scene.add.text(x0, oy + helpY, helpText, { fontFamily: FONT, fontSize: '12px', color: C.dim, wordWrap: { width: contentW }, lineSpacing: 4 }));
    }

    // buttons at the bottom right
    const buttons: [string, () => void][] = [];
    if (crate) buttons.push([this.opts.touch ? 'inv.takeAll.touch' : 'inv.takeAll', () => this.takeAll()]);
    else buttons.push([this.opts.touch ? 'inv.wear.touch' : 'inv.wear', () => this.wear()]);
    buttons.push([this.opts.touch ? 'inv.close.touch' : 'inv.close', () => this.close()]);
    let bx = ox + w - pad;
    for (const [key, fn] of buttons.reverse()) {
      const b = this.add(
        scene.add
          .text(bx, oy + btnY + 34, t(key), { fontFamily: FONT, fontSize: '15px', color: C.text, backgroundColor: '#3a2a2c', padding: { x: 10, y: 7 } })
          .setOrigin(1, 1)
          .setInteractive({ useHandCursor: true }),
      );
      b.on('pointerdown', fn);
      b.on('pointerover', () => b.setBackgroundColor('#4f3f3a'));
      b.on('pointerout', () => b.setBackgroundColor('#3a2a2c'));
      bx -= b.width + 10;
    }

    this.frame = this.add(scene.add.rectangle(0, 0, SLOT + 6, SLOT + 6).setStrokeStyle(3, C.cursor).setFillStyle());
    this.ghost = this.add(scene.add.image(0, 0, ITEMS_TEXTURE, 0).setScale(ICON_SCALE).setVisible(false).setAlpha(0.9));
    this.refresh();
  }

  /** Her figure with the body slots around it: each slot next to what it dresses (see BODY_SLOTS). */
  private addBody(x: number, y: number): void {
    const scene = this.scene;
    // her figure in a dark frame, standing on a strip of floor (like the character box in Minecraft)
    const g = this.add(scene.add.graphics());
    g.fillStyle(0x0b0d12, 0.75).fillRect(x + FIG.x, y + FIG.y, FIG.w, FIG.h);
    g.lineStyle(2, C.slotEdge, 1).strokeRect(x + FIG.x, y + FIG.y, FIG.w, FIG.h);
    g.fillStyle(0x36201f, 1).fillRect(x + FIG.x + 2, y + FIG.y + FIG.h - 10, FIG.w - 4, 8);
    const fig = this.add(scene.add.image(x + FIG.x + FIG.w / 2, y + FIG.y + FIG.h - 10, heroineTexture(this.gear.backpack ? '' : NOPACK), 0).setOrigin(0.5, 1));
    fig.setScale(HEROINE.scale * FIGURE_SCALE);
    const grid = this.addGrid('worn', this.gear.worn, x, y, t('inv.body'), (i) => {
      const b = BODY_SLOTS[i];
      return { x: b.x - b.w / 2, y: b.y - b.h / 2, w: b.w, h: b.h };
    });
    grid.cells.forEach((c, i) => {
      const small = c.w < SLOT;
      const label = small ? '◇' : t(slotLabelKey(i)).replace(' ', '\n');
      c.label = this.add(
        scene.add.text(c.x, c.y, label, { fontFamily: FONT, fontSize: small ? '14px' : '10px', color: '#6e5850', align: 'center' }).setOrigin(0.5),
      );
    });
  }

  /**
   * Her carry slots in blocks (see planCarry): one grid for all of them, a title over each block, a stitched
   * divider between blocks, and the backpack's locked row while she has none.
   */
  private addCarry(plan: CarryPlan, x: number, y: number): void {
    const grid = this.addGrid('carry', this.gear.carry, x, y, '', (i) => ({ ...plan.cells[i], w: SLOT, h: SLOT }));
    grid.title?.setVisible(false);
    const w = CARRY_COLS * (SLOT + GAP) - GAP;
    const g = this.add(this.scene.add.graphics());
    g.lineStyle(2, C.panelEdge, 0.8);
    for (const ry of plan.rules) for (let dx = 0; dx < w; dx += 10) g.lineBetween(x + dx, y + ry, x + Math.min(dx + 5, w), y + ry);
    this.heads = plan.heads.map((h) => ({
      part: h.part,
      section: h.section,
      text: this.add(
        this.scene.add.text(x, y + h.y + SEC_TITLE - 8, '', { fontFamily: FONT, fontSize: '16px', color: h.section ? C.text : C.dim }).setOrigin(0, 1),
      ),
    }));
    if (plan.locked !== undefined) this.addLockedRow(x, y + plan.locked);
  }

  /** What the window was laid out for: the carry blocks and the backpack on her figure. */
  private layoutKey(): string {
    return JSON.stringify([this.gear.sections(), this.gear.backpack]);
  }

  /** The backpack's row while she has none: dim, dashed slots and what would open them. */
  private addLockedRow(x: number, y: number): void {
    const g = this.add(this.scene.add.graphics());
    for (let i = 0; i < CARRY_COLS; i++) {
      const cx = x + i * (SLOT + GAP);
      g.fillStyle(C.slot, 0.35).fillRect(cx, y, SLOT, SLOT);
      g.lineStyle(2, C.slotEdge, 0.6);
      for (let d = 0; d < SLOT; d += 8) {
        g.lineBetween(cx + d, y, cx + Math.min(d + 4, SLOT), y);
        g.lineBetween(cx + d, y + SLOT, cx + Math.min(d + 4, SLOT), y + SLOT);
        g.lineBetween(cx, y + d, cx, y + Math.min(d + 4, SLOT));
        g.lineBetween(cx + SLOT, y + d, cx + SLOT, y + Math.min(d + 4, SLOT));
      }
    }
    const wRow = CARRY_COLS * (SLOT + GAP) - GAP;
    this.add(
      this.scene.add
        .text(x + wRow / 2, y + SLOT / 2, t('inv.needPack'), { fontFamily: FONT, fontSize: '14px', color: C.dim, backgroundColor: '#2a1d1fdd', padding: { x: 8, y: 4 } })
        .setOrigin(0.5),
    );
  }

  private add<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    const o = obj as unknown as Phaser.GameObjects.Components.ScrollFactor & Phaser.GameObjects.Components.Depth;
    o.setScrollFactor(0);
    o.setDepth(DEPTH + this.objects.length * 0.001);
    this.objects.push(obj);
    return obj;
  }

  /** A set of slots; `at` gives each slot's top-left (from x, y) and size. */
  private addGrid(kind: GridKind, inv: Inventory, x: number, y: number, titleText: string, at: (i: number) => { x: number; y: number; w: number; h: number }): Grid {
    const title = this.add(this.scene.add.text(x, y - 8, '', { fontFamily: FONT, fontSize: '17px', color: C.text }).setOrigin(0, 1));
    const grid: Grid = { kind, inv, title, titleText, cells: [] };
    for (let i = 0; i < inv.size; i++) {
      const a = at(i);
      const { w, h } = a;
      const cx = x + a.x + w / 2;
      const cy = y + a.y + h / 2;
      const bg = this.add(this.scene.add.rectangle(cx, cy, w, h, C.slot).setStrokeStyle(2, C.slotEdge).setInteractive());
      const strip = this.add(this.scene.add.rectangle(cx, cy + h / 2 - 3, w - 6, 2, 0).setVisible(false));
      // an icon is 32 units at 2 screen pixels per texel: it fills a small slot almost edge to edge
      const icon = this.add(this.scene.add.image(cx, cy - 1, ITEMS_TEXTURE, 0).setScale(ICON_SCALE).setVisible(false));
      const count = this.add(
        this.scene.add
          .text(cx + w / 2 - 3, cy + h / 2 - 3, '', { fontFamily: FONT, fontSize: '13px', color: C.text, stroke: '#0b0d12', strokeThickness: 4 })
          .setOrigin(1, 1),
      );
      const cell: Cell = { grid, index: i, x: cx, y: cy, w, h, bg, strip, icon, count };
      bg.on('pointerover', () => {
        if (this.press?.dragging) return;
        this.cursor = { grid: kind, index: i };
        this.refresh();
      });
      bg.on('pointerdown', (p: Phaser.Input.Pointer) => {
        this.cursor = { grid: kind, index: i };
        this.press = { cell, x: p.x / RENDER_SCALE, y: p.y / RENDER_SCALE, dragging: false };
        this.refresh();
      });
      grid.cells.push(cell);
    }
    this.grids.push(grid);
    return grid;
  }

  private grid(kind: GridKind): Grid | undefined {
    return this.grids.find((g) => g.kind === kind);
  }

  private cell(at: { grid: GridKind; index: number }): Cell | undefined {
    return this.grid(at.grid)?.cells[at.index];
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
      this.refresh(); // light up where it can be worn
    }
    if (press.dragging) this.ghost!.setPosition(x, y);
  }

  private onUp(p: Phaser.Input.Pointer): void {
    const press = this.press;
    this.press = undefined;
    if (!press || this.closed) return;
    if (!press.dragging) {
      this.act(press.cell);
      return;
    }
    this.ghost!.setVisible(false);
    press.cell.icon.setAlpha(1);
    const target = this.cellAt(p.x / RENDER_SCALE, p.y / RENDER_SCALE);
    if (target) {
      this.cursor = { grid: target.grid.kind, index: target.index };
      this.transfer(press.cell, target);
    }
    this.after();
  }

  private cellAt(x: number, y: number): Cell | undefined {
    for (const g of this.grids) for (const c of g.cells) if (Math.abs(x - c.x) <= c.w / 2 + GAP / 2 && Math.abs(y - c.y) <= c.h / 2 + GAP / 2) return c;
    return undefined;
  }

  /** A click or Space on a slot. Search window: send the stack to the other side. Things window: pick up / put down. */
  private act(cell: Cell): void {
    const slot = cell.grid.inv.slots[cell.index];
    if (this.isSearch) {
      if (slot && cell.grid.kind === 'crate') this.take(cell.index);
      else if (slot) this.move(cell.grid.inv, cell.index, this.opts.crate!.inventory);
    } else if (this.held) {
      const from = this.cell(this.held);
      this.held = undefined;
      if (from && from !== cell) this.transfer(from, cell);
    } else if (slot) {
      this.held = { grid: cell.grid.kind, index: cell.index };
    }
    this.after();
  }

  /** Drag-and-drop or a held thing put onto a slot. */
  private transfer(from: Cell, to: Cell): void {
    const r = this.move(from.grid.inv, from.index, to.grid.inv, to.index);
    // taken off and dropped onto a thing that cannot be worn there: it goes to a free slot instead
    if (r.moved === 0 && !r.refused && from.grid.kind === 'worn' && to.grid.kind !== 'worn') this.move(from.grid.inv, from.index, to.grid.inv);
    else if (r.moved === 0 && !r.refused && from !== to && to.grid.inv.slots[to.index]) {
      // a swap that the other thing cannot make (a key into a crate, a pipe onto her head)
      this.say(t(from.grid.kind === 'worn' ? 'inv.notHere' : to.grid.kind === 'crate' || from.grid.kind === 'crate' ? 'inv.keepIt' : 'inv.notHere'));
    }
  }

  /** E in the things window: put on the framed thing, or take it off. */
  private wear(): void {
    if (this.isSearch) return;
    const c = this.cursor;
    const g = this.grid(c.grid);
    const s = g?.inv.slots[c.index];
    if (!g || !s) return;
    this.held = undefined;
    if (g.kind === 'carry' && !itemDef(s.itemId).equip) {
      this.say(t('inv.cantWear'));
      return;
    }
    const before = g.kind === 'worn' ? undefined : s.itemId;
    const r = this.report(this.gear.toggle(g.inv, c.index), g.inv, this.gear.worn);
    if (r.moved > 0 && before) {
      // the frame follows the thing onto her body
      const i = this.gear.worn.slots.findIndex((w) => w?.itemId === before);
      if (i >= 0) this.cursor = { grid: 'worn', index: i };
    }
    this.after();
  }

  /** From the crate to her: a backpack goes on her back if she has none, the rest into her slots. */
  private take(index: number): MoveResult {
    const crate = this.opts.crate!.inventory;
    const before = crate.slots[index] ? { ...crate.slots[index]! } : undefined;
    const r = this.gear.take(crate, index);
    if (r.moved > 0 && before) this.opts.onTaken?.(before.itemId, r.moved);
    return this.report(r, crate, this.gear.carry);
  }

  /** Gear.move + cards + a line for a refusal. */
  private move(from: Inventory, fromIndex: number, to: Inventory, toIndex?: number): MoveResult {
    const crate = this.opts.crate?.inventory;
    const before = from.slots[fromIndex] ? { ...from.slots[fromIndex]! } : undefined;
    const backBefore = toIndex !== undefined && to.slots[toIndex] ? { ...to.slots[toIndex]! } : undefined;
    const r = this.gear.move(from, fromIndex, to, toIndex);
    if (r.moved > 0 && before && crate) {
      if (from === crate && to !== crate) this.opts.onTaken?.(before.itemId, r.moved);
      // a swap brought something from the crate back to her as well
      if (to === crate && from !== crate && backBefore && from.slots[fromIndex]?.itemId === backBefore.itemId) this.opts.onTaken?.(backBefore.itemId, backBefore.count);
    }
    return this.report(r, from, to);
  }

  private report(r: MoveResult, _from: Inventory, to: Inventory): MoveResult {
    if (r.moved > 0) this.opts.onChange?.();
    const crate = this.opts.crate?.inventory;
    if (r.refused === 'bagNotEmpty') this.say(t('inv.bagNotEmpty'));
    else if (r.refused === 'notHere') this.say(t('inv.notHere'));
    else if (r.refused === 'wontFit') this.say(t(to === crate ? 'inv.keepIt' : 'inv.notHere'));
    else if (r.refused === 'full') this.say(t(to === crate ? 'inv.crateFull' : 'inv.full'));
    return r;
  }

  /** E in the search window: everything that fits goes to her. Closes if the crate is empty after it. */
  takeAll(): void {
    const crate = this.opts.crate?.inventory;
    if (!crate) return;
    let full = false;
    for (let i = 0; i < crate.size; i++) {
      if (!crate.slots[i]) continue;
      const before = { ...crate.slots[i]! };
      const r = this.gear.take(crate, i);
      if (r.moved > 0) this.opts.onTaken?.(before.itemId, r.moved);
      if (crate.slots[i]) full = true;
    }
    this.opts.onChange?.();
    this.after();
    if (full) this.say(t('inv.full'));
    else this.close();
  }

  private say(line: string): void {
    this.flash?.destroy();
    const f = (this.flash = this.add(
      this.scene.add.text(GAME_WIDTH / 2, this.frame.y, line, { fontFamily: FONT, fontSize: '15px', color: C.warn, backgroundColor: '#0b0d12ee', padding: { x: 8, y: 4 } }).setOrigin(0.5, 1),
    ));
    f.setPosition(this.frame.x, this.frame.y - this.frame.height / 2 - 6);
    this.scene.tweens.add({ targets: f, alpha: 0, delay: 1200, duration: 400, onComplete: () => f.destroy() });
  }

  /** Called every frame by the scene with the keys pressed this frame. */
  handleKeys(k: PanelKeys): void {
    if (this.closed) return;
    if (k.close) return this.close();
    if (k.takeAll) return this.isSearch ? this.takeAll() : this.wear();
    const dx = (k.right ? 1 : 0) - (k.left ? 1 : 0);
    const dy = (k.down ? 1 : 0) - (k.up ? 1 : 0);
    if (dx || dy) this.moveCursor(dx, dy);
    const cell = this.cell(this.cursor);
    if (k.act && cell) this.act(cell);
  }

  /** Arrows: the nearest slot in that direction, across all grids (the body slots are not a plain grid). */
  private moveCursor(dx: number, dy: number): void {
    const from = this.cell(this.cursor);
    if (!from) return;
    let best: Cell | undefined;
    let bestScore = Infinity;
    for (const g of this.grids) {
      for (const c of g.cells) {
        const ax = c.x - from.x;
        const ay = c.y - from.y;
        const along = ax * dx + ay * dy;
        if (along <= 1) continue;
        const across = Math.abs(dx ? ay : ax);
        const score = along + across * 2.5;
        if (score < bestScore) {
          bestScore = score;
          best = c;
        }
      }
    }
    if (best) this.cursor = { grid: best.grid.kind, index: best.index };
    this.refresh();
  }

  /** After a change: lay the window out again if the backpack changed the carry slots, else just redraw. */
  private after(): void {
    if (this.closed) return;
    if (this.layoutKey() !== this.builtFor) {
      for (const o of this.objects) o.destroy();
      this.objects = [];
      this.grids = [];
      this.heads = [];
      this.flash = undefined;
      const max = this.cursor.grid === 'carry' ? this.gear.carry.size - 1 : Infinity;
      this.cursor = { ...this.cursor, index: Math.min(this.cursor.index, max) };
      this.build();
      this.objects[0] && (this.objects[0] as Phaser.GameObjects.Rectangle).setAlpha(0.6);
      return;
    }
    this.refresh();
  }

  /** Redraws every slot from the inventories (they are the truth; this is only a view). */
  refresh(): void {
    const carry = this.gear.carry;
    for (const h of this.heads) {
      const sec = h.section;
      const used = sec ? carry.slots.slice(sec.start, sec.start + sec.size).filter((s) => s !== null).length : 0;
      h.text.setText(t(`inv.part.${h.part}`) + (sec ? `  ${used}/${sec.size}` : ''));
    }
    // the thing being looked at, carried in hand or dragged: the body slots where it can be worn light up
    const fits = new Set(this.focusItem() ? this.gear.placesFor(this.focusItem()!) : []);
    const right = this.gear.worn.slots[HAND_RIGHT];
    const bothHands = right && twoHanded(itemDef(right.itemId)) ? right : undefined;
    for (const g of this.grids) {
      g.title?.setText(g.titleText);
      for (const c of g.cells) {
        const s = g.inv.slots[c.index];
        const def = s ? itemDef(s.itemId) : undefined;
        // the left hand while the shovel takes both: a faint copy of it
        const echo = g.kind === 'worn' && c.index === HAND_LEFT && !s ? bothHands : undefined;
        c.icon.setVisible(!!s || !!echo);
        c.label?.setVisible(!s && !echo);
        if (s || echo) c.icon.setFrame(iconFrame((s ?? echo)!.itemId));
        const held = this.held?.grid === g.kind && this.held.index === c.index;
        if (!this.press?.dragging || this.press.cell !== c) c.icon.setAlpha(echo ? 0.3 : held ? 0.45 : 1);
        c.count.setText(s && s.count > 1 ? String(s.count) : '');
        const strip = def ? stripColor(def) : undefined;
        c.strip.setVisible(strip !== undefined).setFillStyle(strip ?? 0, 0.9);
        const rare = def?.rarity === 'rare';
        const lit = g.kind === 'worn' && fits.has(c.index);
        const edge = lit ? C.fits : rare ? RARE : g.kind === 'worn' ? C.wornEdge : C.slotEdge;
        c.bg.setStrokeStyle(lit ? 3 : 2, edge, rare && !lit ? 0.9 : 1).setFillStyle(lit ? C.fitsFill : rare ? 0x2b2117 : C.slot);
      }
    }
    const cell = this.cell(this.cursor) ?? this.grids.find((g) => g.cells.length)!.cells[0];
    this.cursor = { grid: cell.grid.kind, index: cell.index };
    this.frame.setPosition(cell.x, cell.y).setSize(cell.w + 6, cell.h + 6).setStrokeStyle(3, this.held ? 0xec8a4a : C.cursor);
    const s = cell.grid.inv.slots[cell.index];
    if (s) {
      const def = itemDef(s.itemId);
      this.name.setText(def.name + (s.count > 1 ? `  ×${s.count}` : '')).setColor(def.rarity === 'rare' ? hex(RARE) : C.text);
      const kinds = [def.equip ? t('item.kind.gear') : '', def.rarity === 'rare' ? t('item.rare') : ''].filter(Boolean);
      // a story thing gets its plate under the name; the description moves down under it
      this.questTag.setVisible(!!def.quest).setY(this.name.y + this.name.height + 6);
      this.desc.setY(this.name.y + this.name.height + 6 + (def.quest ? this.questTag.height + 8 : 3));
      this.desc.setText((kinds.length ? kinds.join(' · ') + '\n' : '') + (def.desc ?? ''));
      this.showStats(itemStats(def));
    } else {
      this.questTag.setVisible(false);
      this.desc.setY(this.name.y + 28);
      this.name.setText(cell.grid.kind === 'worn' ? capital(t(slotLabelKey(cell.index))) : '');
      const busy = cell.grid.kind === 'worn' && cell.index === HAND_LEFT ? bothHands : undefined;
      this.desc.setText(
        busy ? t('inv.handBusy').split('{name}').join(itemDef(busy.itemId).name) : this.isSearch ? '' : t(cell.grid.kind === 'worn' ? 'inv.emptyWorn' : 'inv.emptySlot'),
      );
      this.showStats([]);
    }
  }

  /** The thing the player is about to put somewhere: dragged, held, or under the frame (not one she wears). */
  private focusItem(): string | undefined {
    if (this.press?.dragging) return this.press.cell.grid.inv.slots[this.press.cell.index]?.itemId;
    const at = this.held ?? (this.cursor.grid !== 'worn' ? this.cursor : undefined);
    return at ? this.grid(at.grid)?.inv.slots[at.index]?.itemId : undefined;
  }

  /** The stat lines under the description, after a thin divider; hidden when the thing gives nothing. */
  private showStats(stats: [string, StatTone][]): void {
    const g = this.statRule.clear();
    let y = this.desc.y + this.desc.height + 10;
    if (stats.length) {
      g.lineStyle(2, C.slotEdge, 1).lineBetween(this.desc.x, y, this.desc.x + Math.min(this.statWidth, 200), y);
      y += 10;
    }
    this.statLines.forEach((line, i) => {
      const st = stats[i];
      line.setVisible(!!st).setY(y);
      if (!st) return;
      line.setText(st[0]).setColor(st[1] === 'info' ? C.info : st[1] ? C.good : C.warn);
      y += line.height + 6;
    });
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

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
