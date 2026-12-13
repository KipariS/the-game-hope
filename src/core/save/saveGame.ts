// The game's save as a set of named sections. Pure TypeScript, no Phaser, no localStorage.
//
// Each part of the game that has something to remember (the world, the inventory, quests later) registers
// a section: how to capture its state into plain JSON and how to put it back. The save itself does not
// know what is inside the sections, so a new system plugs in without touching this file.

/** One part of the game state. `capture` must return plain JSON (no class instances, no Sets). */
export interface SaveSection<T = unknown> {
  capture(): T;
  /** Called on "Continue" with what was saved, or with `undefined` if the save has no such section yet. */
  restore(data: T | undefined): void;
}

/** What goes into storage. `version` lets later updates migrate old saves. */
export interface SaveSnapshot {
  version: number;
  /** When it was saved (ms since 1970), shown in the menu. */
  savedAt: number;
  /** Where she is, for the menu: a room or place name. */
  place?: string;
  sections: Record<string, unknown>;
}

/** Where snapshots are kept: localStorage today, the cloud later. */
export interface SaveStorage {
  read(): SaveSnapshot | null;
  write(snapshot: SaveSnapshot): void;
  clear(): void;
}

export const SAVE_VERSION = 2;

/**
 * Old saves are upgraded step by step: `MIGRATIONS[n]` turns a version-n save into version n+1.
 * Version 1 was the M0 placeholder (nothing real was ever saved), so it is simply dropped.
 */
const MIGRATIONS: Record<number, (s: SaveSnapshot) => SaveSnapshot | null> = {
  1: () => null,
};

export function migrate(raw: unknown): SaveSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  let s = raw as SaveSnapshot;
  if (typeof s.version !== 'number' || s.version > SAVE_VERSION) return null;
  while (s.version < SAVE_VERSION) {
    const step = MIGRATIONS[s.version];
    const next = step ? step(s) : null;
    if (!next) return null;
    s = next;
  }
  return s.sections && typeof s.sections === 'object' ? s : null;
}

export class SaveGame {
  private readonly sections = new Map<string, SaveSection>();

  constructor(
    private readonly storage: SaveStorage,
    private readonly now: () => number = Date.now,
  ) {}

  /** Adds a section. Returns a function that removes it again (call it when the scene shuts down). */
  register<T>(key: string, section: SaveSection<T>): () => void {
    this.sections.set(key, section as SaveSection);
    return () => {
      if (this.sections.get(key) === section) this.sections.delete(key);
    };
  }

  /** The stored save, if there is a usable one. */
  peek(): SaveSnapshot | null {
    try {
      return migrate(this.storage.read());
    } catch {
      return null;
    }
  }

  get exists(): boolean {
    return this.peek() !== null;
  }

  /** Captures every registered section and writes them. Sections not registered right now keep their old data. */
  save(place?: string): SaveSnapshot {
    const old = this.peek();
    const sections: Record<string, unknown> = { ...(old?.sections ?? {}) };
    for (const [key, section] of this.sections) sections[key] = section.capture();
    const snapshot: SaveSnapshot = { version: SAVE_VERSION, savedAt: this.now(), place: place ?? old?.place, sections };
    this.storage.write(snapshot);
    return snapshot;
  }

  /** Puts the stored state back into every registered section. Returns false if there is no save. */
  restore(): boolean {
    const snapshot = this.peek();
    if (!snapshot) return false;
    for (const [key, section] of this.sections) section.restore(snapshot.sections[key]);
    return true;
  }

  /** "New game": forget the save. */
  clear(): void {
    this.storage.clear();
  }
}

/** Keeps the save in memory: for tests, and as a fallback when the browser blocks localStorage. */
export class MemorySaveStorage implements SaveStorage {
  private data: SaveSnapshot | null = null;
  read(): SaveSnapshot | null {
    return this.data ? (JSON.parse(JSON.stringify(this.data)) as SaveSnapshot) : null;
  }
  write(snapshot: SaveSnapshot): void {
    this.data = JSON.parse(JSON.stringify(snapshot)) as SaveSnapshot;
  }
  clear(): void {
    this.data = null;
  }
}
