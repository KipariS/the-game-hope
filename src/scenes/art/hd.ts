import Phaser from 'phaser';

/**
 * Art density. A picture whose file name has `@2x` (`sky@2x.png`) holds 2 pixels per world unit; older art
 * holds 1. Objects made from it are scaled down by its density, so on the 2× canvas (see pixelView.ts)
 * every pixel of the picture lands on one pixel of the screen, and 1× art keeps looking exactly as before.
 */
const DENSITY = /@(\d)x[.-]/;

export function densityOfUrl(url: string): number {
  return Number(DENSITY.exec(url)?.[1] ?? 1);
}

/** Loads an image and remembers its density (from the file name). */
export function loadArt(scene: Phaser.Scene, key: string, url: string): void {
  scene.load.image(key, url);
  const density = densityOfUrl(url);
  if (density !== 1) {
    scene.load.once(`filecomplete-image-${key}`, () => {
      (scene.textures.get(key).customData as { density?: number }).density = density;
    });
  }
}

export function density(scene: Phaser.Scene, key: string): number {
  return (scene.textures.get(key).customData as { density?: number }).density ?? 1;
}

/** An image placed in world units, whatever the density of its picture. */
export function addArt(scene: Phaser.Scene, x: number, y: number, key: string): Phaser.GameObjects.Image {
  return scene.add.image(x, y, key).setScale(1 / density(scene, key));
}

/**
 * A horizontally repeating strip `width` world units wide, as tall as its picture. Scroll it with `scrollStrip`.
 */
export function addStrip(scene: Phaser.Scene, x: number, y: number, width: number, key: string): Phaser.GameObjects.TileSprite {
  const d = density(scene, key);
  const h = scene.textures.get(key).getSourceImage().height;
  return scene.add.tileSprite(x, y, width * d, h, key).setScale(1 / d);
}

/** Height of a picture in world units. */
export function artHeight(scene: Phaser.Scene, key: string): number {
  return scene.textures.get(key).getSourceImage().height / density(scene, key);
}

/** Moves a strip's picture by `units` world units (whole screen pixels, so it stays crisp). */
export function scrollStrip(strip: Phaser.GameObjects.TileSprite, units: number): void {
  strip.tilePositionX = Math.round(units / strip.scaleX);
}

/**
 * A picture cut into columns (`name@2x-0.png`, `name@2x-1.png`, ...: a long 2× level is wider than the textures
 * many GPUs accept, see tools/art/hd2x.py). `urls` maps file paths to URLs (an `import.meta.glob`); the pieces load
 * as `key-0`, `key-1`, ... Returns how many there are.
 */
export function loadArtTiles(scene: Phaser.Scene, key: string, urls: Record<string, string>): number {
  const pieces = Object.entries(urls)
    .map(([path, url]) => ({ i: Number(/-(\d+)\.png$/.exec(path)?.[1] ?? 0), url }))
    .sort((a, b) => a.i - b.i);
  pieces.forEach((p, i) => loadArt(scene, `${key}-${i}`, p.url));
  return pieces.length;
}

/** Places the pieces loaded by `loadArtTiles` side by side from (x, y) (top-left origin). */
export function addArtTiles(scene: Phaser.Scene, x: number, y: number, key: string, count: number): Phaser.GameObjects.Image[] {
  const out: Phaser.GameObjects.Image[] = [];
  for (let i = 0; i < count; i++) {
    const img = addArt(scene, x, y, `${key}-${i}`).setOrigin(0);
    x += img.displayWidth;
    out.push(img);
  }
  return out;
}
