import { describe, expect, it } from 'vitest';
import { Inventory, moveStack } from './inventory';
import type { ItemDef } from './types';

const defs: ItemDef[] = [
  { id: 'pipe', name: 'Pipe', category: 'scrap', maxStack: 10 },
  { id: 'medkit', name: 'Medkit', category: 'valuable', maxStack: 3 },
];

describe('Inventory', () => {
  it('starts with 12 empty slots', () => {
    expect(new Inventory(defs).freeSlots).toBe(12);
  });

  it('stacks items up to maxStack, then uses a new slot', () => {
    const inv = new Inventory(defs);
    expect(inv.add('medkit', 5)).toBe(0);
    expect(inv.count('medkit')).toBe(5);
    expect(inv.freeSlots).toBe(10);
  });

  it('returns what did not fit when full', () => {
    const inv = new Inventory(defs, 2);
    expect(inv.add('medkit', 8)).toBe(2);
    expect(inv.count('medkit')).toBe(6);
  });

  it('removes only when there is enough', () => {
    const inv = new Inventory(defs);
    inv.add('pipe', 4);
    expect(inv.remove('pipe', 5)).toBe(false);
    expect(inv.count('pipe')).toBe(4);
    expect(inv.remove('pipe', 4)).toBe(true);
    expect(inv.freeSlots).toBe(12);
  });

  it('rejects unknown items', () => {
    expect(() => new Inventory(defs).add('nope', 1)).toThrow();
  });
});

describe('moveStack', () => {
  const all: ItemDef[] = [...defs, { id: 'key', name: 'Key', category: 'quest', maxStack: 1 }];
  const crate = () => new Inventory(all, 6, { accepts: (d) => d.category !== 'quest' });

  it('takes a whole stack from a crate into the backpack', () => {
    const box = crate();
    const bag = new Inventory(all);
    box.add('pipe', 4);
    expect(moveStack(box, 0, bag)).toBe(4);
    expect(box.isEmpty).toBe(true);
    expect(bag.count('pipe')).toBe(4);
  });

  it('leaves what does not fit in the crate', () => {
    const box = crate();
    const bag = new Inventory(all, 1);
    bag.add('pipe', 8);
    box.add('pipe', 5);
    expect(moveStack(box, 0, bag)).toBe(2);
    expect(box.count('pipe')).toBe(3);
  });

  it('drops onto an empty slot, merges the same item and swaps a different one', () => {
    const bag = new Inventory(all);
    bag.add('pipe', 3);
    bag.slots[5] = { itemId: 'pipe', count: 9 };
    bag.slots[2] = { itemId: 'medkit', count: 1 };
    expect(moveStack(bag, 0, bag, 7)).toBe(3); // empty slot
    expect(bag.slots[7]).toEqual({ itemId: 'pipe', count: 3 });
    expect(moveStack(bag, 7, bag, 5)).toBe(1); // merge up to 10
    expect(bag.slots[5]!.count).toBe(10);
    expect(bag.slots[7]!.count).toBe(2);
    expect(moveStack(bag, 2, bag, 7)).toBe(1); // swap
    expect(bag.slots[7]!.itemId).toBe('medkit');
    expect(bag.slots[2]!.itemId).toBe('pipe');
  });

  it('never puts a story item into a crate, not even by swapping', () => {
    const box = crate();
    const bag = new Inventory(all);
    bag.add('key', 1);
    box.add('pipe', 1);
    expect(moveStack(bag, 0, box)).toBe(0);
    expect(moveStack(bag, 0, box, 3)).toBe(0);
    expect(moveStack(box, 0, bag, 0)).toBe(0); // would send the key into the crate
    expect(bag.count('key')).toBe(1);
  });

  it('saves and loads, dropping unknown items', () => {
    const bag = new Inventory(all);
    bag.add('pipe', 12);
    bag.add('medkit', 1);
    const data = JSON.parse(JSON.stringify(bag.toJSON()));
    data.slots[5] = { itemId: 'removed_item', count: 2 };
    const back = new Inventory(all).load(data);
    expect(back.count('pipe')).toBe(12);
    expect(back.count('medkit')).toBe(1);
    expect(back.usedSlots).toBe(3);
    expect(back.totals()).toEqual({ scrap: 12, valuable: 1 });
  });
});

describe('Inventory.resize', () => {
  const all: ItemDef[] = [
    { id: 'a', name: 'A', category: 'scrap', maxStack: 5 },
    { id: 'b', name: 'B', category: 'scrap', maxStack: 1 },
  ];
  it('grows with empty slots and shrinks by moving things into free slots, merging stacks first', () => {
    const inv = new Inventory(all, 4);
    inv.slots[0] = { itemId: 'a', count: 2 };
    inv.slots[3] = { itemId: 'a', count: 2 };
    expect(inv.resize(6)).toBe(true);
    expect(inv.size).toBe(6);
    inv.slots[5] = { itemId: 'b', count: 1 };
    expect(inv.resize(2)).toBe(true);
    expect(inv.toJSON().slots).toEqual([{ itemId: 'a', count: 4 }, { itemId: 'b', count: 1 }]);
  });
  it('refuses to shrink when things would not fit, and changes nothing', () => {
    const inv = new Inventory(all, 3);
    for (let i = 0; i < 3; i++) inv.slots[i] = { itemId: 'b', count: 1 };
    expect(inv.resize(2)).toBe(false);
    expect(inv.size).toBe(3);
    expect(inv.usedSlots).toBe(3);
  });
});
