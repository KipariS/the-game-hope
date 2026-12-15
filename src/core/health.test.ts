import { describe, expect, it } from 'vitest';
import { Health } from './health';

const params = { max: 5, invulnerableFor: 1 };

describe('Health', () => {
  it('takes a heart per hit, but not twice in the moment of safety after a hit', () => {
    const h = new Health(params);
    expect(h.damage(1)).toBe(true);
    expect(h.hp).toBe(4);
    expect(h.damage(1)).toBe(false);
    h.update(1.01);
    expect(h.damage(2)).toBe(true);
    expect(h.hp).toBe(2);
  });

  it('dies at zero and heals no higher than full', () => {
    const h = new Health(params, 1);
    h.damage(3);
    expect(h.dead).toBe(true);
    expect(h.hp).toBe(0);
    h.reset(3);
    expect(h.hp).toBe(3);
    expect(h.heal(5)).toBe(2);
    expect(h.full).toBe(true);
  });
});
