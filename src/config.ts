/**
 * Internal game resolution (16:9). The heroine is 64 px tall; 1280×720 shows the same part of the
 * world as the approved 640×360 sketch, with twice the detail. The canvas is scaled to fit the screen.
 */
export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;

/** UI was laid out for 480×270. Multiply old sizes and positions by this. */
export const UI_SCALE = GAME_WIDTH / 480;

/** Short commit id injected at build time, shown on the title screen. */
export const BUILD_ID: string = (import.meta.env.VITE_BUILD_ID ?? 'dev').slice(0, 7);
