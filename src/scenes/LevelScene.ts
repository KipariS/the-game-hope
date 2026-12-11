import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, UI_SCALE } from '../config';
import { t } from '../content';
import heroParams from '../content/hero.json';
import { Hero, type HeroInput, type HeroState } from '../core/platformer/hero';
import { parseTiledLevel, type LevelGrid, type TiledMap } from '../core/platformer/level';
import { services } from '../services';
import testLevel from '../assets/levels/test-level.json';
import worldUrl from '../assets/levels/test-level/world.png';
import skyUrl from '../assets/levels/test-level/sky.png';
import cityFarUrl from '../assets/levels/test-level/city_far.png';
import cityNearUrl from '../assets/levels/test-level/city_near.png';
import { createHeroineAnims, HEROINE, heroineTimeScale, preloadHeroine } from './art/heroineSprites';
import { TouchControls } from './ui/TouchControls';

const FONT = 'monospace';
/** Game rules run at a fixed 60 steps per second, whatever the screen refresh rate. */
const STEP = 1 / 60;

type Keys = Record<'left' | 'right' | 'up' | 'down' | 'a' | 'd' | 'w' | 's' | 'space' | 'r' | 'g' | 'esc', Phaser.Input.Keyboard.Key>;

/** Background layers: further away = moves slower. */
const PARALLAX = [
  { key: 'city-far', url: cityFarUrl, factor: 0.15 },
  { key: 'city-near', url: cityNearUrl, factor: 0.35 },
] as const;

/** Test level (M1): a placeholder hero runs, jumps and climbs ladders in a map made in Tiled. */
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
    const level = parseTiledLevel(testLevel as TiledMap);
    this.grid = level.grid;
    this.hero = new Hero(heroParams, level.spawn);

    // Back to front: sky, far city, near city, the painted level (collisions are an invisible grid).
    this.add.image(0, 0, 'level-sky').setOrigin(0).setScrollFactor(0);
    this.layers = PARALLAX.map((l) => {
      const h = this.textures.get(l.key).getSourceImage().height;
      const sprite = this.add.tileSprite(0, GAME_HEIGHT - h, GAME_WIDTH, h, l.key).setOrigin(0).setScrollFactor(0);
      return { sprite, factor: l.factor };
    });
    this.add.image(0, 0, 'level-world').setOrigin(0);

    createHeroineAnims(this);
    this.sprite = this.add.sprite(0, 0, HEROINE.texture, 0).setOrigin(0.5, 1).setDepth(5);
    this.syncSprite();
    this.addAsh();

    const cam = this.cameras.main;
    cam.setBackgroundColor('#3a1c2c');
    cam.setBounds(0, 0, this.grid.pixelWidth, this.grid.pixelHeight);
    cam.startFollow(this.sprite, true, 0.15, 0.15);
    cam.setRoundPixels(true);

    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = kb.addKeys({
      left: K.LEFT, right: K.RIGHT, up: K.UP, down: K.DOWN,
      a: K.A, d: K.D, w: K.W, s: K.S,
      space: K.SPACE, r: K.R, g: K.G, esc: K.ESC,
    }) as Keys;
    // Stop arrows and Space from scrolling the page around the game.
    kb.addCapture([K.LEFT, K.RIGHT, K.UP, K.DOWN, K.SPACE]);

    if (TouchControls.wanted(this)) this.touch = new TouchControls(this);
    this.showHint();
    services.analytics.track('level_start', { level: 'test' });
  }

  update(_time: number, deltaMs: number): void {
    if (Phaser.Input.Keyboard.JustDown(this.keys.esc)) {
      this.scene.start('Title');
      return;
    }
    if (Phaser.Input.Keyboard.JustDown(this.keys.r)) this.hero.respawn();
    if (Phaser.Input.Keyboard.JustDown(this.keys.g)) this.toggleGrid();

    const input = this.readInput();
    // Cap the catch-up so a background tab does not fast-forward the hero.
    this.acc = Math.min(this.acc + deltaMs / 1000, 0.1);
    while (this.acc >= STEP) {
      for (const ev of this.hero.step(input, this.grid, STEP)) {
        if (ev === 'fell-out') services.analytics.track('hero_fell_out', { level: 'test' });
      }
      this.acc -= STEP;
    }
    this.syncSprite();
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
    const state: HeroState = hero.state;
    this.sprite.anims.play(HEROINE.anim(state), true);
    this.sprite.anims.timeScale = heroineTimeScale(state, Math.abs(hero.vx));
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
