// When and how the level is saved. What is saved is said by LevelScene (captureWorld / restoreWorld).
//
// The level registers a "world" section in the save. Other systems register their own sections the same way:
// the backpack and crates are 'inventory' (LevelScene.create), later quests.
import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import { t } from '../content';
import { services } from '../services';
import type { LevelScene } from './LevelScene';
import { MENU_FONT } from './ui/fonts';

/** Where to put her back: hitbox top-left, and whether she is in the house. */
export interface HeroSpot {
  x: number;
  y: number;
  facing: 1 | -1;
  crouching: boolean;
  inside: boolean;
}

/** The "world" section: what has changed in the start level. Plain JSON. */
export interface WorldState {
  /** No spot = she has not got up yet; she starts at the spawn point. */
  hero?: HeroSpot;
  hatchOpen: boolean;
  /** Old saves only: item ids she carried before the backpack. Now the "inventory" section keeps them. */
  items?: string[];
  /** Usables already used: "kind:name" from the Tiled map (read notes, taken key, looked-at things). */
  used: string[];
  /** Rooms of the house she has seen. */
  rooms: string[];
  /** Fireplace / stove by name: 'dirty' (choked with ash), 'cold' or 'lit'. Missing in older saves. */
  hearths?: Record<string, 'dirty' | 'cold' | 'lit'>;
  /** Her hearts. Missing in older saves = full. */
  hp?: number;
  /** Dogs chased off for good (their order in the map). */
  dogsGone?: string[];
  /** The family dog's name, typed at the photo. Missing = not remembered yet. */
  dogName?: string;
}

/** Saves now and then even when nothing special happens (her position). */
const AUTOSAVE_EVERY = 15;
/** The "Сохранено" mark is not shown more often than this. */
const MARK_EVERY = 4;

export class LevelSave {
  private lastSpot?: HeroSpot;
  private sinceSave = 0;
  private lastMark = -Infinity;
  private started = false;

  constructor(
    private readonly scene: LevelScene,
    private readonly resume: boolean,
  ) {}

  /** Call at the end of create(). On "Continue" puts the saved world back; returns true if it did. */
  start(): boolean {
    const scene = this.scene;
    let restored = false;
    const off = services.save.register<WorldState | null>('world', {
      capture: () => (this.started ? scene.captureWorld(this.spot()) : null),
      restore: (w) => {
        if (w) {
          scene.restoreWorld(w);
          restored = true;
        }
      },
    });
    if (this.resume) services.save.restore();
    this.started = true;
    this.lastSpot = restored ? scene.heroSpot() : undefined;
    this.sinceSave = 0;

    // closing or hiding the tab saves too, so nothing is lost between autosaves
    const onHide = () => {
      if (document.visibilityState === 'hidden') this.save();
    };
    const onPageHide = () => this.save();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onPageHide);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      off();
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onPageHide);
    });
    return restored;
  }

  /** Every frame: remembers the last good spot and saves every few seconds. */
  update(dt: number): void {
    if (!this.started) return;
    this.lastSpot = this.scene.heroSpot() ?? this.lastSpot;
    this.sinceSave += dt;
    if (this.sinceSave >= AUTOSAVE_EVERY) this.save();
  }

  /** Writes the save. `mark`: show a small "Сохранено" in the corner (after something worth noting). */
  save(mark = false): void {
    // Before she has got up there is nothing to save yet: "Continue" would only replay the opening.
    if (!this.started || !this.spot()) return;
    this.sinceSave = 0;
    try {
      services.save.save(this.scene.placeName());
    } catch (e) {
      console.warn('[save] failed', e);
      return;
    }
    const now = this.scene.time.now / 1000;
    if (mark && now - this.lastMark > MARK_EVERY) {
      this.lastMark = now;
      this.showMark();
    }
  }

  private spot(): HeroSpot | undefined {
    return this.scene.heroSpot() ?? this.lastSpot;
  }

  private showMark(): void {
    const scene = this.scene;
    const mark = scene.add
      .text(GAME_WIDTH - 24, GAME_HEIGHT - 20, t('save.saved'), {
        fontFamily: `"${MENU_FONT}", monospace`,
        fontSize: '16px',
        color: '#e8d9b0',
      })
      .setOrigin(1, 1)
      .setScrollFactor(0)
      .setDepth(40)
      .setAlpha(0);
    scene.tweens.add({ targets: mark, alpha: 0.75, duration: 250, yoyo: true, hold: 1100, onComplete: () => mark.destroy() });
  }
}
