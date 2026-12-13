// Saves live in localStorage for now. Later this file can get a cloud version of SaveStorage.
import { MemorySaveStorage, SaveGame, type SaveSnapshot, type SaveStorage } from '../core/save/saveGame';

export type { SaveSection, SaveSnapshot } from '../core/save/saveGame';
export { SaveGame } from '../core/save/saveGame';

export class LocalStorageSave implements SaveStorage {
  constructor(private readonly key = 'the-game-hope.save') {}

  read(): SaveSnapshot | null {
    const raw = localStorage.getItem(this.key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as SaveSnapshot;
    } catch {
      return null;
    }
  }

  write(snapshot: SaveSnapshot): void {
    localStorage.setItem(this.key, JSON.stringify(snapshot));
  }

  clear(): void {
    localStorage.removeItem(this.key);
  }
}

/** localStorage can be switched off (private mode, some embeds): then saves live only until the tab closes. */
export function browserSaveStorage(): SaveStorage {
  try {
    const probe = 'the-game-hope.probe';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return new LocalStorageSave();
  } catch {
    return new MemorySaveStorage();
  }
}

export function createSaveGame(): SaveGame {
  return new SaveGame(browserSaveStorage());
}
