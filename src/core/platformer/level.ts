// Level geometry for game rules. Built from a Tiled JSON map, knows nothing about Phaser.

/** What a tile means for movement. Set in Tiled as the tile property `kind`. */
export type TileKind = 'empty' | 'solid' | 'platform' | 'ladder';

export interface Point {
  x: number;
  y: number;
}

/** A rectangle in pixels: top-left corner and size. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function rectContains(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height;
}

export class LevelGrid {
  constructor(
    readonly width: number,
    readonly height: number,
    readonly tileSize: number,
    private readonly kinds: TileKind[],
  ) {}

  /** Builds a grid from rows of characters: `#` solid, `-` platform, `H` ladder, anything else empty. */
  static fromAscii(rows: string[], tileSize = 16): LevelGrid {
    const map: Record<string, TileKind> = { '#': 'solid', '-': 'platform', H: 'ladder' };
    const width = Math.max(...rows.map((r) => r.length));
    const kinds: TileKind[] = [];
    for (const row of rows) for (let x = 0; x < width; x++) kinds.push(map[row[x] ?? '.'] ?? 'empty');
    return new LevelGrid(width, rows.length, tileSize, kinds);
  }

  /** Tile kind at tile coordinates. Sides and bottom of the map are open (you can fall out). */
  kindAt(tx: number, ty: number): TileKind {
    if (tx < 0 || tx >= this.width || ty < 0 || ty >= this.height) return 'empty';
    return this.kinds[ty * this.width + tx];
  }

  /** The top tile of a ladder also works as a floor, so you can stand on it and climb down. */
  isLadderTop(tx: number, ty: number): boolean {
    return this.kindAt(tx, ty) === 'ladder' && this.kindAt(tx, ty - 1) !== 'ladder';
  }

  /**
   * A copy of this grid where the tiles inside `area` (pixels) come from `other` instead.
   * Used for the house: from the street you walk past the facade, inside the walls and floors count.
   */
  withArea(other: LevelGrid, area: Rect): LevelGrid {
    const ts = this.tileSize;
    const kinds: TileKind[] = [];
    for (let y = 0; y < this.height; y++)
      for (let x = 0; x < this.width; x++) {
        const inside = rectContains(area, x * ts + ts / 2, y * ts + ts / 2);
        kinds.push(inside ? other.kindAt(x, y) : this.kindAt(x, y));
      }
    return new LevelGrid(this.width, this.height, ts, kinds);
  }

  get pixelWidth(): number {
    return this.width * this.tileSize;
  }

  get pixelHeight(): number {
    return this.height * this.tileSize;
  }
}

// Minimal shape of a Tiled JSON map that we read.
interface TiledProperty {
  name: string;
  value: unknown;
}
interface TiledLayer {
  name: string;
  type: string;
  data?: number[];
  objects?: { name: string; type?: string; x: number; y: number; width?: number; height?: number; properties?: TiledProperty[] }[];
}
export interface TiledMap {
  width: number;
  height: number;
  tilewidth: number;
  tilesets: { firstgid: number; tiles?: { id: number; properties?: TiledProperty[] }[] }[];
  layers: TiledLayer[];
}

/** A point or rectangle from the `objects` layer: a note, the camera's first view, a room, and so on. */
export interface LevelObject extends Point {
  name: string;
  /** 0 for points. */
  width: number;
  height: number;
  type: string;
  /** Custom properties from Tiled, as strings. */
  props: Record<string, string>;
}

export interface ParsedLevel {
  grid: LevelGrid;
  /** Hero spawn: x is the center, y is where the feet stand. */
  spawn: Point;
  /** How the hero starts: the `pose` property of the spawn point (e.g. `wake`), or `stand`. */
  spawnPose: string;
  /** Every object of the `objects` layer, spawn included. */
  objects: LevelObject[];
  /**
   * The house, if the level has one: the `house` rectangle and the grid to use while inside it
   * (the `interior` tile layer replaces `world` within the rectangle).
   */
  house?: { area: Rect; grid: LevelGrid };
}

const KINDS: readonly TileKind[] = ['solid', 'platform', 'ladder'];
// Tiled stores flip flags in the top 3 bits of a tile id.
const GID_MASK = 0x1fffffff;

/** Reads the `world` tile layer and the `spawn` point from the `objects` layer. */
export function parseTiledLevel(map: TiledMap): ParsedLevel {
  const kindByGid = new Map<number, TileKind>();
  for (const ts of map.tilesets) {
    for (const tile of ts.tiles ?? []) {
      const value = tile.properties?.find((p) => p.name === 'kind')?.value;
      if (KINDS.includes(value as TileKind)) kindByGid.set(ts.firstgid + tile.id, value as TileKind);
    }
  }

  const tileLayer = (name: string): LevelGrid | undefined => {
    const layer = map.layers.find((l) => l.name === name && l.type === 'tilelayer');
    if (!layer?.data) return undefined;
    const kinds = layer.data.map((gid) => kindByGid.get(gid & GID_MASK) ?? 'empty');
    return new LevelGrid(map.width, map.height, map.tilewidth, kinds);
  };
  const grid = tileLayer('world');
  if (!grid) throw new Error('Level has no tile layer named "world"');

  const objects: LevelObject[] = (map.layers.find((l) => l.name === 'objects' && l.type === 'objectgroup')?.objects ?? []).map(
    (o) => ({
      name: o.name,
      type: o.type ?? '',
      x: o.x,
      y: o.y,
      width: o.width ?? 0,
      height: o.height ?? 0,
      props: Object.fromEntries((o.properties ?? []).map((p) => [p.name, String(p.value)])),
    }),
  );
  const spawnObj = objects.find((o) => o.name === 'spawn' || o.type === 'spawn');
  if (!spawnObj) throw new Error('Level has no "spawn" point in the "objects" layer');

  const houseObj = objects.find((o) => o.type === 'house');
  const interior = tileLayer('interior');
  const house = houseObj && interior ? { area: houseObj as Rect, grid: grid.withArea(interior, houseObj) } : undefined;

  return { grid, spawn: { x: spawnObj.x, y: spawnObj.y }, spawnPose: spawnObj.props.pose ?? 'stand', objects, house };
}
