// Player settings: plain data with defaults. Pure TypeScript, no Phaser.

export type TouchButtons = 'auto' | 'on' | 'off';

export interface Settings {
  /** 0..100 */
  volume: number;
  muted: boolean;
  /** The "how to move" hint at the start of a level. */
  showHints: boolean;
  /** On-screen buttons: auto = only on touch screens. */
  touchButtons: TouchButtons;
}

export const DEFAULT_SETTINGS: Settings = {
  volume: 70,
  muted: false,
  showHints: true,
  touchButtons: 'auto',
};

export const VOLUME_STEP = 10;

/** Takes whatever was stored (maybe from an older build) and returns valid settings. Unknown or broken fields fall back to defaults. */
export function normalizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Settings, unknown>>;
  const d = DEFAULT_SETTINGS;
  const volume = typeof r.volume === 'number' && Number.isFinite(r.volume) ? Math.round(Math.min(100, Math.max(0, r.volume))) : d.volume;
  return {
    volume,
    muted: typeof r.muted === 'boolean' ? r.muted : d.muted,
    showHints: typeof r.showHints === 'boolean' ? r.showHints : d.showHints,
    touchButtons: r.touchButtons === 'on' || r.touchButtons === 'off' || r.touchButtons === 'auto' ? r.touchButtons : d.touchButtons,
  };
}

/** The volume the sound system should use right now (0..1). */
export function effectiveVolume(s: Settings): number {
  return s.muted ? 0 : s.volume / 100;
}
