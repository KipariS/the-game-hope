/** Internal game resolution (16:9). 480×270 shows ~2.25× more of the world than 320×180. The canvas is scaled up to fit the screen. */
export const GAME_WIDTH = 480;
export const GAME_HEIGHT = 270;

/** Short commit id injected at build time, shown on the title screen. */
export const BUILD_ID: string = (import.meta.env.VITE_BUILD_ID ?? 'dev').slice(0, 7);
