// Guards the JSON content: a typo in items.json fails the build instead of the game.
import { describe, expect, it } from 'vitest';
import { items, lootTables, note, noteIds, t } from './index';
import startLevel from '../assets/levels/start.json';
import { parseTiledLevel, type TiledMap } from '../core/platformer/level';

describe('content', () => {
  it('has unique item ids', () => {
    const ids = items.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('uses only known categories and positive stacks', () => {
    for (const item of items) {
      expect(['scrap', 'parts', 'valuable', 'quest', 'gear']).toContain(item.category);
      if (item.category === 'gear') expect(item.equip, item.id).toBeTruthy();
      expect(item.maxStack).toBeGreaterThan(0);
    }
  });

  it('has loot tables that name only real items', () => {
    const ids = new Set(items.map((i) => i.id));
    for (const [name, table] of Object.entries(lootTables)) {
      const entries = [...(table.always ?? []), ...(table.pool ?? [])];
      expect(entries.length, name).toBeGreaterThan(0);
      for (const e of entries) expect(ids, `${name}: ${e.item}`).toContain(e.item);
      for (const e of entries) expect(items.find((i) => i.id === e.item)!.category, `${name}: ${e.item}`).not.toBe('quest');
    }
  });

  it('puts crates in the start level: one in the house, the rest outside (wasteland and yard), with real loot tables', () => {
    const level = parseTiledLevel(startLevel as TiledMap);
    const crates = level.objects.filter((o) => o.type === 'container');
    expect(crates.filter((c) => c.props.side === 'inside').map((c) => c.name)).toEqual(['firewood_box']);
    expect(crates.filter((c) => c.props.side === 'outside').map((c) => c.name).sort()).toEqual(['ambulance', 'car_trunk', 'street_crate', 'yard_barrel', 'yard_bin', 'yard_junk']);
    for (const c of crates) expect(t(`crate.title.${c.props.look}`), c.name).not.toContain('crate.title');
    for (const c of crates) expect(Object.keys(lootTables)).toContain(c.props.loot);
    // the key that opens the hatch is a real item
    const hatch = level.objects.find((o) => o.type === 'hatch')!;
    expect(items.map((i) => i.id)).toContain(hatch.props.key);
  });

  it('has every line a fireplace or stove can say, and the tools and fuel they need are real items', () => {
    const level = parseTiledLevel(startLevel as TiledMap);
    const hearths = level.objects.filter((o) => o.type === 'hearth');
    expect(hearths.map((h) => h.name).sort()).toEqual(['fireplace', 'stove']);
    const ids = items.map((i) => i.id);
    for (const h of hearths) {
      for (const need of [h.props.fuel, h.props.igniter, h.props.dirty].filter(Boolean)) expect(ids, h.name).toContain(need);
      const lines = ['lit', 'burning', 'noFuel', 'noFire', ...(h.props.dirty ? ['clean', 'cleaned'] : [])];
      for (const l of lines) expect(t(`hearth.${h.name}.${l}`)).not.toBe(`hearth.${h.name}.${l}`);
    }
    // the shovel that cleans the stove lies somewhere in the level
    const pickups = level.objects.filter((o) => o.type === 'pickup').map((o) => o.props.item);
    expect(pickups).toContain('shovel');
  });

  it('puts the first backpack in the kids room', () => {
    const level = parseTiledLevel(startLevel as TiledMap);
    const kids = level.objects.find((o) => o.type === 'room' && o.name === 'kids')!;
    const pack = level.objects.find((o) => o.type === 'pickup' && o.props.item === 'backpack_kids')!;
    expect(pack.x).toBeGreaterThan(kids.x);
    expect(pack.x).toBeLessThan(kids.x + kids.width);
    expect(pack.y).toBe(kids.y + kids.height);
    const def = items.find((i) => i.id === 'backpack_kids')!;
    expect(def.equip).toBe('backpack');
    expect(def.bagSlots).toBe(6);
  });

  it('heals only with things that say how much', () => {
    const healers = items.filter((i) => i.heal);
    expect(healers.map((i) => i.id).sort()).toEqual(['valuable_bandage', 'valuable_medkit']);
  });

  it('has a game title string', () => {
    expect(t('game.title')).not.toBe('game.title');
  });

  it('has text for every note placed in the start level', () => {
    const level = parseTiledLevel(startLevel as TiledMap);
    const placed = level.objects.filter((o) => o.type === 'note').map((o) => o.props.note);
    expect(placed.length).toBeGreaterThan(0);
    for (const id of placed) expect(noteIds).toContain(id);
    for (const id of noteIds) expect(note(id).text.length).toBeGreaterThan(0);
  });

  it('has a line for everything you can look at, pick up or unlock in the start level', () => {
    const level = parseTiledLevel(startLevel as TiledMap);
    const things = level.objects.filter((o) => ['inspect', 'pickup', 'hatch', 'hearth'].includes(o.type));
    expect(things.length).toBeGreaterThan(5);
    for (const o of things) expect(t(o.props.text ?? '')).not.toBe(o.props.text ?? '');
  });

  it('starts the heroine waking up by the door', () => {
    const level = parseTiledLevel(startLevel as TiledMap);
    expect(level.spawnPose).toBe('wake');
    expect(level.grid.kindAt(Math.floor(level.spawn.x / 32), Math.floor(level.spawn.y / 32))).toBe('solid');
    // outside, by the front door
    const door = level.objects.find((o) => o.type === 'door')!;
    expect(Math.abs(level.spawn.x - door.x)).toBeLessThan(5 * 32);
  });

  it('has a line for everything you can look at', () => {
    const level = parseTiledLevel(startLevel as TiledMap);
    const inspect = level.objects.filter((o) => o.type === 'inspect');
    expect(inspect.length).toBeGreaterThan(0);
    for (const o of inspect) expect(t(o.props.text)).not.toBe(o.props.text);
  });
});
