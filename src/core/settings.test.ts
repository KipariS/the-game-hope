import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, effectiveVolume, normalizeSettings } from './settings';

describe('settings', () => {
  it('falls back to defaults for missing or broken values', () => {
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ volume: 'loud', muted: 1, touchButtons: 'maybe' })).toEqual(DEFAULT_SETTINGS);
  });

  it('keeps volume within 0..100', () => {
    expect(normalizeSettings({ volume: 140 }).volume).toBe(100);
    expect(normalizeSettings({ volume: -5 }).volume).toBe(0);
  });

  it('mute wins over volume', () => {
    expect(effectiveVolume({ ...DEFAULT_SETTINGS, volume: 80 })).toBeCloseTo(0.8);
    expect(effectiveVolume({ ...DEFAULT_SETTINGS, volume: 80, muted: true })).toBe(0);
  });
});
