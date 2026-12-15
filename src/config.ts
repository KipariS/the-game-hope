/**
 * The view, in world units (16:9). The heroine is 64 units tall. 1600×900 shows 25% more of the world
 * than the approved 1280×720 (Ваня asked to pull the camera back). Game rules and levels use these units.
 */
export const GAME_WIDTH = 1600;
export const GAME_HEIGHT = 900;

/**
 * Art density: screen pixels per world unit. The canvas is GAME_WIDTH×GAME_HEIGHT times this, the cameras zoom
 * by it (see scenes/pixelView.ts). Art drawn at 2× (files named `*@2x.png`) shows one texel per screen pixel;
 * older 1× art is simply shown twice as big, exactly as before.
 */
export const RENDER_SCALE = 2;
export const CANVAS_WIDTH = GAME_WIDTH * RENDER_SCALE;
export const CANVAS_HEIGHT = GAME_HEIGHT * RENDER_SCALE;

/** UI was laid out for 480×270. Multiply old sizes and positions by this. */
export const UI_SCALE = GAME_WIDTH / 480;

/** Short commit id injected at build time, shown on the title screen. */
export const BUILD_ID: string = (import.meta.env.VITE_BUILD_ID ?? 'dev').slice(0, 7);
