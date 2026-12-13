// Placeholder sounds made in code (no audio files yet), and the link between settings and the sound system.
import Phaser from 'phaser';
import { effectiveVolume } from '../../core/settings';
import { services } from '../../services';

export type UiSound = 'ui-move' | 'ui-ok' | 'ui-back';
export const WIND = 'amb-wind';

/** Makes master volume and mute follow the settings for the whole game. Call once at start. */
export function bindSoundToSettings(game: Phaser.Game): void {
  services.settings.watch((s) => {
    game.sound.volume = effectiveVolume(s);
  });
}

function audioContext(scene: Phaser.Scene): AudioContext | undefined {
  const manager = scene.sound as Partial<Phaser.Sound.WebAudioSoundManager>;
  return manager.context;
}

/** Creates the menu blips and the wind once. Silently does nothing where Web Audio is not available. */
export function createSounds(scene: Phaser.Scene): void {
  const ctx = audioContext(scene);
  if (!ctx || scene.cache.audio.exists('ui-move')) return;
  const rate = ctx.sampleRate;
  const tone = (key: string, parts: { hz: number; ms: number }[], gain: number) => {
    const total = parts.reduce((n, p) => n + Math.round((rate * p.ms) / 1000), 0);
    const buf = ctx.createBuffer(1, total, rate);
    const d = buf.getChannelData(0);
    let i = 0;
    let phase = 0;
    for (const p of parts) {
      const n = Math.round((rate * p.ms) / 1000);
      for (let j = 0; j < n; j++, i++) {
        phase += p.hz / rate;
        const square = phase % 1 < 0.5 ? 1 : -1; // old-school square wave
        const env = Math.min(1, j / (rate * 0.002)) * Math.pow(1 - j / n, 2);
        d[i] = square * env * gain;
      }
    }
    scene.cache.audio.add(key, buf);
  };
  tone('ui-move', [{ hz: 880, ms: 35 }], 0.12);
  tone('ui-ok', [{ hz: 660, ms: 50 }, { hz: 990, ms: 90 }], 0.12);
  tone('ui-back', [{ hz: 520, ms: 50 }, { hz: 350, ms: 80 }], 0.1);

  // Wind: brown noise with slow gusts. The end is cross-faded into the start so the loop has no click.
  const seconds = 8;
  const fade = Math.round(rate * 0.8);
  const n = Math.round(rate * seconds);
  const raw = new Float32Array(n + fade);
  let last = 0;
  for (let i = 0; i < raw.length; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    raw[i] = last;
  }
  const buf = ctx.createBuffer(1, n, rate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const gust = 0.55 + 0.3 * Math.sin((t / seconds) * Math.PI * 2) + 0.15 * Math.sin((t / seconds) * Math.PI * 6 + 1);
    let v = raw[i];
    if (i < fade) v = v * (i / fade) + raw[n + i] * (1 - i / fade);
    d[i] = v * gust * 3.2;
  }
  scene.cache.audio.add(WIND, buf);
}

export function playUi(scene: Phaser.Scene, key: UiSound): void {
  if (scene.cache.audio.exists(key)) scene.sound.play(key);
}
