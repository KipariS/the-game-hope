import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, UI_SCALE } from '../config';
import { note, t } from '../content';
import heroParams from '../content/hero.json';
import { Hero, type HeroInput, type HeroState } from '../core/platformer/hero';
import { parseTiledLevel, type LevelGrid, type LevelObject, type TiledMap } from '../core/platformer/level';
import { services } from '../services';
import startLevel from '../assets/levels/start.json';
import worldUrl from '../assets/levels/start/world.png';
import skyUrl from '../assets/levels/start/sky.png';
import cityFarUrl from '../assets/levels/start/city_far.png';
import cityNearUrl from '../assets/levels/start/city_near.png';
import { createHeroineAnims, HEROINE, playHeroine, playHeroineScene, preloadHeroine } from './art/heroineSprites';
import { TouchControls } from './ui/TouchControls';

const FONT = 'monospace';
/** Game rules run at a fixed 60 steps per second, whatever the screen refresh rate. */
const STEP = 1 / 60;

type Keys = Record<'left' | 'right' | 'up' | 'down' | 'a' | 'd' | 'w' | 's' | 'space' | 'r' | 'g' | 'e' | 'esc', Phaser.Input.Keyboard.Key>;

/**
 * What the player is doing. `asleep` and `waking` are the opening: the heroine lies by the door,
 * comes to and gets up; only then the controls work. `reading` = a note is open, the hero stands still.
 */
type Mode = 'asleep' | 'waking' | 'play' | 'reading';

/** The parallax strips are drawn so that this many px of them stay above the ground line. */
const SKYLINE_LIFT = 32;
/** How close (px, hitbox center to note) the heroine must be to read a note. */
const READ_DISTANCE = 64;
/** Seconds the heroine stays out cold before she comes to on her own. */
const ASLEEP_FOR = 3.2;

/** Background layers: further away = moves slower. */
const PARALLAX = [
  { key: 'city-far', url: cityFarUrl, factor: 0.15 },
  { key: 'city-near', url: cityNearUrl, factor: 0.35 },
] as const;

/** The starting level: a two-storey house in the middle of the wasteland. The heroine wakes up by the door. */
export class LevelScene extends Phaser.Scene {
  private grid!: LevelGrid;
  private hero!: Hero;
  private sprite!: Phaser.GameObjects.Sprite;
  private keys!: Keys;
  private touch?: TouchControls;
  private acc = 0;
  private layers: { sprite: Phaser.GameObjects.TileSprite; factor: number }[] = [];
  private gridOverlay?: Phaser.GameObjects.Graphics;
  private ash: { sprite: Phaser.GameObjects.Rectangle; vx: number; vy: number; depth: number }[] = [];
  private lastScrollX = 0;
  private mode: Mode = 'play';
  private asleepTime = 0;
  private notes: { obj: LevelObject; sprite: Phaser.GameObjects.Image; glint: Phaser.GameObjects.Rectangle }[] = [];
  private prompt!: Phaser.GameObjects.Text;
  private nearNote?: LevelObject;
  private panel?: Phaser.GameObjects.Container;

  constructor() {
    super('Level');
  }

  preload(): void {
    this.load.image('level-world', worldUrl);
    this.load.image('level-sky', skyUrl);
    for (const l of PARALLAX) this.load.image(l.key, l.url);
    preloadHeroine(this);
  }

