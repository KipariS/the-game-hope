// Pure game logic: no Phaser imports here, so it can be unit-tested and reused anywhere.
import type { ItemDef, Slot } from './types';

export const DEFAULT_SLOTS = 12;

export class Inventory {
  readonly slots: (Slot | null)[];
  private readonly defs: Map<string, ItemDef>;

  constructor(defs: readonly ItemDef[], size = DEFAULT_SLOTS) {
    this.defs = new Map(defs.map((d) => [d.id, d]));
    this.slots = Array.from({ length: size }, () => null);
  }

  /** Adds items, filling existing stacks first. Returns how many did NOT fit. */
  add(itemId: string, count: number): number {
    const def = this.defs.get(itemId);
    if (!def) throw new Error(`Unknown item: ${itemId}`);
    let left = count;
    for (const slot of this.slots) {
      if (left === 0) break;
      if (slot && slot.itemId === itemId && slot.count < def.maxStack) {
        const put = Math.min(def.maxStack - slot.count, left);
        slot.count += put;
        left -= put;
      }
    }
    for (let i = 0; i < this.slots.length && left > 0; i++) {
      if (this.slots[i] === null) {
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
}
