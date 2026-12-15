import Phaser from 'phaser';
import { CANVAS_HEIGHT, CANVAS_WIDTH } from './config';
import { BootScene } from './scenes/BootScene';
import { LevelScene } from './scenes/LevelScene';
import { TitleScene } from './scenes/TitleScene';
import { bindSoundToSettings } from './scenes/ui/sound';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: CANVAS_WIDTH,
  height: CANVAS_HEIGHT,
  pixelArt: true,
  backgroundColor: '#0b0d12',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, TitleScene, LevelScene],
});

bindSoundToSettings(game);

// Dev server only: lets test scripts (Playwright) look at the running game.
if (import.meta.env.DEV) (window as unknown as { __game: Phaser.Game }).__game = game;
