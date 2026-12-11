// Saves behind an interface with a version number, so later updates can migrate old saves.
export const SAVE_VERSION = 1;

export interface SaveData {
  version: number;
  [key: string]: unknown;
}

export interface SaveService {
  load(): SaveData | null;
  save(data: Omit<SaveData, 'version'>): void;
}

export class LocalStorageSave implements SaveService {
  constructor(private readonly key = 'the-game-hope.save') {}

  load(): SaveData | null {
    const raw = localStorage.getItem(this.key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as SaveData;
    } catch {
      return null;
    }
  }

  save(data: Omit<SaveData, 'version'>): void {
    localStorage.setItem(this.key, JSON.stringify({ ...data, version: SAVE_VERSION }));
  }
}
