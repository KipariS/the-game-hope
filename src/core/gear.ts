// What she wears and how much she can carry. Pure logic, no Phaser.
//
// She always has BASE_CARRY slots (her pockets). A backpack on her back adds its `bagSlots`, and so does a bag
// on her shoulder: the carry slots are laid out pockets → backpack → bag (see `sections`). Her body has nine
// places for gear: head, torso, legs, two trinkets, the backpack, two hands and a bag.
import { Inventory, moveStack, type InventoryData } from './inventory';
import type { EquipSlot, ItemDef, Slot } from './types';

/** Slots she has without a backpack. */
export const BASE_CARRY = 6;

/**
 * Her body, slot by slot (the order of `Gear.worn.slots`). New places go at the end, so older saves keep theirs.
 * The hands: 6 = right hand, 7 = left hand. 8 = a bag (on the shoulder or the belt): it can add carry slots too.
 */
export const EQUIP_SLOTS: readonly EquipSlot[] = ['head', 'torso', 'legs', 'trinket', 'trinket', 'backpack', 'hand', 'hand', 'bag'];

/** The hands: a two-handed thing (the shovel) is worn in the right hand and keeps the left one busy. */
export const HAND_RIGHT = EQUIP_SLOTS.indexOf('hand');
export const HAND_LEFT = EQUIP_SLOTS.lastIndexOf('hand');

/** Takes both hands (the shovel). */
export const twoHanded = (def: ItemDef | undefined): boolean => def?.equip === 'hand' && def.hands === 2;

/**
 * Her carry slots come in parts, one after the other: her pockets (always), the backpack's slots (while she
 * wears one), the bag's slots (while she wears one). The window draws each part as its own block.
 */
export type CarryPart = 'pockets' | 'pack' | 'bag';

