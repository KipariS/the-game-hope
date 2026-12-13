import { describe, expect, it } from 'vitest';
import { Containers, rollLoot, seededRng, type LootTable } from './loot';
import type { ItemDef } from './types';

const defs: ItemDef[] = [
  { id: 'plank', name: 'Plank', category: 'scrap', maxStack: 10 },
  { id: 'wires', name: 'Wires', category: 'parts', maxStack: 5 },
  { id: 'tube', name: 'Tube', category: 'parts', maxStack: 3, rarity: 'rare' },
];
const table: LootTable = {
  always: [{ item: 'plank', count: [2, 3] }],
  rolls: [1, 3],
  pool: [
    { item: 'wires', count: 1, weight: 9 },
    { item: 'tube', count: 1, weight: 1 },
  ],
};

describe('rollLoot', () => {
  it('always has the guaranteed items and stays within the ranges', () => {
    for (let seed = 1; seed < 200; seed++) {
      const loot = rollLoot(table, seededRng(seed));
      const plank = loot.find((s) => s.itemId === 'plank')!;
      expect(plank.count).toBeGreaterThanOrEqual(2);
      expect(plank.count).toBeLessThanOrEqual(3);
      const extra = loot.filter((s) => s.itemId !== 'plank').reduce((n, s) => n + s.count, 0);
      expect(extra).toBeGreaterThanOrEqual(1);
      expect(extra).toBeLessThanOrEqual(3);
    }
  });

  it('follows the weights: rare things are rare', () => {
    let tubes = 0;
    let wires = 0;
    const rng = seededRng(7);
    for (let i = 0; i < 2000; i++)
      for (const s of rollLoot({ rolls: 1, pool: table.pool }, rng)) s.itemId === 'tube' ? tubes++ : wires++;
    expect(tubes / (tubes + wires)).toBeGreaterThan(0.05);
    expect(tubes / (tubes + wires)).toBeLessThan(0.15);
  });

  it('is repeatable with the same seed', () => {
    expect(rollLoot(table, seededRng(42))).toEqual(rollLoot(table, seededRng(42)));
  });
});

describe('Containers', () => {
  it('fills a crate on the first search only, then works as a stash', () => {
    const all = new Containers(defs);
    const crate = all.add('box', table);
    expect(crate.inventory.isEmpty).toBe(true);
    crate.search(seededRng(1));
    const first = JSON.stringify(crate.inventory.toJSON());
    crate.inventory.slots.fill(null);
    crate.search(seededRng(2));
    expect(crate.inventory.isEmpty).toBe(true);
    expect(first).not.toBe(JSON.stringify(crate.inventory.toJSON()));
  });

  it('saves and restores searched state and contents', () => {
    const a = new Containers(defs);
    a.add('box', table).search(seededRng(3));
    a.add('other', table);
    const saved = JSON.parse(JSON.stringify(a.toJSON()));
    const b = new Containers(defs);
    b.add('box', table);
    b.add('other', table);
    b.load(saved);
    expect(b.get('box')!.searched).toBe(true);
    expect(b.get('box')!.inventory.toJSON()).toEqual(a.get('box')!.inventory.toJSON());
    expect(b.get('other')!.searched).toBe(false);
  });
});

describe('LootState', () => {
  it('round-trips the backpack and crates through JSON', async () => {
    const { LootState } = await import('./loot');
    const a = new LootState(defs);
    a.containers.add('box', table).search(seededRng(5));
    a.bag.add('wires', 2);
    const b = new LootState(defs);
    b.containers.add('box', table);
    b.load(JSON.parse(JSON.stringify(a)));
    expect(b.toJSON()).toEqual(a.toJSON());
  });
});
