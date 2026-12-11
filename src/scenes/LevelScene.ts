import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, UI_SCALE } from '../config';
import { note, t } from '../content';
import heroParams from '../content/hero.json';
import { Hero, type HeroInput, type HeroState } from '../core/platformer/hero';
import { parseTiledLevel, type LevelGrid, type LevelObject, type Rect, type TiledMap } from '../core/platformer/level';
import { Rooms, type RoomLook } from '../core/platformer/rooms';
import { services } from '../services';
import startLevel from '../assets/levels/start.json';
import worldUrl from '../assets/levels/start/world.png';
import skyUrl from '../assets/levels/start/sky.png';
import cityFarUrl from '../assets/levels/start/city_far.png';
import cityNearUrl from '../assets/levels/start/city_near.png';
import interiorUrl from '../assets/levels/start/interior.png';
import facadeUrl from '../assets/levels/start/facade.png';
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
/** How close (px, hitbox center to the thing) the heroine must be to read a note / use a door / look at something. */
const REACH = { note: 48, door: 30, inspect: 30 } as const;
/** How dark a room is: the one she is in is open, rooms she has seen stay dim, the rest is pitch dark. */
const COVER_ALPHA: Record<RoomLook, number> = { lit: 0, seen: 0.72, dark: 1 };
const COVER_COLOR = 0x140c12;
/** Draw order. The facade hides the cutaway while she is outside. */
const DEPTH = { interior: 1, insideThings: 2, covers: 3, facade: 4, outsideThings: 4.5, hero: 5 } as const;

/** Something she can use with E (or a tap on the prompt): a note, the front door, a thing to look at. */
interface Usable {
  obj: LevelObject;
  kind: 'note' | 'door' | 'inspect';
  /** Where it can be used: in the street, inside the house, or both (the door). */
  side: 'outside' | 'inside' | 'both';
}
/** Seconds the heroine stays out cold before she comes to on her own. */
const ASLEEP_FOR = 3.2;

/** Background layers: further away = moves slower. */
const PARALLAX = [
  { key: 'city-far', url: cityFarUrl, factor: 0.15 },
  { key: 'city-near', url: cityNearUrl, factor: 0.35 },
] as const;

