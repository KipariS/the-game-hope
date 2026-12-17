import { describe, expect, it } from 'vitest';
import heroParams from '../../content/hero.json';
import startLevel from '../../assets/levels/start.json';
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

describe('Start level from Tiled', () => {
  const level = parseTiledLevel(startLevel as TiledMap);
  const { spawn } = level;
  const grid = level.house!.grid; // inside the house: ladders and shelves

  it('has a spawn point and the hero stands on ground there', () => {
    const hero = new Hero(heroParams, spawn);
    run(hero, level.grid, 1);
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

describe('Crouching', () => {
  // A tunnel one tile high at columns 6-9 (row 3 is solid above a free row 4).
  const tunnel = LevelGrid.fromAscii([
    '##############', // 0
    '#............#', // 1
    '#............#', // 2
    '#.....####...#', // 3
    '#............#', // 4
    '##############', // 5
  ], T);
  const start = { x: 2 * T + 16, y: 5 * T };

  it('is slow and low while down is held, and stands up again', () => {
    const hero = new Hero(heroParams, start);
    run(hero, tunnel, 0.3);
    run(hero, tunnel, 0.5, { down: true, right: true });
    expect(hero.crouching).toBe(true);
    expect(hero.height).toBe(heroParams.crouchHeight);
    expect(hero.state).toBe('crawl');
    expect(Math.abs(hero.vx)).toBeLessThanOrEqual(heroParams.crouchSpeed);
    expect(hero.bottom).toBe(5 * T);
    run(hero, tunnel, 0.1);
    expect(hero.crouching).toBe(false);
    expect(hero.bottom).toBe(5 * T);
  });

  it('cannot walk into a one-tile gap standing, but crawls through it', () => {
    const standing = new Hero(heroParams, start);
    run(standing, tunnel, 2, { right: true });
    expect(standing.x + heroParams.width).toBeLessThanOrEqual(6 * T);

    const crawling = new Hero(heroParams, start);
    run(crawling, tunnel, 0.2);
    run(crawling, tunnel, 6, { down: true, right: true });
    expect(crawling.x).toBeGreaterThan(10 * T);
  });

  it('stays down under a low ceiling even when down is released', () => {
    const hero = new Hero(heroParams, start);
    run(hero, tunnel, 0.2);
    run(hero, tunnel, 3.4, { down: true, right: true });
    expect(hero.centerX).toBeGreaterThan(6 * T);
    expect(hero.centerX).toBeLessThan(10 * T);
    run(hero, tunnel, 0.3, { jump: true });
    expect(hero.crouching).toBe(true);
    expect(hero.onGround).toBe(true);
    run(hero, tunnel, 3, { right: true });
    expect(hero.crouching).toBe(false);
    expect(hero.x).toBeGreaterThan(10 * T);
  });

  it('still climbs down a ladder and drops through planks with down', () => {
    const hero = new Hero(heroParams, upstairs);
    run(hero, room, 0.5);
    run(hero, room, 0.6, { left: true });
    run(hero, room, 0.1);
    hero.x = 10 * T + (T - heroParams.width) / 2;
    run(hero, room, 0.1, { down: true });
    expect(hero.climbing).toBe(true);
    expect(hero.crouching).toBe(false);
  });
});

describe('Start level from Tiled: the house', () => {
  const level = parseTiledLevel(startLevel as TiledMap);
  const house = level.house!;

  it('lets you walk past the facade outside, but not inside', () => {
    expect(house).toBeDefined();
    const y = level.spawn.y - T; // just above the ground floor
    const leftWall = Math.floor(house.area.x / T);
    expect(level.grid.kindAt(leftWall, Math.floor(y / T))).toBe('empty');
    expect(house.grid.kindAt(leftWall, Math.floor(y / T))).toBe('solid');
  });

  it('has room to crawl under the bed in the kids\' room, and not to stand', () => {
    const drawing = level.objects.find((o) => o.props.note === 'drawing')!;
    const hero = new Hero(heroParams, drawing);
    hero.crouching = true;
    hero.y = drawing.y - heroParams.crouchHeight;
    expect(hero.canStand(house.grid)).toBe(false);
    run(hero, house.grid, 4, { down: true, right: true });
    expect(hero.centerX).toBeGreaterThan(drawing.x + 3 * T);
    run(hero, house.grid, 0.2);
    expect(hero.crouching).toBe(false);
  });

  it('has the front door on the ground floor, free inside and outside', () => {
    const door = level.objects.find((o) => o.type === 'door')!;
    for (const grid of [level.grid, house.grid]) {
      const hero = new Hero(heroParams, door);
      run(hero, grid, 0.5);
      expect(hero.onGround).toBe(true);
      expect(hero.bottom).toBe(door.y);
      expect(hero.canStand(grid)).toBe(true);
    }
  });
});

describe('Start level: the pipe, the key and the basement', () => {
  const level = parseTiledLevel(startLevel as TiledMap);
  const house = level.house!;
  const key = level.objects.find((o) => o.type === 'pickup' && o.props.item === 'basement_key')!;
  const hatch = level.objects.find((o) => o.type === 'hatch')!;
  const hatchTile = { tx: Math.floor(hatch.x / T), ty: Math.floor(hatch.y / T) };
  const locked = house.grid.withTiles([{ ...hatchTile, kind: 'solid' }]);

  it('hides the key at the far end of a pipe you can only crawl into', () => {
    expect(key.props.side).toBe('outside');
    const start = { x: key.x - 9 * T, y: key.y };
    const standing = new Hero(heroParams, start);
    run(standing, level.grid, 4, { right: true });
    expect(Math.abs(standing.centerX - key.x)).toBeGreaterThan(30);
    const crawling = new Hero(heroParams, start);
    run(crawling, level.grid, 0.3);
    run(crawling, level.grid, 10, { down: true, right: true });
    expect(crawling.bottom).toBe(key.y);
    expect(Math.abs(crawling.centerX - key.x)).toBeLessThan(30);
  });

  it('keeps the hatch shut until it is unlocked, then the ladder leads down to the basement', () => {
    expect(hatch.props.key).toBe(key.props.item);
    const shut = new Hero(heroParams, hatch);
    run(shut, locked, 0.3);
    run(shut, locked, 2, { down: true });
    expect(shut.bottom).toBe(hatch.y);

    const hero = new Hero(heroParams, hatch);
    run(hero, house.grid, 0.3);
    expect(hero.bottom).toBe(hatch.y); // the ladder top holds her like a floor
    run(hero, house.grid, 4, { down: true });
    const basement = house.basement!;
    expect(hero.bottom).toBe(basement.y + basement.height - T);
    run(hero, house.grid, 5, { up: true });
    expect(hero.bottom).toBe(hatch.y);
  });

  it('puts the basement stove right under the fireplace', () => {
    const fireplace = level.objects.find((o) => o.name === 'fireplace')!;
    const stove = level.objects.find((o) => o.name === 'stove')!;
    expect(stove.x).toBe(fireplace.x);
    expect(stove.y).toBeGreaterThan(fireplace.y);
  });
});

// Ground with ups and downs: a slope up (/) onto a 1-tile mound, a 1-tile step, a 2-tile ledge, a slope down (\).
const hills = LevelGrid.fromAscii([
  '....................', // 0
  '....................', // 1
  '....................', // 2
  '....................', // 3
  '.............###....', // 4  ledge 2 tiles above the step (cols 13-15)
  '.............###....', // 5
  '..........######....', // 6  step 1 tile above the mound (cols 10-15)
  '......../#########\\.', // 7  mound: slope up at col 8, slope down at col 18
  '####################', // 8  ground
], T);

describe('Slopes, steps and ledges', () => {
  it('walks up a slope without jumping and keeps the feet on it', () => {
    const hero = new Hero(heroParams, { x: 3 * T, y: 8 * T });
    run(hero, hills, 0.2);
    const events: string[] = [];
    let maxGap = 0;
    for (let i = 0; i < 90; i++) {
      events.push(...hero.step({ ...NONE, right: true }, hills, DT));
      const s = Math.floor(hero.centerX / T) === 8 ? hills.slopeSurface(8, 7, hero.centerX) : undefined;
      if (s !== undefined) maxGap = Math.max(maxGap, Math.abs(hero.bottom - s));
    }
    expect(events).not.toContain('jump');
    // at the top her toes reach the mound a little before her centre does: a small step up, smoothed on screen
    expect(maxGap).toBeLessThan(12);
    expect(hero.bottom).toBeLessThanOrEqual(7 * T);
  });

  it('steps up one tile by walking, but stops at a two-tile ledge', () => {
    const hero = new Hero(heroParams, { x: 9 * T + 16, y: 7 * T });
    run(hero, hills, 0.2);
    const events = run(hero, hills, 2, { right: true });
    expect(events).toContain('step');
    expect(hero.bottom).toBe(6 * T);           // on the step
    expect(hero.x + heroParams.width).toBe(13 * T); // stopped at the ledge
    expect(hero.state).not.toBe('mantle');
  });

  it('pulls up onto a ledge with Up at the wall', () => {
    const hero = new Hero(heroParams, { x: 12 * T + 10, y: 6 * T });
    run(hero, hills, 0.2);
    run(hero, hills, 0.5, { right: true });
    const events = run(hero, hills, 0.05, { right: true, up: true });
    expect(events).toContain('mantle');
    expect(events).not.toContain('jump');
    expect(hero.state).toBe('mantle');
    run(hero, hills, heroParams.mantleTime + 0.1);
    expect(hero.onGround).toBe(true);
    expect(hero.bottom).toBe(4 * T);
    expect(hero.x).toBeGreaterThanOrEqual(13 * T);
  });

  it('grabs a ledge edge in a jump when holding towards it', () => {
    const hero = new Hero(heroParams, { x: 12 * T + 10, y: 6 * T });
    run(hero, hills, 0.2);
    run(hero, hills, 0.3, { right: true });
    const events = run(hero, hills, 0.1, { right: true, jump: true });
    expect(events).toContain('mantle');
    run(hero, hills, heroParams.mantleTime + 0.1);
    expect(hero.bottom).toBe(4 * T);
  });

  it('walks down a slope on the other side without hopping', () => {
    const hero = new Hero(heroParams, { x: 16 * T + 16, y: 7 * T });
    run(hero, hills, 0.2);
    let airborne = 0;
    for (let i = 0; i < 30; i++) {
      hero.step({ ...NONE, right: true }, hills, DT);
      if (!hero.onGround) airborne++;
    }
    expect(airborne).toBe(0);
    expect(hero.bottom).toBe(8 * T);
  });

  it('does not pull up under a low ceiling', () => {
    const cave = LevelGrid.fromAscii([
      '..........',
      '##########', // 1 ceiling
      '..........', // 2
      '......####', // 3 ledge, but only 1 tile under the ceiling
      '......####',
      '##########', // 5 ground
    ], T);
    const hero = new Hero(heroParams, { x: 5 * T, y: 5 * T });
    run(hero, cave, 0.2);
    run(hero, cave, 0.4, { right: true });
    const events = run(hero, cave, 0.3, { right: true, up: true });
    expect(events).not.toContain('mantle');
  });
});
