import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, UI_SCALE } from '../config';
import { SceneLighting } from './art/lighting';
import { addArt, addArtTiles, addStrip, artHeight, density, loadArt, loadArtTiles, scrollStrip } from './art/hd';
import { asBackdrop, installPixelView, viewLeft, type PixelView } from './pixelView';
import { itemDef, items, lootTables, note, t } from '../content';
import heroParams from '../content/hero.json';
import { Hero, type HeroInput, type HeroState } from '../core/platformer/hero';
import { parseTiledLevel, rectContains, type LevelGrid, type LevelObject, type Rect, type TiledMap } from '../core/platformer/level';
import { Rooms, type RoomLook } from '../core/platformer/rooms';
import { services } from '../services';
import { DEFAULT_SEARCH_TIME, LootState, type Container, type LootSaveData } from '../core/loot';
import type { Inventory } from '../core/inventory';
import { LevelSave, type HeroSpot, type WorldState } from './LevelSave';
import startLevel from '../assets/levels/start.json';
import skyUrl from '../assets/levels/start/sky@2x.png';
import cityFarUrl from '../assets/levels/start/city_far@2x.png';
import cityNearUrl from '../assets/levels/start/city_near@2x.png';
import interiorUrl from '../assets/levels/start/interior@2x.png';
import interiorBlurUrl from '../assets/levels/start/interior_blur@2x.png';
import facadeUrl from '../assets/levels/start/facade@2x.png';
import basementUrl from '../assets/levels/start/basement@2x.png';
import hatchUrl from '../assets/levels/start/hatch@2x.png';
import yardUrl from '../assets/levels/start/yard@2x.png';
import shovelUrl from '../assets/sprites/props/shovel_stuck.png';
import ashUrl from '../assets/sprites/props/ash_heap.png';
import heartsUrl from '../assets/sprites/props/hearts_9x8.png';
import pipeSwingUrl from '../assets/sprites/props/pipe_swing.png';
import knifeHandUrl from '../assets/sprites/props/knife_hand@2x.png';
import noteKnifeUrl from '../assets/sprites/props/note_knife@2x.png';
import noteFallenUrl from '../assets/sprites/props/note_fallen@2x.png';
import backpackKidsUrl from '../assets/sprites/props/backpack_kids@2x.png';
import shoulderBagUrl from '../assets/sprites/props/shoulder_bag@2x.png';
import dogParams from '../content/dog.json';
import healthParams from '../content/health.json';
import { Health } from '../core/health';
import type { DogEvent } from '../core/dog';
import { DogActor, preloadDog } from './DogActor';
import { ChimneySmoke, Fire, preloadFire } from './art/fire';
import { HealthHud, HEARTS_TEXTURE } from './ui/HealthHud';
import { createSparkleTextures, parseGlint, Sparkle } from './art/sparkle';
import { createHeroineAnims, HEROINE, NOPACK, playHeroine, playHeroineScene, preloadHeroine, setHeroineLook, showMantle } from './art/heroineSprites';
import { TouchControls } from './ui/TouchControls';
import { InventoryPanel, preloadItemIcons } from './ui/InventoryPanel';
import { BackpackHud } from './ui/BackpackHud';
import { ActionPrompt, SpeechBubble, showPlaceBanner } from './ui/Notices';
import { ControlsPanel } from './ui/ControlsPanel';
import { NamePrompt } from './ui/NamePrompt';
import { cleanDogName, withDogName } from '../core/dogName';
import type { Accent } from './ui/pixelUi';

