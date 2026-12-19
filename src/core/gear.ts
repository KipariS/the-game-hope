// What she wears and how much she can carry. Pure logic, no Phaser.
//
// She always has BASE_CARRY slots (pockets, hands, a bag on the belt). A backpack on her back adds its
// `bagSlots`. Her body has eight places for gear: head, torso, legs, two trinkets, the backpack and two hands.
import { Inventory, moveStack, type InventoryData } from './inventory';
import type { EquipSlot, ItemDef } from './types';

/** Slots she has without a backpack. */
export const BASE_CARRY = 6;

/**
 * Her body, slot by slot (the order of `Gear.worn.slots`). New places go at the end, so older saves keep theirs.
 * The hands: 6 = right hand, 7 = left hand.
 */
export const EQUIP_SLOTS: readonly EquipSlot[] = ['head', 'torso', 'legs', 'trinket', 'trinket', 'backpack', 'hand', 'hand'];

/** A name for one body slot: the two hands are told apart ("правая рука" / "левая рука"). */
export function slotLabelKey(index: number): string {
  const slot = EQUIP_SLOTS[index];
  if (slot === 'hand') return index === EQUIP_SLOTS.indexOf('hand') ? 'inv.slot.handRight' : 'inv.slot.handLeft';
  return `inv.slot.${slot}`;
}

/** Why a move did not happen (the window shows a line for it). */
export type MoveRefusal = 'wontFit' | 'notHere' | 'bagNotEmpty' | 'full';

export interface MoveResult {
  moved: number;
  refused?: MoveRefusal;
}

export interface GearData {
  carry: InventoryData;
  worn: InventoryData;
}

/** What she carries (`carry`) and what she wears (`worn`), kept in step: the backpack decides the carry size. */
export class Gear {
  readonly carry: Inventory;
  readonly worn: Inventory;
  private readonly defs: Map<string, ItemDef>;

  constructor(defs: readonly ItemDef[] | Map<string, ItemDef>) {
    this.defs = defs instanceof Map ? defs : new Map(defs.map((d) => [d.id, d]));
    this.carry = new Inventory(this.defs, BASE_CARRY);
    this.worn = new Inventory(this.defs, EQUIP_SLOTS.length, { accepts: (d, i) => d.equip === EQUIP_SLOTS[i] });
  }

  /** Carry slots that the things she wears give her. */
  capacity(): number {
    return BASE_CARRY + this.worn.slots.reduce((n, s) => n + (s ? (this.defs.get(s.itemId)?.bagSlots ?? 0) : 0), 0);
  }

  /** The backpack on her back, if any (its id). */
  get backpack(): string | undefined {
    return this.worn.slots[EQUIP_SLOTS.indexOf('backpack')]?.itemId;
  }

  /** Has it with her: carried or worn. */
  has(itemId: string): boolean {
    return this.carry.has(itemId) || this.worn.has(itemId);
  }

  /**
   * Moves a stack between any two inventories (hers, her body, a crate) like `moveStack`, and keeps the carry
   * size in step with the backpack. Taking a full backpack off is refused if its things have nowhere to go.
   */
  move(from: Inventory, fromIndex: number, to: Inventory, toIndex?: number): MoveResult {
    const src = from.slots[fromIndex];
    if (!src) return { moved: 0 };
    if (toIndex !== undefined ? !to.canHold(src.itemId, toIndex) : !to.canHold(src.itemId)) {
      return { moved: 0, refused: to === this.worn ? 'notHere' : 'wontFit' };
    }
    const snapshot = [from, to, this.carry, this.worn].map((inv) => [inv, inv.slots.map((s) => (s ? { ...s } : null))] as const);
    const moved = moveStack(from, fromIndex, to, toIndex);
    if (moved === 0) return { moved: 0, refused: toIndex === undefined ? 'full' : undefined };
    if (this.carry.resize(this.capacity())) return { moved };
    // the backpack came off but its things do not fit in her pockets: put everything back
    for (const [inv, slots] of snapshot) {
      inv.slots.length = slots.length;
      slots.forEach((s, i) => (inv.slots[i] = s));
    }
    return { moved: 0, refused: 'bagNotEmpty' };
  }

  /**
   * Puts on the thing in `carry[index]` (a free place of its kind first, otherwise swaps with what is worn there),
   * or takes off the thing in `worn[index]` into her carry slots.
   */
  toggle(inv: Inventory, index: number): MoveResult {
    const s = inv.slots[index];
    if (!s) return { moved: 0 };
    if (inv === this.worn) return this.move(this.worn, index, this.carry);
    const def = this.defs.get(s.itemId);
    if (!def?.equip) return { moved: 0, refused: 'notHere' };
    const places = EQUIP_SLOTS.flatMap((slot, i) => (slot === def.equip ? [i] : []));
    const free = places.find((i) => this.worn.slots[i] === null);
    return this.move(inv, index, this.worn, free ?? places[0]);
  }

  /** A free place on her body for this thing (-1: it is not gear, or its places are taken). */
  freePlace(itemId: string): number {
    const def = this.defs.get(itemId);
    return def?.equip ? EQUIP_SLOTS.findIndex((slot, k) => slot === def.equip && this.worn.slots[k] === null) : -1;
  }

  /**
   * Takes a stack from a crate: gear goes straight onto her body if its place is free (a backpack found in a
   * crate is put on at once), everything else into her carry slots.
   */
  take(from: Inventory, index: number): MoveResult {
    const s = from.slots[index];
    if (!s) return { moved: 0 };
    const place = this.freePlace(s.itemId);
    return place >= 0 ? this.move(from, index, this.worn, place) : this.move(from, index, this.carry);
  }

  /** A thing picked up in the world: worn at once if it is gear and its place is free, else carried. */
  pickUp(itemId: string): 'worn' | 'carried' | 'full' {
    const def = this.defs.get(itemId);
    if (def?.equip) {
      const i = this.freePlace(itemId);
      if (i >= 0) {
        this.worn.slots[i] = { itemId, count: 1 };
        this.carry.resize(this.capacity());
        return 'worn';
      }
    }
    return this.carry.add(itemId, 1) === 0 ? 'carried' : 'full';
  }

  toJSON(): GearData {
    return { carry: this.carry.toJSON(), worn: this.worn.toJSON() };
  }

  /** Worn things first: they decide how many carry slots there are to fill. */
  load(data: Partial<GearData> | undefined): void {
    this.worn.load(data?.worn);
    this.carry.slots.fill(null);
    this.carry.resize(this.capacity());
    this.carry.load(data?.carry);
  }
}
