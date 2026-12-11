import { describe, expect, it } from 'vitest';
import { Inventory } from './inventory';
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
