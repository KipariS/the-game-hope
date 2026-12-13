// Loot: what lies in crates. Tables come from content/loot.json; rolls use an injectable random source.
import { Inventory, type InventoryData } from './inventory';
import type { ItemDef, Slot } from './types';

/** A random number in [0, 1). The game passes Math.random; tests pass a seeded one. */
export type Rng = () => number;

/** A seeded random source (mulberry32): the same seed gives the same rolls. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** [min, max] inclusive, or a single number. */
export type Range = number | [number, number];

export interface LootEntry {
  item: string;
  count: Range;
  /** For the random pool: how likely, relative to the others. */
  weight?: number;
}

export interface LootTable {
  /** Always in the crate. */
  always?: LootEntry[];
  /** How many picks from `pool` (each pick is one entry; the same entry can come twice and stack). */
  rolls?: Range;
  pool?: LootEntry[];
  /** Slots in the crate. */
  slots?: number;
  /** Seconds to search it (holding still). */
  searchTime?: number;
}

export function rollRange(r: Range, rng: Rng): number {
  if (typeof r === 'number') return r;
  const [min, max] = r;
  return min + Math.floor(rng() * (max - min + 1));
}

/** Picks the crate's contents. Same item ids are merged. */
export function rollLoot(table: LootTable, rng: Rng): Slot[] {
  const found = new Map<string, number>();
  const put = (e: LootEntry) => {
    const n = rollRange(e.count, rng);
    if (n > 0) found.set(e.item, (found.get(e.item) ?? 0) + n);
  };
  for (const e of table.always ?? []) put(e);
  const pool = table.pool ?? [];
  const total = pool.reduce((s, e) => s + (e.weight ?? 1), 0);
  const rolls = pool.length ? rollRange(table.rolls ?? 0, rng) : 0;
  for (let i = 0; i < rolls; i++) {
    let r = rng() * total;
    const hit = pool.find((e) => (r -= e.weight ?? 1) < 0) ?? pool[pool.length - 1];
    put(hit);
  }
  return [...found].map(([itemId, count]) => ({ itemId, count }));
}

export const DEFAULT_CRATE_SLOTS = 6;
export const DEFAULT_SEARCH_TIME = 1.2;

/** A crate in the world: whether it has been searched, and what is inside now. */
export interface ContainerData {
  searched: boolean;
  inventory: InventoryData;
}
export type ContainersData = Record<string, ContainerData>;

export class Container {
  searched = false;
  readonly inventory: Inventory;

  constructor(defs: Map<string, ItemDef>, readonly table: LootTable) {
    // story items stay with her: a crate does not take them
    this.inventory = new Inventory(defs, table.slots ?? DEFAULT_CRATE_SLOTS, { accepts: (d) => d.category !== 'quest' });
  }

  /** First search fills the crate from its table. Later searches just open it (it works as a stash). */
  search(rng: Rng): void {
    if (this.searched) return;
    this.searched = true;
    for (const s of rollLoot(this.table, rng)) this.inventory.add(s.itemId, s.count);
  }
}

/** All crates of the level, by their id in the map. Serializable for saves. */
export class Containers {
  private readonly map = new Map<string, Container>();
  private readonly defs: Map<string, ItemDef>;

  constructor(defs: readonly ItemDef[]) {
    this.defs = new Map(defs.map((d) => [d.id, d]));
  }

  /** Registers a crate (or returns the one already there). */
  add(id: string, table: LootTable): Container {
    let c = this.map.get(id);
    if (!c) this.map.set(id, (c = new Container(this.defs, table)));
    return c;
  }

  get(id: string): Container | undefined {
    return this.map.get(id);
  }

  toJSON(): ContainersData {
    const out: ContainersData = {};
    for (const [id, c] of this.map) out[id] = { searched: c.searched, inventory: c.inventory.toJSON() };
    return out;
  }

  /** Restores crates registered with `add` from a save; ids that are not in the level any more are ignored. */
  load(data: ContainersData | undefined): void {
    for (const [id, c] of this.map) {
      const d = data?.[id];
      c.searched = !!d?.searched;
      c.inventory.load(d?.inventory);
    }
  }
}

/** Everything about loot that goes into a save: the backpack and every crate. */
export interface LootSaveData {
  inventory: InventoryData;
  containers: ContainersData;
}

/** The heroine's backpack plus the crates of the level. One object to save and restore. */
export class LootState {
  readonly bag: Inventory;
  readonly containers: Containers;

  constructor(defs: readonly ItemDef[], bagSize = 12) {
    this.bag = new Inventory(defs, bagSize);
    this.containers = new Containers(defs);
  }

  toJSON(): LootSaveData {
    return { inventory: this.bag.toJSON(), containers: this.containers.toJSON() };
  }

  load(data: Partial<LootSaveData> | undefined): void {
    this.bag.load(data?.inventory);
    this.containers.load(data?.containers);
  }
}
