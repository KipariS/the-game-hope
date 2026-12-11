// Level geometry for game rules. Built from a Tiled JSON map, knows nothing about Phaser.

/** What a tile means for movement. Set in Tiled as the tile property `kind`. */
export type TileKind = 'empty' | 'solid' | 'platform' | 'ladder';

export interface Point {
  x: number;
  y: number;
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
  objects?: { name: string; type?: string; x: number; y: number; properties?: TiledProperty[] }[];
}
export interface TiledMap {
  width: number;
  height: number;
  tilewidth: number;
  tilesets: { firstgid: number; tiles?: { id: number; properties?: TiledProperty[] }[] }[];
  layers: TiledLayer[];
}

/** A point from the `objects` layer: a note, the camera's first view, and so on. */
export interface LevelObject extends Point {
  name: string;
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

  const world = map.layers.find((l) => l.name === 'world' && l.type === 'tilelayer');
  if (!world?.data) throw new Error('Level has no tile layer named "world"');
  const kinds = world.data.map((gid) => kindByGid.get(gid & GID_MASK) ?? 'empty');
  const grid = new LevelGrid(map.width, map.height, map.tilewidth, kinds);

  const objects: LevelObject[] = (map.layers.find((l) => l.name === 'objects' && l.type === 'objectgroup')?.objects ?? []).map(
    (o) => ({
      name: o.name,
      type: o.type ?? '',
      x: o.x,
      y: o.y,
      props: Object.fromEntries((o.properties ?? []).map((p) => [p.name, String(p.value)])),
    }),
  );
  const spawnObj = objects.find((o) => o.name === 'spawn' || o.type === 'spawn');
  if (!spawnObj) throw new Error('Level has no "spawn" point in the "objects" layer');

  return { grid, spawn: { x: spawnObj.x, y: spawnObj.y }, spawnPose: spawnObj.props.pose ?? 'stand', objects };
}