/**
 * The starting level: a two-storey house in the middle of the wasteland. Нора wakes up on the porch by the front door.
 * From the street the house is a facade; through the door you are inside, where rooms open as she walks in.
 */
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
  private usables: Usable[] = [];
  private prompt!: Phaser.GameObjects.Text;
  private near?: Usable;
  private panel?: Phaser.GameObjects.Container;
  private caption?: Phaser.GameObjects.Text;
  /** The house: from the street you see the facade; inside, rooms open up as she walks in. */
  private house?: {
    area: Rect;
    grid: LevelGrid;
    rooms: Rooms;
    facade: Phaser.GameObjects.Image;
    covers: Map<string, Phaser.GameObjects.Rectangle>;
  };
  private inside = false;

  constructor() {
    super('Level');
  }

  preload(): void {
    this.load.image('level-world', worldUrl);
    this.load.image('level-sky', skyUrl);
    for (const l of PARALLAX) this.load.image(l.key, l.url);
    this.load.image('level-interior', interiorUrl);
    this.load.image('level-facade', facadeUrl);
    preloadHeroine(this);
  }

  create(): void {
    const level = parseTiledLevel(startLevel as TiledMap);
    this.grid = level.grid;
    this.hero = new Hero(heroParams, level.spawn);
    this.mode = level.spawnPose === 'wake' ? 'asleep' : 'play';
    this.asleepTime = 0;
    this.usables = [];
    this.panel = undefined;
    this.caption = undefined;
    this.inside = false;

    // Back to front: sky, far city, near city, the painted level (collisions are an invisible grid).
    this.add.image(0, 0, 'level-sky').setOrigin(0).setScrollFactor(0);
    this.layers = PARALLAX.map((l) => {
      const h = this.textures.get(l.key).getSourceImage().height;
      const sprite = this.add.tileSprite(0, GAME_HEIGHT - SKYLINE_LIFT - h, GAME_WIDTH, h, l.key).setOrigin(0).setScrollFactor(0);
      return { sprite, factor: l.factor };
    });
    this.add.image(0, 0, 'level-world').setOrigin(0);
    this.addHouse(level);

    this.addUsables(level.objects);
    createHeroineAnims(this);
    this.sprite = this.add.sprite(0, 0, HEROINE.texture, 0).setOrigin(0.5, 1).setDepth(DEPTH.hero);
    this.syncSprite();
    this.addAsh();
    this.prompt = this.add
      .text(0, 0, '', { fontFamily: FONT, fontSize: `${Math.round(7 * UI_SCALE)}px`, color: '#e8d9b0', backgroundColor: '#0b0d12aa', padding: { x: 8, y: 4 } })
      .setOrigin(0.5, 1)
      .setDepth(9)
      .setVisible(false)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.use());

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

  /**
   * The house: its painted rooms (inside), the facade over them (outside) and a dark cover on every room.
   * A room's cover lifts when she walks in; rooms she has seen stay dim, the rest stays dark.
   */
  private addHouse(level: ReturnType<typeof parseTiledLevel>): void {
    this.house = undefined;
    if (!level.house) return;
    const { area, grid } = level.house;
    this.add.image(area.x, area.y, 'level-interior').setOrigin(0).setDepth(DEPTH.interior);
    const list = level.objects
      .filter((o) => o.type === 'room')
      .map((o) => ({ id: o.name, label: o.props.label ?? o.name, x: o.x, y: o.y, width: o.width, height: o.height }));
    const covers = new Map(
      list.map((r) => [r.id, this.add.rectangle(r.x, r.y, r.width, r.height, COVER_COLOR).setOrigin(0).setDepth(DEPTH.covers)]),
    );
    const facade = this.add.image(area.x, area.y, 'level-facade').setOrigin(0).setDepth(DEPTH.facade);
    this.house = { area, grid, rooms: new Rooms(list), facade, covers };
  }

  /** Notes lie on the floor as small sheets of paper with a quiet glint; the door and things to look at are invisible spots. */
  private addUsables(objects: LevelObject[]): void {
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
    for (const obj of objects) {
      if (obj.type !== 'note' && obj.type !== 'door' && obj.type !== 'inspect') continue;
      const side = obj.type === 'door' ? 'both' : obj.props.side === 'inside' ? 'inside' : 'outside';
      this.usables.push({ obj, kind: obj.type, side });
      if (obj.type !== 'note') continue;
      const depth = side === 'inside' ? DEPTH.insideThings : DEPTH.outsideThings;
      const sprite = this.add.image(Math.round(obj.x), Math.round(obj.y), 'note').setOrigin(0.5, 1).setDepth(depth);
      const glint = this.add.rectangle(sprite.x + 5, sprite.y - 6, 2, 2, 0xffe2a0).setDepth(depth).setAlpha(0);
      this.tweens.add({ targets: glint, alpha: 0.9, duration: 500, yoyo: true, hold: 200, repeatDelay: 2600, repeat: -1 });
    }
  }

  private updatePrompt(): void {
    const hero = this.hero;
    let best: Usable | undefined;
    let bestDist = Infinity;
    if (this.mode === 'play') {
      for (const u of this.usables) {
        if (u.side !== 'both' && (u.side === 'inside') !== this.inside) continue;
        const dist = Math.abs(u.obj.x - hero.centerX);
        if (dist < REACH[u.kind] && Math.abs(u.obj.y - hero.bottom) < 24 && dist < bestDist) {
          best = u;
          bestDist = dist;
        }
      }
    }
    this.near = best;
    this.prompt.setVisible(!!best);
    if (!best) return;
    const touch = this.touch ? '.touch' : '';
    const key = best.kind === 'door' ? (this.inside ? 'door.exit' : 'door.enter') : best.kind === 'note' ? 'note.prompt' : 'inspect.prompt';
    this.prompt.setText(t(key + touch));
    this.prompt.setPosition(Math.round(best.obj.x), Math.round(best.obj.y - 84));
  }

  /** E or a tap on the prompt: read, go through the door, or look at the thing. */
  private use(): void {
    const u = this.near;
    if (this.mode !== 'play' || !u) return;
    if (u.kind === 'note') this.openNote(u.obj);
    else if (u.kind === 'door') this.setInside(!this.inside);
    else this.say(t(u.obj.props.text ?? ''));
  }

  /** Walk in through the front door or out to the street: the facade fades, the right collisions switch on. */
  private setInside(inside: boolean, instant = false): void {
    const house = this.house;
    if (!house || inside === this.inside) return;
    this.inside = inside;
    this.hero.vx = 0;
    this.tweens.killTweensOf(house.facade);
    if (instant) house.facade.setAlpha(inside ? 0 : 1);
    else this.tweens.add({ targets: house.facade, alpha: inside ? 0 : 1, duration: 350, ease: 'Sine.easeInOut' });
    if (!inside) house.rooms.leave();
    this.updateRooms(instant);
    services.analytics.track(inside ? 'house_enter' : 'house_exit', { level: 'start' });
  }

  /** Lifts the cover of the room she is in; the room she left gets dim. Shows the room's name when she walks in. */
  private updateRooms(instant = false): void {
    const house = this.house;
    if (!house) return;
    const entered = this.inside ? house.rooms.update(this.hero.centerX, this.hero.bottom - 8) : undefined;
    if (!entered && !instant && this.inside) return;
    for (const [id, cover] of house.covers) {
      const alpha = COVER_ALPHA[house.rooms.look(id)];
      if (cover.alpha === alpha) continue;
      this.tweens.killTweensOf(cover);
      if (instant) cover.setAlpha(alpha);
      else this.tweens.add({ targets: cover, alpha, duration: 300, ease: 'Sine.easeOut' });
    }
    if (entered) {
      this.showRoomName(entered.label);
      services.analytics.track('room_enter', { room: entered.id });
    }
  }

  private showRoomName(label: string): void {
    const text = this.add
      .text(GAME_WIDTH / 2, 52 * UI_SCALE, label, { fontFamily: FONT, fontSize: `${Math.round(8 * UI_SCALE)}px`, color: '#e8d9b0' })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(10)
      .setAlpha(0);
    this.tweens.add({ targets: text, alpha: 0.9, duration: 300, yoyo: true, hold: 1200, onComplete: () => text.destroy() });
  }

  /** A short line over her head (what she sees or thinks), fades on its own. */
  private say(line: string): void {
    this.caption?.destroy();
    const caption = (this.caption = this.add
      .text(0, 0, line, {
        fontFamily: FONT,
        fontSize: `${Math.round(6.5 * UI_SCALE)}px`,
        color: '#e8d9b0',
        align: 'center',
        backgroundColor: '#0b0d12cc',
        padding: { x: 10, y: 6 },
        wordWrap: { width: 170 * UI_SCALE },
      })
      .setOrigin(0.5, 1)
      .setDepth(9));
    this.placeCaption();
    this.tweens.add({
      targets: caption,
      alpha: 0,
      delay: 2500 + line.length * 45,
      duration: 600,
      onComplete: () => {
        caption.destroy();
        if (this.caption === caption) this.caption = undefined;
      },
    });
  }

  private placeCaption(): void {
    this.caption?.setPosition(Math.round(this.hero.centerX), Math.round(this.hero.bottom - this.hero.params.height - 16));
  }

  /** A sheet of paper over the screen with the note's text. E, Esc or a tap closes it. */
  private openNote(obj: LevelObject): void {
    if (this.mode !== 'play') return;
    const id = obj.props.note ?? '';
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
      if (Phaser.Input.Keyboard.JustDown(k.r)) {
        this.hero.respawn();
        this.setInside(false, true);
      }
      if (Phaser.Input.Keyboard.JustDown(k.e)) this.use();
    }
    if (this.mode === 'asleep') {
      this.asleepTime += deltaMs / 1000;
      if (this.asleepTime > ASLEEP_FOR) this.wakeUp();
    }

    const input = this.mode === 'play' ? this.readInput() : { left: false, right: false, up: false, down: false, jump: false };
    // Cap the catch-up so a background tab does not fast-forward the hero.
    this.acc = Math.min(this.acc + deltaMs / 1000, 0.1);
    const grid = this.activeGrid;
    while (this.acc >= STEP) {
      for (const ev of this.hero.step(input, grid, STEP)) {
        if (ev === 'fell-out') {
          services.analytics.track('hero_fell_out', { level: 'start' });
          this.setInside(false, true);
        }
      }
      this.acc -= STEP;
    }
    this.syncSprite();
    this.updateRooms();
    this.updatePrompt();
    this.placeCaption();
    const scrollX = this.cameras.main.scrollX;
    for (const l of this.layers) l.sprite.tilePositionX = Math.round(scrollX * l.factor);
    this.moveAsh(deltaMs / 1000, scrollX - this.lastScrollX);
    this.lastScrollX = scrollX;
  }

  /** Collisions in force: inside the house its walls and floors count, in the street you walk past the facade. */
  private get activeGrid(): LevelGrid {
    return this.inside && this.house ? this.house.grid : this.grid;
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
      this.gridOverlay.destroy();
      this.gridOverlay = undefined;
      return;
    }
    // Shows the grid in force now (street or house); press G again after going through the door to refresh.
    const grid = this.activeGrid;
    const g = (this.gridOverlay = this.add.graphics().setDepth(8));
    const colors = { solid: 0x62978a, platform: 0xf6c66b, ladder: 0xffe2a0, empty: 0 } as const;
    const ts = grid.tileSize;
    for (let y = 0; y < grid.height; y++)
      for (let x = 0; x < grid.width; x++) {
        const kind = grid.kindAt(x, y);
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
