import Phaser from 'phaser';
import { MENU_FONT } from './ui/fonts';

/** Waits for the menu font (so the first frame is not drawn in a fallback font) and hands over to the title screen. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    const go = (): void => {
      this.scene.start('Title');
    };
    const fonts = document.fonts;
    if (!fonts) {
      go();
      return;
    }
    // Ask for the Latin and Cyrillic ranges; give up after a second and go on with what we have.
    const load = Promise.all([fonts.load(`32px "${MENU_FONT}"`, 'Новая игра'), fonts.load(`32px "${MENU_FONT}"`, 'Hope')]);
    Promise.race([load, new Promise((r) => setTimeout(r, 1000))]).then(go, go);
  }
}
