// Player settings, kept in localStorage separately from the game save ("New game" does not reset them).
import { DEFAULT_SETTINGS, normalizeSettings, type Settings } from '../core/settings';

export type { Settings } from '../core/settings';

type Listener = (s: Readonly<Settings>) => void;

export class SettingsStore {
  private value: Settings;
  private readonly listeners = new Set<Listener>();

  constructor(private readonly key = 'the-game-hope.settings') {
    let raw: unknown = DEFAULT_SETTINGS;
    try {
      const text = localStorage.getItem(key);
      if (text) raw = JSON.parse(text);
    } catch {
      // storage blocked or broken JSON: defaults
    }
    this.value = normalizeSettings(raw);
  }

  get(): Readonly<Settings> {
    return this.value;
  }

  set(patch: Partial<Settings>): void {
    this.value = normalizeSettings({ ...this.value, ...patch });
    try {
      localStorage.setItem(this.key, JSON.stringify(this.value));
    } catch {
      // not stored, still applied for this session
    }
    for (const l of this.listeners) l(this.value);
  }

  /** Calls `l` now and on every change. Returns a function that stops listening. */
  watch(l: Listener): () => void {
    this.listeners.add(l);
    l(this.value);
    return () => this.listeners.delete(l);
  }
}
