// Player settings: plain data with defaults. Pure TypeScript, no Phaser.

export type TouchButtons = 'auto' | 'on' | 'off';

export interface Settings {
  /** 0..100 */
  volume: number;
  muted: boolean;
  /** The "Управление" plate in the top-right corner of a level. */
  showHints: boolean;
  /** That plate unfolded (true) or folded into one line (H or a click on it). */
  controlsOpen: boolean;
  /** On-screen buttons: auto = only on touch screens. */
  touchButtons: TouchButtons;
}

export const DEFAULT_SETTINGS: Settings = {
  volume: 70,
  muted: false,
  showHints: true,
  controlsOpen: true,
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
    controlsOpen: typeof r.controlsOpen === 'boolean' ? r.controlsOpen : d.controlsOpen,
    touchButtons: r.touchButtons === 'on' || r.touchButtons === 'off' || r.touchButtons === 'auto' ? r.touchButtons : d.touchButtons,
  };
}

/** The volume the sound system should use right now (0..1). */
export function effectiveVolume(s: Settings): number {
  return s.muted ? 0 : s.volume / 100;
}
