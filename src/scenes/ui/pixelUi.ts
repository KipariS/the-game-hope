// Pixel-art UI parts shared by the notices, the controls panel and the backpack: framed plates, small icons and key caps.
// Everything is drawn with Phaser Graphics in "UI pixels" of P screen px, in palette A "Ржавый закат".
import Phaser from 'phaser';
import { MENU_FONT } from './fonts';

/** One UI pixel, in screen px. The game is 1600×900, so 3 px reads as a chunky pixel at any window size. */
export const P = 3;
export const UI_FONT = `"${MENU_FONT}", monospace`;

export const UI = {
  outline: 0x0b0d12,
  edge: 0x24161a,
  band: 0x36201f,
  bandLit: 0x5e3a36,
  fill: 0x1c1216,
  rivet: 0xa19a88,
  rivetLit: 0xffe2a0,
  text: '#e8d9b0',
  textDim: '#a19a88',
  gold: '#f6c66b',
  /** Accent colours per kind of notice. */
  accent: { info: 0x93776a, look: 0x62978a, item: 0xd9a25e, rare: 0xf6c66b, warn: 0xec8a4a, place: 0x5b6f8c } as const,
};
export type Accent = keyof typeof UI.accent;

export interface FrameOptions {
  accent?: Accent;
  /** 0..1, how see-through the inside is. */
  fillAlpha?: number;
  /** A little tail under the frame pointing down at this x (frame-local px), e.g. at the heroine's head. */
  tailX?: number;
  /** Small rivets in the corners. */
  rivets?: boolean;
}

/**
 * A framed plate: dark outline, a 2-pixel band with a warm lit top edge, rivets in the corners, a dark inside
 * and a thin accent line along the top that says what kind of notice it is. Corners are cut (no anti-aliasing).
 */
export function drawFrame(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, o: FrameOptions = {}): void {
  const accent = UI.accent[o.accent ?? 'info'];
  // outline with cut corners
  g.fillStyle(UI.outline, 1);
  g.fillRect(x + P, y, w - 2 * P, h);
  g.fillRect(x, y + P, w, h - 2 * P);
  // band
  g.fillStyle(UI.band, 1);
  g.fillRect(x + 2 * P, y + P, w - 4 * P, h - 2 * P);
  g.fillRect(x + P, y + 2 * P, w - 2 * P, h - 4 * P);
  // lit top and left of the band, shaded bottom
  g.fillStyle(UI.bandLit, 1);
  g.fillRect(x + 2 * P, y + P, w - 4 * P, P);
  g.fillRect(x + P, y + 2 * P, P, h - 4 * P);
  g.fillStyle(UI.edge, 1);
  g.fillRect(x + 2 * P, y + h - 2 * P, w - 4 * P, P);
  // inside
  g.fillStyle(UI.edge, 1);
  g.fillRect(x + 3 * P, y + 3 * P, w - 6 * P, h - 6 * P);
  g.fillStyle(UI.fill, o.fillAlpha ?? 0.96);
  g.fillRect(x + 4 * P, y + 4 * P, w - 8 * P, h - 8 * P);
  // accent line under the top band
  g.fillStyle(accent, 1);
  g.fillRect(x + 4 * P, y + 3 * P, w - 8 * P, P);
  if (o.rivets !== false) {
    for (const [rx, ry] of [[x + 2 * P, y + 2 * P], [x + w - 3 * P, y + 2 * P], [x + 2 * P, y + h - 3 * P], [x + w - 3 * P, y + h - 3 * P]]) {
      g.fillStyle(UI.rivet, 1).fillRect(rx, ry, P, P);
    }
    g.fillStyle(UI.rivetLit, 1).fillRect(x + 2 * P, y + 2 * P, P, P);
  }
  if (o.tailX !== undefined) {
    // a stepped tail, 4 pixels deep
    const tx = x + Math.round(o.tailX / P) * P;
    for (let i = 0; i < 4; i++) {
      const half = (4 - i) * P;
      g.fillStyle(UI.outline, 1).fillRect(tx - half - P, y + h - P + i * P, 2 * half + 2 * P, P);
      g.fillStyle(UI.band, 1).fillRect(tx - half, y + h - P + i * P, 2 * half, P);
    }
    g.fillStyle(UI.outline, 1).fillRect(tx - P, y + h - P + 4 * P, 2 * P, P);
  }
}

