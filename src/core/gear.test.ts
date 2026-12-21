import { describe, expect, it } from 'vitest';
import { BASE_CARRY, EQUIP_SLOTS, Gear, HAND_LEFT, HAND_RIGHT } from './gear';
import { Inventory } from './inventory';
import { LootState } from './loot';
import type { ItemDef } from './types';

const defs: ItemDef[] = [
  { id: 'plank', name: 'Доска', maxStack: 10 },
  { id: 'pipe', name: 'Труба', maxStack: 1 },
  { id: 'key', name: 'Ключ', quest: true, maxStack: 1 },
  { id: 'pack', name: 'Рюкзак', maxStack: 1, equip: 'backpack', bagSlots: 6 },
  { id: 'cap', name: 'Кепка', maxStack: 1, equip: 'head' },
  { id: 'ring', name: 'Кольцо', maxStack: 1, equip: 'trinket' },
  { id: 'satchel', name: 'Сумка', maxStack: 1, equip: 'bag', bagSlots: 4 },
  { id: 'shovel', name: 'Лопата', maxStack: 1, equip: 'hand', hands: 2 },
  { id: 'knife', name: 'Нож', maxStack: 1, equip: 'hand', hands: 1 },
];
const BAG = EQUIP_SLOTS.indexOf('bag');
const BACK = EQUIP_SLOTS.indexOf('backpack');
const HEAD = EQUIP_SLOTS.indexOf('head');

describe('Gear', () => {
  it('starts with 6 carry slots and an empty body: head, torso, legs, 2 trinkets, backpack, 2 hands, bag', () => {
    const g = new Gear(defs);
    expect(g.carry.size).toBe(BASE_CARRY);
    expect(BASE_CARRY).toBe(6);
    expect(EQUIP_SLOTS).toEqual(['head', 'torso', 'legs', 'trinket', 'trinket', 'backpack', 'hand', 'hand', 'bag']);
    expect(g.worn.isEmpty).toBe(true);
  });

  it('a backpack picked up goes into her slots; put on, it gives +6 slots', () => {
    const g = new Gear(defs);
    expect(g.pickUp('pack')).toBe('carried');
    expect(g.backpack).toBeUndefined();
    expect(g.carry.size).toBe(6);
    expect(g.toggle(g.carry, 0).moved).toBe(1);
    expect(g.backpack).toBe('pack');
    expect(g.carry.size).toBe(12);
    expect(g.has('pack')).toBe(true);
  });

  it('wears things only in their own place', () => {
    const g = new Gear(defs);
    g.carry.add('cap', 1);
    g.carry.add('plank', 3);
    expect(g.move(g.carry, 1, g.worn, HEAD)).toEqual({ moved: 0, refused: 'notHere' });
    expect(g.move(g.carry, 0, g.worn, BACK)).toEqual({ moved: 0, refused: 'notHere' });
    expect(g.move(g.carry, 0, g.worn, HEAD).moved).toBe(1);
    expect(g.worn.slots[HEAD]?.itemId).toBe('cap');
  });

  it('toggle puts on into a free place of its kind (two trinkets), and takes off', () => {
    const g = new Gear(defs);
    g.carry.add('ring', 1);
    g.carry.add('ring', 1);
    expect(g.toggle(g.carry, 0).moved).toBe(1);
    expect(g.toggle(g.carry, 1).moved).toBe(1);
    expect(g.worn.slots[3]?.itemId).toBe('ring');
    expect(g.worn.slots[4]?.itemId).toBe('ring');
    expect(g.toggle(g.worn, 3).moved).toBe(1);
    expect(g.carry.count('ring')).toBe(1);
    expect(g.toggle(g.carry, g.carry.slots.findIndex((s) => s?.itemId === 'ring')).moved).toBe(1);
    g.carry.add('plank', 1);
    expect(g.toggle(g.carry, 0).refused).toBe('notHere');
  });

  it('taking the backpack off moves its things into her pockets, or refuses if they do not fit', () => {
    const g = new Gear(defs);
    g.carry.add('pack', 1); g.toggle(g.carry, 0);
    g.carry.slots[9] = { itemId: 'plank', count: 2 };
    // 1 thing in the backpack row + the backpack itself: fits in 6
    expect(g.toggle(g.worn, BACK).moved).toBe(1);
    expect(g.carry.size).toBe(6);
    expect(g.carry.count('plank')).toBe(2);
    expect(g.carry.count('pack')).toBe(1);
    // back on, then fill everything: now it cannot come off
    expect(g.toggle(g.carry, g.carry.slots.findIndex((s) => s?.itemId === 'pack')).moved).toBe(1);
    for (let i = 0; i < 6; i++) g.carry.add('pipe', 1);
    g.carry.add('key', 1);
    const before = JSON.stringify(g.toJSON());
    expect(g.toggle(g.worn, BACK)).toEqual({ moved: 0, refused: 'bagNotEmpty' });
    expect(JSON.stringify(g.toJSON())).toBe(before);
  });

  it('moving a full backpack into a crate is refused, an empty one is fine', () => {
    const g = new Gear(defs);
    const crate = new Inventory(defs, 6, { accepts: (d) => !d.quest });
    g.carry.add('pack', 1); g.toggle(g.carry, 0);
    for (let i = 0; i < 8; i++) g.carry.add('pipe', 1);
    expect(g.move(g.worn, BACK, crate).refused).toBe('bagNotEmpty');
    expect(crate.isEmpty).toBe(true);
    for (let i = 0; i < 3; i++) g.carry.remove('pipe', 1);
    expect(g.move(g.worn, BACK, crate).moved).toBe(1);
    expect(g.carry.size).toBe(6);
    expect(g.carry.count('pipe')).toBe(5);
  });

  it('a backpack taken from a crate is not put on by itself', () => {
    const g = new Gear(defs);
    const crate = new Inventory(defs, 6);
    crate.add('pack', 1);
    expect(g.take(crate, 0).moved).toBe(1);
    expect(g.backpack).toBeUndefined();
    expect(g.carry.count('pack')).toBe(1);
  });

  it('round-trips through JSON', () => {
    const a = new Gear(defs);
    a.carry.add('pack', 1);
    a.toggle(a.carry, 0);
    a.carry.slots[10] = { itemId: 'plank', count: 4 };
    const b = new Gear(defs);
    b.load(JSON.parse(JSON.stringify(a.toJSON())));
    expect(b.toJSON()).toEqual(a.toJSON());
    expect(b.carry.size).toBe(12);
  });
});

