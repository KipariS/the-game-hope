import Phaser from 'phaser';
import { BUILD_ID, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { addArt, addArtTiles, addStrip, artHeight, loadArt, loadArtTiles, scrollStrip } from './art/hd';
import { installPixelView, type PixelView } from './pixelView';
import { t } from '../content';
import { VOLUME_STEP, type TouchButtons } from '../core/settings';
import type { SaveSnapshot } from '../core/save/saveGame';
import { services } from '../services';
import skyUrl from '../assets/levels/start/sky@2x.png';
import cityFarUrl from '../assets/levels/start/city_far@2x.png';
import cityNearUrl from '../assets/levels/start/city_near@2x.png';
import facadeUrl from '../assets/levels/start/facade@2x.png';
import { MENU_FONT } from './ui/fonts';
import { createSounds, playUi, WIND, type UiSound } from './ui/sound';

/** Colours from the «Ржавый закат» palette. */
const C = {
  text: '#e8d9b0',
  accent: '#f0b35a',
  dim: '#8a8478',
  off: '#4f4a46',
  soon: '#6e6258',
  shadow: '#140c12',
};

/** The still behind the menu: the level around the house at dusk, a bit to the right so the menu has room. */
const SHOT = { scrollX: 1180, scrollY: 60, house: { x: 1824, y: 320 } };
const PARALLAX = [
  { key: 'city-far', url: cityFarUrl, speed: 4 },
  { key: 'city-near', url: cityNearUrl, speed: 9 },
] as const;
const SKYLINE_LIFT = 32;

const MENU_X = 150;
const ROW_H = 64;
/** Right edge of setting values (from MENU_X). */
const VALUE_RIGHT = 1000;
/** The settings card. */
const PANEL = { x: 90, y: 40, w: 1170, h: 820 };
/** Volume bar: offset from MENU_X, segment width and gap. */
const BAR = { x: 600, seg: 20, gap: 8 };

/** One line of a menu page. */
interface Row {
  label: string;
  /** Text on the right: the current value of a setting. */
  value?: () => string;
  /** A second, smaller line under the label (the save's place and time). */
  sub?: () => string;
  enabled?: () => boolean;
  /** Greyed out with a "скоро" tag: a setting planned for later. */
  soon?: boolean;
  select?: () => void;
  /** ← / → on a setting. */
  change?: (dir: -1 | 1) => void;
}

interface Page {
  title?: string;
  text?: string;
  rows: Row[];
  keys: string;
  back?: () => void;
  /** Rows start lower/higher and are smaller on long pages. */
  top: number;
  /** Settings: a dark card over the scene, the logo hides. */
  panel?: boolean;
}

/**
 * Title screen with the main menu: Continue (when there is a save), New game, Settings.
 * Keyboard (↑↓ / WS, Enter / Space / E, ← →, Esc), mouse and touch all work.
 */
// The level's ground behind the house, as 2× columns (tools/art/bake_level.py).
const worldUrls = import.meta.glob('../assets/levels/start/world@2x-*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export class TitleScene extends Phaser.Scene {
  private worldPieces = 0;
  private page!: Page;
  private pageObjects: Phaser.GameObjects.GameObject[] = [];
  private rowTexts: { row: Row; label: Phaser.GameObjects.Text; value?: Phaser.GameObjects.Text; sub?: Phaser.GameObjects.Text }[] = [];
  private cursor!: Phaser.GameObjects.Text;
  private index = 0;
  private layers: { sprite: Phaser.GameObjects.TileSprite; speed: number; offset: number }[] = [];
  private wind?: Phaser.Sound.BaseSound;
  private leaving = false;
  private view!: PixelView;
  private logo: Phaser.GameObjects.GameObject[] = [];
  /** The segmented volume bar, redrawn on change. */
  private volumeGfx?: Phaser.GameObjects.Graphics;

  constructor() {
    super('Title');
  }

  preload(): void {
    loadArt(this, 'level-sky', skyUrl);
    for (const l of PARALLAX) loadArt(this, l.key, l.url);
    this.worldPieces = loadArtTiles(this, 'level-world', worldUrls);
    loadArt(this, 'level-facade', facadeUrl);
  }

  create(): void {
    this.leaving = false;
    this.view = installPixelView(this);
    this.drawBackdrop();
    this.addAsh();
    this.drawLogo();
    this.cursor = this.add.text(0, 0, '>', this.style(32, C.accent)).setOrigin(1, 0.5).setDepth(5);
    this.tweens.add({ targets: this.cursor, alpha: 0.35, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.add.text(GAME_WIDTH - 16, GAME_HEIGHT - 12, `${t('build.label')} ${BUILD_ID}`, this.style(16, '#5a4a4a')).setOrigin(1, 1);

    createSounds(this);
    this.startWind();
    this.bindKeys();
    this.showMain();
    this.view.fadeIn(600);
    services.analytics.track('title_shown', { build: BUILD_ID, hasSave: services.save.exists });
  }

  update(_time: number, deltaMs: number): void {
    for (const l of this.layers) {
      l.offset += (l.speed * deltaMs) / 1000;
      scrollStrip(l.sprite, l.offset);
    }
  }

  // ---------- pages ----------

  private showMain(): void {
    const save = services.save.peek();
    const rows: Row[] = [
      { label: t('menu.continue'), enabled: () => !!save, sub: () => (save ? describeSave(save) : t('menu.noSave')), select: () => this.continueGame() },
      { label: t('menu.newGame'), select: () => (save ? this.showConfirmNew() : this.newGame()) },
      { label: t('menu.settings'), select: () => this.showSettings() },
    ];
    this.setPage({ rows, keys: t('menu.keys'), top: 450 }, save ? 0 : 1);
  }

  private showConfirmNew(): void {
    const rows: Row[] = [
      { label: t('menu.cancel'), select: () => this.showMain() },
      { label: t('menu.confirmNew.yes'), select: () => this.newGame() },
    ];
    this.setPage({ title: t('menu.confirmNew.title'), text: t('menu.confirmNew.text'), rows, keys: t('menu.keys'), back: () => this.showMain(), top: 580 }, 0);
  }

  private showSettings(focus = 0): void {
    const st = services.settings;
    const onOff = (v: boolean) => t(v ? 'settings.on' : 'settings.off');
    const touchOrder: TouchButtons[] = ['auto', 'on', 'off'];
    const cycleTouch = (dir: -1 | 1) => {
      const i = touchOrder.indexOf(st.get().touchButtons);
      st.set({ touchButtons: touchOrder[(i + dir + touchOrder.length) % touchOrder.length] });
    };
    const soon = (key: string): Row => ({ label: t(key), soon: true });
    const rows: Row[] = [
      {
        label: t('settings.volume'),
        value: () => (st.get().muted ? t('settings.off') : `${st.get().volume}%`),
        change: (dir) => {
          st.set({ volume: st.get().volume + dir * VOLUME_STEP, muted: false });
          playUi(this, 'ui-move');
        },
        select: () => {
          // Enter on the volume goes up, and wraps round to 0 after 100 (handy with a mouse).
          const v = st.get().volume;
          st.set({ volume: v >= 100 ? 0 : v + VOLUME_STEP, muted: false });
          playUi(this, 'ui-move');
        },
      },
      { label: t('settings.sound'), value: () => onOff(!st.get().muted), select: () => st.set({ muted: !st.get().muted }), change: () => st.set({ muted: !st.get().muted }) },
      { label: t('settings.fullscreen'), value: () => onOff(this.scale.isFullscreen), select: () => this.toggleFullscreen(), change: () => this.toggleFullscreen() },
      { label: t('settings.hints'), value: () => onOff(st.get().showHints), select: () => st.set({ showHints: !st.get().showHints }), change: () => st.set({ showHints: !st.get().showHints }) },
      { label: t('settings.touch'), value: () => t(`settings.${st.get().touchButtons}`), select: () => cycleTouch(1), change: cycleTouch },
      soon('settings.soon.audioMix'),
      soon('settings.soon.language'),
      soon('settings.soon.textSize'),
      soon('settings.soon.brightness'),
      soon('settings.soon.controls'),
      soon('settings.soon.cloud'),
      { label: t('menu.back'), select: () => this.showMain() },
    ];
    this.setPage({ title: t('settings.title'), rows, keys: t('menu.keys.settings'), back: () => this.showMain(), top: 210, panel: true }, focus);
  }

  private setPage(page: Page, focus: number): void {
    for (const o of this.pageObjects) o.destroy();
    this.pageObjects = [];
    this.rowTexts = [];
    this.volumeGfx = undefined;
    this.page = page;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      this.pageObjects.push(o);
      return o;
    };
    const panel = !!page.panel;
    for (const o of this.logo) this.tweens.add({ targets: o, alpha: panel ? 0 : 1, duration: 220 });
    if (panel) {
      const card = add(this.add.graphics());
      card.fillStyle(0x140c12, 0.88).fillRoundedRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, 12);
      card.lineStyle(4, 0x6e4a3a, 1).strokeRoundedRect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, 12);
    }
    const rowH = panel ? 52 : ROW_H;
    const size = panel ? 24 : 32;
    if (page.title) add(this.add.text(MENU_X, page.top - (panel ? 110 : 130), page.title, this.style(40, C.accent)));
    if (page.text) add(this.add.text(MENU_X, page.top - 60, page.text, this.style(16, C.dim)));

    let y = page.top;
    const soonRows = page.rows.filter((r) => r.soon);
    let soonIndex = 0;
    page.rows.forEach((row, i) => {
      if (row.soon) {
        // planned settings: two columns of greyed lines with a "скоро" tag, not selectable
        if (soonIndex === 0) {
          y += 16;
          add(this.add.text(MENU_X, y, t('settings.soon.header'), this.style(16, C.accent)).setOrigin(0, 0.5).setAlpha(0.75));
          y += 44;
        }
        const label = add(this.add.text(MENU_X, y, row.label, this.style(16, C.soon)).setOrigin(0, 0.5));
        add(this.add.text(MENU_X + VALUE_RIGHT, y, t('settings.soon'), { ...this.style(16, C.shadow), backgroundColor: C.soon, padding: { x: 8, y: 4 } }).setOrigin(1, 0.5));
        this.rowTexts.push({ row, label });
        soonIndex++;
        y += soonIndex === soonRows.length ? 64 : 36;
        return;
      }
      const label = add(this.add.text(MENU_X, y, row.label, this.style(size, C.text)).setOrigin(0, 0.5));
      const value = row.value ? add(this.add.text(MENU_X + VALUE_RIGHT, y, '', this.style(size, C.text)).setOrigin(1, 0.5)) : undefined;
      const sub = row.sub ? add(this.add.text(MENU_X + 2, y + 36, '', this.style(16, C.dim)).setOrigin(0, 0.5)) : undefined;
      if (row.change && row.label === t('settings.volume')) {
        this.volumeGfx = add(this.add.graphics());
        this.volumeGfx.setData('y', y);
      }
      // the whole line is a button: the label, its value and the empty space between them
      const hit = add(this.add.zone(MENU_X - 40, y, VALUE_RIGHT + 60, rowH).setOrigin(0, 0.5).setInteractive({ useHandCursor: true }));
      hit.on('pointerover', () => this.focus(i, true));
      hit.on('pointerdown', (p: Phaser.Input.Pointer) => {
        this.focus(i, false);
        // on the volume line a click on the bar sets the volume right there
        if (row === page.rows[0] && this.volumeGfx && p.worldX >= MENU_X + BAR.x - 10) {
          const v = Phaser.Math.Clamp(Math.ceil((p.worldX - MENU_X - BAR.x) / (BAR.seg + BAR.gap)), 0, 10) * 10;
          services.settings.set({ volume: v, muted: false });
          playUi(this, 'ui-move');
          this.refresh();
        } else this.activate();
      });
      this.rowTexts.push({ row, label, value, sub });
      y += rowH + (sub ? 32 : 0);
    });
    add(this.add.text(MENU_X, panel ? PANEL.y + PANEL.h - 22 : GAME_HEIGHT - 40, page.keys, this.style(16, C.soon)).setOrigin(0, 1));
    this.index = -1;
    this.focus(this.firstSelectable(focus, 1), false);
    for (const o of this.pageObjects) {
      const target = o as unknown as { alpha?: number };
      const to = target.alpha;
      if (typeof to !== 'number') continue; // zones have no alpha
      target.alpha = 0;
      this.tweens.add({ targets: o, alpha: to, duration: 220 });
    }
  }

  /** Ten amber segments, the filled ones for the current volume; all dim while muted. */
  private drawVolume(on: boolean): void {
    const g = this.volumeGfx;
    if (!g) return;
    const { volume, muted } = services.settings.get();
    const y = g.getData('y') as number;
    g.clear();
    for (let i = 0; i < 10; i++) {
      const filled = !muted && i < Math.round(volume / 10);
      const x = MENU_X + BAR.x + i * (BAR.seg + BAR.gap);
      const h = 8 + i * 2; // rising like a signal meter
      g.fillStyle(filled ? (on ? 0xf0b35a : 0xe8d9b0) : 0x4f4a46, 1).fillRect(x, y + 12 - h, BAR.seg, h);
    }
  }

  // ---------- selection ----------

  private selectable(i: number): boolean {
    const row = this.page.rows[i];
    return !!row && !row.soon && (row.enabled?.() ?? true);
  }

  private firstSelectable(from: number, dir: 1 | -1): number {
    const n = this.page.rows.length;
    for (let k = 0; k < n; k++) {
      const i = (((from + k * dir) % n) + n) % n;
      if (this.selectable(i)) return i;
    }
    return 0;
  }

  private move(dir: 1 | -1): void {
    this.focus(this.firstSelectable(this.index + dir, dir), true);
  }

  private focus(i: number, sound: boolean): void {
    if (!this.selectable(i)) return;
    if (sound && i !== this.index) playUi(this, 'ui-move');
    this.index = i;
    this.refresh();
  }

  /** Redraws colours and values: the focused line is amber with a blinking marker, disabled lines are grey. */
  private refresh(): void {
    this.rowTexts.forEach(({ row, label, value, sub }, i) => {
      const on = i === this.index;
      const enabled = row.enabled?.() ?? true;
      const color = row.soon ? C.soon : !enabled ? C.off : on ? C.accent : C.text;
      label.setColor(color);
      if (!row.soon) label.setX(MENU_X + (on ? 8 : 0));
      if (value) value.setText(row.value!()).setColor(on ? C.accent : C.dim);
      if (sub) sub.setText(row.sub!()).setColor(enabled ? C.dim : C.off);
      if (on) this.cursor.setPosition(MENU_X - 16, label.y);
      if (row.change && row.label === t('settings.volume')) this.drawVolume(on);
    });
  }

  private activate(dir?: -1 | 1): void {
    if (this.leaving) return;
    const row = this.page.rows[this.index];
    if (!row || !this.selectable(this.index)) return;
    if (dir && row.change) row.change(dir);
    else if (!dir && row.select) {
      const sound: UiSound = row.label === t('menu.back') || row.label === t('menu.cancel') ? 'ui-back' : 'ui-ok';
      if (row.label !== t('settings.volume')) playUi(this, sound);
      row.select();
    } else return;
    if (this.rowTexts.length && this.page.rows[this.index] === row) this.refresh();
  }

  private bindKeys(): void {
    const kb = this.input.keyboard!;
    kb.on('keydown', (e: KeyboardEvent) => {
      switch (e.code) {
        case 'ArrowUp':
        case 'KeyW':
          return this.move(-1);
        case 'ArrowDown':
        case 'KeyS':
          return this.move(1);
        case 'ArrowLeft':
        case 'KeyA':
          return this.activate(-1);
        case 'ArrowRight':
        case 'KeyD':
          return this.activate(1);
        case 'Enter':
        case 'NumpadEnter':
        case 'Space':
        case 'KeyE':
          return this.activate();
        case 'Escape':
        case 'Backspace':
          if (this.page.back) {
            playUi(this, 'ui-back');
            this.page.back();
          }
      }
    });
    const K = Phaser.Input.Keyboard.KeyCodes;
    kb.addCapture([K.UP, K.DOWN, K.LEFT, K.RIGHT, K.SPACE]);
  }

  // ---------- actions ----------

  private continueGame(): void {
    this.leave({ resume: true }, 'menu_continue');
  }

  private newGame(): void {
    services.save.clear();
    this.leave({}, 'menu_new_game');
  }

  private leave(data: { resume?: boolean }, event: string): void {
    if (this.leaving) return;
    this.leaving = true;
    services.analytics.track(event);
    const wind = this.wind;
    if (wind) this.tweens.add({ targets: wind, volume: 0, duration: 500 });
    this.view.fadeOut(500, () => this.scene.start('Level', data));
  }

  private toggleFullscreen(): void {
    if (this.scale.isFullscreen) this.scale.stopFullscreen();
    else this.scale.startFullscreen();
    // the browser switches a moment later
    this.time.delayedCall(250, () => this.refresh());
  }

  private startWind(): void {
    if (!this.cache.audio.exists(WIND)) return;
    const start = () => {
      if (!this.sys.isActive()) return;
      this.wind = this.sound.add(WIND, { loop: true, volume: 0 });
      this.wind.play();
      this.tweens.add({ targets: this.wind, volume: 0.5, duration: 2500 });
    };
    if (this.sound.locked) this.sound.once(Phaser.Sound.Events.UNLOCKED, start);
    else start();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.sound.off(Phaser.Sound.Events.UNLOCKED, start);
      this.wind?.destroy();
      this.wind = undefined;
    });
  }

  // ---------- art ----------

  private style(px: number, color: string, bold = false): Phaser.Types.GameObjects.Text.TextStyle {
    return { fontFamily: `"${MENU_FONT}", monospace`, fontSize: `${px}px`, fontStyle: bold ? 'bold' : 'normal', color };
  }

  /** A still from the level: sunset sky, the city drifting slowly, the house in the wasteland; dark on the left for the menu. */
  private drawBackdrop(): void {
    addArt(this, 0, 0, 'level-sky').setOrigin(0);
    this.layers = PARALLAX.map((l) => {
      const h = artHeight(this, l.key);
      const sprite = addStrip(this, 0, GAME_HEIGHT - SKYLINE_LIFT - h, GAME_WIDTH, l.key).setOrigin(0);
      const offset = SHOT.scrollX * (l.key === 'city-far' ? 0.15 : 0.35);
      scrollStrip(sprite, offset);
      return { sprite, speed: l.speed, offset };
    });
    addArtTiles(this, -SHOT.scrollX, -SHOT.scrollY, 'level-world', this.worldPieces);
    addArt(this, SHOT.house.x - SHOT.scrollX, SHOT.house.y - SHOT.scrollY, 'level-facade').setOrigin(0);

    // a soft dark band on the left so the menu reads well, and a vignette at the top and bottom
    if (!this.textures.exists('menu-shade')) {
      const tex = this.textures.createCanvas('menu-shade', GAME_WIDTH, GAME_HEIGHT)!;
      const ctx = tex.context;
      const side = ctx.createLinearGradient(0, 0, 1000, 0);
      side.addColorStop(0, 'rgba(20,12,18,0.88)');
      side.addColorStop(0.45, 'rgba(20,12,18,0.6)');
      side.addColorStop(1, 'rgba(20,12,18,0)');
      ctx.fillStyle = side;
      ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
      const vert = ctx.createLinearGradient(0, 0, 0, GAME_HEIGHT);
      vert.addColorStop(0, 'rgba(20,12,18,0.4)');
      vert.addColorStop(0.15, 'rgba(20,12,18,0)');
      vert.addColorStop(0.85, 'rgba(20,12,18,0)');
      vert.addColorStop(1, 'rgba(20,12,18,0.45)');
      ctx.fillStyle = vert;
      ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
      tex.refresh();
    }
    this.add.image(0, 0, 'menu-shade').setOrigin(0);
  }

  private drawLogo(): void {
    const x = MENU_X - 6;
    const shadow = this.add.text(x + 8, 120 + 8, t('game.title'), this.style(64, C.shadow));
    const title = this.add.text(x, 120, t('game.title'), this.style(64, C.text));
    // a warm sunset gradient across the letters
    const grad = title.context.createLinearGradient(0, 0, 0, title.height);
    grad.addColorStop(0, '#ffe2a0');
    grad.addColorStop(0.55, '#f0b35a');
    grad.addColorStop(1, '#c0603a');
    title.setFill(grad);
    const sub = this.add.text(x + 4, 224, `${t('game.part')}  ·  ${t('game.subtitle')}`, this.style(16, C.dim));
    // a tiny radio light by the subtitle: somebody may be listening
    const light = this.add.rectangle(x - 18, 232, 8, 8, 0xff5a3c);
    this.tweens.add({ targets: light, alpha: 0.1, duration: 400, yoyo: true, repeat: -1, repeatDelay: 1100 });
    this.logo = [shadow, title, sub];
  }

  /** Slowly falling ash, like in the level. */
  private addAsh(): void {
    for (let i = 0; i < 70; i++) {
      const size = Phaser.Math.Between(0, 3) === 0 ? 6 : 3;
      const p = this.add.rectangle(
        Phaser.Math.Between(0, GAME_WIDTH),
        Phaser.Math.Between(-GAME_HEIGHT, GAME_HEIGHT),
        size,
        size,
        0x8a8f99,
        Phaser.Math.FloatBetween(0.2, 0.6),
      );
      this.tweens.add({
        targets: p,
        y: GAME_HEIGHT + 8,
        x: p.x + Phaser.Math.Between(-80, 40),
        duration: Phaser.Math.Between(9000, 18000),
        repeat: -1,
        onRepeat: () => {
          p.y = -8;
        },
      });
    }
  }
}

/** "Дом: Прихожая · сегодня, 09:40" */
function describeSave(s: SaveSnapshot): string {
  const d = new Date(s.savedAt);
  const now = new Date();
  const time = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  const dayDiff = Math.round((startOfDay(now) - startOfDay(d)) / 86_400_000);
  const day = dayDiff === 0 ? t('menu.today') : dayDiff === 1 ? t('menu.yesterday') : d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
  return [s.place, `${day}, ${time}`].filter(Boolean).join('  ·  ');
}

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}