/** 8×8 icons. Letters = colours: o outline, l light, m mid, d dark, a accent, w white. */
const ICONS = {
  eye: ['........', '..oooo..', '.ollllo.', 'olmddmlo', 'olmddmlo', '.ollllo.', '..oooo..', '........'],
  hand: ['.o.o.o..', 'olololo.', 'olololo.', 'ollllllo', 'ollllllo', '.ollllo.', '.ollllo.', '..oooo..'],
  lock: ['..oooo..', '.om..mo.', '.om..mo.', 'oaaaaaao', 'oaaddaao', 'oaaddaao', 'oaaaaaao', '.oooooo.'],
  key: ['........', '.ooo....', 'oaaao...', 'oa.aoooo', 'oaaaaaao', '.ooo.oao', '.....o.o', '........'],
  warn: ['...oo...', '..oaao..', '..oddo..', '.oaddao.', '.oaddao.', 'oaaaaaao', 'oaaddaao', 'oooooooo'],
  house: ['...oo...', '..oaao..', '.oaaaao.', 'oaaaaaao', '.ollllo.', '.olddlo.', '.olddlo.', '.oooooo.'],
  pack: ['..oooo..', '.o....o.', 'oaaaaaao', 'oammmmao', 'oamddmao', 'oammmmao', 'oaaaaaao', '.oooooo.'],
  info: ['..oooo..', '.ollllo.', 'ollddllo', 'ollllllo', 'ollddllo', 'ollddllo', '.ollllo.', '..oooo..'],
} as const;
export type IconName = keyof typeof ICONS;

export function drawIcon(g: Phaser.GameObjects.Graphics, name: IconName, x: number, y: number, accent: Accent = 'info', px = P): void {
  const colors: Record<string, number> = { o: UI.outline, l: 0xe8d9b0, m: 0xa19a88, d: 0x4f3f3a, a: UI.accent[accent], w: 0xffffff };
  ICONS[name].forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const c = colors[row[i]];
      if (c !== undefined) g.fillStyle(c, 1).fillRect(x + i * px, y + j * px, px, px);
    }
  });
}

/** Label for a wide blank space-bar cap. */
export const SPACE_BAR = '___';

/**
 * A keyboard key cap: a raised key with a lit top, a dark front edge and the label on it.
 * Returns a container (origin top-left) and its width.
 */
export function keyCap(scene: Phaser.Scene, label: string, size = 16): { box: Phaser.GameObjects.Container; width: number; height: number } {
  const space = label === SPACE_BAR;
  const text = scene.add.text(0, 0, space ? '' : label, { fontFamily: UI_FONT, fontSize: `${size}px`, color: '#24161a' }).setOrigin(0.5, 0.5);
  const w = space ? Math.ceil((size * 4) / P) * P : Math.max(size + 3 * P, Math.ceil((text.width + 3 * P) / P) * P);
  const h = size + 3 * P + 2;
  const g = scene.add.graphics();
  g.fillStyle(UI.outline, 1).fillRect(P, 0, w - 2 * P, h).fillRect(0, P, w, h - 2 * P);
  g.fillStyle(0x93776a, 1).fillRect(P, P, w - 2 * P, h - 2 * P); // front edge (darker)
  g.fillStyle(0xe8d9b0, 1).fillRect(P, P, w - 2 * P, h - 3 * P); // key top
  g.fillStyle(0xffe2a0, 1).fillRect(2 * P, P, w - 4 * P, P); // light on the top edge
  g.fillStyle(0xb9a582, 1).fillRect(w - 2 * P, 2 * P, P, h - 5 * P);
  text.setPosition(w / 2, (h - P) / 2 + 1);
  return { box: scene.add.container(0, 0, [g, text]), width: w, height: h };
}
