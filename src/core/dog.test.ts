import { describe, expect, it } from 'vitest';
import { Dog, type DogEvent, type DogTarget } from './dog';
import { LevelGrid } from './platformer/level';
import params from '../content/dog.json';

// A flat road 40 tiles long (32 px), ground at row 5, a one-way platform (a car roof) at row 3, columns 30..32.
const rows = Array.from({ length: 8 }, (_, y) => (y >= 5 ? '#'.repeat(40) : y === 3 ? '.'.repeat(30) + '---' + '.'.repeat(7) : '.'.repeat(40)));
const grid = LevelGrid.fromAscii(rows, 32);
const GROUND = 5 * 32;

function her(x: number, bottom = GROUND, hidden = false): DogTarget {
  return { centerX: x, bottom, height: 60, hidden };
}

function run(dog: Dog, target: () => DogTarget, seconds: number): DogEvent[] {
  const all: DogEvent[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) all.push(...dog.step(target(), grid, 1 / 60));
  return all;
}

const newDog = () => new Dog(params, { x: 20 * 32, y: GROUND }, { from: 4 * 32, to: 38 * 32 });

describe('Dog', () => {
  it('stands on the ground', () => {
    const dog = newDog();
    run(dog, () => her(2 * 32), 0.5);
    expect(dog.bottom).toBeCloseTo(GROUND, 0);
    expect(dog.state).toBe('rest');
  });

  it('notices her, growls, runs at her and bites', () => {
    const dog = newDog();
    const x = dog.centerX - 200;
    const events = run(dog, () => her(x), 3);
    expect(events).toContain('growl');
    expect(events).toContain('bite');
  });

  it('cannot reach her on a roof: barks below, then loses interest and goes home', () => {
    const dog = new Dog(params, { x: 26 * 32, y: GROUND }, { from: 4 * 32, to: 38 * 32 });
    const roof = 3 * 32;
    // it sees her on the road, then she jumps up on the car roof
    const events = run(dog, () => her(31 * 32), 0.7);
    events.push(...run(dog, () => her(31 * 32, roof), 12));
    expect(events).toContain('bark');
    expect(events).not.toContain('bite');
    expect(['return', 'rest']).toContain(dog.state);
  });

  it('does not see her inside the house, and never leaves its territory while hunting', () => {
    const dog = newDog();
    expect(run(dog, () => her(dog.centerX - 100, GROUND, true), 2)).not.toContain('growl');
    run(dog, () => her(1 * 32), 4);
    expect(dog.x).toBeGreaterThanOrEqual(4 * 32);
  });

  it('runs away for good after enough hits', () => {
    const dog = newDog();
    for (let i = 0; i < params.hp; i++) {
      dog.hit(1, -1);
      run(dog, () => her(dog.centerX + 300), 0.7);
    }
    const events = run(dog, () => her(dog.centerX + 300), 8);
    expect(events).toContain('fled');
    expect(dog.active).toBe(false);
  });
});