export interface CarrySection {
  part: CarryPart;
  /** The first carry slot of this part. */
  start: number;
  size: number;
}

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
    this.worn = new Inventory(this.defs, EQUIP_SLOTS.length, {
      accepts: (d, i) => d.equip === EQUIP_SLOTS[i] && !(i === HAND_LEFT && twoHanded(d)),
    });
  }

  /** Carry slots that the things she wears give her. */
  capacity(): number {
    return this.sections().reduce((n, s) => n + s.size, 0);
  }

  /** Her carry slots, part by part: pockets, then the backpack's, then the bag's (only the parts she has). */
  sections(): CarrySection[] {
    const out: CarrySection[] = [{ part: 'pockets', start: 0, size: BASE_CARRY }];
    let start = BASE_CARRY;
    for (const [part, slot] of [['pack', 'backpack'], ['bag', 'bag']] as const) {
      const worn = this.worn.slots[EQUIP_SLOTS.indexOf(slot)];
      const size = worn ? (this.defs.get(worn.itemId)?.bagSlots ?? 0) : 0;
      if (size <= 0) continue;
      out.push({ part, start, size });
      start += size;
    }
    return out;
  }

  /** Which part a carry slot belongs to. */
  partOf(index: number): CarryPart | undefined {
    return this.sections().find((s) => index >= s.start && index < s.start + s.size)?.part;
  }

  /** The bag on her shoulder, if any (its id). */
  get bag(): string | undefined {
    return this.worn.slots[EQUIP_SLOTS.indexOf('bag')]?.itemId;
  }

  /** Holds it in her hands (the shovel must be in her hands to dig). */
  inHands(itemId: string): boolean {
    return this.worn.slots[HAND_RIGHT]?.itemId === itemId || this.worn.slots[HAND_LEFT]?.itemId === itemId;
  }

  /** Body slots where this thing can go: both hands light up for a two-handed thing. */
  placesFor(itemId: string): number[] {
    const def = this.defs.get(itemId);
    if (!def?.equip) return [];
    if (twoHanded(def)) return [HAND_RIGHT, HAND_LEFT];
    return EQUIP_SLOTS.flatMap((slot, i) => (slot === def.equip ? [i] : []));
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
    const def = this.defs.get(src.itemId);
    // a two-handed thing dropped onto the left hand goes into the right one (it takes both anyway)
    if (to === this.worn && toIndex === HAND_LEFT && twoHanded(def)) toIndex = HAND_RIGHT;
    if (toIndex !== undefined ? !to.canHold(src.itemId, toIndex) : !to.canHold(src.itemId)) {
      return { moved: 0, refused: to === this.worn ? 'notHere' : 'wontFit' };
    }
    const snapshot = [from, to, this.carry, this.worn].map((inv) => [inv, inv.slots.map((s) => (s ? { ...s } : null))] as const);
    const restore = () => {
      for (const [inv, slots] of snapshot) {
        inv.slots.length = slots.length;
        slots.forEach((s, i) => (inv.slots[i] = s));
      }
    };
    const before = this.sections();
    const moved = moveStack(from, fromIndex, to, toIndex);
    if (moved === 0) return { moved: 0, refused: toIndex === undefined ? 'full' : undefined };
    // both hands busy with a two-handed thing and something else: the other thing goes into her slots
    const right = this.worn.slots[HAND_RIGHT];
    const leftHand = this.worn.slots[HAND_LEFT];
    if (right && leftHand && twoHanded(this.defs.get(right.itemId))) {
      const bump = to === this.worn && toIndex === HAND_LEFT ? HAND_RIGHT : HAND_LEFT;
      const s = this.worn.slots[bump]!;
      if (this.carry.add(s.itemId, s.count) > 0) {
        restore();
        return { moved: 0, refused: 'full' };
      }
      this.worn.slots[bump] = null;
    }
    if (this.relayout(before)) return { moved };
    // the backpack came off but its things do not fit in her pockets: put everything back
    restore();
    return { moved: 0, refused: 'bagNotEmpty' };
  }

  /**
   * Lays her carry slots out again after the backpack or the bag came on or off: each part keeps its things in
   * the same places, the things of a part that went away move into free slots of the others (pockets first).
   * Returns false (and changes nothing) if they do not fit.
   */
  private relayout(before: CarrySection[]): boolean {
    const after = this.sections();
    const same = after.length === before.length && after.every((a, i) => a.part === before[i].part && a.size === before[i].size);
    if (same) return true;
    const old = this.carry.slots;
    const next: (Slot | null)[] = Array.from({ length: after.reduce((n, a) => n + a.size, 0) }, () => null);
    const left: Slot[] = [];
    for (const b of before) {
      const a = after.find((x) => x.part === b.part);
      for (let k = 0; k < b.size; k++) {
        const s = old[b.start + k];
        if (!s) continue;
        if (a && k < a.size) next[a.start + k] = { ...s };
        else left.push({ ...s });
      }
    }
    for (const s of left) {
      const max = this.defs.get(s.itemId)?.maxStack ?? 1;
      for (const k of next) {
        if (s.count === 0) break;
        if (k && k.itemId === s.itemId && k.count < max) {
          const put = Math.min(max - k.count, s.count);
          k.count += put;
          s.count -= put;
        }
      }
      for (let i = 0; i < next.length && s.count > 0; i++) {
        if (next[i] === null) {
          next[i] = { ...s };
          s.count = 0;
        }
      }
      if (s.count > 0) return false;
    }
    old.length = next.length;
    next.forEach((s, i) => (old[i] = s));
    return true;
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
    const places = EQUIP_SLOTS.flatMap((slot, i) => (slot === def.equip && !(i === HAND_LEFT && twoHanded(def)) ? [i] : []));
    const free = places.find((i) => this.worn.slots[i] === null);
    return this.move(inv, index, this.worn, free ?? places[0]);
  }

  /** A free place on her body for this thing (-1: it is not gear, or its places are taken). */
  freePlace(itemId: string): number {
    const def = this.defs.get(itemId);
    return def?.equip ? EQUIP_SLOTS.findIndex((slot, k) => slot === def.equip && this.worn.canHold(def.id, k) && this.worn.slots[k] === null) : -1;
  }

  /** Takes a stack from a crate into her carry slots. Gear is not put on by itself: the player does that (Ваня). */
  take(from: Inventory, index: number): MoveResult {
    return this.move(from, index, this.carry);
  }

  /** A thing picked up in the world goes into her carry slots (gear too: she puts it on herself). */
  pickUp(itemId: string): 'carried' | 'full' {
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