describe('Carry parts: pockets, backpack, bag', () => {
  it('pockets come first, then the backpack, then the bag; each part only while it is worn', () => {
    const g = new Gear(defs);
    expect(g.sections()).toEqual([{ part: 'pockets', start: 0, size: 6 }]);
    g.carry.add('satchel', 1);
    expect(g.toggle(g.carry, 0).moved).toBe(1);
    expect(g.bag).toBe('satchel');
    expect(g.sections()).toEqual([{ part: 'pockets', start: 0, size: 6 }, { part: 'bag', start: 6, size: 4 }]);
    g.carry.add('pack', 1);
    expect(g.toggle(g.carry, 0).moved).toBe(1);
    expect(g.sections()).toEqual([
      { part: 'pockets', start: 0, size: 6 },
      { part: 'pack', start: 6, size: 6 },
      { part: 'bag', start: 12, size: 4 },
    ]);
    expect(g.carry.size).toBe(16);
    expect(g.partOf(13)).toBe('bag');
  });

  it('things stay in their part when another part comes or goes', () => {
    const g = new Gear(defs);
    g.carry.add('satchel', 1); g.toggle(g.carry, 0);
    g.carry.slots[7] = { itemId: 'plank', count: 3 }; // in the bag
    g.carry.add('pack', 1); g.toggle(g.carry, 0);
    // the backpack's slots came in between: the plank moved with the bag
    expect(g.carry.slots[13]).toEqual({ itemId: 'plank', count: 3 });
    g.carry.slots[8] = { itemId: 'pipe', count: 1 }; // in the backpack
    // the backpack comes off: its pipe goes to a free pocket, the bag keeps the plank in the same place
    expect(g.toggle(g.worn, BACK).moved).toBe(1);
    expect(g.carry.size).toBe(10);
    expect(g.carry.slots[7]).toEqual({ itemId: 'plank', count: 3 });
    expect(g.carry.slots.slice(0, 6).some((s) => s?.itemId === 'pipe')).toBe(true);
    expect(g.carry.slots.slice(0, 6).some((s) => s?.itemId === 'pack')).toBe(true);
  });

  it('a bag with things in it cannot come off if they have nowhere to go', () => {
    const g = new Gear(defs);
    g.carry.add('satchel', 1); g.toggle(g.carry, 0);
    for (let i = 0; i < 9; i++) g.carry.add('pipe', 1); // pockets full, 3 in the bag, 1 free
    expect(g.toggle(g.worn, BAG)).toEqual({ moved: 0, refused: 'bagNotEmpty' });
    expect(g.bag).toBe('satchel');
  });
});