// Crate sprites: src/assets/sprites/containers/<look>_closed.png and <look>_open.png (tools/art/make_items.py).
// The level's ground and walls, and the road, as 2× columns (tools/art/bake_level.py, bake_road.py).
const worldUrls = import.meta.glob('../assets/levels/start/world@2x-*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const roadUrls = import.meta.glob('../assets/levels/start/road@2x-*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const crateUrls = import.meta.glob('../assets/sprites/containers/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const FONT = 'monospace';
/** Game rules run at a fixed 60 steps per second, whatever the screen refresh rate. */
const STEP = 1 / 60;

type Keys = Record<'left' | 'right' | 'up' | 'down' | 'a' | 'd' | 'w' | 's' | 'space' | 'r' | 'g' | 'e' | 'esc' | 'i' | 'tab' | 'enter' | 'h' | 'f' | 'q', Phaser.Input.Keyboard.Key>;

/**
 * What the player is doing. `asleep` and `waking` are the opening: the heroine lies by the door,
 * comes to and gets up; only then the controls work. `reading` = a note is open, the hero stands still.
 * `searching` = she is going through a crate or working with a tool (moving cancels it); `inventory` = the backpack /
 * crate window is open. `down` = she passed out from her wounds: the screen goes dark and she comes to at the door.
 */
/** Saves from before gear carried 12 things in a backpack: they get the kids room backpack on her back. */
const LOOT_OPTIONS = { legacyBackpack: 'backpack_kids' };

type Mode = 'asleep' | 'waking' | 'play' | 'reading' | 'searching' | 'inventory' | 'down' | 'naming';

/** The parallax strips are drawn so that this many px of them stay above the ground line. */
const SKYLINE_LIFT = 32;
/** How close (px, hitbox center to the thing) the heroine must be to read a note / use a door / look at something. */
const REACH = { note: 48, door: 30, inspect: 30, pickup: 30, hatch: 30, container: 44, hearth: 40 } as const;
/** How dark a room is: the one she is in is open, rooms she has seen stay dim, the rest is pitch dark. */
const COVER_ALPHA: Record<RoomLook, number> = { lit: 0, seen: 0.72, dark: 1 };
const COVER_COLOR = 0x140c12;
/** Draw order. The facade hides the cutaway while she is outside. */
const DEPTH = { yard: 0.5, interior: 1, insideThings: 2, covers: 3, facade: 4, outsideThings: 4.5, dog: 4.6, hero: 5 } as const;
/** Her blows: the pipe (if she carries one) hurts the dog; without it a kick only pushes it back. */
const ATTACK = {
  pipe: { item: 'scrap_pipe', reach: 46, damage: 1 },
  /** her first weapon: the knife the note by the door was pinned with (shorter than the pipe) */
  knife: { item: 'knife', reach: 36, damage: 1 },
  kick: { reach: 30, damage: 0 },
  cooldown: 0.45,
  hitAt: 0.09,
} as const;
type Weapon = 'pipe' | 'knife' | 'kick';
/** After a bite: she is thrown back and cannot steer for a moment. */
const HURT = { knockX: 240, knockY: -300, stun: 0.3, fx: 0.45 } as const;
/** A fireplace or stove: choked with ash (needs a tool), cold (ready to light) or burning. */
type HearthState = 'dirty' | 'cold' | 'lit';
/** Seconds of work to clean the stove out with the shovel. */
const CLEAN_TIME = 2.2;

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
  /** A fireplace / stove: its state, the flames and the ash heap in front of a choked one. */
  hearth?: { state: HearthState; fire?: Fire; ash?: Phaser.GameObjects.Image };
  /** A note with `gives`: the thing pinned with it (the knife) has been taken. */
  gifted?: boolean;
}
type UsableKind = 'note' | 'door' | 'inspect' | 'pickup' | 'hatch' | 'container' | 'hearth';
const USABLE_KINDS: readonly string[] = ['note', 'door', 'inspect', 'pickup', 'hatch', 'container', 'hearth'];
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
  /** The family dog's name, once the player has typed it at the photo (saved in "world"). */
  private dogName?: string;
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
    /** Blurred copies of the rooms, faded in with their covers (see syncBlurs). */
    blurs: Map<string, Phaser.GameObjects.Image>;
    /** The basement under the house: shown inside once the hatch is open. */
    basement?: { area: Rect; image: Phaser.GameObjects.Image; covers: Phaser.GameObjects.Rectangle[] };
    /** Collisions inside with the hatch shut (a solid floor tile over the ladder down). */
    lockedGrid: LevelGrid;
  };
  private inside = false;
  private hatchOpen = false;
  private hatchLid?: Phaser.GameObjects.Image;
  /** What she carries and what lies in the crates. Plain data inside: the save system stores `loot.toJSON()`. */
  loot = new LootState(items, LOOT_OPTIONS);
  private hud!: BackpackHud;
  private inventory?: InventoryPanel;
  /** The crate being searched (or the stove being cleaned): progress in seconds and the little bar over it. */
  private search?: { u: Usable; time: number; total: number; bar: Phaser.GameObjects.Graphics; done?: () => void };
  /** Нора's hearts, and the plate that shows them. */
  health = new Health(healthParams);
  private healthHud!: HealthHud;
  /** Seconds left of being thrown back after a bite (no steering). */
  private hurtTime = 0;
  /** How many columns the 2× pictures of the level and of the road are cut into. */
  private worldPieces = 0;
  private roadPieces = 0;
  /** Seconds left of the hit look: a warm red tint and a squash that ease out (the screen stays still). */
  private hurtFx = 0;
  /** Her swing: time since it started (the blow lands at ATTACK.hitAt), and the pipe or knife in her hand. */
  private attack?: { time: number; weapon: Weapon; held?: Phaser.GameObjects.Image; landed: boolean };
  /** The note being read gives something when it is closed (the knife by the door). */
  private noteGift?: Usable;
  private attackCooldown = 0;
  private dogs: DogActor[] = [];
  private smoke?: ChimneySmoke;
  /** Remembers the world in the save and puts it back on "Continue" (see LevelSave.ts). */
  private saver!: LevelSave;
  /** Backdrop, world and UI cameras on the 2× canvas. */
  private view!: PixelView;
  /** Dynamic light: dimmer inside the house, warm around a burning hearth. */
  private lighting!: SceneLighting;
  /** How far (px) the drawn heroine still trails below her feet after stepping up a ledge; eases to 0. */
  private stepLift = 0;

  constructor() {
    super('Level');
  }

  preload(): void {
    this.worldPieces = loadArtTiles(this, 'level-world', worldUrls);
    loadArt(this, 'level-sky', skyUrl);
    for (const l of PARALLAX) loadArt(this, l.key, l.url);
    loadArt(this, 'level-interior', interiorUrl);
    loadArt(this, 'level-interior-blur', interiorBlurUrl);
    loadArt(this, 'level-facade', facadeUrl);
    loadArt(this, 'level-basement', basementUrl);
    loadArt(this, 'hatch-lid', hatchUrl);
    loadArt(this, 'level-yard', yardUrl);
    this.roadPieces = loadArtTiles(this, 'level-road', roadUrls);
    this.load.image('prop-shovel', shovelUrl);
    this.load.image('prop-ash', ashUrl);
    this.load.image('prop-pipe', pipeSwingUrl);
    loadArt(this, 'prop-knife', knifeHandUrl);
    loadArt(this, 'note-knife', noteKnifeUrl);
    loadArt(this, 'note-fallen', noteFallenUrl);
    loadArt(this, 'prop-backpack_kids', backpackKidsUrl);
    loadArt(this, 'prop-shoulder_bag', shoulderBagUrl);
    this.load.spritesheet(HEARTS_TEXTURE, heartsUrl, { frameWidth: 9, frameHeight: 8 });
    preloadFire(this);
    preloadDog(this);
    for (const [path, url] of Object.entries(crateUrls)) loadArt(this, 'crate-' + path.split('/').pop()!.replace(/(@\dx)?\.png$/, ''), url);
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
    this.loot = new LootState(items, LOOT_OPTIONS);
    this.inventory = undefined;
    this.search = undefined;
    this.health = new Health(healthParams);
    this.hurtTime = 0;
    this.hurtFx = 0;
    this.attack = undefined;
    this.attackCooldown = 0;
    this.dogs = [];

    this.lighting = new SceneLighting(this);
    // Back to front: sky, far city, near city, the painted level (collisions are an invisible grid).
    asBackdrop(addArt(this, 0, 0, 'level-sky').setOrigin(0).setScrollFactor(0));
    this.layers = PARALLAX.map((l) => {
      const h = artHeight(this, l.key);
      const sprite = asBackdrop(addStrip(this, 0, GAME_HEIGHT - SKYLINE_LIFT - h, GAME_WIDTH, l.key).setOrigin(0).setScrollFactor(0));
      return { sprite, factor: l.factor };
    });
    addArtTiles(this, 0, 0, 'level-world', this.worldPieces);
    // the yard by the house (fence, tree, doghouse...), painted by tools/art/bake_yard.py over the `yard` rectangle
    const yard = level.objects.find((o) => o.type === 'yard');
    if (yard) addArt(this, yard.x, yard.y, 'level-yard').setOrigin(0).setDepth(DEPTH.yard);
    // the road to the hospital right of the house (car, bus stop, ambulance, the gate), tools/art/bake_road.py
    const road = level.objects.find((o) => o.type === 'road');
    if (road) addArtTiles(this, road.x, road.y, 'level-road', this.roadPieces).forEach((i) => i.setDepth(DEPTH.yard));
    this.addHouse(level);
    const chimney = level.objects.find((o) => o.type === 'chimney');
    this.smoke = chimney ? new ChimneySmoke(this, chimney.x, chimney.y, DEPTH.facade + 0.1) : undefined;
    this.addDogs(level.objects);

    this.addUsables(level.objects);
    createHeroineAnims(this);
    this.sprite = this.add.sprite(0, 0, HEROINE.texture, 0).setOrigin(0.5, 1).setDepth(DEPTH.hero).setScale(HEROINE.scale);
    setHeroineLook(this.sprite, this.loot.gear.backpack ? '' : NOPACK);
    this.lighting.lit(this.sprite);
    this.syncSprite();
    this.addAsh();
    this.hud = new BackpackHud(this, this.loot.gear, () => this.openInventory());
    this.hud.hide(); // shows up once she is awake, together with the controls plate
    this.healthHud = new HealthHud(this, this.health.params.max, this.health.hp);
    this.healthHud.hide();
    this.prompt = new ActionPrompt(this, () => this.use());

    const cam = this.cameras.main;
    cam.setBackgroundColor('#3a1c2c');
    cam.setBounds(0, 0, this.grid.pixelWidth, this.grid.pixelHeight);
    cam.setRoundPixels(true);
    this.view = installPixelView(this);
    // The opening frames the place given by the `camera` point (the whole house), then drifts to the heroine.
    const view = level.objects.find((o) => o.type === 'camera');
    const offsetX = this.mode === 'play' || !view ? 0 : this.sprite.x - view.x;
    cam.startFollow(this.sprite, true, 0.15, 0.15, offsetX, 0);

    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = kb.addKeys({
      left: K.LEFT, right: K.RIGHT, up: K.UP, down: K.DOWN,
      a: K.A, d: K.D, w: K.W, s: K.S,
      space: K.SPACE, r: K.R, g: K.G, e: K.E, esc: K.ESC, i: K.I, tab: K.TAB, enter: K.ENTER, h: K.H, f: K.F, q: K.Q,
    }) as Keys;
    // Stop arrows, Space and Tab from scrolling the page / moving focus away from the game.
    kb.addCapture([K.LEFT, K.RIGHT, K.UP, K.DOWN, K.SPACE, K.TAB]);

    this.touch = TouchControls.wanted(this) ? new TouchControls(this) : undefined;
    this.touch?.action(this, 'F', 'attack', () => this.mode === 'play' && this.startAttack());
    this.touch?.action(this, '+', 'heal', () => this.mode === 'play' && this.healSelf());
    // The backpack and the crates are their own section of the save. Registered before "world", so on
    // "Continue" they come back first (an old save's key, kept in "world", is then added to the backpack).
    const offLoot = services.save.register<LootSaveData>('inventory', {
      capture: () => this.loot.toJSON(),
      restore: (data) => {
        if (!data) return;
        this.loot.load(data);
        this.syncCrates();
        this.refreshGear();
      },
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, offLoot);
    if (this.saver.start()) {
      this.mode = 'play';
      this.showHint();
      cam.setFollowOffset(0, 0);
      this.view.fadeIn(500);
    } else if (this.mode === 'asleep') {
      playHeroineScene(this.sprite, 'asleep');
      this.view.fadeIn(2500);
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
    this.lighting.lit(addArt(this, area.x, area.y, 'level-interior').setOrigin(0).setDepth(DEPTH.interior));
    const list = level.objects
      .filter((o) => o.type === 'room')
      .map((o) => ({ id: o.name, label: o.props.label ?? o.name, x: o.x, y: o.y, width: o.width, height: o.height }));
    const covers = new Map(
      list.map((r) => [r.id, this.add.rectangle(r.x, r.y, r.width, r.height, COVER_COLOR).setOrigin(0).setDepth(DEPTH.covers)]),
    );
    // Dark and dim rooms are seen a little out of focus: a blurred copy of the room under its cover, as
    // opaque as the cover is dark (lit room: none). Basement rooms keep their own picture, without it.
    const d = density(this, 'level-interior-blur');
    const blurs = new Map(
      list
        .filter((r) => rectContains(area, r.x + 1, r.y + 1))
        .map((r) => {
          const img = addArt(this, area.x, area.y, 'level-interior-blur').setOrigin(0).setDepth(DEPTH.interior + 0.5);
          img.setCrop((r.x - area.x) * d, (r.y - area.y) * d, r.width * d, r.height * d);
          this.lighting.lit(img);
          return [r.id, img] as const;
        }),
    );
    const facade = addArt(this, area.x, area.y, 'level-facade').setOrigin(0).setDepth(DEPTH.facade);
    // The hatch: shut, its floor tile is solid; open, the ladder under it leads down to the basement.
    const hatch = level.objects.find((o) => o.type === 'hatch');
    const ts = grid.tileSize;
    const lockedGrid = hatch ? grid.withTiles([{ tx: Math.floor(hatch.x / ts), ty: Math.floor(hatch.y / ts), kind: 'solid' }]) : grid;
    this.hatchLid = hatch
      ? addArt(this, Math.round(hatch.x), Math.round(hatch.y) + 5, 'hatch-lid').setOrigin(0.5, 1).setDepth(DEPTH.insideThings).setVisible(false)
      : undefined;
    let basement: NonNullable<LevelScene['house']>['basement'];
    if (level.house.basement) {
      const b = level.house.basement;
      const image = addArt(this, b.x, b.y, 'level-basement').setOrigin(0).setDepth(DEPTH.interior).setVisible(false);
      this.lighting.lit(image);
      const below = list.filter((r) => rectContains(b, r.x + 1, r.y + 1)).map((r) => covers.get(r.id)!.setVisible(false));
      basement = { area: b, image, covers: below };
    }
    this.house = { area, grid, rooms: new Rooms(list), facade, covers, blurs, basement, lockedGrid };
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
        cover.setVisible(true).setAlpha(instant ? alpha : 0).setData('fadeTo', alpha);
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
      if (kind === 'note') {
        // the note by the door is pinned to the porch crate with a knife (`look`); others lie on the floor
        u.sprite = (obj.props.look === 'knife' ? addArt(this, Math.round(obj.x), Math.round(obj.y), 'note-knife') : this.add.image(Math.round(obj.x), Math.round(obj.y), 'note'))
          .setOrigin(0.5, 1)
          .setDepth(depth);
      }
      if (kind === 'pickup') {
        // the key lies on the ground; other things have their own sprite (`look`: the shovel stuck in the garden bed)
        const tex = obj.props.look && this.textures.exists('prop-' + obj.props.look) ? 'prop-' + obj.props.look : 'key';
        // the shovel is stuck 3 units into the garden bed
        u.sprite = addArt(this, Math.round(obj.x), Math.round(obj.y) + (obj.props.look === 'shovel' ? 3 : 0), tex).setOrigin(0.5, 1).setDepth(depth);
      }
      if (kind === 'container') {
        const table = lootTables[obj.props.loot ?? ''] ?? {};
        u.container = this.loot.containers.add(obj.name, table);
        // `painted`: the car's trunk and the ambulance are part of the road picture, no crate sprite
        if (obj.props.painted !== 'yes') {
          u.sprite = addArt(this, Math.round(obj.x), Math.round(obj.y), this.crateTexture(obj, false)).setOrigin(0.5, 1).setDepth(depth);
        }
      }
      if (kind === 'hearth') u.hearth = this.makeHearth(obj, depth);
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
      : best.kind === 'hatch' && this.loot.gear.has(best.obj.props.key ?? '') ? 'hatch.prompt'
      : best.kind === 'container' ? (best.container?.searched ? 'crate.open' : 'crate.search')
      : best.kind === 'hearth' ? this.hearthPrompt(best)
      : 'inspect.prompt';
    this.prompt.show(t(key + touch), best.obj.x, best.obj.y - 76);
  }

  /** E or a tap on the prompt: read, go through the door, or look at the thing. */
  private use(): void {
    const u = this.near;
    if (this.mode !== 'play' || !u) return;
    u.used = true; // its sparkle stops: she has seen it
    if (u.kind === 'note') {
      if (u.obj.props.gives && !u.gifted) this.noteGift = u;
      this.openNote(u.obj);
    }
    else if (u.kind === 'door') this.setInside(!this.inside);
    else if (u.kind === 'pickup') this.pickUp(u);
    else if (u.kind === 'hatch') this.tryHatch(u);
    else if (u.kind === 'container') this.startSearch(u);
    else if (u.kind === 'hearth') this.useHearth(u);
    else if (u.obj.props.ask === 'dogName' && !this.dogName) this.askDogName(u);
    else this.say(this.inspectLine(u.obj.props.text ?? ''), u.obj);
    this.saver.save(true);
  }

  /** What she says looking at a thing. Once the dog has a name, lines that mention it use it ("<key>.named"). */
  private inspectLine(key: string): string {
    const named = `${key}.named`;
    if (this.dogName && t(named) !== named) return withDogName(t(named), this.dogName);
    return t(key);
  }

  /**
   * E at the family photo, the first time: a window asks the dog's name. Remembered: she says it, it is saved
   * and used from then on. "Later": the photo keeps glinting, she can come back to it.
   */
  private askDogName(u: Usable): void {
    this.mode = 'naming';
    this.hero.vx = 0;
    this.prompt.hide();
    this.caption?.destroy();
    this.caption = undefined;
    const back = () => this.time.delayedCall(0, () => (this.mode = 'play'));
    new NamePrompt(this, {
      touch: !!this.touch,
      onName: (name) => {
        this.dogName = name;
        u.used = true;
        back();
        this.say(withDogName(t('dogname.remembered'), name), u.obj, 'rare');
        this.saver.save(true);
        services.analytics.track('dog_named', { length: name.length });
      },
      onLater: () => {
        u.used = false;
        back();
        this.say(t('dogname.later.line'), u.obj);
      },
    });
  }

  /** Her things changed: the counter in the corner, and the backpack on her back appears or goes. */
  private refreshGear(): void {
    this.hud.refresh();
    setHeroineLook(this.sprite, this.loot.gear.backpack ? '' : NOPACK);
  }

  /** Takes the thing: it flies up to her and its icon appears in the corner of the screen. */
  private pickUp(u: Usable): void {
    const item = u.obj.props.item ?? u.obj.name;
    const got = this.loot.gear.pickUp(item);
    if (got === 'full') {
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
    // the crate rattles a little while she rummages in it (the ash heap shrinks under the shovel)
    const sprite = s.u.sprite ?? s.u.hearth?.ash;
    if (sprite) sprite.x = Math.round(s.u.obj.x) + (s.u.hearth ? 6 : 0) + (Math.floor(s.time * 14) % 3 === 0 ? 1 : 0);
    if (s.done && s.u.hearth?.ash) s.u.hearth.ash.setScale(1, Math.max(0.2, 1 - s.time / s.total));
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
    if (s.u.hearth?.ash) s.u.hearth.ash.x = Math.round(s.u.obj.x) + 6;
    this.search = undefined;
    this.mode = 'play';
  }

  private finishSearch(): void {
    const s = this.search!;
    const u = s.u;
    this.cancelSearch();
    if (s.done) {
      s.done();
      return;
    }
    u.container!.search(Math.random);
    u.used = true;
    u.sparkle?.destroy();
    u.sparkle = undefined;
    const sprite = u.sprite;
    if (sprite) {
      sprite.setTexture(this.crateTexture(u.obj, true));
      this.tweens.add({ targets: sprite, scaleY: sprite.scaleY * 1.06, duration: 80, yoyo: true });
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
      gear: this.loot.gear,
      crate,
      touch: !!this.touch,
      onTaken: (item, count) => {
        this.hud.toast(item, count);
        services.analytics.track('item_take', { item, count });
      },
      onChange: () => this.refreshGear(),
      onClose: () => {
        this.inventory = undefined;
        this.refreshGear();
        this.saver.save(true);
        // back to play on the next frame, so the closing key does not also act in the world
        this.time.delayedCall(0, () => (this.mode = 'play'));
      },
    });
  }

  // ---------- fire: the fireplace upstairs, the choked stove in the boiler room ----------

  /** A hearth's look: flames (hidden until lit) and, in front of a choked stove, a heap of ash. */
  private makeHearth(obj: LevelObject, depth: number): NonNullable<Usable['hearth']> {
    const stove = !!obj.props.dirty;
    // the fireplace's firebox is drawn 1 px right of its point; the stove's fire door is 37 px above the floor
    const fire = stove ? new Fire(this, obj.x, obj.y - 26, depth + 0.05, true) : new Fire(this, obj.x + 1, obj.y - 1, depth + 0.05);
    fire.setVisible(false);
    const ash = stove ? this.add.image(Math.round(obj.x) + 6, Math.round(obj.y), 'prop-ash').setOrigin(0.5, 1).setDepth(depth + 0.1) : undefined;
    return { state: stove ? 'dirty' : 'cold', fire, ash };
  }

  /** A tool she can use right now: a hand tool (the shovel) must be in her hands, other tools just with her. */
  private toolReady(id?: string): boolean {
    if (!id) return false;
    return itemDef(id).equip === 'hand' ? this.loot.gear.inHands(id) : this.loot.gear.has(id);
  }

  /** What E does at a hearth, said on the plate over it. */
  private hearthPrompt(u: Usable): string {
    const h = u.hearth!;
    const has = (id?: string) => !!id && this.loot.gear.has(id);
    if (h.state === 'dirty' && this.toolReady(u.obj.props.dirty)) return 'hearth.clean';
    if (h.state === 'cold' && has(u.obj.props.fuel) && has(u.obj.props.igniter)) return 'hearth.light';
    return 'inspect.prompt';
  }

  /**
   * E at the fireplace or the stove. Choked with ash: with the shovel she cleans it out (a bar, like searching),
   * without it she only says what it needs. Clean and cold: a plank and the matches light it (the plank burns,
   * the matches stay: a box has plenty). Burning: just warmth.
   */
  private useHearth(u: Usable): void {
    const h = u.hearth!;
    const key = `hearth.${u.obj.name}`;
    const { fuel = '', igniter = '', dirty = '' } = u.obj.props;
    u.used = false; // keeps glinting until it burns
    if (h.state === 'lit') {
      u.used = true;
      this.say(t(`${key}.burning`), u.obj);
      return;
    }
    if (h.state === 'dirty') {
      if (!this.loot.gear.has(dirty)) {
        this.say(t(u.obj.props.text ?? key), u.obj, 'warn');
        return;
      }
      if (!this.toolReady(dirty)) {
        // she has the shovel, but it has to be in her hands (Ваня): I → the shovel → E
        this.say(t(`${key}.inHands`), u.obj, 'warn');
        return;
      }
      this.startWork(u, CLEAN_TIME, () => {
        h.state = 'cold';
        const ash = h.ash;
        h.ash = undefined;
        if (ash) this.tweens.add({ targets: ash, alpha: 0, duration: 300, onComplete: () => ash.destroy() });
        this.say(t(`${key}.cleaned`), u.obj, 'item');
        services.analytics.track('hearth_cleaned', { hearth: u.obj.name });
        this.saver.save(true);
      });
      return;
    }
    const hasFuel = this.loot.bag.has(fuel);
    const hasFire = this.loot.bag.has(igniter);
    if (!hasFuel || !hasFire) {
      const line = hasFire ? `${key}.noFuel` : hasFuel ? `${key}.noFire` : dirty ? `${key}.clean` : (u.obj.props.text ?? key);
      this.say(t(line), u.obj, 'warn');
      return;
    }
    this.loot.bag.remove(fuel, 1);
    this.refreshGear();
    this.lightHearth(u, false);
    this.say(t(`${key}.lit`), u.obj, 'item');
    services.analytics.track('hearth_lit', { hearth: u.obj.name });
  }

  private lightHearth(u: Usable, instant: boolean): void {
    const h = u.hearth!;
    h.state = 'lit';
    u.used = true;
    h.ash?.destroy();
    h.ash = undefined;
    h.fire?.setVisible(true);
    if (!instant) h.fire?.ignite(this);
    u.sparkle?.destroy();
    u.sparkle = undefined;
    if (this.smoke) this.smoke.burning = true;
  }

  /** She works at something with a tool: kneels, a bar fills over it (moving cancels), then `done`. */
  private startWork(u: Usable, seconds: number, done: () => void): void {
    this.mode = 'searching';
    this.hero.vx = 0;
    this.hero.facing = u.obj.x >= this.hero.centerX ? 1 : -1;
    this.prompt.hide();
    const bar = this.add.graphics().setDepth(9);
    this.search = { u, time: 0, total: seconds, bar, done };
    this.drawSearchBar();
  }

  // ---------- danger: the dog, her hearts, her pipe ----------

  /** Dogs from the map: each lies at its point and hunts her between its `from` and `to`. */
  private addDogs(objects: LevelObject[]): void {
    for (const o of objects) {
      if (o.type !== 'dog') continue;
      const range = { from: Number(o.props.from ?? o.x - 400), to: Number(o.props.to ?? o.x + 400) };
      this.dogs.push(new DogActor(this, dogParams, { x: o.x, y: o.y }, range, DEPTH.dog));
    }
  }

  private dogEvents(actor: DogActor, events: DogEvent[]): void {
    for (const e of events) {
      if (e === 'bite') this.hurt(actor.dog.params.biteDamage, actor.dog.facing);
      if (e === 'growl') services.analytics.track('dog_noticed', {});
      if (e === 'fled') {
        this.say(t('dog.fled'), { x: this.hero.centerX, y: this.hero.bottom }, 'look');
        services.analytics.track('dog_fled', {});
        this.saver.save(true);
      }
    }
  }

  /** A bite: a heart less, she is thrown back, flushes red and flinches (the camera stays still). At zero she passes out. */
  private hurt(amount: number, dir: 1 | -1): void {
    if (this.mode !== 'play' && this.mode !== 'searching') return;
    if (!this.health.damage(amount)) return;
    if (this.mode === 'searching') this.cancelSearch();
    this.healthHud.set(this.health.hp);
    this.hero.vx = HURT.knockX * dir;
    if (this.hero.onGround) this.hero.vy = HURT.knockY;
    this.hurtTime = HURT.stun;
    this.hurtFx = HURT.fx;
    this.hitPuff(dir);
    services.analytics.track('hero_hurt', { hp: this.health.hp });
    if (this.health.dead) this.passOut();
  }

  /** The hit look: red fades out, the flinch springs back, and while she can't be bitten again she softly pulses. */
  private drawHurt(dt: number): void {
    this.hurtFx = Math.max(0, this.hurtFx - dt);
    const k = this.hurtFx / HURT.fx;
    const e = k * k * (3 - 2 * k);
    if (e > 0) {
      const c = Phaser.Display.Color.Interpolate.ColorWithColor(
        Phaser.Display.Color.ValueToColor(0xffffff), Phaser.Display.Color.ValueToColor(0xff6a55), 100, Math.round(e * 100));
      this.sprite.setTint(Phaser.Display.Color.GetColor(c.r, c.g, c.b));
    } else this.sprite.clearTint();
    // flinch: a little wider and lower, then a small bounce back
    const wob = Math.sin((1 - k) * Math.PI * 2) * 0.04 * k;
    this.sprite.setScale(HEROINE.scale * (1 + 0.08 * e + wob), HEROINE.scale * (1 - 0.07 * e - wob));
    const pulse = 0.5 + 0.5 * Math.cos(this.time.now / 110);
    this.sprite.setAlpha(this.health.invulnerable ? 0.55 + 0.45 * pulse : 1);
  }

  /** A few specks of dust kicked up where the bite landed, flying away from the dog and fading. */
  private hitPuff(dir: 1 | -1): void {
    const x = this.hero.centerX - dir * 8;
    const y = this.hero.bottom - this.hero.params.height * 0.55;
    for (let i = 0; i < 7; i++) {
      const color = i % 3 === 0 ? 0xd9573f : 0xe9dcc4;
      const dot = this.add.rectangle(x, y + (Math.random() - 0.5) * 16, 2, 2, color).setDepth(DEPTH.hero + 0.1);
      const a = (Math.random() - 0.5) * 1.6;
      const dist = 14 + Math.random() * 18;
      this.tweens.add({
        targets: dot, x: x + dir * Math.cos(a) * dist, y: dot.y + Math.sin(a) * dist - 6, alpha: 0,
        duration: 320 + Math.random() * 160, ease: 'Cubic.easeOut', onComplete: () => dot.destroy(),
      });
    }
  }

  /** Too many bites: the screen goes dark, and she comes to on the porch by the front door (nothing is lost). */
  private passOut(): void {
    this.mode = 'down';
    this.prompt.hide();
    this.endAttack();
    services.analytics.track('hero_down', {});
    const cam = this.cameras.main;
    this.view.fadeOut(900, () => {
      this.hero.respawn();
      this.setInside(false, true);
      this.health.reset(healthParams.respawnHp);
      this.healthHud.set(this.health.hp);
      for (const d of this.dogs) d.dog.state !== 'gone' && (d.dog.state = 'return');
      this.syncSprite();
      cam.centerOn(this.sprite.x, this.sprite.y);
      this.view.fadeIn(1200);
      this.mode = 'play';
      this.say(t('hp.wake'), { x: this.hero.centerX, y: this.hero.bottom });
      this.saver.save(true);
    });
  }

  /** Q: patch herself up with the smallest thing that is enough (a bandage, or the medkit when badly hurt). */
  private healSelf(): void {
    const here = { x: this.hero.centerX, y: this.hero.bottom };
    if (this.health.full) {
      this.say(t('hp.full'), here);
      return;
    }
    const missing = this.health.params.max - this.health.hp;
    const healers = items.filter((i) => i.heal && this.loot.bag.has(i.id)).sort((a, b) => a.heal! - b.heal!);
    const pick = healers.find((i) => i.heal! >= missing) ?? healers[healers.length - 1];
    if (!pick) {
      this.say(t('hp.nothing'), here, 'warn');
      return;
    }
    this.loot.bag.remove(pick.id, 1);
    this.refreshGear();
    this.health.heal(pick.heal!);
    this.healthHud.set(this.health.hp);
    this.say(t('hp.healed'), here, 'item');
    services.analytics.track('hero_heal', { item: pick.id, hp: this.health.hp });
    this.saver.save(true);
  }

  /** F: a swing of the pipe if she carries one, otherwise a kick. The blow lands a moment later. */
  private startAttack(): void {
    if (this.attack || this.attackCooldown > 0 || this.hero.climbing || this.hero.crouching) return;
    this.attackCooldown = ATTACK.cooldown;
    // the pipe hits harder from further away; the knife is better than a kick
    const weapon: Weapon = this.loot.gear.has(ATTACK.pipe.item) ? 'pipe' : this.loot.gear.has(ATTACK.knife.item) ? 'knife' : 'kick';
    const held =
      weapon === 'pipe' ? this.add.image(0, 0, 'prop-pipe')
      : weapon === 'knife' ? addArt(this, 0, 0, 'prop-knife')
      : undefined;
    held?.setDepth(DEPTH.hero + 0.1);
    this.attack = { time: 0, weapon, held, landed: false };
    this.placeWeapon();
  }

  private updateAttack(dt: number): void {
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    const a = this.attack;
    if (!a) return;
    a.time += dt;
    this.placeWeapon();
    if (!a.landed && a.time >= ATTACK.hitAt) {
      a.landed = true;
      const blow = ATTACK[a.weapon];
      const f = this.hero.facing;
      const reachX = this.hero.centerX + f * blow.reach;
      for (const d of this.dogs) {
        const dog = d.dog;
        if (!dog.active) continue;
        const inFront = f > 0 ? dog.x < reachX && dog.x + dog.params.width > this.hero.centerX - 4 : dog.x + dog.params.width > reachX && dog.x < this.hero.centerX + 4;
        const level = dog.y < this.hero.bottom && dog.bottom > this.hero.bottom - this.hero.params.height;
        if (inFront && level && dog.hit(blow.damage, f)) {
          services.analytics.track('dog_hit', { weapon: a.weapon, hp: dog.hp });
        }
      }
    }
    if (a.time >= 0.22) this.endAttack();
  }

  /** The pipe swings from over her shoulder down in front of her; the knife is a quick low stab forward. */
  private placeWeapon(): void {
    const a = this.attack;
    if (!a?.held) return;
    const f = this.hero.facing;
    if (a.weapon === 'knife') {
      // out and back: the arm reaches furthest as the blow lands
      const k = Math.sin(Math.min(1, a.time / 0.22) * Math.PI);
      a.held.setPosition(Math.round(this.hero.centerX + f * (4 + 14 * k)), Math.round(this.hero.bottom - 32 + 2 * k));
      a.held.setFlipX(f < 0).setOrigin(f > 0 ? 0.15 : 0.85, 0.5);
      a.held.setAngle(f * (12 - 14 * k));
      return;
    }
    const k = Math.min(1, a.time / 0.16);
    const angle = -110 + 140 * k; // degrees, for facing right
    a.held.setPosition(Math.round(this.hero.centerX + f * 6), Math.round(this.hero.bottom - 38));
    a.held.setFlipX(f < 0).setOrigin(f > 0 ? 0.1 : 0.9, 0.5);
    a.held.setAngle(f > 0 ? angle : -angle);
  }

  private endAttack(): void {
    this.attack?.held?.destroy();
    this.attack = undefined;
  }

  /** The hatch: without the key it is just locked; with it, the padlock comes off and the ladder down opens. */
  private tryHatch(u: Usable): void {
    const key = u.obj.props.key ?? '';
    if (this.hatchOpen) return;
    if (!this.loot.gear.has(key)) {
      u.used = false; // still worth a look later: keep the sparkle
      this.say(t(u.obj.props.text ?? ''), u.obj, 'warn');
      return;
    }
    this.loot.bag.remove(key, 1);
    this.refreshGear();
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
    this.lighting.setInside(inside, instant);
    this.hero.vx = 0;
    this.tweens.killTweensOf(house.facade);
    if (instant) house.facade.setAlpha(inside ? 0 : 1);
    else this.tweens.add({ targets: house.facade, alpha: inside ? 0 : 1, duration: 350, ease: 'Sine.easeInOut' });
    if (!inside) house.rooms.leave();
    this.updateRooms(instant);
    this.hatchLid?.setVisible(inside && !this.hatchOpen).setAlpha(1);
    // things in the street in front of the house (the note on the porch crate) fade out with the facade
    for (const u of this.usables) {
      if (u.side !== 'outside' || !u.sprite || !rectContains(house.area, u.obj.x, u.obj.y - 1)) continue;
      this.tweens.killTweensOf(u.sprite);
      if (instant) u.sprite.setAlpha(inside ? 0 : 1);
      else this.tweens.add({ targets: u.sprite, alpha: inside ? 0 : 1, duration: 350, ease: 'Sine.easeInOut' });
    }
    this.showBasement(instant);
    services.analytics.track(inside ? 'house_enter' : 'house_exit', { level: 'start' });
  }

  /** Each room's blur follows its cover: none in the lit room, full in dim and dark ones. */
  private syncBlurs(): void {
    const house = this.house;
    if (!house) return;
    for (const [id, blur] of house.blurs) {
      const cover = house.covers.get(id)!;
      blur.setVisible(cover.visible && cover.alpha > 0.01).setAlpha(Math.min(1, cover.alpha / COVER_ALPHA.seen));
    }
  }

  /** Lifts the cover of the room she is in; the room she left gets dim. Shows the room's name when she walks in. */
  private updateRooms(instant = false): void {
    const house = this.house;
    if (!house) return;
    const entered = this.inside ? house.rooms.update(this.hero.centerX, this.hero.bottom - 8) : undefined;
    if (!entered && !instant && this.inside) return;
    for (const [id, cover] of house.covers) {
      const alpha = COVER_ALPHA[house.rooms.look(id)];
      // already there or already on its way: this runs every frame while she is outside, and restarting the
      // fade each frame kept the rooms from ever changing (re-entering showed her room dark)
      if (cover.alpha === alpha || cover.getData('fadeTo') === alpha) continue;
      this.tweens.killTweensOf(cover);
      cover.setData('fadeTo', alpha);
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
    const gift = this.noteGift;
    this.noteGift = undefined;
    if (gift) this.takeNoteGift(gift);
  }

  /** Read, she pulls the knife out of the crate: her first weapon. The sheet slides down to the floor. */
  private takeNoteGift(u: Usable): void {
    const item = u.obj.props.gives ?? '';
    if (this.loot.gear.pickUp(item) === 'full') {
      u.used = false; // keeps glinting: the knife is still there
      this.say(t('inv.full'), u.obj, 'warn');
      return;
    }
    u.gifted = true;
    const sprite = u.sprite;
    if (sprite) {
      sprite.setTexture('note-fallen');
      this.tweens.add({ targets: sprite, y: { from: sprite.y - 6, to: sprite.y }, duration: 260, ease: 'Bounce.easeOut' });
    }
    this.hud.toast(item, 1);
    this.say(t('pickup.' + item), u.obj, 'item');
    services.analytics.track('item_pickup', { item });
    this.saver.save(true);
  }

  update(_time: number, deltaMs: number): void {
    const k = this.keys;
    const J = Phaser.Input.Keyboard.JustDown;
    // JustDown is true only for the first call after a press, so read Esc once and pass the value around.
    const esc = J(k.esc);
    if (this.mode === 'naming') {
      // the name window reads the keyboard itself; nothing else acts meanwhile
    } else if (this.mode === 'reading') {
      if (esc || J(k.e)) this.closeNote();
    } else if (this.mode === 'inventory') {
      this.inventory?.handleKeys({
        left: J(k.left) || J(k.a), right: J(k.right) || J(k.d), up: J(k.up) || J(k.w), down: J(k.down) || J(k.s),
        act: J(k.space) || J(k.enter), takeAll: J(k.e), close: esc || J(k.tab) || J(k.i),
      });
    } else if (esc && this.mode === 'searching') {
      this.cancelSearch();
    } else if (esc) {
      this.saver.save();
      this.scene.start('Title');
      return;
    }
    if (Phaser.Input.Keyboard.JustDown(k.g)) this.toggleGrid();
    if (J(k.h) && this.mode !== 'inventory' && this.mode !== 'naming') this.controls?.toggle();
    if (this.mode === 'play') {
      if (Phaser.Input.Keyboard.JustDown(k.r)) {
        this.hero.respawn();
        this.setInside(false, true);
      }
      if (Phaser.Input.Keyboard.JustDown(k.e)) this.use();
      if (J(k.i) || J(k.tab)) this.openInventory();
      if (J(k.f)) this.startAttack();
      if (J(k.q)) this.healSelf();
    }
    if (this.mode === 'searching') this.updateSearch(deltaMs / 1000);
    if (this.mode === 'asleep') {
      this.asleepTime += deltaMs / 1000;
      if (this.asleepTime > ASLEEP_FOR) this.wakeUp();
    }

    const steer = this.mode === 'play' && this.hurtTime <= 0;
    const input = steer ? this.readInput() : { left: false, right: false, up: false, down: false, jump: false };
    // Cap the catch-up so a background tab does not fast-forward the hero.
    this.acc = Math.min(this.acc + deltaMs / 1000, 0.1);
    const grid = this.activeGrid;
    const dogEvents = this.dogs.map(() => [] as DogEvent[]);
    // the dogs live in the street: their own collisions, never the inside of the house
    const target = { centerX: 0, bottom: 0, height: 0, hidden: this.inside || this.mode === 'down' || this.mode === 'asleep' || this.mode === 'waking' };
    while (this.acc >= STEP) {
      const before = this.hero.bottom;
      for (const ev of this.hero.step(input, grid, STEP)) {
        // a step up is instant in the rules; on screen her body follows over a few frames
        if (ev === 'step') this.stepLift += before - this.hero.bottom;
        if (ev === 'fell-out') {
          services.analytics.track('hero_fell_out', { level: 'start' });
          this.setInside(false, true);
        }
      }
      target.centerX = this.hero.centerX;
      target.bottom = this.hero.bottom;
      target.height = this.hero.height;
      this.dogs.forEach((d, i) => dogEvents[i].push(...d.step(target, this.grid, STEP)));
      this.acc -= STEP;
    }
    const dt = deltaMs / 1000;
    this.stepLift *= Math.exp(-dt * 22);
    if (Math.abs(this.stepLift) < 0.5) this.stepLift = 0;
    this.hurtTime = Math.max(0, this.hurtTime - dt);
    this.health.update(dt);
    this.dogs.forEach((d, i) => {
      d.draw(dogEvents[i]);
      this.dogEvents(d, dogEvents[i]);
    });
    this.updateAttack(dt);
    this.updateFires(dt);
    this.syncSprite();
    this.drawHurt(dt);
    this.saver.update(deltaMs / 1000);
    this.updateRooms();
    this.syncBlurs();
    this.updatePrompt();
    this.prompt.update(deltaMs / 1000);
    this.updateSparkles(deltaMs / 1000);
    this.dropCaptionIfAway();
    this.placeCaption();
    const scrollX = viewLeft(this.cameras.main);
    for (const l of this.layers) scrollStrip(l.sprite, scrollX * l.factor);
    this.moveAsh(deltaMs / 1000, scrollX - this.lastScrollX);
    this.lastScrollX = scrollX;
  }

  /** Flames flicker; the stove down in the basement (its fire and its ash) is seen only while the basement is. */
  private updateFires(dt: number): void {
    const basementShown = !!this.house?.basement?.image.visible;
    for (const u of this.usables) {
      const h = u.hearth;
      if (!h) continue;
      const seen = !u.inBasement || basementShown;
      h.fire?.setVisible(seen && h.state === 'lit');
      h.ash?.setVisible(seen);
      if (h.state === 'lit') h.fire?.update(dt);
    }
    this.smoke?.update(dt);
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
    // on a ladder she is seen from behind, right in the middle of it
    const onLadder = hero.state === 'climb';
    const offset = onLadder ? 0 : HEROINE.bodyOffsetX * hero.facing;
    this.sprite.setPosition(Math.round(hero.centerX + offset), Math.round(hero.bottom + this.stepLift));
    this.sprite.setFlipX(!onLadder && hero.facing < 0);
    if (this.mode === 'asleep' || this.mode === 'waking') return; // a story animation is playing
    if (hero.mantle) {
      showMantle(this.sprite, hero.mantle.t);
      return;
    }
    // kneeling while she goes through a crate
    const state: HeroState = this.mode === 'searching' ? 'crouch' : hero.state;
    playHeroine(this.sprite, state, Math.abs(state === 'climb' ? hero.vy : hero.vx));
    // On a ladder the hands and feet move only while she moves: forwards going up, backwards going down.
    if (state === 'climb') {
      if (hero.vy === 0) this.sprite.anims.pause();
      else {
        this.sprite.anims.resume();
        if (this.sprite.anims.inReverse !== hero.vy > 0) this.sprite.anims.reverse();
      }
    }
  }

  /** Once she is up: the backpack in the top-left corner and the controls plate in the top-right (if hints are on). */
  private showHint(): void {
    this.hud.show();
    this.healthHud.show();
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
    const colors = { solid: 0x62978a, platform: 0xf6c66b, ladder: 0xffe2a0, slope_up: 0xd0603e, slope_down: 0xd0603e, empty: 0 } as const;
    const ts = grid.tileSize;
    for (let y = 0; y < grid.height; y++)
      for (let x = 0; x < grid.width; x++) {
        const kind = grid.kindAt(x, y);
        if (kind === 'empty') continue;
        if (kind === 'slope_up' || kind === 'slope_down') {
          const [x0, x1, y0, y1] = [x * ts, (x + 1) * ts, y * ts, (y + 1) * ts];
          const tip = kind === 'slope_up' ? x1 : x0;
          g.fillStyle(colors[kind], 0.35).fillTriangle(x0, y1, x1, y1, tip, y0);
          continue;
        }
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
      // a note whose knife was taken is saved as `gift:note:<name>` next to the things used
      used: [...this.usables.filter((u) => u.used).map(usableId), ...this.usables.filter((u) => u.gifted).map((u) => 'gift:' + usableId(u))],
      rooms: this.house?.rooms.visitedIds ?? [],
      hearths: Object.fromEntries(this.usables.filter((u) => u.hearth).map((u) => [u.obj.name, u.hearth!.state])),
      hp: this.health.hp,
      dogsGone: this.dogs.flatMap((d, i) => (d.dog.active ? [] : [String(i)])),
      dogName: this.dogName,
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
      if (used.has('gift:' + usableId(u))) {
        u.gifted = true;
        u.sprite?.setTexture('note-fallen');
      }
      const done = used.has(usableId(u)) || (u.kind === 'hatch' && w.hatchOpen);
      if (!done) continue;
      // read before the knife was taken (an older save): it still glints, the knife is still in the crate
      u.used = !(u.obj.props.gives && !u.gifted);
      if (u.kind === 'pickup' || u.kind === 'hatch') {
        u.sprite?.destroy();
        u.sprite = undefined;
        u.sparkle?.destroy();
        u.sparkle = undefined;
      }
    }
    for (const u of this.usables) {
      const state = w.hearths?.[u.obj.name];
      if (!u.hearth || !state) continue;
      if (state === 'lit') this.lightHearth(u, true);
      else if (state === 'cold') {
        u.hearth.state = 'cold';
        u.hearth.ash?.destroy();
        u.hearth.ash = undefined;
      }
    }
    if (typeof w.hp === 'number' && w.hp > 0) this.health.reset(w.hp);
    this.healthHud.set(this.health.hp);
    this.dogName = cleanDogName(w.dogName);
    // a save from before the name window: the photo was looked at, but the dog has no name yet, so it glints again
    if (!this.dogName) for (const u of this.usables) if (u.obj.props.ask === 'dogName') u.used = false;
    const gone = new Set(w.dogsGone ?? []);
    this.dogs.forEach((d, i) => gone.has(String(i)) && d.remove());
    // saves from before the backpack kept carried things here (only the basement key)
    for (const item of w.items ?? []) if (!this.loot.gear.has(item)) this.loot.bag.add(item, 1);
    // one-of-a-kind things she already has (an older save got the backpack on her back) are gone from the floor
    for (const u of this.usables) {
      const item = u.obj.props.item;
      if (u.kind !== 'pickup' || u.used || !item || itemDef(item).maxStack !== 1 || !this.loot.gear.has(item)) continue;
      u.used = true;
      u.sprite?.destroy();
      u.sprite = undefined;
      u.sparkle?.destroy();
      u.sparkle = undefined;
    }
    this.syncCrates();
    this.refreshGear();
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