  create(): void {
    const level = parseTiledLevel(startLevel as TiledMap);
    this.grid = level.grid;
    this.hero = new Hero(heroParams, level.spawn);
    this.mode = level.spawnPose === 'wake' ? 'asleep' : 'play';
    this.asleepTime = 0;
    this.notes = [];
    this.panel = undefined;

    // Back to front: sky, far city, near city, the painted level (collisions are an invisible grid).
    this.add.image(0, 0, 'level-sky').setOrigin(0).setScrollFactor(0);
    this.layers = PARALLAX.map((l) => {
      const h = this.textures.get(l.key).getSourceImage().height;
      const sprite = this.add.tileSprite(0, GAME_HEIGHT - SKYLINE_LIFT - h, GAME_WIDTH, h, l.key).setOrigin(0).setScrollFactor(0);
      return { sprite, factor: l.factor };
    });
    this.add.image(0, 0, 'level-world').setOrigin(0);

    this.addNotes(level.objects);
    createHeroineAnims(this);
    this.sprite = this.add.sprite(0, 0, HEROINE.texture, 0).setOrigin(0.5, 1).setDepth(5);
    this.syncSprite();
    this.addAsh();
    this.prompt = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: `${Math.round(7 * UI_SCALE)}px`, color: '#e8d9b0', backgroundColor: '#0b0d12aa', padding: { x: 8, y: 4 } })
      .setOrigin(0.5, 1)
      .setDepth(9)
      .setVisible(false)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.openNote());

    const cam = this.cameras.main;
    cam.setBackgroundColor('#3a1c2c');
    cam.setBounds(0, 0, this.grid.pixelWidth, this.grid.pixelHeight);
    cam.setRoundPixels(true);
    // The opening frames the place given by the `camera` point (the whole house), then drifts to the heroine.
    const view = level.objects.find((o) => o.type === 'camera');
    const offsetX = this.mode === 'play' || !view ? 0 : this.sprite.x - view.x;
    cam.startFollow(this.sprite, true, 0.15, 0.15, offsetX, 0);

    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = kb.addKeys({
      left: K.LEFT, right: K.RIGHT, up: K.UP, down: K.DOWN,
      a: K.A, d: K.D, w: K.W, s: K.S,
      space: K.SPACE, r: K.R, g: K.G, e: K.E, esc: K.ESC,
    }) as Keys;
    // Stop arrows and Space from scrolling the page around the game.
    kb.addCapture([K.LEFT, K.RIGHT, K.UP, K.DOWN, K.SPACE]);

    this.touch = TouchControls.wanted(this) ? new TouchControls(this) : undefined;
    if (this.mode === 'asleep') {
      playHeroineScene(this.sprite, 'asleep');
      cam.fadeIn(2500, 0, 0, 0);
      // Any key or tap wakes her up sooner.
      kb.once('keydown', () => this.wakeUp());
      this.input.once('pointerdown', () => this.wakeUp());
    } else {
      this.showHint();
    }
    services.analytics.track('level_start', { level: 'start' });
  }

  /** Opening: she comes to, gets up, the camera drifts from the house to her, then the controls work. */
  private wakeUp(): void {
    if (this.mode !== 'asleep') return;
    this.mode = 'waking';
    playHeroineScene(this.sprite, 'wakeUp', () => {
      this.mode = 'play';
      this.tweens.add({ targets: this.cameras.main.followOffset, x: 0, duration: 1800, ease: 'Sine.easeInOut' });
      this.showHint();
      services.analytics.track('intro_done', { level: 'start' });
    });
  }

  /** Notes lie on the floor as small sheets of paper with a quiet glint. */
  private addNotes(objects: LevelObject[]): void {
    if (!this.textures.exists('note')) {
      // 20×7: a folded sheet lying on the floor, seen from the side. Colours from the palette.
      const g = this.make.graphics({}, false);
      g.fillStyle(0x24161a).fillRect(0, 3, 20, 4).fillRect(2, 1, 9, 3).fillRect(10, 0, 8, 4);
      g.fillStyle(0xe8d9b0).fillRect(1, 4, 18, 2).fillRect(3, 2, 7, 2).fillRect(11, 1, 6, 3);
      g.fillStyle(0xb9a582).fillRect(1, 5, 18, 1).fillRect(10, 2, 1, 3);
      g.fillStyle(0x6e5850).fillRect(4, 3, 4, 1).fillRect(12, 2, 4, 1);
      g.generateTexture('note', 20, 7);
      g.destroy();
    }
    for (const obj of objects.filter((o) => o.type === 'note')) {
      const sprite = this.add.image(Math.round(obj.x), Math.round(obj.y), 'note').setOrigin(0.5, 1).setDepth(4);
      const glint = this.add.rectangle(sprite.x + 5, sprite.y - 6, 2, 2, 0xffe2a0).setDepth(4).setAlpha(0);
      this.tweens.add({ targets: glint, alpha: 0.9, duration: 500, yoyo: true, hold: 200, repeatDelay: 2600, repeat: -1 });
      this.notes.push({ obj, sprite, glint });
    }
  }

  private updateNotePrompt(): void {
    const hero = this.hero;
    const near = this.mode === 'play'
      ? this.notes.find((n) => Math.abs(n.obj.x - hero.centerX) < READ_DISTANCE && Math.abs(n.obj.y - hero.bottom) < 24)
      : undefined;
    this.nearNote = near?.obj;
    this.prompt.setVisible(!!near);
    if (near) {
      this.prompt.setText(t(this.touch ? 'note.prompt.touch' : 'note.prompt'));
      this.prompt.setPosition(near.sprite.x, near.sprite.y - 84);
    }
  }

  /** A sheet of paper over the screen with the note's text. E, Esc or a tap closes it. */
  private openNote(): void {
    if (this.mode !== 'play' || !this.nearNote) return;
    const id = this.nearNote.props.note ?? '';
    const def = note(id);
    this.mode = 'reading';
    this.prompt.setVisible(false);
    const S = UI_SCALE;
    const w = 220 * S;
    const h = 170 * S;
    const shade = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x0b0d12, 0.55).setOrigin(0);
    const paper = this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, w, h, 0xe8d9b0).setStrokeStyle(4, 0x24161a);
    const style = { fontFamily: FONT, color: '#24161a', wordWrap: { width: w - 24 * S } };
    const title = this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2 - h / 2 + 10 * S, def.title, { ...style, fontSize: `${Math.round(9 * S)}px` }).setOrigin(0.5, 0);
    const body = this.add
      .text(GAME_WIDTH / 2 - w / 2 + 12 * S, GAME_HEIGHT / 2 - h / 2 + 28 * S, def.text, { ...style, fontSize: `${Math.round(7 * S)}px`, lineSpacing: 2 * S })
      .setOrigin(0, 0);
    const close = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 + h / 2 - 6 * S, t(this.touch ? 'note.close.touch' : 'note.close'), { ...style, color: '#6e5850', fontSize: `${Math.round(6 * S)}px` })
      .setOrigin(0.5, 1);
    this.panel = this.add.container(0, 0, [shade, paper, title, body, close]).setScrollFactor(0).setDepth(30).setAlpha(0);
    shade.setInteractive().on('pointerdown', () => this.closeNote());
    this.tweens.add({ targets: this.panel, alpha: 1, duration: 200 });
    services.analytics.track('note_read', { note: id });
  }

  private closeNote(): void {
    if (this.mode !== 'reading' || !this.panel) return;
    const panel = this.panel;
    this.panel = undefined;
    this.tweens.add({ targets: panel, alpha: 0, duration: 150, onComplete: () => panel.destroy() });
    // Back to play on the next frame, so the same key press does not open the note again.
    this.time.delayedCall(0, () => (this.mode = 'play'));
  }

  update(_time: number, deltaMs: number): void {
    const k = this.keys;
    if (this.mode === 'reading') {
      if (Phaser.Input.Keyboard.JustDown(k.esc) || Phaser.Input.Keyboard.JustDown(k.e)) this.closeNote();
    } else if (Phaser.Input.Keyboard.JustDown(k.esc)) {
      this.scene.start('Title');
      return;
    }
    if (Phaser.Input.Keyboard.JustDown(k.g)) this.toggleGrid();
    if (this.mode === 'play') {
      if (Phaser.Input.Keyboard.JustDown(k.r)) this.hero.respawn();
      if (Phaser.Input.Keyboard.JustDown(k.e)) this.openNote();
    }
    if (this.mode === 'asleep') {
      this.asleepTime += deltaMs / 1000;
      if (this.asleepTime > ASLEEP_FOR) this.wakeUp();
    }

    const input = this.mode === 'play' ? this.readInput() : { left: false, right: false, up: false, down: false, jump: false };
    // Cap the catch-up so a background tab does not fast-forward the hero.
    this.acc = Math.min(this.acc + deltaMs / 1000, 0.1);
    while (this.acc >= STEP) {
      for (const ev of this.hero.step(input, this.grid, STEP)) {
        if (ev === 'fell-out') services.analytics.track('hero_fell_out', { level: 'start' });
      }
      this.acc -= STEP;
    }
    this.syncSprite();
    this.updateNotePrompt();
    const scrollX = this.cameras.main.scrollX;
    for (const l of this.layers) l.sprite.tilePositionX = Math.round(scrollX * l.factor);
    this.moveAsh(deltaMs / 1000, scrollX - this.lastScrollX);
    this.lastScrollX = scrollX;
  }

  private readInput(): HeroInput {
    const k = this.keys;
    const tc = this.touch?.state;
    return {
      left: k.left.isDown || k.a.isDown || !!tc?.left,
      right: k.right.isDown || k.d.isDown || !!tc?.right,
      up: k.up.isDown || k.w.isDown || !!tc?.up,
      down: k.down.isDown || k.s.isDown || !!tc?.down,
      jump: k.space.isDown || !!tc?.jump,
    };
  }

  private syncSprite(): void {
    const hero = this.hero;
    this.sprite.setPosition(Math.round(hero.centerX + HEROINE.bodyOffsetX * hero.facing), Math.round(hero.bottom));
    this.sprite.setFlipX(hero.facing < 0);
    if (this.mode === 'asleep' || this.mode === 'waking') return; // a story animation is playing
    const state: HeroState = hero.state;
    playHeroine(this.sprite, state, Math.abs(hero.vx));
    // On a ladder the animation only moves while the hero moves.
    if (state === 'climb') {
      if (hero.vy === 0) this.sprite.anims.pause();
      else this.sprite.anims.resume();
    }
  }

  private showHint(): void {
    const lines = [t('level.hint.move'), t('level.hint.jump'), t('level.hint.ladder'), t('level.hint.keys')];
    const hint = this.add
      .text(GAME_WIDTH / 2, 4 * UI_SCALE, lines.join('\n'), {
        fontFamily: FONT,
        fontSize: `${Math.round(8 * UI_SCALE)}px`,
        color: '#e8d9b0',
        align: 'center',
        backgroundColor: '#0b0d12cc',
        padding: { x: 4 * UI_SCALE, y: 2 * UI_SCALE },
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(10);
    this.tweens.add({ targets: hint, alpha: 0, delay: 9000, duration: 1500 });
  }

  /** G shows the invisible collision grid: handy when editing a level in Tiled. */
  private toggleGrid(): void {
    if (this.gridOverlay) {
      this.gridOverlay.setVisible(!this.gridOverlay.visible);
      return;
    }
    const g = (this.gridOverlay = this.add.graphics().setDepth(8));
    const colors = { solid: 0x62978a, platform: 0xf6c66b, ladder: 0xffe2a0, empty: 0 } as const;
    const ts = this.grid.tileSize;
    for (let y = 0; y < this.grid.height; y++)
      for (let x = 0; x < this.grid.width; x++) {
        const kind = this.grid.kindAt(x, y);
        if (kind === 'empty') continue;
        g.fillStyle(colors[kind], 0.3).fillRect(x * ts, y * ts, ts, ts);
        g.lineStyle(1, colors[kind], 0.8).strokeRect(x * ts + 0.5, y * ts + 0.5, ts - 1, ts - 1);
      }
  }

  /** Ash and dust drifting across the screen; nearer flakes shift more when the camera moves. */
  private addAsh(): void {
    const colors = [0xa19a88, 0x93776a, 0xf6c66b];
    for (let i = 0; i < 70; i++) {
      const size = Phaser.Math.Between(0, 3) === 0 ? 3 : 2;
      const sprite = this.add
        .rectangle(Phaser.Math.Between(0, GAME_WIDTH), Phaser.Math.Between(0, GAME_HEIGHT), size, size, Phaser.Utils.Array.GetRandom(colors), Phaser.Math.FloatBetween(0.25, 0.7))
        .setScrollFactor(0)
        .setDepth(6);
      this.ash.push({ sprite, vx: -Phaser.Math.FloatBetween(8, 30), vy: Phaser.Math.FloatBetween(10, 40), depth: Phaser.Math.FloatBetween(0.5, 1.2) });
    }
  }

  private moveAsh(dt: number, camDx: number): void {
    for (const a of this.ash) {
      const p = a.sprite;
      p.x = Phaser.Math.Wrap(p.x + a.vx * dt - camDx * a.depth, -4, GAME_WIDTH + 4);
      p.y = Phaser.Math.Wrap(p.y + a.vy * dt, -4, GAME_HEIGHT + 4);
    }
  }
}
