import Phaser from 'phaser';
import { CANVAS_HEIGHT, CANVAS_WIDTH, GAME_HEIGHT, GAME_WIDTH, RENDER_SCALE } from '../config';

/**
 * Three cameras that draw a scene on the 2× canvas while everything is laid out in world units (GAME_WIDTH×GAME_HEIGHT):
 *
 *  - `backdrop`: screen-fixed things under the world (sky, parallax city). Mark them with `asBackdrop`.
 *  - `main`: the world. Zoomed around its centre, so follow, bounds, shake and flash work as usual.
 *  - `ui`: every other screen-fixed thing (scroll factor 0): HUD, panels, menus, on top of the world.
 *
 * Screen-fixed cameras zoom from the top-left corner, so a UI object at (x, y) lands at (x, y) of the view,
 * the same as it did on the old 1× canvas. Which camera draws an object is decided every frame from its
 * scroll factor, so the scenes' code does not have to care.
 */
export interface PixelView {
  backdrop: Phaser.Cameras.Scene2D.Camera;
  main: Phaser.Cameras.Scene2D.Camera;
  ui: Phaser.Cameras.Scene2D.Camera;
  /** Runs a camera effect on all three cameras (fades must cover the HUD too). */
  fadeIn(ms: number): void;
  fadeOut(ms: number, done: () => void): void;
}

const backdrops = new WeakSet<Phaser.GameObjects.GameObject>();

/** This screen-fixed object belongs under the world (sky, distant city), not over it like the HUD. */
export function asBackdrop<T extends Phaser.GameObjects.GameObject>(o: T): T {
  backdrops.add(o);
  return o;
}

/** World x of the left edge of what the main camera shows (the zoom pivots around the centre). */
export function viewLeft(cam: Phaser.Cameras.Scene2D.Camera): number {
  return cam.scrollX + (cam.width - cam.width / cam.zoom) / 2;
}

export function installPixelView(scene: Phaser.Scene): PixelView {
  const cams = scene.cameras;
  const main = cams.main;
  main.setZoom(RENDER_SCALE);
  // Until something is followed, world coordinates = view coordinates (the title screen relies on this).
  main.centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
  const fixed = (name: string): Phaser.Cameras.Scene2D.Camera =>
    cams.add(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT, false, name).setOrigin(0, 0).setZoom(RENDER_SCALE).setRoundPixels(true);
  const backdrop = fixed('backdrop');
  const ui = fixed('ui');
  // Draw order follows the list: backdrop, then the world, then the UI.
  cams.cameras.splice(0, cams.cameras.length, backdrop, main, ui);
  // The world camera must not paint over the backdrop: its background colour moves to the backdrop camera.
  backdrop.setBackgroundColor(main.backgroundColor.rgba);
  main.setBackgroundColor('rgba(0,0,0,0)');

  const all = backdrop.id | main.id | ui.id;
  const route = (): void => {
    for (const o of scene.children.list) {
      const sf = (o as unknown as { scrollFactorX?: number }).scrollFactorX;
      const cam = sf === 0 ? (backdrops.has(o) ? backdrop : ui) : main;
      o.cameraFilter = all & ~cam.id;
    }
  };
  scene.events.on(Phaser.Scenes.Events.PRE_RENDER, route);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.PRE_RENDER, route));
  route();

  const three = [backdrop, main, ui];
  return {
    backdrop,
    main,
    ui,
    fadeIn: (ms) => three.forEach((c) => c.fadeIn(ms, 0, 0, 0)),
    fadeOut: (ms, done) => {
      three.forEach((c) => c.fadeOut(ms, 0, 0, 0));
      main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, done);
    },
  };
}
