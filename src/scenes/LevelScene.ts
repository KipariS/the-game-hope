import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, UI_SCALE } from '../config';
import { items, lootTables, note, t } from '../content';
import heroParams from '../content/hero.json';
import { Hero, type HeroInput, type HeroState } from '../core/platformer/hero';
import { parseTiledLevel, rectContains, type LevelGrid, type LevelObject, type Rect, type TiledMap } from '../core/platformer/level';
import { Rooms, type RoomLook } from '../core/platformer/rooms';
import { services } from '../services';
import { DEFAULT_SEARCH_TIME, LootState, type Container, type LootSaveData } from '../core/loot';
import type { Inventory } from '../core/inventory';
import { LevelSave, type HeroSpot, type WorldState } from './LevelSave';
import startLevel from '../assets/levels/start.json';
import worldUrl from '../assets/levels/start/world.png';
import skyUrl from '../assets/levels/start/sky.png';
import cityFarUrl from '../assets/levels/start/city_far.png';
import cityNearUrl from '../assets/levels/start/city_near.png';
import interiorUrl from '../assets/levels/start/interior.png';
import facadeUrl from '../assets/levels/start/facade.png';
import basementUrl from '../assets/levels/start/basement.png';
import hatchUrl from '../assets/levels/start/hatch.png';
import yardUrl from '../assets/levels/start/yard.png';
import { createSparkleTextures, parseGlint, Sparkle } from './art/sparkle';
import { createHeroineAnims, HEROINE, playHeroine, playHeroineScene, preloadHeroine } from './art/heroineSprites';
import { TouchControls } from './ui/TouchControls';
import { InventoryPanel, preloadItemIcons } from './ui/InventoryPanel';
import { BackpackHud } from './ui/BackpackHud';
import { ActionPrompt, SpeechBubble, showPlaceBanner } from './ui/Notices';
import { ControlsPanel } from './ui/ControlsPanel';
import type { Accent } from './ui/pixelUi';

