/** Internal game resolution (old-school 16:9). The canvas is scaled up to fit the screen. */
export const GAME_WIDTH = 320;
export const GAME_HEIGHT = 180;

/** Short commit id injected at build time, shown on the title screen. */
export const BUILD_ID: string = (import.meta.env.VITE_BUILD_ID ?? 'dev').slice(0, 7);