describe('Hands', () => {
  it('lights up both hands for the shovel, one kind of place for the rest', () => {
    const g = new Gear(defs);
    expect(g.placesFor('shovel')).toEqual([HAND_RIGHT, HAND_LEFT]);
    expect(g.placesFor('knife')).toEqual([HAND_RIGHT, HAND_LEFT]);
    expect(g.placesFor('cap')).toEqual([HEAD]);
    expect(g.placesFor('plank')).toEqual([]);
  });

  it('the shovel takes both hands: it goes into the right one and the knife comes off', () => {
    const g = new Gear(defs);
    g.carry.add('knife', 1);
    g.toggle(g.carry, 0);
    expect(g.worn.slots[HAND_RIGHT]?.itemId).toBe('knife');
    g.carry.add('shovel', 1);
    // dropped onto the left hand, it still goes into the right one
    expect(g.move(g.carry, g.carry.slots.findIndex((s) => s?.itemId === 'shovel'), g.worn, HAND_LEFT).moved).toBe(1);
    expect(g.worn.slots[HAND_RIGHT]?.itemId).toBe('shovel');
    expect(g.worn.slots[HAND_LEFT]).toBeNull();
    expect(g.carry.has('knife')).toBe(true);
    expect(g.inHands('shovel')).toBe(true);
  });

  it('a knife put into the free left hand takes the shovel out of both hands', () => {
    const g = new Gear(defs);
    g.carry.add('shovel', 1);
    g.carry.add('knife', 1);
    expect(g.toggle(g.carry, 0).moved).toBe(1);
    expect(g.toggle(g.carry, g.carry.slots.findIndex((s) => s?.itemId === 'knife')).moved).toBe(1);
    expect(g.inHands('knife')).toBe(true);
    expect(g.inHands('shovel')).toBe(false);
    expect(g.carry.has('shovel')).toBe(true);
  });

  it('the shovel swaps places with the knife in her hand even when her pockets are full', () => {
    const g = new Gear(defs);
    g.carry.add('knife', 1);
    g.toggle(g.carry, 0);
    g.carry.add('shovel', 1);
    for (let i = 0; i < 5; i++) g.carry.add('pipe', 1); // pockets full: shovel + 5 pipes
    // the shovel goes on, its pocket frees up, the knife takes it
    expect(g.toggle(g.carry, 0).moved).toBe(1);
    expect(g.carry.has('knife')).toBe(true);
  });
});

describe('LootState and saves from before gear', () => {
  it('a 12-slot backpack save gets the backpack on her back and keeps every thing', () => {
    const old = { inventory: { slots: Array.from({ length: 12 }, (_, i) => (i % 2 ? { itemId: 'plank', count: 1 } : null)) }, containers: {} };
    old.inventory.slots[11] = { itemId: 'key', count: 1 };
    const s = new LootState(defs, { legacyBackpack: 'pack' });
    s.load(old);
    expect(s.gear.backpack).toBe('pack');
    expect(s.bag.size).toBe(12);
    expect(s.bag.count('plank')).toBe(5);
    expect(s.bag.has('key')).toBe(true);
  });

  it('a new save without a backpack stays at 6', () => {
    const s = new LootState(defs, { legacyBackpack: 'pack' });
    s.bag.add('plank', 2);
    const t = new LootState(defs, { legacyBackpack: 'pack' });
    t.load(JSON.parse(JSON.stringify(s.toJSON())));
    expect(t.gear.backpack).toBeUndefined();
    expect(t.bag.size).toBe(6);
  });
});