// Crate sprites: src/assets/sprites/containers/<look>_closed.png and <look>_open.png (tools/art/make_items.py).
const crateUrls = import.meta.glob('../assets/sprites/containers/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const FONT = 'monospace';
/** Game rules run at a fixed 60 steps per second, whatever the screen refresh rate. */
const STEP = 1 / 60;

type Keys = Record<'left' | 'right' | 'up' | 'down' | 'a' | 'd' | 'w' | 's' | 'space' | 'r' | 'g' | 'e' | 'esc' | 'i' | 'tab' | 'enter' | 'h', Phaser.Input.Keyboard.Key>;

/**
 * What the player is doing. `asleep` and `waking` are the opening: the heroine lies by the door,
 * comes to and gets up; only then the controls work. `reading` = a note is open, the hero stands still.
 * `searching` = she is going through a crate (moving cancels it); `inventory` = the backpack / crate window is open.
 */
type Mode = 'asleep' | 'waking' | 'play' | 'reading' | 'searching' | 'inventory';

/** The parallax strips are drawn so that this many px of them stay above the ground line. */
const SKYLINE_LIFT = 32;
/** How close (px, hitbox center to the thing) the heroine must be to read a note / use a door / look at something. */
const REACH = { note: 48, door: 30, inspect: 30, pickup: 30, hatch: 30, container: 44 } as const;
/** How dark a room is: the one she is in is open, rooms she has seen stay dim, the rest is pitch dark. */
const COVER_ALPHA: Record<RoomLook, number> = { lit: 0, seen: 0.72, dark: 1 };
const COVER_COLOR = 0x140c12;
/** Draw order. The facade hides the cutaway while she is outside. */
const DEPTH = { yard: 0.5, interior: 1, insideThings: 2, covers: 3, facade: 4, outsideThings: 4.5, hero: 5 } as const;

/**
 * Something she can use with E (or a tap on the prompt): a note, the front door, a thing to look at,
 * a thing to pick up (the key), the locked hatch to the basement.
 */
interface Usable {
  obj: LevelObject;
  kind: UsableKind;
  /** Where it can be used: in the street, inside the house, or both (the door). */
  side: 'outside' | 'inside' | 'both';
  /** Down in the basement: seen only once the hatch is open. */
  inBasement: boolean;
  /** The little glint that says "you can press E here". It stops once she has used the thing. */
  sparkle?: Sparkle;
  used: boolean;
  /** The thing lying in the world (a note, the key, a crate), if it is drawn. */
  sprite?: Phaser.GameObjects.Image;
  /** A crate: its contents (kept in `loot`, so they can be saved). */
  container?: Container;
}
type UsableKind = 'note' | 'door' | 'inspect' | 'pickup' | 'hatch' | 'container';
const USABLE_KINDS: readonly string[] = ['note', 'door', 'inspect', 'pickup', 'hatch', 'container'];
/** How far (px, 2 cells) she can walk from the thing she is talking about before its bubble goes. */
const BUBBLE_REACH = 64;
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
  private prompt!: ActionPrompt;
  private near?: Usable;
  private panel?: Phaser.GameObjects.Container;
  private caption?: SpeechBubble;
  /** Where the thing that made her speak stands: walk more than BUBBLE_REACH away and the bubble goes. */
  private captionFrom?: { x: number; y: number };
  /** The "Управление" plate in the top-right corner (H folds it). */
  private controls?: ControlsPanel;
  /** The house: from the street you see the facade; inside, rooms open up as she walks in. */
  private house?: {
    area: Rect;
    grid: LevelGrid;
    rooms: Rooms;
    facade: Phaser.GameObjects.Image;
    covers: Map<string, Phaser.GameObjects.Rectangle>;
    /** The basement under the house: shown inside once the hatch is open. */
    basement?: { area: Rect; image: Phaser.GameObjects.Image; covers: Phaser.GameObjects.Rectangle[] };
    /** Collisions inside with the hatch shut (a solid floor tile over the ladder down). */
    lockedGrid: LevelGrid;
  };
  private inside = false;
  private hatchOpen = false;
  private hatchLid?: Phaser.GameObjects.Image;
  /** What she carries and what lies in the crates. Plain data inside: the save system stores `loot.toJSON()`. */
  loot = new LootState(items);
  private hud!: BackpackHud;
  private inventory?: InventoryPanel;
  /** The crate being searched: progress in seconds and the little bar over it. */
  private search?: { u: Usable; time: number; total: number; bar: Phaser.GameObjects.Graphics };
  /** Remembers the world in the save and puts it back on "Continue" (see LevelSave.ts). */
  private saver!: LevelSave;

  constructor() {
    super('Level');
  }

  preload(): void {
    this.load.image('level-world', worldUrl);
    this.load.image('level-sky', skyUrl);
    for (const l of PARALLAX) this.load.image(l.key, l.url);
    this.load.image('level-interior', interiorUrl);
    this.load.image('level-facade', facadeUrl);
    this.load.image('level-basement', basementUrl);
    this.load.image('hatch-lid', hatchUrl);
    this.load.image('level-yard', yardUrl);
    for (const [path, url] of Object.entries(crateUrls)) this.load.image('crate-' + path.split('/').pop()!.replace('.png', ''), url);
    preloadItemIcons(this);
    preloadHeroine(this);
  }

  /** `resume`: started from "Continue" in the menu. */
  init(data: { resume?: boolean }): void {
    this.saver = new LevelSave(this, !!data?.resume);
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
    this.controls = undefined;
    this.inside = false;
    this.hatchOpen = false;
    this.loot = new LootState(items);
    this.inventory = undefined;
    this.search = undefined;

    // Back to front: sky, far city, near city, the painted level (collisions are an invisible grid).
    this.add.image(0, 0, 'level-sky').setOrigin(0).setScrollFactor(0);
    this.layers = PARALLAX.map((l) => {
      const h = this.textures.get(l.key).getSourceImage().height;
      const sprite = this.add.tileSprite(0, GAME_HEIGHT - SKYLINE_LIFT - h, GAME_WIDTH, h, l.key).setOrigin(0).setScrollFactor(0);
      return { sprite, factor: l.factor };
    });
    this.add.image(0, 0, 'level-world').setOrigin(0);
    // the yard by the house (fence, tree, doghouse...), painted by tools/art/bake_yard.py over the `yard` rectangle
    const yard = level.objects.find((o) => o.type === 'yard');
    if (yard) this.add.image(yard.x, yard.y, 'level-yard').setOrigin(0).setDepth(DEPTH.yard);
    this.addHouse(level);

    this.addUsables(level.objects);
    createHeroineAnims(this);
    this.sprite = this.add.sprite(0, 0, HEROINE.texture, 0).setOrigin(0.5, 1).setDepth(DEPTH.hero);
    this.syncSprite();
    this.addAsh();
    this.hud = new BackpackHud(this, this.loot.bag, () => this.openInventory());
    this.hud.hide(); // shows up once she is awake, together with the controls plate
    this.prompt = new ActionPrompt(this, () => this.use());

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
      space: K.SPACE, r: K.R, g: K.G, e: K.E, esc: K.ESC, i: K.I, tab: K.TAB, enter: K.ENTER, h: K.H,
    }) as Keys;
    // Stop arrows, Space and Tab from scrolling the page / moving focus away from the game.
    kb.addCapture([K.LEFT, K.RIGHT, K.UP, K.DOWN, K.SPACE, K.TAB]);

    this.touch = TouchControls.wanted(this) ? new TouchControls(this) : undefined;
    // The backpack and the crates are their own section of the save. Registered before "world", so on
    // "Continue" they come back first (an old save's key, kept in "world", is then added to the backpack).
    const offLoot = services.save.register<LootSaveData>('inventory', {
      capture: () => this.loot.toJSON(),
      restore: (data) => {
        if (!data) return;
        this.loot.load(data);
        this.syncCrates();
        this.hud.refresh();
      },
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, offLoot);
    if (this.saver.start()) {
      this.mode = 'play';
      this.showHint();
      cam.setFollowOffset(0, 0);
      cam.fadeIn(500, 0, 0, 0);
    } else if (this.mode === 'asleep') {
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
      this.saver.save();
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
    // The hatch: shut, its floor tile is solid; open, the ladder under it leads down to the basement.
    const hatch = level.objects.find((o) => o.type === 'hatch');
    const ts = grid.tileSize;
    const lockedGrid = hatch ? grid.withTiles([{ tx: Math.floor(hatch.x / ts), ty: Math.floor(hatch.y / ts), kind: 'solid' }]) : grid;
    this.hatchLid = hatch
      ? this.add.image(Math.round(hatch.x), Math.round(hatch.y) + 5, 'hatch-lid').setOrigin(0.5, 1).setDepth(DEPTH.insideThings).setVisible(false)
      : undefined;
    let basement: NonNullable<LevelScene['house']>['basement'];
    if (level.house.basement) {
      const b = level.house.basement;
      const image = this.add.image(b.x, b.y, 'level-basement').setOrigin(0).setDepth(DEPTH.interior).setVisible(false);
      const below = list.filter((r) => rectContains(b, r.x + 1, r.y + 1)).map((r) => covers.get(r.id)!.setVisible(false));
      basement = { area: b, image, covers: below };
    }
    this.house = { area, grid, rooms: new Rooms(list), facade, covers, basement, lockedGrid };
  }

  /** The basement is seen from inside the house once the hatch is open; from the street it is just earth. */
  private showBasement(instant = false): void {
    const b = this.house?.basement;
    if (!b) return;
    const shown = this.inside && this.hatchOpen;
    if (shown === b.image.visible && !instant) return;
    const parts: Phaser.GameObjects.GameObject[] = [b.image, ...b.covers];
    this.tweens.killTweensOf(parts);
    if (shown) {
      b.image.setVisible(true).setAlpha(instant ? 1 : 0);
      if (!instant) this.tweens.add({ targets: b.image, alpha: 1, duration: 500 });
      // the rooms down there fade in as dark (or dim, if she has been there), like the rooms upstairs
      const house = this.house!;
      for (const [id, cover] of house.covers) {
        if (!b.covers.includes(cover)) continue;
        const alpha = COVER_ALPHA[house.rooms.look(id)];
        cover.setVisible(true).setAlpha(instant ? alpha : 0);
        if (!instant) this.tweens.add({ targets: cover, alpha, duration: 500 });
      }
    } else if (instant) {
      for (const p of [b.image, ...b.covers]) p.setVisible(false);
    } else {
      this.tweens.add({
        targets: parts,
        alpha: 0,
        duration: 350,
        onComplete: () => {
          for (const p of [b.image, ...b.covers]) p.setVisible(false);
        },
      });
    }
  }

  /**
   * Notes lie on the floor as small sheets of paper; the key lies at the far end of the pipe; the door and
   * things to look at are spots on the painted level. Each gets a small sparkle right where it is (see `glint` in the map).
   */
  private addUsables(objects: LevelObject[]): void {
    createSparkleTextures(this);
    if (!this.textures.exists('note')) {
      // 20×7: a folded sheet lying on the floor, seen from the side. Colours from the palette.
      const g = this.make.graphics({}, false);
      g.fillStyle(0x24161a).fillRect(0, 3, 20, 4).fillRect(2, 1, 9, 3).fillRect(10, 0, 8, 4);
      g.fillStyle(0xe8d9b0).fillRect(1, 4, 18, 2).fillRect(3, 2, 7, 2).fillRect(11, 1, 6, 3);
      g.fillStyle(0xb9a582).fillRect(1, 5, 18, 1).fillRect(10, 2, 1, 3);
      g.fillStyle(0x6e5850).fillRect(4, 3, 4, 1).fillRect(12, 2, 4, 1);
      g.generateTexture('note', 20, 7);
      g.clear();
      // 14×6: a small brass key with a bit of blue tape on the bow
      g.fillStyle(0x24161a).fillRect(0, 0, 6, 6).fillRect(5, 2, 9, 3).fillRect(10, 4, 2, 2).fillRect(12, 4, 2, 2);
      g.fillStyle(0xd9a25e).fillRect(1, 1, 4, 4).fillRect(5, 3, 8, 1).fillRect(10, 4, 1, 1).fillRect(12, 4, 1, 1);
      g.fillStyle(0x24161a).fillRect(2, 2, 2, 2);
      g.fillStyle(0x5b6f8c).fillRect(1, 1, 1, 4);
      g.fillStyle(0xffe2a0).fillRect(6, 3, 2, 1);
      g.generateTexture('key', 14, 6);
      g.destroy();
    }
    const basement = this.house?.basement?.area;
    let i = 0;
    for (const obj of objects) {
      if (!USABLE_KINDS.includes(obj.type)) continue;
      const kind = obj.type as UsableKind;
      const side = kind === 'door' ? 'both' : obj.props.side === 'inside' ? 'inside' : 'outside';
      const depth = side === 'outside' ? DEPTH.outsideThings : DEPTH.insideThings;
      const u: Usable = { obj, kind, side, used: false, inBasement: !!basement && rectContains(basement, obj.x, obj.y - 1) };
      if (kind === 'note') u.sprite = this.add.image(Math.round(obj.x), Math.round(obj.y), 'note').setOrigin(0.5, 1).setDepth(depth);
      if (kind === 'pickup') u.sprite = this.add.image(Math.round(obj.x), Math.round(obj.y), 'key').setOrigin(0.5, 1).setDepth(depth);
      if (kind === 'container') {
        const table = lootTables[obj.props.loot ?? ''] ?? {};
        u.container = this.loot.containers.add(obj.name, table);
        u.sprite = this.add.image(Math.round(obj.x), Math.round(obj.y), this.crateTexture(obj, false)).setOrigin(0.5, 1).setDepth(depth);
      }
      // the sparkle: on the thing itself; notes and the key glint on their top, the door on its knob
      const fallback = kind === 'note' ? 'wall:5,-6' : kind === 'pickup' ? 'wall:-3,-4' : undefined;
      const glint = parseGlint(obj.props.glint ?? fallback, 'floor');
      // the street side of the door glints at depth over the facade
      const sparkleDepth = kind === 'door' ? DEPTH.outsideThings : depth;
      u.sparkle = new Sparkle(this, glint.on, obj.x + glint.dx, obj.y + glint.dy, sparkleDepth, (i++ * 0.37) % 1);
      this.usables.push(u);
    }
  }

  /** Sparkles blink where she can do something she has not done yet, in the part of the world she can see. */
  private updateSparkles(dt: number): void {
    const basementShown = !!this.house?.basement?.image.visible;
    for (const u of this.usables) {
      if (!u.sparkle) continue;
      const sideOk = u.side === 'both' || (u.side === 'inside') === this.inside;
      u.sparkle.update(dt, !u.used && sideOk && (!u.inBasement || basementShown) && this.mode !== 'asleep');
    }
  }

  private updatePrompt(): void {
    const hero = this.hero;
    let best: Usable | undefined;
    let bestDist = Infinity;
    if (this.mode === 'play') {
      for (const u of this.usables) {
        if (u.side !== 'both' && (u.side === 'inside') !== this.inside) continue;
        if ((u.kind === 'pickup' || u.kind === 'hatch') && u.used) continue; // taken / already open
        if (u.kind === 'container' && u.inBasement && !this.hatchOpen) continue;
        const dist = Math.abs(u.obj.x - hero.centerX);
        if (dist < REACH[u.kind] && Math.abs(u.obj.y - hero.bottom) < 24 && dist < bestDist) {
          best = u;
          bestDist = dist;
        }
      }
    }
    this.near = best;
    // while she is saying something the plate steps aside, so the bubble is not covered
    if (!best || this.caption) {
      this.prompt.hide();
      return;
    }
    const touch = this.touch ? '.touch' : '';
    const key =
      best.kind === 'door' ? (this.inside ? 'door.exit' : 'door.enter')
      : best.kind === 'note' ? 'note.prompt'
      : best.kind === 'pickup' ? 'pickup.prompt'
      : best.kind === 'hatch' && this.loot.bag.has(best.obj.props.key ?? '') ? 'hatch.prompt'
      : best.kind === 'container' ? (best.container?.searched ? 'crate.open' : 'crate.search')
      : 'inspect.prompt';
    this.prompt.show(t(key + touch), best.obj.x, best.obj.y - 76);
  }

  /** E or a tap on the prompt: read, go through the door, or look at the thing. */
  private use(): void {
    const u = this.near;
    if (this.mode !== 'play' || !u) return;
    u.used = true; // its sparkle stops: she has seen it
    if (u.kind === 'note') this.openNote(u.obj);
    else if (u.kind === 'door') this.setInside(!this.inside);
    else if (u.kind === 'pickup') this.pickUp(u);
    else if (u.kind === 'hatch') this.tryHatch(u);
    else if (u.kind === 'container') this.startSearch(u);
    else this.say(t(u.obj.props.text ?? ''), u.obj);
    this.saver.save(true);
  }

  /** Takes the thing: it flies up to her and its icon appears in the corner of the screen. */
  private pickUp(u: Usable): void {
    const item = u.obj.props.item ?? u.obj.name;
    if (this.loot.bag.add(item, 1) > 0) {
      u.used = false;
      this.say(t('inv.full'), u.obj, 'warn');
      return;
    }
    const sprite = u.sprite;
    if (sprite) {
      this.tweens.add({ targets: sprite, y: sprite.y - 30, alpha: 0, duration: 400, ease: 'Sine.easeOut', onComplete: () => sprite.destroy() });
    }
    u.sparkle?.destroy();
    u.sparkle = undefined;
    this.hud.toast(item, 1);
    this.say(t(u.obj.props.text ?? ''), u.obj, 'item');
    services.analytics.track('item_pickup', { item });
  }

  /** Searched crates stand open and stop glinting (after loading a save). */
  private syncCrates(): void {
    for (const u of this.usables) {
      if (u.kind !== 'container' || !u.container?.searched) continue;
      u.used = true;
      u.sprite?.setTexture(this.crateTexture(u.obj, true));
      u.sparkle?.destroy();
      u.sparkle = undefined;
    }
  }

  private crateTexture(obj: LevelObject, open: boolean): string {
    const look = obj.props.look ?? 'woodbox';
    const key = `crate-${look}_${open ? 'open' : 'closed'}`;
    return this.textures.exists(key) ? key : `crate-woodbox_${open ? 'open' : 'closed'}`;
  }

  /**
   * E at a crate. The first time she searches it: she kneels, a bar fills over the crate (moving cancels it),
   * then the lid flips open and the search window shows what was inside. Later the crate just opens: it is a stash.
   */
  private startSearch(u: Usable): void {
    const c = u.container;
    if (!c) return;
    if (c.searched) {
      this.openLoot(u);
      return;
    }
    u.used = false; // the sparkle stays until the search is done
    this.mode = 'searching';
    this.hero.vx = 0;
    this.hero.facing = u.obj.x >= this.hero.centerX ? 1 : -1; // turns to the crate
    this.prompt.hide();
    const bar = this.add.graphics().setDepth(9);
    this.search = { u, time: 0, total: c.table.searchTime ?? DEFAULT_SEARCH_TIME, bar };
    this.drawSearchBar();
    services.analytics.track('crate_search_start', { crate: u.obj.name });
  }

  private updateSearch(dt: number): void {
    const s = this.search;
    if (!s) return;
    const i = this.readInput();
    if (i.left || i.right || i.up || i.jump) {
      this.cancelSearch();
      return;
    }
    s.time += dt;
    this.drawSearchBar();
    // the crate rattles a little while she rummages in it
    const sprite = s.u.sprite;
    if (sprite) sprite.x = Math.round(s.u.obj.x) + (Math.floor(s.time * 14) % 3 === 0 ? 1 : 0);
    if (s.time >= s.total) this.finishSearch();
  }

  private drawSearchBar(): void {
    const s = this.search;
    if (!s) return;
    const w = 56;
    const x = Math.round(s.u.obj.x - w / 2);
    const y = Math.round(s.u.obj.y - 54);
    const g = s.bar.clear();
    g.fillStyle(0x0b0d12, 0.8).fillRect(x - 3, y - 3, w + 6, 12);
    g.fillStyle(0x4f3f3a, 1).fillRect(x, y, w, 6);
    g.fillStyle(0xf6c66b, 1).fillRect(x, y, Math.round((w * Math.min(s.time, s.total)) / s.total), 6);
  }

  private cancelSearch(): void {
    const s = this.search;
    if (!s) return;
    s.bar.destroy();
    if (s.u.sprite) s.u.sprite.x = Math.round(s.u.obj.x);
    this.search = undefined;
    this.mode = 'play';
  }

  private finishSearch(): void {
    const s = this.search!;
    const u = s.u;
    this.cancelSearch();
    u.container!.search(Math.random);
    u.used = true;
    u.sparkle?.destroy();
    u.sparkle = undefined;
    const sprite = u.sprite;
    if (sprite) {
      sprite.setTexture(this.crateTexture(u.obj, true));
      this.tweens.add({ targets: sprite, scaleY: 1.06, duration: 80, yoyo: true });
    }
    services.analytics.track('crate_searched', { crate: u.obj.name, items: u.container!.inventory.toJSON().slots.filter(Boolean) });
    this.mode = 'inventory'; // nothing moves during the short pause before the window opens
    this.time.delayedCall(180, () => this.openLoot(u));
  }

  /** The search window: the crate on the left, the backpack on the right. */
  private openLoot(u: Usable): void {
    const c = u.container;
    if (!c) return;
    this.openPanel({ inventory: c.inventory, title: t(`crate.title.${u.obj.props.look ?? 'woodbox'}`) });
  }

  /** I / Tab or a click on the backpack in the corner. */
  private openInventory(): void {
    if (this.mode !== 'play') return;
    this.openPanel();
  }

  private openPanel(crate?: { inventory: Inventory; title: string }): void {
    this.caption?.destroy();
    this.caption = undefined;
    this.mode = 'inventory';
    this.hero.vx = 0;
    this.prompt.hide();
    this.inventory = new InventoryPanel(this, {
      bag: this.loot.bag,
      crate,
      touch: !!this.touch,
      onTaken: (item, count) => {
        this.hud.toast(item, count);
        services.analytics.track('item_take', { item, count });
      },
      onChange: () => this.hud.refresh(),
      onClose: () => {
        this.inventory = undefined;
        this.hud.refresh();
        this.saver.save(true);
        // back to play on the next frame, so the closing key does not also act in the world
        this.time.delayedCall(0, () => (this.mode = 'play'));
      },
    });
  }

  /** The hatch: without the key it is just locked; with it, the padlock comes off and the ladder down opens. */
  private tryHatch(u: Usable): void {
    const key = u.obj.props.key ?? '';
    if (this.hatchOpen) return;
    if (!this.loot.bag.has(key)) {
      u.used = false; // still worth a look later: keep the sparkle
      this.say(t(u.obj.props.text ?? ''), u.obj, 'warn');
      return;
    }
    this.loot.bag.remove(key, 1);
    this.hud.refresh();
    this.hatchOpen = true;
    u.sparkle?.destroy();
    u.sparkle = undefined;
    const lid = this.hatchLid;
    if (lid) this.tweens.add({ targets: lid, alpha: 0, y: lid.y - 6, duration: 350, onComplete: () => lid.setVisible(false) });
    this.showBasement();
    this.say(t('hatch.opened'), u.obj, 'item');
    services.analytics.track('hatch_open', { level: 'start' });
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
    this.hatchLid?.setVisible(inside && !this.hatchOpen).setAlpha(1);
    this.showBasement(instant);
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
      this.saver.save();
      services.analytics.track('room_enter', { room: entered.id });
    }
  }

  private showRoomName(label: string): void {
    showPlaceBanner(this, GAME_WIDTH / 2, 28, label);
  }

  /** A short line over her head (what she sees or thinks) in a framed bubble with an icon; it types out and fades on its own. */
  private say(line: string, from: { x: number; y: number }, accent: Accent = 'look'): void {
    this.caption?.destroy();
    this.captionFrom = { x: from.x, y: from.y };
    const bubble: SpeechBubble = (this.caption = new SpeechBubble(this, line, {
      accent,
      onGone: () => {
        if (this.caption === bubble) this.caption = undefined;
      },
    }));
    this.placeCaption();
  }

  /** She walked away from what she was looking at (more than 2 cells): the bubble goes, so bubbles never pile up. */
  private dropCaptionIfAway(): void {
    const from = this.captionFrom;
    if (!this.caption || !from) return;
    const dx = Math.abs(this.hero.centerX - from.x);
    const dy = Math.abs(this.hero.bottom - from.y);
    if (dx > BUBBLE_REACH || dy > BUBBLE_REACH) {
      const bubble = this.caption;
      this.caption = undefined;
      bubble.dismiss();
    }
  }

  private placeCaption(): void {
    this.caption?.moveTo(this.hero.centerX, this.hero.bottom - this.hero.params.height - 10);
  }

  /** A sheet of paper over the screen with the note's text. E, Esc or a tap closes it. */
  private openNote(obj: LevelObject): void {
    if (this.mode !== 'play') return;
    const id = obj.props.note ?? '';
    const def = note(id);
    this.mode = 'reading';
    this.prompt.hide();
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
    const J = Phaser.Input.Keyboard.JustDown;
    if (this.mode === 'reading') {
      if (J(k.esc) || J(k.e)) this.closeNote();
    } else if (this.mode === 'inventory') {
      this.inventory?.handleKeys({
        left: J(k.left) || J(k.a), right: J(k.right) || J(k.d), up: J(k.up) || J(k.w), down: J(k.down) || J(k.s),
        act: J(k.space) || J(k.enter), takeAll: J(k.e), close: J(k.esc) || J(k.tab) || J(k.i),
      });
    } else if (J(k.esc) && this.mode === 'searching') {
      this.cancelSearch();
    } else if (J(k.esc)) {
      this.saver.save();
      this.scene.start('Title');
      return;
    }
    if (Phaser.Input.Keyboard.JustDown(k.g)) this.toggleGrid();
    if (J(k.h) && this.mode !== 'inventory') this.controls?.toggle();
    if (this.mode === 'play') {
      if (Phaser.Input.Keyboard.JustDown(k.r)) {
        this.hero.respawn();
        this.setInside(false, true);
      }
      if (Phaser.Input.Keyboard.JustDown(k.e)) this.use();
      if (J(k.i) || J(k.tab)) this.openInventory();
    }
    if (this.mode === 'searching') this.updateSearch(deltaMs / 1000);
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
    this.saver.update(deltaMs / 1000);
    this.updateRooms();
    this.updatePrompt();
    this.prompt.update(deltaMs / 1000);
    this.updateSparkles(deltaMs / 1000);
    this.dropCaptionIfAway();
    this.placeCaption();
    const scrollX = this.cameras.main.scrollX;
    for (const l of this.layers) l.sprite.tilePositionX = Math.round(scrollX * l.factor);
    this.moveAsh(deltaMs / 1000, scrollX - this.lastScrollX);
    this.lastScrollX = scrollX;
  }

  /** Collisions in force: inside the house its walls and floors count, in the street you walk past the facade. */
  private get activeGrid(): LevelGrid {
    if (!this.inside || !this.house) return this.grid;
    return this.hatchOpen ? this.house.grid : this.house.lockedGrid;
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
    // kneeling while she goes through a crate
    const state: HeroState = this.mode === 'searching' ? 'crouch' : hero.state;
    playHeroine(this.sprite, state, Math.abs(hero.vx));
    // On a ladder the animation only moves while the hero moves.
    if (state === 'climb') {
      if (hero.vy === 0) this.sprite.anims.pause();
      else this.sprite.anims.resume();
    }
  }

  /** Once she is up: the backpack in the top-left corner and the controls plate in the top-right (if hints are on). */
  private showHint(): void {
    this.hud.show();
    if (this.controls || this.touch || !services.settings.get().showHints) return;
    this.controls = new ControlsPanel(this);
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

  // ---------- save (LevelSave.ts decides when; these say what) ----------

  /** Where she stands, if it is a good spot to put her back on loading: on the ground, not mid-jump or on a ladder. */
  heroSpot(): HeroSpot | undefined {
    const h = this.hero;
    if (this.mode !== 'play' || !h.onGround || h.climbing) return undefined;
    return { x: Math.round(h.x), y: Math.round(h.y), facing: h.facing, crouching: h.crouching, inside: this.inside };
  }

  /** For the menu: "Дом: Прихожая" or "Пустошь у дома". */
  placeName(): string {
    const room = this.inside ? this.house?.rooms.current : undefined;
    return room ? `${t('place.house')}: ${room.label}` : t('place.street');
  }

  captureWorld(spot: HeroSpot | undefined): WorldState {
    return {
      hero: spot,
      hatchOpen: this.hatchOpen,
      used: this.usables.filter((u) => u.used).map(usableId),
      rooms: this.house?.rooms.visitedIds ?? [],
    };
  }

  /** Is there room for her standing at this saved spot (no solid tile in her hitbox, ground under her feet)? */
  private fitsAt(spot: HeroSpot): boolean {
    const grid = spot.inside && this.house ? this.house.grid : this.grid;
    const p = this.hero.params;
    const ts = grid.tileSize;
    const h = spot.crouching ? p.crouchHeight : p.height;
    const x0 = Math.floor(spot.x / ts), x1 = Math.floor((spot.x + p.width - 1) / ts);
    const y0 = Math.floor(spot.y / ts), y1 = Math.floor((spot.y + h - 1) / ts);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (grid.kindAt(tx, ty) === 'solid') return false;
    return true;
  }

  /** "Continue": puts the world back the way it was saved. Called in create(), after the level is built. */
  restoreWorld(w: WorldState): void {
    const used = new Set(w.used);
    this.hatchOpen = w.hatchOpen;
    for (const u of this.usables) {
      const done = used.has(usableId(u)) || (u.kind === 'hatch' && w.hatchOpen);
      if (!done) continue;
      u.used = true;
      if (u.kind === 'pickup' || u.kind === 'hatch') {
        u.sprite?.destroy();
        u.sprite = undefined;
        u.sparkle?.destroy();
        u.sparkle = undefined;
      }
    }
    // saves from before the backpack kept carried things here (only the basement key)
    for (const item of w.items ?? []) if (!this.loot.bag.has(item)) this.loot.bag.add(item, 1);
    this.syncCrates();
    this.hud.refresh();
    this.house?.rooms.markVisited(w.rooms);
    const spot = w.hero;
    // a save from before the yard was laid out may put her inside what is now ground: then she starts at the porch
    if (spot && !this.fitsAt(spot)) services.analytics.track('save_spot_skipped', { x: spot.x, y: spot.y });
    if (spot && this.fitsAt(spot)) {
      this.hero.x = spot.x;
      this.hero.y = spot.y;
      this.hero.facing = spot.facing;
      this.hero.crouching = spot.crouching;
      this.setInside(spot.inside, true);
    }
    this.updateRooms(true);
    this.syncSprite();
    this.cameras.main.centerOn(this.sprite.x, this.sprite.y);
  }
}

/** A stable name for a usable thing in the save: its kind and its name in the Tiled map. */
function usableId(u: Usable): string {
  return `${u.kind}:${u.obj.name}`;
}
