// Guards the JSON content: a typo in items.json fails the build instead of the game.
import { describe, expect, it } from 'vitest';
import { items, note, noteIds, t } from './index';
import startLevel from '../assets/levels/start.json';
import { parseTiledLevel, type TiledMap } from '../core/platformer/level';

describe('content', () => {
  it('has unique item ids', () => {
    const ids = items.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('uses only known categories and positive stacks', () => {
    for (const item of items) {
      expect(['scrap', 'parts', 'valuable']).toContain(item.category);
      expect(item.maxStack).toBeGreaterThan(0);
    }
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
    const things = level.objects.filter((o) => ['inspect', 'pickup', 'hatch'].includes(o.type));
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
