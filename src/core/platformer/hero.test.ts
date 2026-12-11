import { describe, expect, it } from 'vitest';
import heroParams from '../../content/hero.json';
import testLevel from '../../assets/levels/test-level.json';
import { Hero, type HeroInput } from './hero';
import { LevelGrid, parseTiledLevel, type TiledMap } from './level';

const DT = 1 / 60;
const T = 32;
const NONE: HeroInput = { left: false, right: false, up: false, down: false, jump: false };

/** Runs the hero for `seconds` with the same buttons held. */
function run(hero: Hero, grid: LevelGrid, seconds: number, input: Partial<HeroInput> = {}): string[] {
  const events: string[] = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) events.push(...hero.step({ ...NONE, ...input }, grid, DT));
  return events;
}

// 32px tiles. The hero is about 2 tiles tall.
const room = LevelGrid.fromAscii([
  '#..............#', // 0
  '#..............#', // 1
  '#..............#', // 2
  '#..............#', // 3
  '#..---.........#', // 4  planks at columns 3-5
  '#..............#', // 5
  '#######.##H#####', // 6  upstairs floor, ladder top at column 10
  '#.........H....#', // 7
  '#.........H....#', // 8
  '#.........H....#', // 9
  '################', // 10 downstairs floor
], T);
const upstairs = { x: 13 * T + 8, y: 6 * T };
const downstairs = { x: 3 * T + 8, y: 10 * T };

describe('Hero movement', () => {
  it('falls and lands on the floor', () => {
    const hero = new Hero(heroParams, { x: 2 * T + 16, y: 3 * T });
    const events = run(hero, room, 1);
    expect(hero.onGround).toBe(true);
    expect(hero.bottom).toBe(6 * T);
    expect(events).toContain('land');
    expect(hero.state).toBe('idle');
  });

  it('runs right and stops at a wall', () => {
    const hero = new Hero(heroParams, downstairs);
    run(hero, room, 0.3, { right: true });
    expect(hero.state).toBe('run');
    expect(hero.facing).toBe(1);
    run(hero, room, 3, { right: true });
    expect(hero.x + heroParams.width).toBe(15 * T);
  });

  it('jumps about 3 tiles high and lands again', () => {
    const hero = new Hero(heroParams, upstairs);
    run(hero, room, 0.1);
    const startY = hero.y;
    let minY = startY;
    const events: string[] = [];
    for (let i = 0; i < 90; i++) {
      events.push(...hero.step({ ...NONE, jump: true }, room, DT));
      minY = Math.min(minY, hero.y);
    }
    expect(startY - minY).toBeGreaterThan(88);
    expect(startY - minY).toBeLessThan(112);
    expect(events).toContain('jump');
    expect(events).toContain('land');
    expect(hero.onGround).toBe(true);
  });

  it('makes a shorter jump when the button is tapped', () => {
    const hero = new Hero(heroParams, upstairs);
    run(hero, room, 0.1);
    const startY = hero.y;
    hero.step({ ...NONE, jump: true }, room, DT);
    let minY = hero.y;
    for (let i = 0; i < 60; i++) {
      hero.step(NONE, room, DT);
      minY = Math.min(minY, hero.y);
    }
    expect(startY - minY).toBeLessThan(50);
  });

  it('still jumps a moment after walking off a ledge (coyote time)', () => {
    const hero = new Hero(heroParams, { x: 6 * T, y: 6 * T });
    run(hero, room, 0.05);
    // Step off into the gap at column 7, then press jump almost immediately.
    while (hero.onGround) hero.step({ ...NONE, right: true }, room, DT);
    const events = hero.step({ ...NONE, right: true, jump: true }, room, DT);
    expect(events).toContain('jump');
  });

  it('jumps up through a plank and stands on it', () => {
    const hero = new Hero(heroParams, { x: 4 * T + 8, y: 6 * T });
    run(hero, room, 0.1);
    run(hero, room, 0.5, { jump: true });
    run(hero, room, 0.5);
    expect(hero.onGround).toBe(true);
    expect(hero.bottom).toBe(4 * T);
  });

  it('drops through a plank when Down is pressed', () => {
    const hero = new Hero(heroParams, { x: 4 * T + 8, y: 4 * T });
    run(hero, room, 0.1);
    expect(hero.bottom).toBe(4 * T);
    run(hero, room, 0.1, { down: true });
    run(hero, room, 0.6);
    expect(hero.bottom).toBe(6 * T);
  });

  it('climbs a ladder up to the next floor', () => {
    const hero = new Hero(heroParams, { x: 10 * T + 8, y: 10 * T });
    run(hero, room, 0.1);
    const events = run(hero, room, 0.1, { up: true });
    expect(events).toContain('climb');
    expect(hero.state).toBe('climb');
    run(hero, room, 2, { up: true });
    expect(hero.climbing).toBe(false);
    expect(hero.onGround).toBe(true);
    expect(hero.bottom).toBe(6 * T);
  });

  it('climbs down from the top of a ladder and lands on the floor below', () => {
    const hero = new Hero(heroParams, { x: 10 * T + 8, y: 6 * T });
    run(hero, room, 0.1);
    expect(hero.bottom).toBe(6 * T);
    run(hero, room, 3, { down: true });
    expect(hero.climbing).toBe(false);
    expect(hero.bottom).toBe(10 * T);
  });

  it('can stand on the ladder top inside a floor', () => {
    const hero = new Hero(heroParams, { x: 10 * T + 8, y: 6 * T });
    run(hero, room, 0.5);
    expect(hero.onGround).toBe(true);
    expect(hero.bottom).toBe(6 * T);
  });

  it('respawns after falling out of the level', () => {
    const open = LevelGrid.fromAscii(['....', '....', '....'], T);
    const hero = new Hero(heroParams, { x: 16, y: 32 });
    const events = run(hero, open, 2);
    expect(events).toContain('fell-out');
  });
});

describe('Test level from Tiled', () => {
  const { grid, spawn } = parseTiledLevel(testLevel as TiledMap);

  it('has a spawn point and the hero stands on ground there', () => {
    const hero = new Hero(heroParams, spawn);
    run(hero, grid, 1);
    expect(hero.onGround).toBe(true);
    expect(hero.bottom).toBe(spawn.y);
  });

  it('has ladders and planks', () => {
    let ladders = 0;
    let planks = 0;
    for (let y = 0; y < grid.height; y++)
      for (let x = 0; x < grid.width; x++) {
        if (grid.kindAt(x, y) === 'ladder') ladders++;
        if (grid.kindAt(x, y) === 'platform') planks++;
      }
    expect(ladders).toBeGreaterThan(0);
    expect(planks).toBeGreaterThan(0);
  });
});
