import Phaser from 'phaser';
import { GAME_WIDTH } from '../config';
import { t } from '../content';
import heroParams from '../content/hero.json';
import { Hero, type HeroInput, type HeroState } from '../core/platformer/hero';
import { parseTiledLevel, type LevelGrid, type TiledMap } from '../core/platformer/level';
import { services } from '../services';
import testLevel from '../assets/levels/test-level.json';
import tilesUrl from '../assets/tilesets/placeholder.png';
import { createHeroPlaceholder, HERO_TEXTURE } from './art/heroPlaceholder';
import { TouchControls } from './ui/TouchControls';

const FONT = 'monospace';
/** Game rules run at a fixed 60 steps per second, whatever the screen refresh rate. */
const STEP = 1 / 60;

type Keys = Record<'left' | 'right' | 'up' | 'down' | 'a' | 'd' | 'w' | 's' | 'space' | 'r' | 'esc', Phaser.Input.Keyboard.Key>;

/** Test level (M1): a placeholder hero runs, jumps and climbs ladders in a map made in Tiled. */
export class LevelScene extends Phaser.Scene {
  private grid!: LevelGrid;
  private hero!: Hero;
  private sprite!: Phaser.GameObjects.Sprite;
  private keys!: Keys;
  private touch?: TouchControls;
  private acc = 0;

  constructor() {
    super('Level');
  }

  preload(): void {
    this.load.image('tiles-placeholder', tilesUrl);
    this.load.tilemapTiledJSON('test-level', testLevel);
  }

  create(): void {
    const map = this.make.tilemap({ key: 'test-level' });
    const tileset = map.addTilesetImage('placeholder', 'tiles-placeholder');
    if (!tileset) throw new Error('Tileset "placeholder" not found in the map');
    map.createLayer('background', tileset);
    map.createLayer('world', tileset);

    const level = parseTiledLevel(testLevel as TiledMap);
    this.grid = level.grid;
    this.hero = new Hero(heroParams, level.spawn);

    createHeroPlaceholder(this);
    this.sprite = this.add.sprite(0, 0, HERO_TEXTURE, 'idle').setOrigin(0.5, 1);
    this.syncSprite();

    const cam = this.cameras.main;
    cam.setBackgroundColor('#6b3f26'); // dusty sunset sky
    cam.setBounds(0, 0, this.grid.pixelWidth, this.grid.pixelHeight);
    cam.startFollow(this.sprite, true, 0.15, 0.15);
    cam.setRoundPixels(true);

    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = kb.addKeys({
      left: K.LEFT, right: K.RIGHT, up: K.UP, down: K.DOWN,
      a: K.A, d: K.D, w: K.W, s: K.S,
      space: K.SPACE, r: K.R, esc: K.ESC,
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
    this.sprite.setPosition(Math.round(hero.centerX), Math.round(hero.bottom));
    this.sprite.setFlipX(hero.facing < 0);
    const state: HeroState = hero.state;
    this.sprite.anims.play(`hero-${state}`, true);
    // On a ladder the animation only moves while the hero moves.
    if (state === 'climb') {
      if (hero.vy === 0) this.sprite.anims.pause();
      else this.sprite.anims.resume();
    }
  }

  private showHint(): void {
    const lines = [t('level.hint.move'), t('level.hint.jump'), t('level.hint.ladder'), t('level.hint.keys')];
    const hint = this.add
      .text(GAME_WIDTH / 2, 4, lines.join('\n'), {
        fontFamily: FONT,
        fontSize: '8px',
        color: '#e8d9b0',
        align: 'center',
        backgroundColor: '#0b0d12cc',
        padding: { x: 4, y: 2 },
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(10);
    this.tweens.add({ targets: hint, alpha: 0, delay: 9000, duration: 1500 });
  }
}
