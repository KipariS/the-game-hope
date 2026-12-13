import { describe, expect, it } from 'vitest';
import startLevel from '../../assets/levels/start.json';
import { parseTiledLevel, type TiledMap } from './level';
import { Rooms } from './rooms';

const rooms = () =>
  new Rooms([
    { id: 'a', label: 'A', x: 0, y: 0, width: 100, height: 100 },
    { id: 'b', label: 'B', x: 120, y: 0, width: 100, height: 100 },
  ]);

describe('Rooms', () => {
  it('starts dark and lights the room you walk into', () => {
    const r = rooms();
    expect(r.look('a')).toBe('dark');
    expect(r.update(50, 50)?.id).toBe('a');
    expect(r.look('a')).toBe('lit');
    expect(r.look('b')).toBe('dark');
    expect(r.update(60, 50)).toBeUndefined(); // same room: nothing new
  });

  it('keeps the last room in a doorway and remembers rooms you have seen', () => {
    const r = rooms();
    r.update(50, 50);
    expect(r.update(110, 50)).toBeUndefined(); // the doorway between them
    expect(r.current?.id).toBe('a');
    expect(r.update(150, 50)?.id).toBe('b');
    expect(r.look('a')).toBe('seen');
    r.leave();
    expect(r.look('b')).toBe('seen');
    expect(r.current).toBeUndefined();
  });

  it('start level: six rooms on two floors inside the house, two in the basement under it', () => {
    const level = parseTiledLevel(startLevel as TiledMap);
    const list = level.objects.filter((o) => o.type === 'room');
    expect(list.map((o) => o.name).sort()).toEqual(['bedroom', 'boiler', 'cellar', 'hall', 'kids', 'kitchen', 'landing', 'living']);
    for (const o of list) {
      const h = ['boiler', 'cellar'].includes(o.name) ? level.house!.basement! : level.house!.area;
      expect(o.props.label).toBeTruthy();
      expect(o.x).toBeGreaterThanOrEqual(h.x);
      expect(o.x + o.width).toBeLessThanOrEqual(h.x + h.width);
      expect(o.y + o.height).toBeLessThanOrEqual(h.y + h.height);
    }
  });
});

describe('Rooms in a save', () => {
  it('remembers visited rooms and gets them back', () => {
    const list = [
      { id: 'a', label: 'A', x: 0, y: 0, width: 10, height: 10 },
      { id: 'b', label: 'B', x: 10, y: 0, width: 10, height: 10 },
    ];
    const r = new Rooms(list);
    r.update(5, 5);
    const restored = new Rooms(list);
    restored.markVisited([...r.visitedIds, 'gone']);
    expect(restored.look('a')).toBe('seen');
    expect(restored.look('b')).toBe('dark');
    expect(restored.visitedIds).toEqual(['a']);
  });
});
