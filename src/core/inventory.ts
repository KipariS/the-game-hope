// Pure game logic: no Phaser imports here, so it can be unit-tested and reused anywhere.
import type { ItemDef, Slot } from './types';

export const DEFAULT_SLOTS = 12;

/** What goes into a save file: only plain data. */
export interface InventoryData {
  slots: (Slot | null)[];
}

export interface InventoryOptions {
  /**
   * Which items this inventory takes, and in which slot. A crate does not take story items (the key stays
   * with her); her body takes a cap only on the head (`index` = the slot).
   */
  accepts?: (def: ItemDef, index: number) => boolean;
}

/** A row of slots holding stacks of items: what she carries, what she wears, or the inside of a crate. */
export class Inventory {
  /** The array itself stays the same; `resize` changes its length (a backpack put on or taken off). */
  readonly slots: (Slot | null)[];
  private readonly defs: Map<string, ItemDef>;
  private readonly accepts: (def: ItemDef, index: number) => boolean;

  constructor(defs: readonly ItemDef[] | Map<string, ItemDef>, size = DEFAULT_SLOTS, options: InventoryOptions = {}) {
    this.defs = defs instanceof Map ? defs : new Map(defs.map((d) => [d.id, d]));
    this.slots = Array.from({ length: size }, () => null);
    this.accepts = options.accepts ?? (() => true);
  }

  get size(): number {
    return this.slots.length;
  }

  def(itemId: string): ItemDef {
    const def = this.defs.get(itemId);
    if (!def) throw new Error(`Unknown item: ${itemId}`);
    return def;
  }

  /** Without `index`: whether any slot of it takes this item. With: whether that slot does. */
  canHold(itemId: string, index?: number): boolean {
    const def = this.def(itemId);
    if (index !== undefined) return this.accepts(def, index);
    return this.slots.some((_, i) => this.accepts(def, i));
  }

  /** How many of this item would fit right now (in existing stacks and empty slots). */
  room(itemId: string): number {
    const def = this.def(itemId);
    return this.slots.reduce(
      (sum, s, i) => sum + (!this.accepts(def, i) ? 0 : s === null ? def.maxStack : s.itemId === itemId ? def.maxStack - s.count : 0),
      0,
    );
  }

