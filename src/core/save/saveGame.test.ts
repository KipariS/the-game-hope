import { describe, expect, it } from 'vitest';
import { MemorySaveStorage, migrate, SAVE_VERSION, SaveGame } from './saveGame';

describe('SaveGame', () => {
  it('has no save at first', () => {
    expect(new SaveGame(new MemorySaveStorage()).exists).toBe(false);
  });

  it('saves and restores every registered section', () => {
    const storage = new MemorySaveStorage();
    const world = { hatchOpen: true };
    const save = new SaveGame(storage, () => 1000);
    save.register('world', { capture: () => world, restore: () => {} });
    save.register('inventory', { capture: () => ({ slots: [{ itemId: 'scrap', count: 3 }] }), restore: () => {} });
    save.save('Прихожая');

    const got: Record<string, unknown> = {};
    const load = new SaveGame(storage);
    load.register('world', { capture: () => null, restore: (d) => (got.world = d) });
    load.register('inventory', { capture: () => null, restore: (d) => (got.inventory = d) });
    expect(load.restore()).toBe(true);
    expect(got.world).toEqual({ hatchOpen: true });
    expect(got.inventory).toEqual({ slots: [{ itemId: 'scrap', count: 3 }] });
    expect(load.peek()).toMatchObject({ version: SAVE_VERSION, savedAt: 1000, place: 'Прихожая' });
  });

  it('gives undefined to a section the save does not have yet (a system added after the save was made)', () => {
    const storage = new MemorySaveStorage();
    new SaveGame(storage).save();
    const load = new SaveGame(storage);
    let got: unknown = 'not called';
    load.register('quests', { capture: () => [], restore: (d) => (got = d) });
    load.restore();
    expect(got).toBeUndefined();
  });

  it('keeps data of sections that are not registered right now', () => {
    const storage = new MemorySaveStorage();
    const a = new SaveGame(storage);
    a.register('inventory', { capture: () => [1, 2], restore: () => {} });
    a.save();
    const b = new SaveGame(storage);
    b.register('world', { capture: () => 'w', restore: () => {} });
    b.save();
    expect(b.peek()?.sections).toEqual({ inventory: [1, 2], world: 'w' });
  });

  it('unregister removes a section', () => {
    const save = new SaveGame(new MemorySaveStorage());
    const off = save.register('world', { capture: () => 1, restore: () => {} });
    off();
    expect(save.save().sections).toEqual({});
  });

  it('clear forgets the save', () => {
    const save = new SaveGame(new MemorySaveStorage());
    save.save();
    save.clear();
    expect(save.exists).toBe(false);
  });

  it('drops broken, future and old placeholder saves', () => {
    expect(migrate(null)).toBeNull();
    expect(migrate('junk')).toBeNull();
    expect(migrate({ version: SAVE_VERSION + 1, savedAt: 0, sections: {} })).toBeNull();
    expect(migrate({ version: 1, foo: 1 })).toBeNull();
    expect(migrate({ version: SAVE_VERSION, savedAt: 0, sections: {} })).not.toBeNull();
  });
});
