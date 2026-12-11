// Guards the JSON content: a typo in items.json fails the build instead of the game.
import { describe, expect, it } from 'vitest';
import { items, t } from './index';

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
});