  /** Adds items, filling existing stacks first. Returns how many did NOT fit. */
  add(itemId: string, count: number): number {
    const def = this.def(itemId);
    let left = count;
    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i];
      if (left === 0) break;
      if (slot && slot.itemId === itemId && slot.count < def.maxStack && this.accepts(def, i)) {
        const put = Math.min(def.maxStack - slot.count, left);
        slot.count += put;
        left -= put;
      }
    }
    for (let i = 0; i < this.slots.length && left > 0; i++) {
      if (this.slots[i] === null && this.accepts(def, i)) {
        const put = Math.min(def.maxStack, left);
        this.slots[i] = { itemId, count: put };
        left -= put;
      }
    }
    return left;
  }

  count(itemId: string): number {
    return this.slots.reduce((sum, s) => sum + (s?.itemId === itemId ? s.count : 0), 0);
  }

  has(itemId: string): boolean {
    return this.count(itemId) > 0;
  }

  /** Removes items if there are enough. Returns false and changes nothing otherwise. */
  remove(itemId: string, count: number): boolean {
    if (this.count(itemId) < count) return false;
    let left = count;
    for (let i = this.slots.length - 1; i >= 0 && left > 0; i--) {
      const slot = this.slots[i];
      if (slot?.itemId !== itemId) continue;
      const take = Math.min(slot.count, left);
      slot.count -= take;
      left -= take;
      if (slot.count === 0) this.slots[i] = null;
    }
    return true;
  }

  get freeSlots(): number {
    return this.slots.filter((s) => s === null).length;
  }

  get usedSlots(): number {
    return this.size - this.freeSlots;
  }

  get isEmpty(): boolean {
    return this.freeSlots === this.size;
  }

  /** Total count of items per category (for the resource counters in the backpack). */
  totals(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const s of this.slots) if (s) out[this.def(s.itemId).category] = (out[this.def(s.itemId).category] ?? 0) + s.count;
    return out;
  }

  /**
   * Changes the number of slots (she put on or took off a backpack). Growing adds empty slots at the end.
   * Shrinking moves things from the slots that go away into free slots that stay (stacks of the same item
   * merge first). If they do not fit, nothing changes and it returns false.
   */
  resize(size: number): boolean {
    if (size >= this.slots.length) {
      while (this.slots.length < size) this.slots.push(null);
      return true;
    }
    const keep = this.slots.slice(0, size).map((s) => (s ? { ...s } : null));
    for (const s of this.slots.slice(size)) {
      if (!s) continue;
      const max = this.def(s.itemId).maxStack;
      let left = s.count;
      for (const k of keep) {
        if (left === 0) break;
        if (k && k.itemId === s.itemId && k.count < max) {
          const put = Math.min(max - k.count, left);
          k.count += put;
          left -= put;
        }
      }
      for (let i = 0; i < keep.length && left > 0; i++) {
        if (keep[i] === null) {
          const put = Math.min(max, left);
          keep[i] = { itemId: s.itemId, count: put };
          left -= put;
        }
      }
      if (left > 0) return false;
    }
    this.slots.length = size;
    keep.forEach((s, i) => (this.slots[i] = s));
    return true;
  }

  toJSON(): InventoryData {
    return { slots: this.slots.map((s) => (s ? { ...s } : null)) };
  }

  /** Restores slots from a save. Unknown items (removed from the game since) and broken slots are dropped. */
  load(data: InventoryData | undefined): this {
    this.slots.fill(null);
    const src = data?.slots ?? [];
    for (let i = 0; i < Math.min(src.length, this.size); i++) {
      const s = src[i];
      if (!s || !this.defs.has(s.itemId) || !(s.count > 0) || !this.accepts(this.def(s.itemId), i)) continue;
      this.slots[i] = { itemId: s.itemId, count: Math.min(Math.floor(s.count), this.def(s.itemId).maxStack) };
    }
    return this;
  }
}

/**
 * Moves the stack in `from[fromIndex]` into `to`.
 * - No `toIndex`: like picking it up — fills stacks and free slots of `to`; whatever does not fit stays.
 * - With `toIndex` (dragged onto a slot): an empty slot takes it, the same item merges, a different item swaps places.
 * `from` and `to` may be the same inventory (rearranging the backpack).
 * Returns how many items moved (for a swap: the size of the moved stack), 0 if nothing changed.
 */
export function moveStack(from: Inventory, fromIndex: number, to: Inventory, toIndex?: number): number {
  const src = from.slots[fromIndex];
  if (!src) return 0;
  if (toIndex === undefined) {
    if (from === to) return 0;
    const left = to.add(src.itemId, src.count);
    const moved = src.count - left;
    if (left === 0) from.slots[fromIndex] = null;
    else src.count = left;
    return moved;
  }
  if (from === to && fromIndex === toIndex) return 0;
  if (!to.canHold(src.itemId, toIndex)) return 0;
  const dst = to.slots[toIndex];
  if (!dst) {
    to.slots[toIndex] = src;
    from.slots[fromIndex] = null;
    return src.count;
  }
  if (dst.itemId === src.itemId) {
    const max = to.def(dst.itemId).maxStack;
    const put = Math.min(max - dst.count, src.count);
    if (put <= 0) {
      // the target stack is full: swap the two stacks instead (only matters for uneven stacks)
      if (src.count === dst.count) return 0;
      from.slots[fromIndex] = dst;
      to.slots[toIndex] = src;
      return src.count;
    }
    dst.count += put;
    src.count -= put;
    if (src.count === 0) from.slots[fromIndex] = null;
    return put;
  }
  // a different item: swap, if the other one may go back where this one came from
  if (!from.canHold(dst.itemId, fromIndex)) return 0;
  from.slots[fromIndex] = dst;
  to.slots[toIndex] = src;
  return src.count;
}
